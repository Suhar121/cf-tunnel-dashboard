//! Quick tunnels: `cloudflared tunnel --url <target>` with no Cloudflare account
//! or API token. Each one gets a random https://<words>.trycloudflare.com address.
//!
//! The panel runs each tunnel as a child process. They are saved in the DB and
//! started again when the panel starts (the address changes each time; that is
//! how quick tunnels work). Removing one stops it.

use std::collections::HashMap;
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

use crate::db::{log_event, DbPool};

#[derive(Debug, Clone, Serialize)]
pub struct QuickTunnel {
    pub id: String,
    pub target: String,
    pub url: Option<String>,
    pub status: String, // starting | running | stopped | error
    pub error: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateQuickTunnelRequest {
    pub target: String,
}

/// Running processes by tunnel id, tagged with a generation so a restarted
/// tunnel's old reader can't remove the new process.
fn procs() -> &'static Mutex<HashMap<String, (u64, Child)>> {
    static PROCS: OnceLock<Mutex<HashMap<String, (u64, Child)>>> = OnceLock::new();
    PROCS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cloudflared_bin() -> String {
    std::env::var("CLOUDFLARED_BIN").unwrap_or_else(|_| "cloudflared".to_string())
}

pub fn init_table(pool: &DbPool) {
    let conn = pool.lock().unwrap();
    let _ = conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS quick_tunnels (
            id TEXT PRIMARY KEY,
            target TEXT NOT NULL,
            url TEXT,
            status TEXT NOT NULL,
            error TEXT,
            created_at TEXT NOT NULL
        );",
    );
}

fn list(pool: &DbPool) -> Vec<QuickTunnel> {
    let conn = pool.lock().unwrap();
    let Ok(mut stmt) = conn.prepare(
        "SELECT id, target, url, status, error, created_at FROM quick_tunnels ORDER BY created_at DESC",
    ) else {
        return vec![];
    };
    stmt.query_map([], |r| {
        Ok(QuickTunnel {
            id: r.get(0)?,
            target: r.get(1)?,
            url: r.get(2)?,
            status: r.get(3)?,
            error: r.get(4)?,
            created_at: r.get(5)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

fn set_state(pool: &DbPool, id: &str, status: &str, url: Option<&str>, error: Option<&str>) {
    let conn = pool.lock().unwrap();
    let _ = conn.execute(
        "UPDATE quick_tunnels SET status = ?1, url = ?2, error = ?3 WHERE id = ?4",
        params![status, url, error, id],
    );
}

/// Normalise "3000", "localhost:3000" or a full URL into an origin URL, and
/// refuse to publish the panel itself (a quick tunnel has no login in front).
fn normalise_target(raw: &str) -> Result<String, String> {
    let t = raw.trim();
    if t.is_empty() {
        return Err("Enter what to publish, e.g. http://localhost:3000".into());
    }
    let url = if t.chars().all(|c| c.is_ascii_digit()) {
        format!("http://localhost:{}", t)
    } else if t.contains("://") {
        t.to_string()
    } else {
        format!("http://{}", t)
    };
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Quick tunnels publish http:// or https:// services only".into());
    }
    let panel_port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let host_port = url.split("://").nth(1).unwrap_or("").split('/').next().unwrap_or("");
    let port = host_port.rsplit(':').next().unwrap_or("");
    let host = host_port.rsplit_once(':').map(|(h, _)| h).unwrap_or(host_port);
    let is_local = matches!(host, "localhost" | "127.0.0.1" | "0.0.0.0" | "[::1]");
    if is_local && port == panel_port {
        return Err("That is this panel. A quick tunnel has no login, so the panel can't be published this way. Use a panel address on your own domain (protected by an email code) instead.".into());
    }
    Ok(url)
}

/// Start (or restart) the cloudflared process for one saved quick tunnel.
pub async fn start(pool: DbPool, id: String, target: String) -> Result<(), String> {
    stop_process(&id).await;
    set_state(&pool, &id, "starting", None, None);

    let mut child = Command::new(cloudflared_bin())
        .args(["tunnel", "--no-autoupdate", "--url", &target])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| {
            let msg = format!("Could not run cloudflared ({}). Is it installed?", e);
            set_state(&pool, &id, "error", None, Some(&msg));
            msg
        })?;

    static GENERATION: AtomicU64 = AtomicU64::new(0);
    let generation = GENERATION.fetch_add(1, Ordering::Relaxed);
    let stderr = child.stderr.take().expect("stderr piped");
    procs().lock().await.insert(id.clone(), (generation, child));

    tokio::spawn(async move {
        let mut lines = BufReader::new(stderr).lines();
        let mut found = false;
        let mut last_err: Option<String> = None;
        while let Ok(Some(line)) = lines.next_line().await {
            if !found {
                if let Some(url) = line
                    .split(|c: char| c.is_whitespace() || c == '|')
                    .find(|w| w.starts_with("https://") && w.contains(".trycloudflare.com"))
                {
                    found = true;
                    set_state(&pool, &id, "running", Some(url), None);
                    log_event(&pool, "INFO", &format!("Quick tunnel {} -> {}", url, target));
                }
            }
            if line.contains(" ERR ") {
                last_err = Some(line.split(" ERR ").nth(1).unwrap_or(&line).trim().to_string());
            }
        }
        // stderr closed: the process exited (or was stopped).
        let still_ours = {
            let mut map = procs().lock().await;
            if map.get(&id).map(|(g, _)| *g == generation).unwrap_or(false) {
                map.remove(&id);
                true
            } else {
                false
            }
        };
        if still_ours {
            let msg = last_err.unwrap_or_else(|| "cloudflared exited".into());
            set_state(&pool, &id, if found { "stopped" } else { "error" }, None, Some(&msg));
            log_event(&pool, "WARN", &format!("Quick tunnel to {} stopped: {}", target, msg));
        }
    });
    Ok(())
}

async fn stop_process(id: &str) {
    if let Some((_, mut child)) = procs().lock().await.remove(id) {
        let _ = child.kill().await;
    }
}

/// Bring back every saved quick tunnel when the panel starts.
pub async fn resume_all(pool: DbPool) {
    for t in list(&pool) {
        let _ = start(pool.clone(), t.id, t.target).await;
    }
}

// ---------------------------------------------------------------- handlers

pub async fn list_handler(State(pool): State<DbPool>) -> impl IntoResponse {
    Json(json!({ "success": true, "tunnels": list(&pool) }))
}

pub async fn create_handler(
    State(pool): State<DbPool>,
    Json(payload): Json<CreateQuickTunnelRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<serde_json::Value>)> {
    let target = normalise_target(&payload.target)
        .map_err(|e| (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))))?;

    let id = uuid::Uuid::new_v4().to_string();
    {
        let conn = pool.lock().unwrap();
        conn.execute(
            "INSERT INTO quick_tunnels (id, target, url, status, error, created_at) VALUES (?1, ?2, NULL, 'starting', NULL, ?3)",
            params![id, target, chrono::Utc::now().to_rfc3339()],
        )
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))))?;
    }

    start(pool.clone(), id.clone(), target.clone())
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))))?;

    Ok(Json(json!({ "success": true, "id": id, "target": target })))
}

pub async fn restart_handler(
    State(pool): State<DbPool>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, Json<serde_json::Value>)> {
    let t = list(&pool)
        .into_iter()
        .find(|t| t.id == id)
        .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Quick tunnel not found" }))))?;
    start(pool.clone(), t.id, t.target)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))))?;
    Ok(Json(json!({ "success": true })))
}

pub async fn delete_handler(State(pool): State<DbPool>, Path(id): Path<String>) -> impl IntoResponse {
    stop_process(&id).await;
    {
        let conn = pool.lock().unwrap();
        let _ = conn.execute("DELETE FROM quick_tunnels WHERE id = ?1", params![id]);
    }
    log_event(&pool, "INFO", "Quick tunnel stopped and removed");
    Json(json!({ "success": true }))
}
