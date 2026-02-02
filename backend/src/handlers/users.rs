use axum::{Router, Extension, Json, extract::State};

use crate::{
    AppState,
    error::{AppError, AppResult},
    models::UserPublic,
};

/// User routes (protected)
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/me", axum::routing::get(get_current_user))
}

/// Get current authenticated user
async fn get_current_user(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> AppResult<Json<UserPublic>> {
    let user = sqlx::query_as::<_, crate::models::User>(
        "SELECT * FROM users WHERE id = ?"
    )
    .bind(&user_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("User".into()))?;

    Ok(Json(UserPublic::from(user)))
}
