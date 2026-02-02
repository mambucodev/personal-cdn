pub mod health;
pub mod serve;
pub mod auth;
pub mod users;
pub mod projects;
pub mod files;
pub mod aliases;
pub mod api_keys;
pub mod system;

use axum::{middleware, Router};

use crate::AppState;
use crate::middleware::auth::require_auth;

pub fn api_routes(state: AppState) -> Router<AppState> {
    let protected = Router::new()
        .nest("/user", users::routes())
        .nest("/projects", projects::routes())
        .nest("/projects/:project_id/keys", api_keys::routes())
        .nest("/files", files::file_routes())
        .nest("/aliases", aliases::routes())
        .nest("/system", system::routes())
        .route_layer(middleware::from_fn_with_state(state, require_auth));

    Router::new()
        .nest("/auth", auth::routes())
        .merge(protected)
}
