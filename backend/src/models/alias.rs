use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// Alias database model
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Alias {
    pub id: String,
    pub file_id: String,
    pub project_id: String,
    pub alias_name: String,
    pub created_at: DateTime<Utc>,
}

/// Request to create a new alias
#[derive(Debug, Deserialize)]
pub struct CreateAliasRequest {
    pub alias_name: String,
}
