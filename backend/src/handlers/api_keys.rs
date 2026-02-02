use axum::{
    extract::{Path, State},
    routing, Extension, Json, Router,
};
use chrono::Utc;
use rand::Rng;
use sha2::{Digest, Sha256};

use crate::{
    error::{AppError, AppResult},
    models::{ApiKey, ApiKeyWithSecret, CreateApiKeyRequest, Project, UpdateApiKeyRequest},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", routing::get(list_keys).post(create_key))
        .route("/:key_id", routing::put(rename_key).delete(delete_key))
}

/// Generate a random API key string: "cdn_" + 40 hex chars
fn generate_api_key() -> String {
    let mut rng = rand::thread_rng();
    let bytes: [u8; 20] = rng.gen();
    format!("cdn_{}", hex::encode(bytes))
}

/// SHA-256 hash of the key
fn hash_key(key: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(key.as_bytes());
    hex::encode(hasher.finalize())
}

/// List API keys for a project
async fn list_keys(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(project_id): Path<String>,
) -> AppResult<Json<Vec<ApiKey>>> {
    verify_project_ownership(&state, &user_id, &project_id).await?;

    let keys = sqlx::query_as::<_, ApiKey>(
        "SELECT * FROM api_keys WHERE project_id = ? ORDER BY created_at DESC",
    )
    .bind(&project_id)
    .fetch_all(state.db.pool())
    .await?;

    Ok(Json(keys))
}

/// Create a new API key
async fn create_key(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(project_id): Path<String>,
    Json(body): Json<CreateApiKeyRequest>,
) -> AppResult<Json<ApiKeyWithSecret>> {
    verify_project_ownership(&state, &user_id, &project_id).await?;

    let name = body.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation("Key name is required".into()));
    }

    let key = generate_api_key();
    let key_hash = hash_key(&key);
    let key_prefix = &key[..12]; // "cdn_" + first 8 hex chars
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO api_keys (id, project_id, user_id, name, key_hash, key_prefix, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&project_id)
    .bind(&user_id)
    .bind(&name)
    .bind(&key_hash)
    .bind(key_prefix)
    .bind(now)
    .execute(state.db.pool())
    .await?;

    Ok(Json(ApiKeyWithSecret {
        id,
        project_id,
        name,
        key_prefix: key_prefix.to_string(),
        key,
        created_at: now,
    }))
}

/// Rename an API key
async fn rename_key(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path((project_id, key_id)): Path<(String, String)>,
    Json(body): Json<UpdateApiKeyRequest>,
) -> AppResult<Json<ApiKey>> {
    verify_project_ownership(&state, &user_id, &project_id).await?;

    let name = body.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation("Key name is required".into()));
    }

    let key = sqlx::query_as::<_, ApiKey>(
        "SELECT * FROM api_keys WHERE id = ? AND project_id = ?",
    )
    .bind(&key_id)
    .bind(&project_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("API key".into()))?;

    sqlx::query("UPDATE api_keys SET name = ? WHERE id = ?")
        .bind(&name)
        .bind(&key.id)
        .execute(state.db.pool())
        .await?;

    let updated = sqlx::query_as::<_, ApiKey>("SELECT * FROM api_keys WHERE id = ?")
        .bind(&key.id)
        .fetch_one(state.db.pool())
        .await?;

    Ok(Json(updated))
}

/// Delete an API key
async fn delete_key(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path((project_id, key_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    verify_project_ownership(&state, &user_id, &project_id).await?;

    let key = sqlx::query_as::<_, ApiKey>(
        "SELECT * FROM api_keys WHERE id = ? AND project_id = ?",
    )
    .bind(&key_id)
    .bind(&project_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("API key".into()))?;

    sqlx::query("DELETE FROM api_keys WHERE id = ?")
        .bind(&key.id)
        .execute(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({})))
}

/// Verify the user owns this project
async fn verify_project_ownership(
    state: &AppState,
    user_id: &str,
    project_id: &str,
) -> AppResult<Project> {
    sqlx::query_as::<_, Project>(
        "SELECT * FROM projects WHERE id = ? AND user_id = ?",
    )
    .bind(project_id)
    .bind(user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Project".into()))
}
