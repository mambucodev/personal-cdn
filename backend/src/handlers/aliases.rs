use axum::{
    Router,
    extract::{Path, State},
    Extension,
    Json,
};
use chrono::Utc;

use crate::{
    AppState,
    error::{AppError, AppResult},
    models::{Alias, CreateAliasRequest},
    services::storage,
};

/// Alias routes (for deleting by alias ID)
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/{alias_id}", axum::routing::delete(delete_alias))
}

/// List all aliases for a file
pub async fn list_file_aliases(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(file_id): Path<String>,
) -> AppResult<Json<Vec<Alias>>> {
    // Verify file belongs to user via project ownership
    verify_file_ownership(&state, &user_id, &file_id).await?;

    let aliases = sqlx::query_as::<_, Alias>(
        "SELECT * FROM aliases WHERE file_id = ? ORDER BY created_at DESC"
    )
    .bind(&file_id)
    .fetch_all(state.db.pool())
    .await?;

    Ok(Json(aliases))
}

/// Create a new alias for a file
pub async fn create_alias(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(file_id): Path<String>,
    Json(body): Json<CreateAliasRequest>,
) -> AppResult<Json<Alias>> {
    // Verify file belongs to user
    let file = verify_file_ownership(&state, &user_id, &file_id).await?;

    // Validate alias name
    if !storage::validate_filename(&body.alias_name) {
        return Err(AppError::InvalidFilename);
    }

    // Check for collisions with existing files or aliases in the same project
    let collision = sqlx::query_scalar::<_, String>(
        "SELECT id FROM files WHERE project_id = ? AND served_filename = ?
         UNION ALL
         SELECT id FROM aliases WHERE project_id = ? AND alias_name = ?"
    )
    .bind(&file.project_id)
    .bind(&body.alias_name)
    .bind(&file.project_id)
    .bind(&body.alias_name)
    .fetch_optional(state.db.pool())
    .await?;

    if collision.is_some() {
        return Err(AppError::Conflict("Alias name".into()));
    }

    let alias_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO aliases (id, file_id, project_id, alias_name, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(&alias_id)
    .bind(&file_id)
    .bind(&file.project_id)
    .bind(&body.alias_name)
    .bind(now)
    .execute(state.db.pool())
    .await?;

    Ok(Json(Alias {
        id: alias_id,
        file_id,
        project_id: file.project_id,
        alias_name: body.alias_name,
        created_at: now,
    }))
}

/// Delete an alias
async fn delete_alias(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(alias_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    // Verify alias belongs to user via file → project → user chain
    let alias = sqlx::query_as::<_, Alias>(
        "SELECT * FROM aliases WHERE id = ?"
    )
    .bind(&alias_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Alias".into()))?;

    // Verify ownership
    let _project = sqlx::query_scalar::<_, String>(
        "SELECT p.id FROM projects p
         JOIN files f ON f.project_id = p.id
         WHERE f.id = ? AND p.user_id = ?"
    )
    .bind(&alias.file_id)
    .bind(&user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Alias".into()))?;

    sqlx::query("DELETE FROM aliases WHERE id = ?")
        .bind(&alias_id)
        .execute(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({})))
}

/// Verify a file belongs to the current user and return the file
async fn verify_file_ownership(
    state: &AppState,
    user_id: &str,
    file_id: &str,
) -> AppResult<crate::models::File> {
    let file = sqlx::query_as::<_, crate::models::File>(
        "SELECT f.* FROM files f
         JOIN projects p ON p.id = f.project_id
         WHERE f.id = ? AND p.user_id = ?"
    )
    .bind(file_id)
    .bind(user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("File".into()))?;

    Ok(file)
}
