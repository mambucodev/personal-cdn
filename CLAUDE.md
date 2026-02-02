# Personal CDN — Project Memory

## Tooling Note
**Always use `mcp__acp__Bash`, `mcp__acp__Write`, `mcp__acp__Read`, `mcp__acp__Edit`** for filesystem operations. Task subagents run in a sandbox and their file changes do NOT persist. Use Task agents only for research/exploration, never for writing files.

## What This Is
A self-hosted CDN with a web dashboard. Users upload, organize, and publicly serve files through clean URLs (`/cdn/{endpoint}/{filename}`). Designed for Docker Compose deployment on home servers/VPS, compatible with Coolify.

## Tech Stack
- **Backend**: Rust + Axum 0.7, SQLite via SQLx, JWT auth (jsonwebtoken), Argon2 password hashing
- **Frontend**: React 18 + Vite + TypeScript, Tailwind CSS, TanStack Query, React Router v6, React Hook Form, Axios
- **Infra**: Docker multi-stage builds, Docker Compose (prod + dev), Nginx for frontend prod serving

## Project Structure
```
backend/
  src/
    main.rs              — Entry point, server setup, CORS, router composition
    config.rs            — Env var loading, duration parsing (s/m/h/d)
    error.rs             — AppError enum, HTTP status mapping, JSON error responses
    db/mod.rs            — SQLite pool (max 5 conns, 3s timeout), FK enforcement
    models/              — user.rs, project.rs, file.rs, alias.rs (data structs)
    handlers/            — mod.rs (router tree), health.rs, auth.rs, users.rs,
                           projects.rs, files.rs, aliases.rs, system.rs, serve.rs
    middleware/auth.rs   — JWT validation, user ID extraction to request extensions
    services/
      auth.rs            — JWT gen/verify, Argon2 hash/verify, refresh token gen
      storage.rs         — Disk stats (df), UUID filename gen, path validation
  migrations/
    20240101000000_initial_schema.sql
  Dockerfile             — Multi-stage prod (rust:1.75 → debian-slim)
  Dockerfile.dev         — cargo-watch hot reload
  .env.example

frontend/
  src/
    main.tsx             — Providers: QueryClient, BrowserRouter, AuthProvider
    App.tsx              — Routes: ProtectedRoute / PublicRoute wrappers
    api/client.ts        — Axios instance, auth interceptor, 401 refresh retry
    stores/authStore.tsx — React Context: user state, login/register/logout, localStorage tokens
    types/index.ts       — TypeScript interfaces
    components/layout/Layout.tsx — Sidebar nav, responsive mobile toggle
    pages/               — Login, Register, Dashboard, Projects, ProjectDetail
  vite.config.ts         — API proxy to backend
  tailwind.config.js     — Custom primary color scale (sky blue)
  Dockerfile             — Multi-stage (node:20 → nginx:alpine, SPA fallback)
  Dockerfile.dev         — Vite dev server

docs/
  PROJECT_SPEC.md        — Original project specification
  API.md                 — Full API endpoint documentation

docker-compose.yml       — Prod: backend:8080, frontend:3000(nginx), named volumes
docker-compose.dev.yml   — Dev: cargo-watch, vite dev server, source mounts
```

## Database Schema (SQLite)
- **users** (id, username, email, password_hash, created_at, updated_at)
- **refresh_tokens** (id, user_id FK, token_hash, expires_at, created_at)
- **projects** (id, user_id FK, name, endpoint UNIQUE, description, timestamps)
- **files** (id, project_id FK, storage_filename UUID, original_filename, served_filename, mime_type, size_bytes, timestamps) — UNIQUE(project_id, served_filename)
- **aliases** (id, file_id FK, project_id FK, alias_name, created_at) — UNIQUE(project_id, alias_name)
- All FKs cascade on delete. All IDs are UUIDs.

## API Routes
```
GET  /health                              — Public health check [IMPLEMENTED]
GET  /cdn/{endpoint}/{filename}           — Public file serving [IMPLEMENTED]

POST /api/auth/register                   — [IMPLEMENTED]
POST /api/auth/login                      — [IMPLEMENTED]
POST /api/auth/refresh                    — [IMPLEMENTED]
POST /api/auth/logout                     — [IMPLEMENTED]

GET  /api/user/me                         — [IMPLEMENTED]

GET  /api/projects                        — [IMPLEMENTED]
POST /api/projects                        — [IMPLEMENTED]
GET  /api/projects/{id}                   — [IMPLEMENTED]
PUT  /api/projects/{id}                   — [IMPLEMENTED]
DELETE /api/projects/{id}                 — [IMPLEMENTED]
GET  /api/projects/{id}/files             — [IMPLEMENTED]
POST /api/projects/{id}/files             — [IMPLEMENTED]
GET  /api/projects/{id}/files/{file_id}   — [IMPLEMENTED]
PUT  /api/projects/{id}/files/{file_id}   — [IMPLEMENTED]
DELETE /api/projects/{id}/files/{file_id} — [IMPLEMENTED]

GET  /api/files/{file_id}/aliases         — [IMPLEMENTED]
POST /api/files/{file_id}/aliases         — [IMPLEMENTED]
DELETE /api/aliases/{alias_id}            — [IMPLEMENTED]

GET  /api/system/storage                  — [IMPLEMENTED]
```

See `docs/API.md` for full request/response documentation.

## Key Env Vars
- `JWT_SECRET` (required), `JWT_ACCESS_EXPIRY` (default 15m), `JWT_REFRESH_EXPIRY` (default 7d)
- `DATABASE_URL` (sqlite path), `STORAGE_PATH` (file storage dir), `MAX_UPLOAD_SIZE` (default 50MB)
- `HOST`, `PORT` (default 127.0.0.1:8080), `CORS_ORIGIN`, `RUST_LOG`
- Frontend: `VITE_API_URL`

## Implementation Status
- **Backend COMPLETE**: All 21 API handlers implemented — auth (register/login/refresh/logout), user, project CRUD, file CRUD (upload/rename/delete with multipart), alias CRUD, CDN file serving (with alias resolution), storage stats. Zero compiler warnings.
- **Frontend COMPLETE**: All pages wired to backend via TanStack Query. Dashboard fetches real stats + recent projects. Projects page with create modal (auto-slug from name). ProjectDetail with drag-and-drop upload, file list, inline rename (with alias checkbox), per-file context menu (rename/aliases/open/delete), alias management panel (add/remove), copy CDN URL, project deletion. TypeScript clean, production build passes.

## Architecture Notes
- Files stored on disk by UUID, served by user-friendly name. Renaming a file can auto-create an alias for the old name.
- Auth: short-lived access tokens (15m) + long-lived refresh tokens (7d, hashed in DB). Frontend interceptor auto-refreshes on 401.
- AppState carries DB pool + Config, passed to all handlers.
- Frontend uses React Context for auth, TanStack Query for server state (not yet wired).

## Deployment
- **Coolify-compatible** via docker-compose.yml. Use the Coolify MCP server to inspect deployments.
- Prod volumes: `db_data` (SQLite), `file_storage` (uploaded files)
- Backend health check: `GET /health` every 30s
- Frontend served by Nginx with SPA fallback and asset caching (1y for /assets)

## Working Conventions
- **Update this file** whenever the project state changes (features implemented, architecture decisions, new patterns).
- Keep route status markers ([STUB] → [IMPLEMENTED]) current.
- Track what's done vs. what's left here, not just in code comments.
