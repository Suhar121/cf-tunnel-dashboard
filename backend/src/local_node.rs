//! Everything the panel does to the server it runs on: write the nginx config,
//! install the cloudflared service, check health and find listening ports.
//!
//! The panel runs on the server it manages (as root, via systemd), so there is
//! no remote agent: changes are applied here directly.

use anyhow::{anyhow, Result};
use tokio::process::Command;

use crate::db::{
    get_cloudflare_settings, list_machines, list_routes_for_machine, log_event,
    update_machine_nginx_status, update_machine_status, upsert_discovered_services, DbPool,
};
use crate::models::{DiscoveredServiceItem, Machine};

/// Local changes are only made on Linux, and can be switched off with LOCAL_APPLY=0
/// (useful when running the panel on a dev machine).
pub fn local_apply_enabled() -> bool {
    cfg!(target_os = "linux") && std::env::var("LOCAL_APPLY").map(|v| v != "0").unwrap_or(true)
}

fn nginx_conf_path() -> String {
    std::env::var("NGINX_CONF_PATH")
        .unwrap_or_else(|_| "/etc/nginx/sites-available/cf-tunnel-panel.conf".to_string())
}

fn nginx_enabled_path() -> String {
    std::env::var("NGINX_ENABLED_PATH")
        .unwrap_or_else(|_| "/etc/nginx/sites-enabled/cf-tunnel-panel.conf".to_string())
}

async fn run(cmd: &str, args: &[&str]) -> Result<String> {
    let out = Command::new(cmd).args(args).output().await?;
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    if out.status.success() {
        Ok(text)
    } else {
        Err(anyhow!("`{} {}` failed: {}", cmd, args.join(" "), text.trim()))
    }
}

async fn succeeds(cmd: &str, args: &[&str]) -> bool {
    run(cmd, args).await.is_ok()
}

pub fn local_hostname() -> String {
    std::fs::read_to_string("/etc/hostname")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| std::env::var("COMPUTERNAME").ok())
        .or_else(|| std::env::var("HOSTNAME").ok())
        .unwrap_or_else(|| "this-server".to_string())
}

fn os_pretty_name() -> Option<String> {
    let text = std::fs::read_to_string("/etc/os-release").ok()?;
    text.lines()
        .find_map(|l| l.strip_prefix("PRETTY_NAME="))
        .map(|v| v.trim_matches('"').to_string())
}

/// The one machine this panel manages (the server it runs on), if set up.
pub fn this_machine(pool: &DbPool) -> Option<Machine> {
    list_machines(pool).ok()?.into_iter().next()
}

/// Compile the routes into an nginx site, write it, test it and reload nginx.
/// If the new config fails `nginx -t`, the previous file is restored.
pub async fn apply_nginx(pool: &DbPool, machine_id: &str) -> Result<String> {
    let machine = crate::db::get_machine(pool, machine_id)?
        .ok_or_else(|| anyhow!("Machine not found"))?;
    let routes = list_routes_for_machine(pool, machine_id)?;
    let conf = crate::nginx_compiler::compile_nginx_conf(&machine.name, &routes);

    if !local_apply_enabled() {
        return Ok("Local changes are off on this host (not Linux or LOCAL_APPLY=0); nginx was not touched".into());
    }

    if !succeeds("nginx", &["-v"]).await {
        return Err(anyhow!("nginx is not installed on this server"));
    }

    let path = nginx_conf_path();
    let enabled = nginx_enabled_path();
    let previous = std::fs::read_to_string(&path).ok();

    if let Some(dir) = std::path::Path::new(&path).parent() {
        std::fs::create_dir_all(dir)?;
    }
    std::fs::write(&path, &conf)?;

    if let Some(dir) = std::path::Path::new(&enabled).parent() {
        std::fs::create_dir_all(dir)?;
    }
    if !std::path::Path::new(&enabled).exists() {
        #[cfg(unix)]
        std::os::unix::fs::symlink(&path, &enabled)?;
    }
    // Our site declares the default server on 127.0.0.1:80; the distro's
    // default site would clash with it.
    let distro_default = "/etc/nginx/sites-enabled/default";
    if std::fs::symlink_metadata(distro_default).map(|m| m.file_type().is_symlink()).unwrap_or(false) {
        let _ = std::fs::remove_file(distro_default);
    }

    if let Err(e) = run("nginx", &["-t"]).await {
        match previous {
            Some(old) => std::fs::write(&path, old)?,
            None => {
                let _ = std::fs::remove_file(&enabled);
                let _ = std::fs::remove_file(&path);
            }
        }
        log_event(pool, "ERROR", &format!("New nginx config failed its test and was rolled back: {}", e));
        return Err(anyhow!("New nginx config failed `nginx -t` and was rolled back: {}", e));
    }

    if run("systemctl", &["reload", "nginx"]).await.is_err() {
        // Not running yet, or not under systemd.
        if run("systemctl", &["restart", "nginx"]).await.is_err() {
            run("nginx", &["-s", "reload"]).await?;
        }
    }

    log_event(pool, "INFO", &format!("nginx config written to {} and reloaded ({} routes)", path, routes.len()));
    Ok(format!("nginx config written to {} and reloaded", path))
}

/// Install (or reinstall) cloudflared as a system service with this tunnel's token.
pub async fn install_tunnel_service(pool: &DbPool, tunnel_token: &str) -> Result<()> {
    if !local_apply_enabled() {
        return Ok(());
    }
    if !succeeds("cloudflared", &["--version"]).await {
        return Err(anyhow!("cloudflared is not installed on this server. Run the install script again."));
    }
    let _ = run("cloudflared", &["service", "uninstall"]).await;
    run("cloudflared", &["service", "install", tunnel_token]).await?;
    let _ = run("systemctl", &["daemon-reload"]).await;
    let _ = run("systemctl", &["enable", "--now", "cloudflared"]).await;
    let _ = run("systemctl", &["restart", "cloudflared"]).await;
    log_event(pool, "INFO", "cloudflared service installed and started on this server");
    Ok(())
}

pub async fn uninstall_tunnel_service(pool: &DbPool) {
    if !local_apply_enabled() {
        return;
    }
    let _ = run("cloudflared", &["service", "uninstall"]).await;
    let _ = std::fs::remove_file(nginx_enabled_path());
    let _ = std::fs::remove_file(nginx_conf_path());
    let _ = run("systemctl", &["reload", "nginx"]).await;
    log_event(pool, "INFO", "cloudflared service removed and panel nginx site deleted on this server");
}

/// Listening TCP ports, from `ss -tlnH`, minus SSH/DNS/HTTP/HTTPS.
async fn discover_ports() -> Vec<DiscoveredServiceItem> {
    let Ok(out) = run("ss", &["-tlnH"]).await else {
        return vec![];
    };
    let own_port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8080);
    let mut ports: Vec<u16> = out
        .lines()
        .filter_map(|l| l.split_whitespace().nth(3))
        .filter_map(|addr| addr.rsplit(':').next()?.parse().ok())
        .filter(|p| ![22, 53, 68, 80, 443, own_port].contains(p))
        .collect();
    ports.sort_unstable();
    ports.dedup();
    ports
        .into_iter()
        .map(|port| DiscoveredServiceItem {
            name: format!("Service on port {}", port),
            port,
            protocol: Some("tcp".into()),
            source: Some("system".into()),
            suggested_subdomain: Some(format!("app-{}", port)),
        })
        .collect()
}

/// One pass of the health loop: record nginx/cloudflared state and listening ports.
pub async fn health_tick(pool: &DbPool) {
    let Some(machine) = this_machine(pool) else { return };
    if !local_apply_enabled() {
        return;
    }

    let nginx_installed = succeeds("nginx", &["-v"]).await;
    let nginx_active = nginx_installed && succeeds("systemctl", &["is-active", "--quiet", "nginx"]).await;
    let nginx_syntax_ok = nginx_installed && succeeds("nginx", &["-t"]).await;
    let cf_active = succeeds("systemctl", &["is-active", "--quiet", "cloudflared"]).await;

    let nginx_status = if !nginx_installed {
        "not_installed"
    } else if nginx_active {
        "active"
    } else {
        "inactive"
    };
    let local_ip = crate::detect_local_ip();
    let _ = update_machine_nginx_status(pool, &machine.setup_token, nginx_status, nginx_syntax_ok, Some(&local_ip));

    let status = if cf_active { "online" } else { "offline" };
    let _ = update_machine_status(
        pool,
        &machine.id,
        status,
        None,
        Some(&local_hostname()),
        os_pretty_name().as_deref(),
    );

    let services = discover_ports().await;
    if !services.is_empty() {
        let _ = upsert_discovered_services(pool, &machine.id, &services);
    }

    // When nginx comes up or goes down, re-point the tunnel ingress (through
    // nginx when it is healthy, straight to the services when it is not).
    let was_active = machine.nginx_status.as_deref() == Some("active");
    let is_active = nginx_status == "active" && nginx_syntax_ok;
    if was_active != is_active {
        if let (Some(tunnel_id), Ok(Some(cf))) = (machine.tunnel_id.as_deref(), get_cloudflare_settings(pool)) {
            let client = crate::cloudflare::CloudflareClient::new(cf.api_token, cf.account_id);
            let routes = list_routes_for_machine(pool, &machine.id).unwrap_or_default();
            if let Err(e) = client.update_tunnel_ingress(tunnel_id, &routes, is_active).await {
                log_event(pool, "ERROR", &format!("Failed to re-point tunnel ingress after nginx state change: {}", e));
            }
        }
    }
}
