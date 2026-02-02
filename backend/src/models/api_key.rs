use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// API key database model (never expose key_hash)
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct ApiKey {
    pub id: String,
    pub project_id: String,
    pub user_id: String,
    pub name: String,
    #[serde(skip)]
    #[allow(dead_code)]
    pub key_hash: String,
    pub key_prefix: String,
    pub created_at: DateTime<Utc>,
}

/// Returned only on creation — includes the full plaintext key
#[derive(Debug, Serialize)]
pub struct ApiKeyWithSecret {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub key_prefix: String,
    pub key: String,
    pub created_at: DateTime<Utc>,
}

/// Request to create an API key
#[derive(Debug, Deserialize)]
pub struct CreateApiKeyRequest {
    pub name: String,
}

/// Request to rename an API key
#[derive(Debug, Deserialize)]
pub struct UpdateApiKeyRequest {
    pub name: String,
}
