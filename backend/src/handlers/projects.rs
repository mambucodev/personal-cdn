use axum::{
    Router,
    extract::{Path, State, Multipart},
    Extension,
    Json,
};
use chrono::Utc;

use crate::{
    AppState,
    error::{AppError, AppResult},
    middleware::auth::OptionalApiKeyScope,
    models::{
        Alias, CreateProjectRequest, File, FileWithAliases, Project, ProjectWithStats,
        RenameFileRequest, RenameFileResponse, UpdateProjectRequest, UploadedFile,
    },
    services::storage,
};

/// Project routes (protected)
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", axum::routing::get(list_projects).post(create_project))
        .route(
            "/:project_id",
            axum::routing::get(get_project)
                .put(update_project)
                .delete(delete_project),
        )
        // File routes nested under projects
        .route("/:project_id/files", axum::routing::get(list_files).post(upload_files))
        .route(
            "/:project_id/files/:file_id",
            axum::routing::get(get_file)
                .put(rename_file)
                .delete(delete_file),
        )
}

// ─── Project Handlers ────────────────────────────────────────────

/// List all projects for current user
async fn list_projects(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> AppResult<Json<Vec<ProjectWithStats>>> {
    let projects = sqlx::query_as::<_, Project>(
        "SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC"
    )
    .bind(&user_id)
    .fetch_all(state.db.pool())
    .await?;

    let mut result = Vec::with_capacity(projects.len());
    for project in projects {
        let stats = sqlx::query_as::<_, (i64, i64)>(
            "SELECT COUNT(*), COALESCE(SUM(size_bytes), 0) FROM files WHERE project_id = ?"
        )
        .bind(&project.id)
        .fetch_one(state.db.pool())
        .await
        .unwrap_or((0, 0));

        result.push(ProjectWithStats {
            project,
            file_count: stats.0,
            total_size: stats.1,
        });
    }

    Ok(Json(result))
}

/// Create a new project
async fn create_project(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(body): Json<CreateProjectRequest>,
) -> AppResult<Json<Project>> {
    // Validate endpoint format
    if !storage::validate_endpoint(&body.endpoint) {
        return Err(AppError::InvalidEndpoint);
    }

    if body.name.trim().is_empty() {
        return Err(AppError::Validation("Project name is required".into()));
    }

    // Check endpoint uniqueness
    let existing = sqlx::query_scalar::<_, String>(
        "SELECT id FROM projects WHERE endpoint = ?"
    )
    .bind(&body.endpoint)
    .fetch_optional(state.db.pool())
    .await?;

    if existing.is_some() {
        return Err(AppError::Conflict("Endpoint".into()));
    }

    let project_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO projects (id, user_id, name, endpoint, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&project_id)
    .bind(&user_id)
    .bind(&body.name)
    .bind(&body.endpoint)
    .bind(&body.description)
    .bind(now)
    .bind(now)
    .execute(state.db.pool())
    .await?;

    Ok(Json(Project {
        id: project_id,
        user_id,
        name: body.name,
        endpoint: body.endpoint,
        description: body.description,
        created_at: now,
        updated_at: now,
    }))
}

/// Get a single project with stats
async fn get_project(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(project_id): Path<String>,
) -> AppResult<Json<ProjectWithStats>> {
    let project = fetch_user_project(&state, &user_id, &project_id).await?;

    let stats = sqlx::query_as::<_, (i64, i64)>(
        "SELECT COUNT(*), COALESCE(SUM(size_bytes), 0) FROM files WHERE project_id = ?"
    )
    .bind(&project.id)
    .fetch_one(state.db.pool())
    .await
    .unwrap_or((0, 0));

    Ok(Json(ProjectWithStats {
        project,
        file_count: stats.0,
        total_size: stats.1,
    }))
}

/// Update a project
async fn update_project(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(project_id): Path<String>,
    Json(body): Json<UpdateProjectRequest>,
) -> AppResult<Json<Project>> {
    let mut project = fetch_user_project(&state, &user_id, &project_id).await?;

    // Validate new endpoint if provided
    if let Some(ref endpoint) = body.endpoint {
        if !storage::validate_endpoint(endpoint) {
            return Err(AppError::InvalidEndpoint);
        }
        // Check uniqueness (excluding current project)
        let existing = sqlx::query_scalar::<_, String>(
            "SELECT id FROM projects WHERE endpoint = ? AND id != ?"
        )
        .bind(endpoint)
        .bind(&project_id)
        .fetch_optional(state.db.pool())
        .await?;

        if existing.is_some() {
            return Err(AppError::Conflict("Endpoint".into()));
        }
    }

    if let Some(ref name) = body.name {
        if name.trim().is_empty() {
            return Err(AppError::Validation("Project name cannot be empty".into()));
        }
    }

    // Apply updates
    if let Some(name) = body.name { project.name = name; }
    if let Some(endpoint) = body.endpoint { project.endpoint = endpoint; }
    if let Some(description) = body.description { project.description = Some(description); }
    project.updated_at = Utc::now();

    sqlx::query(
        "UPDATE projects SET name = ?, endpoint = ?, description = ?, updated_at = ? WHERE id = ?"
    )
    .bind(&project.name)
    .bind(&project.endpoint)
    .bind(&project.description)
    .bind(project.updated_at)
    .bind(&project.id)
    .execute(state.db.pool())
    .await?;

    Ok(Json(project))
}

/// Delete a project and all its files
async fn delete_project(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(project_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let project = fetch_user_project(&state, &user_id, &project_id).await?;

    // Delete all files from storage
    let files = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE project_id = ?"
    )
    .bind(&project.id)
    .fetch_all(state.db.pool())
    .await?;

    for file in &files {
        let _ = storage::delete_file(&state.config.storage_path, &file.storage_filename);
    }

    // Delete project (cascade deletes files and aliases in DB)
    sqlx::query("DELETE FROM projects WHERE id = ?")
        .bind(&project.id)
        .execute(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({})))
}

// ─── File Handlers ───────────────────────────────────────────────

/// List files in a project
async fn list_files(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    OptionalApiKeyScope(scope): OptionalApiKeyScope,
    Path(project_id): Path<String>,
) -> AppResult<Json<Vec<FileWithAliases>>> {
    let project = fetch_project_for_files(&state, &user_id, &project_id, scope.as_ref()).await?;

    let files = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE project_id = ? ORDER BY created_at DESC"
    )
    .bind(&project.id)
    .fetch_all(state.db.pool())
    .await?;

    let mut result = Vec::with_capacity(files.len());
    for file in files {
        let aliases = sqlx::query_as::<_, Alias>(
            "SELECT * FROM aliases WHERE file_id = ?"
        )
        .bind(&file.id)
        .fetch_all(state.db.pool())
        .await?;

        let url = format!("/cdn/{}/{}", project.endpoint, file.served_filename);
        result.push(FileWithAliases {
            aliases: aliases.into_iter().map(|a| a.alias_name).collect(),
            file,
            url,
        });
    }

    Ok(Json(result))
}

/// Upload files to a project
async fn upload_files(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    OptionalApiKeyScope(scope): OptionalApiKeyScope,
    Path(project_id): Path<String>,
    mut multipart: Multipart,
) -> AppResult<Json<Vec<UploadedFile>>> {
    let project = fetch_project_for_files(&state, &user_id, &project_id, scope.as_ref()).await?;
    let mut uploaded = Vec::new();

    while let Some(field) = multipart.next_field().await
        .map_err(|e| AppError::Validation(format!("Multipart error: {}", e)))?
    {
        let original_filename = field.file_name()
            .map(|s| s.to_string())
            .unwrap_or_else(|| "unnamed".to_string());

        let content_type = field.content_type()
            .map(|s| s.to_string());

        let data = field.bytes().await
            .map_err(|e| AppError::Validation(format!("Failed to read file: {}", e)))?;

        // Check file size
        if data.len() > state.config.max_upload_size {
            return Err(AppError::FileTooLarge);
        }

        // Determine extension and MIME type
        let extension = std::path::Path::new(&original_filename)
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_string());

        let mime_type = content_type.or_else(|| {
            mime_guess::from_path(&original_filename)
                .first()
                .map(|m| m.to_string())
        });

        // Generate storage filename
        let storage_filename = storage::generate_storage_filename(extension.as_deref());

        // Determine served filename (handle collisions)
        let mut served_filename = original_filename.clone();
        if !storage::validate_filename(&served_filename) {
            served_filename = sanitize_filename(&original_filename);
        }

        // Check for filename collision in this project, append suffix if needed
        served_filename = ensure_unique_filename(&state, &project.id, &served_filename).await?;

        // Write file to storage
        let file_path = storage::get_file_path(&state.config.storage_path, &storage_filename);
        tokio::fs::write(&file_path, &data).await
            .map_err(|e| AppError::Storage(format!("Failed to write file: {}", e)))?;

        // Insert into database
        let file_id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now();
        let size_bytes = data.len() as i64;

        sqlx::query(
            "INSERT INTO files (id, project_id, storage_filename, original_filename, served_filename, mime_type, size_bytes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&file_id)
        .bind(&project.id)
        .bind(&storage_filename)
        .bind(&original_filename)
        .bind(&served_filename)
        .bind(&mime_type)
        .bind(size_bytes)
        .bind(now)
        .bind(now)
        .execute(state.db.pool())
        .await?;

        uploaded.push(UploadedFile {
            id: file_id,
            served_filename: served_filename.clone(),
            original_filename,
            mime_type,
            size_bytes,
            url: format!("/cdn/{}/{}", project.endpoint, served_filename),
        });
    }

    if uploaded.is_empty() {
        return Err(AppError::Validation("No files provided".into()));
    }

    Ok(Json(uploaded))
}

/// Get file details with aliases
async fn get_file(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    OptionalApiKeyScope(scope): OptionalApiKeyScope,
    Path((project_id, file_id)): Path<(String, String)>,
) -> AppResult<Json<FileWithAliases>> {
    let project = fetch_project_for_files(&state, &user_id, &project_id, scope.as_ref()).await?;

    let file = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE id = ? AND project_id = ?"
    )
    .bind(&file_id)
    .bind(&project.id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("File".into()))?;

    let aliases = sqlx::query_as::<_, Alias>(
        "SELECT * FROM aliases WHERE file_id = ?"
    )
    .bind(&file.id)
    .fetch_all(state.db.pool())
    .await?;

    let url = format!("/cdn/{}/{}", project.endpoint, file.served_filename);

    Ok(Json(FileWithAliases {
        aliases: aliases.into_iter().map(|a| a.alias_name).collect(),
        file,
        url,
    }))
}

/// Rename a file, optionally creating an alias for the old name
async fn rename_file(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    OptionalApiKeyScope(scope): OptionalApiKeyScope,
    Path((project_id, file_id)): Path<(String, String)>,
    Json(body): Json<RenameFileRequest>,
) -> AppResult<Json<RenameFileResponse>> {
    let project = fetch_project_for_files(&state, &user_id, &project_id, scope.as_ref()).await?;

    if !storage::validate_filename(&body.new_filename) {
        return Err(AppError::InvalidFilename);
    }

    let file = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE id = ? AND project_id = ?"
    )
    .bind(&file_id)
    .bind(&project.id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("File".into()))?;

    let old_filename = file.served_filename.clone();

    // Check new filename doesn't collide with existing files or aliases
    let collision = sqlx::query_scalar::<_, String>(
        "SELECT id FROM files WHERE project_id = ? AND served_filename = ? AND id != ?
         UNION ALL
         SELECT id FROM aliases WHERE project_id = ? AND alias_name = ?"
    )
    .bind(&project.id)
    .bind(&body.new_filename)
    .bind(&file_id)
    .bind(&project.id)
    .bind(&body.new_filename)
    .fetch_optional(state.db.pool())
    .await?;

    if collision.is_some() {
        return Err(AppError::Conflict("Filename".into()));
    }

    let now = Utc::now();
    let mut alias_created = false;

    // Create alias for old filename if requested
    if body.create_alias {
        let alias_id = uuid::Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO aliases (id, file_id, project_id, alias_name, created_at) VALUES (?, ?, ?, ?, ?)"
        )
        .bind(&alias_id)
        .bind(&file_id)
        .bind(&project.id)
        .bind(&old_filename)
        .bind(now)
        .execute(state.db.pool())
        .await?;
        alias_created = true;
    }

    // Update served filename
    sqlx::query("UPDATE files SET served_filename = ?, updated_at = ? WHERE id = ?")
        .bind(&body.new_filename)
        .bind(now)
        .bind(&file_id)
        .execute(state.db.pool())
        .await?;

    let updated_file = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE id = ?"
    )
    .bind(&file_id)
    .fetch_one(state.db.pool())
    .await?;

    Ok(Json(RenameFileResponse {
        file: updated_file,
        old_filename,
        alias_created,
    }))
}

/// Delete a file from storage and database
async fn delete_file(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    OptionalApiKeyScope(scope): OptionalApiKeyScope,
    Path((project_id, file_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    let project = fetch_project_for_files(&state, &user_id, &project_id, scope.as_ref()).await?;

    let file = sqlx::query_as::<_, File>(
        "SELECT * FROM files WHERE id = ? AND project_id = ?"
    )
    .bind(&file_id)
    .bind(&project.id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("File".into()))?;

    // Delete from storage
    storage::delete_file(&state.config.storage_path, &file.storage_filename)
        .map_err(|e| AppError::Storage(format!("Failed to delete file: {}", e)))?;

    // Delete from DB (cascade deletes aliases)
    sqlx::query("DELETE FROM files WHERE id = ?")
        .bind(&file.id)
        .execute(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({})))
}

// ─── Helpers ─────────────────────────────────────────────────────

/// Fetch a project that belongs to the given user, or return 404
async fn fetch_user_project(state: &AppState, user_id: &str, project_id: &str) -> AppResult<Project> {
    sqlx::query_as::<_, Project>(
        "SELECT * FROM projects WHERE id = ? AND user_id = ?"
    )
    .bind(project_id)
    .bind(user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Project".into()))
}

/// Fetch a project for file operations, enforcing API key scope when present
async fn fetch_project_for_files(
    state: &AppState,
    user_id: &str,
    project_id: &str,
    scope: Option<&crate::middleware::auth::ApiKeyScope>,
) -> AppResult<Project> {
    // If authenticated via API key, ensure the requested project matches the key's scope
    if let Some(s) = scope {
        if s.project_id != project_id {
            return Err(AppError::Unauthorized);
        }
    }
    fetch_user_project(state, user_id, project_id).await
}

/// Sanitize a filename to be safe for serving
fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();

    if sanitized.is_empty() || sanitized.starts_with('.') {
        format!("file_{}", sanitized)
    } else {
        sanitized
    }
}

/// Ensure a filename is unique within a project by appending a suffix if needed
async fn ensure_unique_filename(state: &AppState, project_id: &str, filename: &str) -> AppResult<String> {
    let exists = sqlx::query_scalar::<_, String>(
        "SELECT id FROM files WHERE project_id = ? AND served_filename = ?
         UNION ALL
         SELECT id FROM aliases WHERE project_id = ? AND alias_name = ?"
    )
    .bind(project_id)
    .bind(filename)
    .bind(project_id)
    .bind(filename)
    .fetch_optional(state.db.pool())
    .await?;

    if exists.is_none() {
        return Ok(filename.to_string());
    }

    // Split into name and extension
    let path = std::path::Path::new(filename);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or(filename);
    let ext = path.extension().and_then(|s| s.to_str());

    for i in 1..1000 {
        let candidate = match ext {
            Some(e) => format!("{}-{}.{}", stem, i, e),
            None => format!("{}-{}", stem, i),
        };

        let exists = sqlx::query_scalar::<_, String>(
            "SELECT id FROM files WHERE project_id = ? AND served_filename = ?
             UNION ALL
             SELECT id FROM aliases WHERE project_id = ? AND alias_name = ?"
        )
        .bind(project_id)
        .bind(&candidate)
        .bind(project_id)
        .bind(&candidate)
        .fetch_optional(state.db.pool())
        .await?;

        if exists.is_none() {
            return Ok(candidate);
        }
    }

    // Fallback: use UUID
    let ext_part = ext.map(|e| format!(".{}", e)).unwrap_or_default();
    Ok(format!("{}{}", uuid::Uuid::new_v4(), ext_part))
}
