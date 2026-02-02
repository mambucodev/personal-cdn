use axum::{
    Router,
    extract::State,
    Json,
};
use chrono::{Duration, Utc};

use crate::{
    AppState,
    error::{AppError, AppResult},
    models::{AuthResponse, CreateUserRequest, LoginRequest, RefreshTokenRequest, UserPublic},
    services::auth,
};

/// Auth routes (public)
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/register", axum::routing::post(register))
        .route("/login", axum::routing::post(login))
        .route("/refresh", axum::routing::post(refresh))
        .route("/logout", axum::routing::post(logout))
}

/// Register a new user
async fn register(
    State(state): State<AppState>,
    Json(body): Json<CreateUserRequest>,
) -> AppResult<Json<AuthResponse>> {
    // Validate input
    if body.username.trim().is_empty() || body.email.trim().is_empty() || body.password.is_empty() {
        return Err(AppError::Validation("All fields are required".into()));
    }
    if body.password.len() < 8 {
        return Err(AppError::Validation("Password must be at least 8 characters".into()));
    }

    // Check username not taken
    let existing = sqlx::query_scalar::<_, String>(
        "SELECT id FROM users WHERE username = ? OR email = ?"
    )
    .bind(&body.username)
    .bind(&body.email)
    .fetch_optional(state.db.pool())
    .await?;

    if existing.is_some() {
        return Err(AppError::Conflict("Username or email".into()));
    }

    // Hash password
    let password_hash = auth::hash_password(&body.password)?;

    // Create user
    let user_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO users (id, username, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(&user_id)
    .bind(&body.username)
    .bind(&body.email)
    .bind(&password_hash)
    .bind(now)
    .bind(now)
    .execute(state.db.pool())
    .await?;

    // Generate tokens
    let expiry_seconds = state.config.access_token_expiry_seconds()
        .map_err(|e| AppError::Internal(e))?;
    let access_token = auth::generate_access_token(&user_id, &state.config.jwt_secret, expiry_seconds)?;
    let refresh_token = auth::generate_refresh_token();

    // Store refresh token
    store_refresh_token(&state, &user_id, &refresh_token).await?;

    Ok(Json(AuthResponse {
        user: UserPublic {
            id: user_id,
            username: body.username,
            email: body.email,
            created_at: now,
        },
        access_token,
        refresh_token,
        expires_in: expiry_seconds,
    }))
}

/// Login with username and password
async fn login(
    State(state): State<AppState>,
    Json(body): Json<LoginRequest>,
) -> AppResult<Json<AuthResponse>> {
    // Find user by username
    let user = sqlx::query_as::<_, crate::models::User>(
        "SELECT * FROM users WHERE username = ?"
    )
    .bind(&body.username)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::InvalidCredentials)?;

    // Verify password
    let valid = auth::verify_password(&body.password, &user.password_hash)?;
    if !valid {
        return Err(AppError::InvalidCredentials);
    }

    // Generate tokens
    let expiry_seconds = state.config.access_token_expiry_seconds()
        .map_err(|e| AppError::Internal(e))?;
    let access_token = auth::generate_access_token(&user.id, &state.config.jwt_secret, expiry_seconds)?;
    let refresh_token = auth::generate_refresh_token();

    // Store refresh token
    store_refresh_token(&state, &user.id, &refresh_token).await?;

    Ok(Json(AuthResponse {
        user: UserPublic::from(user),
        access_token,
        refresh_token,
        expires_in: expiry_seconds,
    }))
}

/// Refresh access token
async fn refresh(
    State(state): State<AppState>,
    Json(body): Json<RefreshTokenRequest>,
) -> AppResult<Json<AuthResponse>> {
    let token_hash = auth::hash_refresh_token(&body.refresh_token);

    // Find valid refresh token
    let row = sqlx::query_as::<_, crate::models::RefreshToken>(
        "SELECT * FROM refresh_tokens WHERE token_hash = ? AND expires_at > ?"
    )
    .bind(&token_hash)
    .bind(Utc::now())
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::InvalidToken)?;

    // Delete old refresh token (rotation)
    sqlx::query("DELETE FROM refresh_tokens WHERE id = ?")
        .bind(&row.id)
        .execute(state.db.pool())
        .await?;

    // Fetch user
    let user = sqlx::query_as::<_, crate::models::User>(
        "SELECT * FROM users WHERE id = ?"
    )
    .bind(&row.user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("User".into()))?;

    // Generate new tokens
    let expiry_seconds = state.config.access_token_expiry_seconds()
        .map_err(|e| AppError::Internal(e))?;
    let access_token = auth::generate_access_token(&user.id, &state.config.jwt_secret, expiry_seconds)?;
    let new_refresh_token = auth::generate_refresh_token();

    // Store new refresh token
    store_refresh_token(&state, &user.id, &new_refresh_token).await?;

    Ok(Json(AuthResponse {
        user: UserPublic::from(user),
        access_token,
        refresh_token: new_refresh_token,
        expires_in: expiry_seconds,
    }))
}

/// Logout (invalidate refresh token)
async fn logout(
    State(state): State<AppState>,
    Json(body): Json<RefreshTokenRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let token_hash = auth::hash_refresh_token(&body.refresh_token);

    sqlx::query("DELETE FROM refresh_tokens WHERE token_hash = ?")
        .bind(&token_hash)
        .execute(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({})))
}

/// Helper: store a refresh token in the database
async fn store_refresh_token(state: &AppState, user_id: &str, token: &str) -> AppResult<()> {
    let token_id = uuid::Uuid::new_v4().to_string();
    let token_hash = auth::hash_refresh_token(token);
    let refresh_expiry_seconds = state.config.refresh_token_expiry_seconds()
        .map_err(|e| AppError::Internal(e))?;
    let expires_at = Utc::now() + Duration::seconds(refresh_expiry_seconds);

    sqlx::query(
        "INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
    )
    .bind(&token_id)
    .bind(user_id)
    .bind(&token_hash)
    .bind(expires_at)
    .execute(state.db.pool())
    .await?;

    Ok(())
}
