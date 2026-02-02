use axum::{
    Router,
    body::Body,
    extract::{Path, State},
    http::{header, StatusCode},
    response::Response,
};
use tokio::fs;
use tokio_util::io::ReaderStream;

use crate::{AppState, error::AppError, services::storage};

/// Public CDN routes for serving files
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/:endpoint/:filename", axum::routing::get(serve_file))
}

/// Serve a file by project endpoint and filename (or alias)
async fn serve_file(
    State(state): State<AppState>,
    Path((endpoint, filename)): Path<(String, String)>,
) -> Result<Response, AppError> {
    // Validate inputs
    if !storage::validate_endpoint(&endpoint) {
        return Err(AppError::NotFound(format!("{}/{}", endpoint, filename)));
    }

    // Find the project by endpoint
    let project_id = sqlx::query_scalar::<_, String>(
        "SELECT id FROM projects WHERE endpoint = ?"
    )
    .bind(&endpoint)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or_else(|| AppError::NotFound(format!("{}/{}", endpoint, filename)))?;

    // Try to find file by served_filename first
    let file = sqlx::query_as::<_, crate::models::File>(
        "SELECT * FROM files WHERE project_id = ? AND served_filename = ?"
    )
    .bind(&project_id)
    .bind(&filename)
    .fetch_optional(state.db.pool())
    .await?;

    // If not found by filename, try alias
    let file = match file {
        Some(f) => f,
        None => {
            let alias = sqlx::query_as::<_, crate::models::Alias>(
                "SELECT * FROM aliases WHERE project_id = ? AND alias_name = ?"
            )
            .bind(&project_id)
            .bind(&filename)
            .fetch_optional(state.db.pool())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("{}/{}", endpoint, filename)))?;

            sqlx::query_as::<_, crate::models::File>(
                "SELECT * FROM files WHERE id = ?"
            )
            .bind(&alias.file_id)
            .fetch_one(state.db.pool())
            .await?
        }
    };

    // Stream file from storage (avoids loading entire file into memory)
    let file_path = storage::get_file_path(&state.config.storage_path, &file.storage_filename);
    let metadata = fs::metadata(&file_path).await
        .map_err(|e| AppError::Storage(format!("Failed to stat file: {}", e)))?;
    let file_handle = fs::File::open(&file_path).await
        .map_err(|e| AppError::Storage(format!("Failed to open file: {}", e)))?;
    let stream = ReaderStream::new(file_handle);

    // Determine content type
    let content_type = file.mime_type
        .as_deref()
        .unwrap_or("application/octet-stream");

    let response = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CONTENT_LENGTH, metadata.len())
        .header(header::CACHE_CONTROL, "public, max-age=86400")
        .body(Body::from_stream(stream))
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Failed to build response: {}", e)))?;

    Ok(response)
}
