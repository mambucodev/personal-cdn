use axum::{
    extract::Request,
    http::header,
    middleware::Next,
    response::Response,
};

use crate::error::AppError;

pub async fn require_auth(
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    // Get config from request extensions (we'll add it in main.rs)
    let jwt_secret = std::env::var("JWT_SECRET")
        .expect("JWT_SECRET must be set");

    let auth_header = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .ok_or(AppError::Unauthorized)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(AppError::Unauthorized)?;

    let user_id = crate::services::auth::verify_access_token(token, &jwt_secret)?;

    request.extensions_mut().insert(user_id);

    Ok(next.run(request).await)
}