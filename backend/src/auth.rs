//! Panel login. The first visitor creates the account (sign-up is only open
//! while there are no users); after that every /api call needs a session.
//!
//! Passwords: argon2id. Sessions: random token in an HttpOnly cookie, stored
//! in the DB, valid for 30 days.

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use rand::RngCore;
use rusqlite::params;
use serde::Deserialize;
use serde_json::json;

use crate::db::{log_event, DbPool};

const COOKIE: &str = "panel_session";
const SESSION_DAYS: i64 = 30;

#[derive(Debug, Deserialize)]
pub struct Credentials {
    pub username: String,
    pub password: String,
}

pub fn init_tables(pool: &DbPool) {
    let conn = pool.lock().unwrap();
    let _ = conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );",
    );
}

fn user_count(pool: &DbPool) -> i64 {
    let conn = pool.lock().unwrap();
    conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0)).unwrap_or(0)
}

fn cookie_token(headers: &HeaderMap) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|kv| kv.trim().split_once('='))
        .find(|(k, _)| *k == COOKIE)
        .map(|(_, v)| v.to_string())
}

/// The logged-in username for this request, if its session is valid.
pub fn session_user(pool: &DbPool, headers: &HeaderMap) -> Option<String> {
    let token = cookie_token(headers)?;
    let conn = pool.lock().unwrap();
    conn.query_row(
        "SELECT u.username FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ?1 AND s.expires_at > ?2",
        params![token, chrono::Utc::now().to_rfc3339()],
        |r| r.get(0),
    )
    .ok()
}

/// Reached over HTTPS (directly, or through the Cloudflare tunnel)?
fn is_https(headers: &HeaderMap) -> bool {
    let h = |name: &str| headers.get(name).and_then(|v| v.to_str().ok()).unwrap_or("");
    h("x-forwarded-proto").eq_ignore_ascii_case("https") || h("cf-visitor").contains("\"https\"")
}

fn session_cookie(token: &str, max_age: i64, secure: bool) -> HeaderValue {
    let mut c = format!("{}={}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}", COOKIE, token, max_age);
    if secure {
        c.push_str("; Secure");
    }
    HeaderValue::from_str(&c).expect("valid cookie")
}

fn start_session(pool: &DbPool, user_id: i64, headers: &HeaderMap) -> HeaderValue {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let token: String = bytes.iter().map(|b| format!("{:02x}", b)).collect();
    let now = chrono::Utc::now();
    let expires = now + chrono::Duration::days(SESSION_DAYS);
    let conn = pool.lock().unwrap();
    let _ = conn.execute("DELETE FROM sessions WHERE expires_at <= ?1", params![now.to_rfc3339()]);
    let _ = conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at) VALUES (?1, ?2, ?3)",
        params![token, user_id, expires.to_rfc3339()],
    );
    session_cookie(&token, SESSION_DAYS * 86400, is_https(headers))
}

fn err(status: StatusCode, msg: &str) -> Response {
    (status, Json(json!({ "error": msg }))).into_response()
}

fn validate(c: &Credentials) -> Result<(), &'static str> {
    let u = c.username.trim();
    if u.len() < 3 || u.len() > 64 || !u.chars().all(|ch| ch.is_ascii_alphanumeric() || "._-@".contains(ch)) {
        return Err("Username must be 3-64 characters: letters, numbers, . _ - @");
    }
    if c.password.chars().count() < 8 {
        return Err("Password must be at least 8 characters");
    }
    Ok(())
}

// ---------------------------------------------------------------- handlers

pub async fn status_handler(State(pool): State<DbPool>, headers: HeaderMap) -> impl IntoResponse {
    let user = session_user(&pool, &headers);
    Json(json!({
        "has_users": user_count(&pool) > 0,
        "authenticated": user.is_some(),
        "username": user,
    }))
}

/// Only works while no account exists: creates the first (owner) account.
pub async fn signup_handler(State(pool): State<DbPool>, headers: HeaderMap, Json(c): Json<Credentials>) -> Response {
    if user_count(&pool) > 0 {
        return err(StatusCode::FORBIDDEN, "Sign-up is closed: this panel already has an account. Log in instead.");
    }
    if let Err(e) = validate(&c) {
        return err(StatusCode::BAD_REQUEST, e);
    }
    let password = c.password.clone();
    let hash = match tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default().hash_password(password.as_bytes(), &salt).map(|h| h.to_string())
    })
    .await
    {
        Ok(Ok(h)) => h,
        _ => return err(StatusCode::INTERNAL_SERVER_ERROR, "Could not hash the password"),
    };

    let user_id = {
        let conn = pool.lock().unwrap();
        // Re-check under the lock so two first visitors can't both sign up.
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0)).unwrap_or(1);
        if count > 0 {
            return err(StatusCode::FORBIDDEN, "Sign-up is closed: this panel already has an account.");
        }
        if conn
            .execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?1, ?2, ?3)",
                params![c.username.trim(), hash, chrono::Utc::now().to_rfc3339()],
            )
            .is_err()
        {
            return err(StatusCode::INTERNAL_SERVER_ERROR, "Could not create the account");
        }
        conn.last_insert_rowid()
    };

    log_event(&pool, "INFO", &format!("Panel account '{}' created", c.username.trim()));
    let cookie = start_session(&pool, user_id, &headers);
    ([(header::SET_COOKIE, cookie)], Json(json!({ "success": true, "username": c.username.trim() }))).into_response()
}

pub async fn login_handler(State(pool): State<DbPool>, headers: HeaderMap, Json(c): Json<Credentials>) -> Response {
    let row: Option<(i64, String, String)> = {
        let conn = pool.lock().unwrap();
        conn.query_row(
            "SELECT id, password_hash, username FROM users WHERE username = ?1",
            params![c.username.trim()],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok()
    };

    let ok = match row.clone() {
        Some((_, hash, _)) => {
            let password = c.password.clone();
            tokio::task::spawn_blocking(move || {
                PasswordHash::new(&hash)
                    .map(|parsed| Argon2::default().verify_password(password.as_bytes(), &parsed).is_ok())
                    .unwrap_or(false)
            })
            .await
            .unwrap_or(false)
        }
        None => false,
    };

    if !ok {
        // Slow down guessing a little.
        tokio::time::sleep(std::time::Duration::from_millis(600)).await;
        log_event(&pool, "WARN", &format!("Failed panel login for '{}'", c.username.trim()));
        return err(StatusCode::UNAUTHORIZED, "Wrong username or password");
    }

    let (user_id, _, username) = row.expect("checked above");
    let cookie = start_session(&pool, user_id, &headers);
    ([(header::SET_COOKIE, cookie)], Json(json!({ "success": true, "username": username }))).into_response()
}

pub async fn logout_handler(State(pool): State<DbPool>, headers: HeaderMap) -> Response {
    if let Some(token) = cookie_token(&headers) {
        let conn = pool.lock().unwrap();
        let _ = conn.execute("DELETE FROM sessions WHERE token = ?1", params![token]);
    }
    ([(header::SET_COOKIE, session_cookie("", 0, is_https(&headers)))], Json(json!({ "success": true }))).into_response()
}

/// Every /api route except health and /api/auth/* needs a valid session.
/// The static dashboard is public; it shows the login page itself.
pub async fn require_auth(State(pool): State<DbPool>, req: Request, next: Next) -> Response {
    let path = req.uri().path();
    let open = !path.starts_with("/api/") || path == "/api/health" || path.starts_with("/api/auth/");
    if open || session_user(&pool, req.headers()).is_some() {
        next.run(req).await
    } else {
        err(StatusCode::UNAUTHORIZED, "Log in to use the panel")
    }
}
