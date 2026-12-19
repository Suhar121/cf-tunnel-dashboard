use axum::{
    routing::{delete, get, post},
    Json, Router,
};
use std::net::SocketAddr;
use std::time::Duration;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

mod auth;
mod cloudflare;
mod db;
mod local_node;
mod models;
mod nginx_compiler;
mod quick_tunnels;
mod routes;

use db::init_db;

pub fn detect_local_ip() -> String {
    if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(local_addr) = socket.local_addr() {
                let ip = local_addr.ip().to_string();
                if ip != "0.0.0.0" && ip != "127.0.0.1" {
                    return ip;
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

async fn network_info_handler() -> Json<serde_json::Value> {
    let local_ip = detect_local_ip();
    Json(serde_json::json!({
        "success": true,
        "local_ip": local_ip,
        "hostname": local_node::local_hostname(),
        "port": std::env::var("PORT").ok().and_then(|p| p.parse::<u16>().ok()).unwrap_or(8080),
        "local_apply": local_node::local_apply_enabled(),
    }))
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Load .env if present
    dotenvy::dotenv().ok();

    // Initialize tracing
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "backend=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("Starting Cloudflare Tunnel panel (self-managed server)...");

    // Initialize SQLite DB
    let db_path = std::env::var("DATABASE_PATH").unwrap_or_else(|_| "cf_dashboard.db".to_string());
    let pool = init_db(&db_path)?;
    tracing::info!("Database initialized at {}", db_path);

    let local_ip = detect_local_ip();
    tracing::info!("Detected Host LAN IP: {}", local_ip);

    // Panel accounts and sessions
    auth::init_tables(&pool);

    // Quick tunnels (no Cloudflare account needed): table + restart saved ones
    quick_tunnels::init_table(&pool);
    tokio::spawn(quick_tunnels::resume_all(pool.clone()));

    // Health loop: nginx / cloudflared state and listening ports on this server
    let monitor_pool = pool.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(15));
        loop {
            interval.tick().await;
            local_node::health_tick(&monitor_pool).await;
        }
    });

    // The dashboard is a static export served by this process
    let static_dir = std::env::var("STATIC_DIR").unwrap_or_else(|_| "../frontend/out".to_string());
    let index = format!("{}/index.html", static_dir.trim_end_matches('/'));
    tracing::info!("Serving dashboard from {}", static_dir);

    let app = Router::new()
        .route("/api/health", get(|| async { "OK" }))
        // Login (sign-up only while no account exists)
        .route("/api/auth/status", get(auth::status_handler))
        .route("/api/auth/signup", post(auth::signup_handler))
        .route("/api/auth/login", post(auth::login_handler))
        .route("/api/auth/logout", post(auth::logout_handler))
        .route("/api/system/network", get(network_info_handler))
        .route("/api/logs", get(routes::logs::list_logs_handler))
        // Cloudflare settings & domain management
        .route("/api/cloudflare/config", get(routes::cloudflare::get_config_handler))
        .route("/api/cloudflare/config", post(routes::cloudflare::save_config_handler))
        .route("/api/cloudflare/test", post(routes::cloudflare::test_token_handler))
        .route("/api/cloudflare/zones", get(routes::cloudflare::list_zones_handler))
        // Quick tunnels: no API token needed
        .route("/api/quick-tunnels", get(quick_tunnels::list_handler))
        .route("/api/quick-tunnels", post(quick_tunnels::create_handler))
        .route("/api/quick-tunnels/:id", delete(quick_tunnels::delete_handler))
        .route("/api/quick-tunnels/:id/restart", post(quick_tunnels::restart_handler))
        // This server: tunnel, routes, nginx
        .route("/api/machines", get(routes::machines::list_machines_handler))
        .route("/api/machines", post(routes::machines::create_machine_handler))
        .route("/api/machines/:id", get(routes::machines::get_machine_handler))
        .route("/api/machines/:id", delete(routes::machines::delete_machine_handler))
        .route("/api/machines/:id/routes", post(routes::machines::add_route_handler))
        .route("/api/machines/:id/routes/:route_id", delete(routes::machines::delete_route_handler))
        .route("/api/machines/:id/routes/:route_id/toggle-protect", post(routes::machines::toggle_route_protect_handler))
        .route("/api/machines/:id/discovered", get(routes::machines::list_discovered_services_handler))
        .route("/api/machines/:id/discovered", delete(routes::machines::clear_discovered_services_handler))
        .route("/api/machines/:id/expose-discovered", post(routes::machines::expose_discovered_handler))
        .route("/api/machines/:id/nginx-config", get(routes::machines::get_machine_nginx_config_handler))
        .route("/api/machines/:id/nginx-reload", post(routes::machines::reload_machine_nginx_handler))
        .route("/api/machines/:id/sync", post(routes::machines::sync_machine_handler))
        .fallback_service(ServeDir::new(&static_dir).fallback(ServeFile::new(index)))
        .layer(axum::middleware::from_fn_with_state(pool.clone(), auth::require_auth))
        .layer(TraceLayer::new_for_http())
        .with_state(pool);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080);

    // Localhost only by default: reach the panel through its own tunnel
    // subdomain (behind Cloudflare Access) or an SSH port-forward.
    let bind_ip: std::net::IpAddr = std::env::var("BIND_ADDR")
        .ok()
        .and_then(|a| a.parse().ok())
        .unwrap_or_else(|| [127, 0, 0, 1].into());
    let addr = SocketAddr::new(bind_ip, port);
    tracing::info!("Panel listening on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await.map_err(|e| {
        anyhow::anyhow!(
            "cannot listen on {}: {}. If another program uses this port, set PORT in /etc/cf-tunnel-panel/panel.env and run: sudo systemctl restart cf-tunnel-panel",
            addr,
            e
        )
    })?;
    axum::serve(listener, app).await?;

    Ok(())
}
