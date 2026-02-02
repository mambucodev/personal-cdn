# Personal CDN — API Documentation

## Base URL

```
http://localhost:8080
```

## Authentication

Protected endpoints require a JWT Bearer token in the `Authorization` header:

```
Authorization: Bearer {access_token}
```

**Token Lifecycle:**
- Access tokens expire after **15 minutes** (configurable via `JWT_ACCESS_EXPIRY`)
- Refresh tokens expire after **7 days** (configurable via `JWT_REFRESH_EXPIRY`)
- Algorithm: HS256
- On 401 response, use the refresh endpoint to get a new access token

---

## Error Response Format

All errors follow this structure:

```json
{
  "error": "error_type",
  "message": "Human-readable description",
  "details": "Optional additional context"
}
```

| Status | Error Types |
|--------|------------|
| 400 | `validation_error`, `invalid_endpoint`, `invalid_filename` |
| 401 | `invalid_credentials`, `invalid_token`, `unauthorized` |
| 404 | `not_found` |
| 409 | `conflict` |
| 413 | `file_too_large` |
| 500 | `storage_error`, `database_error`, `internal_error` |

---

## Public Endpoints

### Health Check

```
GET /health
```

**Response `200`:**
```json
{
  "status": "healthy",
  "version": "0.1.0"
}
```

---

### Serve File (CDN)

```
GET /cdn/{endpoint}/{filename}
```

Publicly serves a file. The `filename` can be the served filename or any alias pointing to it.

| Path Param | Type | Description |
|-----------|------|-------------|
| endpoint | string | Project endpoint slug |
| filename | string | Served filename or alias name |

**Response `200`:** Raw file bytes with appropriate `Content-Type` header.

**Errors:** `404` if project endpoint, filename, or alias not found.

---

## Auth Endpoints

### Register

```
POST /api/auth/register
```

**Request Body:**
```json
{
  "username": "string (required)",
  "email": "string (required)",
  "password": "string (required)"
}
```

**Response `200`:**
```json
{
  "user": {
    "id": "uuid",
    "username": "string",
    "email": "string",
    "created_at": "2024-01-01T00:00:00Z"
  },
  "access_token": "eyJhbG...",
  "refresh_token": "uuid_uuid",
  "expires_in": 900
}
```

**Errors:**
- `400` — Validation error (missing fields, invalid email)
- `409` — Username or email already taken

---

### Login

```
POST /api/auth/login
```

**Request Body:**
```json
{
  "username": "string (required)",
  "password": "string (required)"
}
```

**Response `200`:** Same shape as Register response.

**Errors:**
- `401` — Invalid credentials
- `404` — User not found

---

### Refresh Token

```
POST /api/auth/refresh
```

**Request Body:**
```json
{
  "refresh_token": "string (required)"
}
```

**Response `200`:** Same shape as Register response (new tokens issued).

**Errors:**
- `401` — Invalid or expired refresh token

---

### Logout

```
POST /api/auth/logout
```

**Request Body:**
```json
{
  "refresh_token": "string (required)"
}
```

**Response `200`:**
```json
{}
```

Invalidates the refresh token in the database.

---

## User Endpoints

### Get Current User

```
GET /api/user/me
Auth: Required
```

**Response `200`:**
```json
{
  "id": "uuid",
  "username": "string",
  "email": "string",
  "created_at": "2024-01-01T00:00:00Z"
}
```

---

## Project Endpoints

### List Projects

```
GET /api/projects
Auth: Required
```

Returns all projects owned by the authenticated user.

**Response `200`:**
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "name": "My Blog Assets",
    "endpoint": "my-blog",
    "description": "Images for my blog",
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z",
    "file_count": 42,
    "total_size": 104857600
  }
]
```

---

### Create Project

```
POST /api/projects
Auth: Required
```

**Request Body:**
```json
{
  "name": "string (required)",
  "endpoint": "string (required)",
  "description": "string (optional)"
}
```

**Endpoint validation:** 2-50 chars, lowercase alphanumeric + hyphens, must start/end with alphanumeric.

**Response `200`:**
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "name": "string",
  "endpoint": "string",
  "description": "string | null",
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T00:00:00Z"
}
```

**Errors:**
- `400` — Invalid endpoint format
- `409` — Endpoint already exists

---

### Get Project

```
GET /api/projects/{project_id}
Auth: Required
```

**Response `200`:**
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "name": "string",
  "endpoint": "string",
  "description": "string | null",
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T00:00:00Z",
  "file_count": 42,
  "total_size": 104857600
}
```

**Errors:** `404` if not found or not owned by user.

---

### Update Project

```
PUT /api/projects/{project_id}
Auth: Required
```

**Request Body (all fields optional):**
```json
{
  "name": "string",
  "endpoint": "string",
  "description": "string"
}
```

**Response `200`:** Project object (same as Create response).

**Errors:**
- `400` — Invalid endpoint format
- `404` — Project not found
- `409` — New endpoint already taken

---

### Delete Project

```
DELETE /api/projects/{project_id}
Auth: Required
```

**Response `200`:**
```json
{}
```

Deletes the project, all its files from disk, and all associated aliases (cascade).

---

## File Endpoints

### List Files in Project

```
GET /api/projects/{project_id}/files
Auth: Required
```

**Response `200`:**
```json
[
  {
    "id": "uuid",
    "project_id": "uuid",
    "storage_filename": "a1b2c3d4-...",
    "original_filename": "photo.jpg",
    "served_filename": "hero-image.jpg",
    "mime_type": "image/jpeg",
    "size_bytes": 245760,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z",
    "aliases": ["old-photo.jpg", "banner.jpg"],
    "url": "/cdn/my-blog/hero-image.jpg"
  }
]
```

---

### Upload Files

```
POST /api/projects/{project_id}/files
Auth: Required
Content-Type: multipart/form-data
```

| Form Field | Type | Description |
|-----------|------|-------------|
| files | File (repeatable) | One or more files to upload |

Max file size: **50 MB** per file (configurable via `MAX_UPLOAD_SIZE`).

**Response `200`:**
```json
[
  {
    "id": "uuid",
    "served_filename": "photo.jpg",
    "original_filename": "photo.jpg",
    "mime_type": "image/jpeg",
    "size_bytes": 245760,
    "url": "/cdn/my-blog/photo.jpg"
  }
]
```

**Errors:**
- `404` — Project not found
- `413` — File exceeds size limit

---

### Get File Details

```
GET /api/projects/{project_id}/files/{file_id}
Auth: Required
```

**Response `200`:** Single file object with aliases and URL (same shape as list item).

---

### Rename File

```
PUT /api/projects/{project_id}/files/{file_id}
Auth: Required
```

**Request Body:**
```json
{
  "new_filename": "string (required)",
  "create_alias": false
}
```

If `create_alias` is `true`, the old served filename becomes an alias so existing links keep working.

**Filename validation:** Alphanumeric, dots, hyphens, underscores. No `..`, `/`, `\`. Cannot start with `.`. 1-255 chars.

**Response `200`:**
```json
{
  "file": { "..." : "..." },
  "old_filename": "previous-name.jpg",
  "alias_created": true
}
```

---

### Delete File

```
DELETE /api/projects/{project_id}/files/{file_id}
Auth: Required
```

**Response `200`:**
```json
{}
```

Removes file from disk and database. Cascade deletes all aliases.

---

## Alias Endpoints

### List Aliases for File

```
GET /api/files/{file_id}/aliases
Auth: Required
```

**Response `200`:**
```json
[
  {
    "id": "uuid",
    "file_id": "uuid",
    "project_id": "uuid",
    "alias_name": "old-name.jpg",
    "created_at": "2024-01-01T00:00:00Z"
  }
]
```

---

### Create Alias

```
POST /api/files/{file_id}/aliases
Auth: Required
```

**Request Body:**
```json
{
  "alias_name": "string (required)"
}
```

Alias must be unique within the project (cannot collide with other served filenames or aliases).

**Response `200`:** Single alias object.

**Errors:**
- `400` — Invalid alias format
- `409` — Alias name already in use within the project

---

### Delete Alias

```
DELETE /api/aliases/{alias_id}
Auth: Required
```

**Response `200`:**
```json
{}
```

---

## System Endpoints

### Storage Statistics

```
GET /api/system/storage
Auth: Required
```

**Response `200`:**
```json
{
  "total_bytes": 107374182400,
  "used_bytes": 53687091200,
  "available_bytes": 53687091200,
  "usage_percent": 50.0
}
```

Reports system-wide disk usage for the storage volume.

---

## Data Models Reference

### UserPublic
```json
{
  "id": "uuid",
  "username": "string",
  "email": "string",
  "created_at": "ISO 8601"
}
```

### Project
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "name": "string",
  "endpoint": "string",
  "description": "string | null",
  "created_at": "ISO 8601",
  "updated_at": "ISO 8601"
}
```

### ProjectWithStats
Extends Project with:
```json
{
  "file_count": "integer",
  "total_size": "integer (bytes)"
}
```

### File
```json
{
  "id": "uuid",
  "project_id": "uuid",
  "storage_filename": "string (UUID on disk)",
  "original_filename": "string (upload name)",
  "served_filename": "string (current CDN name)",
  "mime_type": "string | null",
  "size_bytes": "integer",
  "created_at": "ISO 8601",
  "updated_at": "ISO 8601"
}
```

### FileWithAliases
Extends File with:
```json
{
  "aliases": ["string"],
  "url": "string"
}
```

### Alias
```json
{
  "id": "uuid",
  "file_id": "uuid",
  "project_id": "uuid",
  "alias_name": "string",
  "created_at": "ISO 8601"
}
```

### AuthResponse
```json
{
  "user": "UserPublic",
  "access_token": "string (JWT)",
  "refresh_token": "string",
  "expires_in": "integer (seconds)"
}
```

### JWT Claims (Access Token)
```json
{
  "sub": "user_id (uuid)",
  "exp": "unix timestamp",
  "iat": "unix timestamp",
  "token_type": "access"
}
```

---

## Validation Rules

| Field | Rules |
|-------|-------|
| **Endpoint** | 2-50 chars, lowercase `a-z 0-9 -`, must start/end with alphanumeric |
| **Filename** | 1-255 chars, `a-zA-Z 0-9 . - _`, no `..` `/` `\`, cannot start with `.` |
| **Alias name** | Same rules as filename validation |
| **Password** | Minimum 8 characters (frontend enforced) |
| **Email** | Standard email format (frontend enforced) |
