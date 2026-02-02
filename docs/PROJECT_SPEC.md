# Personal CDN - Project Specification

> **Last Updated**: January 2025
> **Status**: Planning → Development

---

## Project Overview

A self-hosted CDN solution with a React dashboard for managing files and a Rust backend for serving and uploading files. Designed for deployment on home servers and VPS platforms (Coolify-compatible).

---

## Core Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| User model | **Multi-user** | Future-proof, not significantly harder |
| File serving | **Public endpoints** | CDN purpose - files should be accessible |
| Dashboard/Upload | **Authenticated** | Protected management interface |
| File types | **Images & light files** | Standard multipart upload sufficient |
| Storage display | **Show free space** | User requirement |
| Deployment | **Docker Compose** | Coolify-compatible, portable |

---

## Technology Stack

### Backend (Rust)
| Component | Library | Version |
|-----------|---------|---------|
| Runtime | `tokio` | latest |
| Web Framework | `axum` | 0.7.x |
| Database | `sqlx` (SQLite) | 0.7.x |
| Auth | `jsonwebtoken` | 9.x |
| Password hashing | `argon2` | 0.5.x |
| UUID generation | `uuid` | 1.x |
| Serialization | `serde` / `serde_json` | 1.x |
| Environment | `dotenvy` | latest |
| Logging | `tracing` + `tracing-subscriber` | latest |
| File uploads | `axum-multipart` or `multer` | latest |
| Validation | `validator` | latest |

### Frontend (React)
| Component | Library | Version |
|-----------|---------|---------|
| Build tool | Vite | 5.x |
| Framework | React | 18.x |
| Routing | React Router | 6.x |
| Data fetching | TanStack Query | 5.x |
| HTTP client | Axios or fetch | - |
| UI Components | shadcn/ui (optional) | latest |
| Forms | React Hook Form | 7.x |
| Styling | Tailwind CSS | 3.x |
| Icons | Lucide React | latest |

### Infrastructure
| Component | Technology |
|-----------|------------|
| Containerization | Docker + Docker Compose |
| Database | SQLite (file-based) |
| Reverse Proxy | Traefik (Coolify) or Caddy |
| File Storage | Local volume mount |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Reverse Proxy (Traefik/Caddy)                │
│                         SSL Termination                         │
└─────────────────────────────────────────────────────────────────┘
                                │
                ┌───────────────┴───────────────┐
                ▼                               ▼
┌───────────────────────────┐       ┌───────────────────────────┐
│        Frontend           │       │         Backend           │
│      (Vite + React)       │       │      (Rust + Axum)        │
│       Port: 3000          │       │       Port: 8080          │
│                           │       │                           │
│  • Dashboard UI           │       │  • REST API               │
│  • File management        │◄─────►│  • File serving           │
│  • Project management     │       │  • Authentication         │
│  • Upload interface       │       │  • Storage management     │
└───────────────────────────┘       └───────────────────────────┘
                                               │
                    ┌──────────────────────────┼──────────────────┐
                    ▼                          ▼                  ▼
            ┌──────────────┐          ┌──────────────┐    ┌──────────────┐
            │    SQLite    │          │   Storage    │    │     JWT      │
            │   Database   │          │   /files/    │    │    Tokens    │
            │              │          │  (by UUID)   │    │              │
            │ • users      │          │              │    │ • Access     │
            │ • projects   │          │ volume mount │    │ • Refresh    │
            │ • files      │          └──────────────┘    └──────────────┘
            │ • aliases    │
            └──────────────┘
```

---

## API Endpoints Design

### Public (No Auth)
```
GET  /cdn/{project_endpoint}/{filename}    # Serve file (or alias)
GET  /health                                # Health check
```

### Auth Endpoints
```
POST /api/auth/register                     # Create account
POST /api/auth/login                        # Get tokens
POST /api/auth/refresh                      # Refresh access token
POST /api/auth/logout                       # Invalidate refresh token
```

### Protected (Requires Auth)
```
# User
GET    /api/user/me                         # Current user info

# Projects
GET    /api/projects                        # List user's projects
POST   /api/projects                        # Create project
GET    /api/projects/{id}                   # Get project details
PUT    /api/projects/{id}                   # Update project
DELETE /api/projects/{id}                   # Delete project + files

# Files
GET    /api/projects/{id}/files             # List files in project
POST   /api/projects/{id}/files             # Upload file(s)
GET    /api/projects/{id}/files/{file_id}   # Get file metadata
PUT    /api/projects/{id}/files/{file_id}   # Rename file
DELETE /api/projects/{id}/files/{file_id}   # Delete file

# Aliases
GET    /api/files/{file_id}/aliases         # List aliases
POST   /api/files/{file_id}/aliases         # Create alias
DELETE /api/aliases/{alias_id}              # Delete alias

# System
GET    /api/system/storage                  # Get storage stats
```

---

## Database Schema

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE refresh_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    endpoint TEXT UNIQUE NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE files (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    storage_filename TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    served_filename TEXT NOT NULL,
    mime_type TEXT,
    size_bytes INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, served_filename)
);

CREATE TABLE aliases (
    id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    alias_name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, alias_name)
);

-- Indexes for performance
CREATE INDEX idx_projects_user ON projects(user_id);
CREATE INDEX idx_projects_endpoint ON projects(endpoint);
CREATE INDEX idx_files_project ON files(project_id);
CREATE INDEX idx_files_served ON files(project_id, served_filename);
CREATE INDEX idx_aliases_project ON aliases(project_id, alias_name);
CREATE INDEX idx_aliases_file ON aliases(file_id);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
```

---

## File Serving Logic

When a request comes to `/cdn/{endpoint}/{filename}`:

1. Look up project by endpoint
2. Search for file where `served_filename = filename`
3. If not found, search aliases where `alias_name = filename`
4. If found, stream file from storage using `storage_filename` (UUID)
5. Set appropriate headers (Content-Type, Cache-Control, etc.)
6. If not found, return 404

---

## File Rename Flow

When user renames a file:

1. Check new filename doesn't conflict with:
   - Other files' `served_filename` in same project
   - Existing aliases in same project
2. If valid:
   - Store old `served_filename`
   - Update to new `served_filename`
   - **Prompt frontend**: "Add alias for old name '{old_name}'?"
3. If user confirms, create alias pointing to this file

---

## Repository Structure

```
personal-cdn/
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
├── .gitignore
├── README.md
├── PROJECT_SPEC.md              # This file
│
├── backend/
│   ├── Cargo.toml
│   ├── Cargo.lock
│   ├── Dockerfile
│   ├── .env.example
│   └── src/
│       ├── main.rs              # Entry point, server setup
│       ├── config.rs            # Configuration loading
│       ├── error.rs             # Error types and handling
│       ├── db/
│       │   ├── mod.rs
│       │   └── migrations/      # SQL migration files
│       ├── models/
│       │   ├── mod.rs
│       │   ├── user.rs
│       │   ├── project.rs
│       │   ├── file.rs
│       │   └── alias.rs
│       ├── handlers/
│       │   ├── mod.rs
│       │   ├── auth.rs
│       │   ├── users.rs
│       │   ├── projects.rs
│       │   ├── files.rs
│       │   ├── aliases.rs
│       │   ├── serve.rs         # Public file serving
│       │   └── system.rs        # Storage stats, health
│       ├── middleware/
│       │   ├── mod.rs
│       │   └── auth.rs          # JWT validation
│       └── services/
│           ├── mod.rs
│           ├── storage.rs       # File system operations
│           └── auth.rs          # Token generation/validation
│
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── tailwind.config.js
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/
│       │   ├── client.ts        # Axios instance with interceptors
│       │   ├── auth.ts
│       │   ├── projects.ts
│       │   └── files.ts
│       ├── components/
│       │   ├── ui/              # Reusable UI components
│       │   ├── layout/          # Layout components
│       │   ├── projects/        # Project-related components
│       │   └── files/           # File-related components
│       ├── hooks/
│       │   ├── useAuth.ts
│       │   ├── useProjects.ts
│       │   └── useFiles.ts
│       ├── pages/
│       │   ├── Login.tsx
│       │   ├── Register.tsx
│       │   ├── Dashboard.tsx
│       │   ├── Projects.tsx
│       │   ├── ProjectDetail.tsx
│       │   └── Settings.tsx
│       ├── stores/              # Or context/
│       │   └── authStore.ts
│       ├── types/
│       │   └── index.ts
│       └── utils/
│           └── index.ts
│
└── storage/                     # Docker volume (gitignored)
    └── files/
```

---

## Development Phases

### Phase 1: Foundation ✅ Planning
- [x] Define project requirements
- [x] Choose technology stack
- [x] Design database schema
- [x] Design API endpoints
- [ ] Set up repository structure
- [ ] Create Docker Compose configuration
- [ ] Initialize backend project (Cargo)
- [ ] Initialize frontend project (Vite)

### Phase 2: Backend Core
- [ ] Basic Axum server with health endpoint
- [ ] Database connection and migrations
- [ ] User model and registration
- [ ] Authentication (login, JWT, refresh tokens)
- [ ] Auth middleware

### Phase 3: Backend Features
- [ ] Projects CRUD
- [ ] File upload and storage
- [ ] File metadata CRUD
- [ ] File serving (public endpoint)
- [ ] Alias management
- [ ] Rename with alias suggestion
- [ ] Storage statistics endpoint

### Phase 4: Frontend Core
- [ ] Project setup with routing
- [ ] API client with auth interceptors
- [ ] Auth pages (login, register)
- [ ] Auth state management
- [ ] Protected route wrapper

### Phase 5: Frontend Features
- [ ] Dashboard layout
- [ ] Projects list and CRUD
- [ ] Project detail with files
- [ ] File upload with progress
- [ ] File rename with alias modal
- [ ] Alias management
- [ ] Storage stats display

### Phase 6: Polish & Deploy
- [ ] Error handling improvements
- [ ] Loading states and skeletons
- [ ] Responsive design
- [ ] Production Docker builds
- [ ] Documentation
- [ ] Coolify deployment guide

---

## Environment Variables

### Backend (.env)
```env
# Server
HOST=0.0.0.0
PORT=8080
RUST_LOG=info

# Database
DATABASE_URL=sqlite:./data/cdn.db?mode=rwc

# JWT
JWT_SECRET=your-super-secret-key-change-in-production
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Storage
STORAGE_PATH=./storage/files
MAX_UPLOAD_SIZE=52428800  # 50MB

# CORS (for development)
CORS_ORIGIN=http://localhost:3000
```

### Frontend (.env)
```env
VITE_API_URL=http://localhost:8080
```

---

## Docker Compose Configuration

```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "8080:8080"
    environment:
      - DATABASE_URL=sqlite:/data/cdn.db?mode=rwc
      - STORAGE_PATH=/storage/files
      - JWT_SECRET=${JWT_SECRET}
      - CORS_ORIGIN=${CORS_ORIGIN:-http://localhost:3000}
    volumes:
      - db_data:/data
      - file_storage:/storage/files
    restart: unless-stopped

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "3000:80"
    environment:
      - VITE_API_URL=${API_URL:-http://localhost:8080}
    depends_on:
      - backend
    restart: unless-stopped

volumes:
  db_data:
  file_storage:
```

---

## Collision Prevention Rules

### Endpoint Validation
- Must be URL-safe: `^[a-z0-9]([a-z0-9-]*[a-z0-9])?$`
- Min 2 chars, max 50 chars
- Unique across all projects

### Filename Validation
- Must be URL-safe with extension
- No path traversal (`..`, `/`, `\`)
- Max 255 chars
- Within same project:
  - Cannot match another file's `served_filename`
  - Cannot match any existing `alias_name`

### Alias Validation
- Same rules as filename
- Within same project:
  - Cannot match any file's `served_filename`
  - Cannot match another alias

---

## Security Considerations

1. **Password Storage**: Argon2 hashing
2. **JWT**: Short-lived access tokens (15min), longer refresh tokens (7d)
3. **File Uploads**: 
   - Validate MIME types
   - Scan filename for path traversal
   - Store with UUID, not original name
4. **Rate Limiting**: Consider adding for auth endpoints
5. **CORS**: Properly configured for frontend origin
6. **Input Validation**: All user inputs validated on backend

---

## Notes for Development

- Start backend first, test with curl/Postman
- Frontend can mock API initially
- Use `sqlx-cli` for migrations: `cargo install sqlx-cli`
- Run `cargo sqlx prepare` before Docker build for offline mode
- Use `cargo watch -x run` for hot reload during development
