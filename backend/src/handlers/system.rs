use axum::{
    Router,
    extract::State,
    Json,
};
use serde::Serialize;

use crate::{AppState, error::AppResult};

/// System routes (protected)
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/storage", axum::routing::get(get_storage_stats))
}

#[derive(Serialize)]
pub struct StorageStats {
    /// Total storage capacity in bytes
    pub total_bytes: u64,
    /// Used storage in bytes
    pub used_bytes: u64,
    /// Available storage in bytes
    pub available_bytes: u64,
    /// Usage percentage (0-100)
    pub usage_percent: f64,
}

/// Get storage statistics
async fn get_storage_stats(
    State(state): State<AppState>,
) -> AppResult<Json<StorageStats>> {
    let stats = crate::services::storage::get_storage_stats(&state.config.storage_path)?;
    Ok(Json(stats))
}
