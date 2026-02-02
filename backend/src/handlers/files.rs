use axum::Router;

use crate::AppState;

/// File-level routes (not nested under projects)
/// These are for operations that work across projects or by file ID directly
pub fn file_routes() -> Router<AppState> {
    Router::new()
        // Individual file alias management is handled via /files/{file_id}/aliases
        .route(
            "/{file_id}/aliases",
            axum::routing::get(super::aliases::list_file_aliases)
                .post(super::aliases::create_alias),
        )
}
