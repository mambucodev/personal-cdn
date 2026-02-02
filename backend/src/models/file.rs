use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// File database model
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct File {
    pub id: String,
    pub project_id: String,
    pub storage_filename: String,
    pub original_filename: String,
    pub served_filename: String,
    pub mime_type: Option<String>,
    pub size_bytes: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// File with aliases for detailed view
#[derive(Debug, Clone, Serialize)]
pub struct FileWithAliases {
    #[serde(flatten)]
    pub file: File,
    pub aliases: Vec<String>,
    /// Full URL to access the file
    pub url: String,
}

/// Request to rename a file
#[derive(Debug, Deserialize)]
pub struct RenameFileRequest {
    pub new_filename: String,
    /// Whether to create an alias for the old filename
    #[serde(default)]
    pub create_alias: bool,
}

/// Response after renaming with alias suggestion
#[derive(Debug, Serialize)]
pub struct RenameFileResponse {
    pub file: File,
    /// Old filename that could be aliased
    pub old_filename: String,
    /// Whether an alias was created
    pub alias_created: bool,
}

/// File upload metadata (returned after upload)
#[derive(Debug, Serialize)]
pub struct UploadedFile {
    pub id: String,
    pub served_filename: String,
    pub original_filename: String,
    pub mime_type: Option<String>,
    pub size_bytes: i64,
    pub url: String,
}
