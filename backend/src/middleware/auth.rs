use axum::{
    async_trait,
    extract::{FromRequestParts, Request, State},
    http::{header, request::Parts},
    middleware::Next,
    response::Response,
};
use sha2::{Digest, Sha256};

use crate::error::AppError;
use crate::AppState;

/// Wrapper type to pass API-key-scoped project ID through request extensions
#[derive(Clone, Debug)]
pub struct ApiKeyScope {
    pub project_id: String,
}

/// Extractor for optional API key scope — returns None for JWT-authenticated requests
pub struct OptionalApiKeyScope(pub Option<ApiKeyScope>);

#[async_trait]
impl<S: Send + Sync> FromRequestParts<S> for OptionalApiKeyScope {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        Ok(OptionalApiKeyScope(parts.extensions.get::<ApiKeyScope>().cloned()))
    }
}

pub async fn require_auth(
    State(state): State<AppState>,
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    // Try X-API-Key header first
    if let Some(api_key) = request
        .headers()
        .get("X-API-Key")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
    {
        let key_hash = hash_api_key(&api_key);

        let row = sqlx::query_as::<_, (String, String)>(
            "SELECT user_id, project_id FROM api_keys WHERE key_hash = ?"
        )
        .bind(&key_hash)
        .fetch_optional(state.db.pool())
        .await
        .map_err(|_| AppError::Unauthorized)?
        .ok_or(AppError::Unauthorized)?;

        let (user_id, project_id) = row;
        request.extensions_mut().insert(user_id);
        request.extensions_mut().insert(ApiKeyScope { project_id });

        return Ok(next.run(request).await);
    }

    // Fall back to JWT Bearer token
    let auth_header = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .ok_or(AppError::Unauthorized)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(AppError::Unauthorized)?;

    let user_id = crate::services::auth::verify_access_token(token, &state.config.jwt_secret)?;

    request.extensions_mut().insert(user_id);

    Ok(next.run(request).await)
}

fn hash_api_key(key: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(key.as_bytes());
    hex::encode(hasher.finalize())
}
