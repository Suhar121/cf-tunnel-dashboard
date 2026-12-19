use axum::{extract::State, response::IntoResponse, Json};
use serde_json::json;

use crate::db::DbPool;

pub async fn list_logs_handler(State(pool): State<DbPool>) -> impl IntoResponse {
    let conn = pool.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, timestamp, level, message FROM audit_logs ORDER BY id DESC LIMIT 50")
        .unwrap();

    let logs = stmt
        .query_map([], |row| {
            Ok(json!({
                "id": row.get::<_, i64>(0)?,
                "timestamp": row.get::<_, String>(1)?,
                "level": row.get::<_, String>(2)?,
                "message": row.get::<_, String>(3)?,
            }))
        })
        .unwrap()
        .filter_map(|r| r.ok())
        .collect::<Vec<_>>();

    Json(json!({ "success": true, "logs": logs }))
}
