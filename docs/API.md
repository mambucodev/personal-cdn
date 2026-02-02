# Personal CDN — API Key File Management Guide

This document explains how to use a project-scoped API key to manage files on a Personal CDN instance. Use this to build scripts that upload, list, rename, or delete files.

## Base URL

```
https://cdn.mambuco.dev
```

## Authentication

All file endpoints accept an API key via the `X-API-Key` header. Each key is scoped to a single project — it can only manage files within that project.

```
X-API-Key: cdn_a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2
```

The key format is `cdn_` followed by 40 hex characters.

---

## File Endpoints

### List Files

```
GET /api/projects/{project_id}/files
X-API-Key: {your_api_key}
```

Returns all files in the project.

**Response `200`:**
```json
[
  {
    "id": "uuid",
    "project_id": "uuid",
    "storage_filename": "internal-uuid-name",
    "original_filename": "photo.jpg",
    "served_filename": "hero-image.jpg",
    "mime_type": "image/jpeg",
    "size_bytes": 245760,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z",
    "aliases": ["old-photo.jpg"],
    "url": "/cdn/my-blog/hero-image.jpg"
  }
]
```

**curl example:**
```bash
curl -H "X-API-Key: cdn_yourkey" \
  https://cdn.mambuco.dev/api/projects/PROJECT_ID/files
```

---

### Upload Files

```
POST /api/projects/{project_id}/files
X-API-Key: {your_api_key}
Content-Type: multipart/form-data
```

Upload one or more files. The form field name must be `files` (repeatable for multiple uploads). Max 50 MB per file.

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

If a filename already exists in the project, the server appends a suffix (e.g. `photo-1.jpg`).

**curl examples:**

Upload a single file:
```bash
curl -X POST \
  -H "X-API-Key: cdn_yourkey" \
  -F "files=@/path/to/image.jpg" \
  https://cdn.mambuco.dev/api/projects/PROJECT_ID/files
```

Upload multiple files:
```bash
curl -X POST \
  -H "X-API-Key: cdn_yourkey" \
  -F "files=@photo1.jpg" \
  -F "files=@photo2.png" \
  -F "files=@document.pdf" \
  https://cdn.mambuco.dev/api/projects/PROJECT_ID/files
```

---

### Get File Details

```
GET /api/projects/{project_id}/files/{file_id}
X-API-Key: {your_api_key}
```

**Response `200`:** Same shape as a single item from the list endpoint.

---

### Rename File

```
PUT /api/projects/{project_id}/files/{file_id}
X-API-Key: {your_api_key}
Content-Type: application/json
```

**Request body:**
```json
{
  "new_filename": "new-name.jpg",
  "create_alias": true
}
```

If `create_alias` is `true`, the old filename becomes an alias so existing URLs keep working.

**Response `200`:**
```json
{
  "file": { "...": "..." },
  "old_filename": "previous-name.jpg",
  "alias_created": true
}
```

**curl example:**
```bash
curl -X PUT \
  -H "X-API-Key: cdn_yourkey" \
  -H "Content-Type: application/json" \
  -d '{"new_filename": "banner.jpg", "create_alias": true}' \
  https://cdn.mambuco.dev/api/projects/PROJECT_ID/files/FILE_ID
```

---

### Delete File

```
DELETE /api/projects/{project_id}/files/{file_id}
X-API-Key: {your_api_key}
```

Removes the file from disk and database. All aliases for this file are also deleted.

**Response `200`:**
```json
{}
```

**curl example:**
```bash
curl -X DELETE \
  -H "X-API-Key: cdn_yourkey" \
  https://cdn.mambuco.dev/api/projects/PROJECT_ID/files/FILE_ID
```

---

## Accessing Uploaded Files (Public)

Once uploaded, files are publicly accessible at:

```
https://cdn.mambuco.dev/cdn/{project_endpoint}/{filename}
```

No authentication required. The `project_endpoint` is the slug set when the project was created (e.g. `my-blog`). You can find it in the `url` field of any file response.

---

## Error Responses

All errors return:
```json
{
  "error": "error_type",
  "message": "Human-readable description"
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request (validation error, invalid filename) |
| 401 | Invalid or missing API key |
| 404 | Project or file not found |
| 409 | Filename already in use (on rename) |
| 413 | File exceeds 50 MB limit |
| 500 | Server error |

---

## Migration Script Guide

To migrate images from another CDN to this one, your script should:

1. **Download** each image from the source CDN to a local temp file
2. **Upload** it via `POST /api/projects/{project_id}/files` with the `files` form field
3. **Check** the response for the `served_filename` and `url` to confirm success
4. Optionally **rename** if you need a specific filename (via `PUT`)

### Python example

```python
import requests
import os

API_URL = "https://cdn.mambuco.dev"
API_KEY = "cdn_yourkey"
PROJECT_ID = "your-project-uuid"

headers = {"X-API-Key": API_KEY}

def upload_file(file_path: str) -> dict:
    """Upload a local file to the CDN project."""
    with open(file_path, "rb") as f:
        resp = requests.post(
            f"{API_URL}/api/projects/{PROJECT_ID}/files",
            headers=headers,
            files={"files": (os.path.basename(file_path), f)},
        )
    resp.raise_for_status()
    return resp.json()[0]  # first uploaded file

def download_and_upload(source_url: str) -> dict:
    """Download from source URL and upload to CDN."""
    filename = source_url.split("/")[-1]
    
    # Download
    resp = requests.get(source_url)
    resp.raise_for_status()
    
    tmp_path = f"/tmp/{filename}"
    with open(tmp_path, "wb") as f:
        f.write(resp.content)
    
    # Upload
    result = upload_file(tmp_path)
    os.remove(tmp_path)
    
    print(f"Uploaded: {result['url']}")
    return result

def list_files() -> list:
    """List all files in the project."""
    resp = requests.get(
        f"{API_URL}/api/projects/{PROJECT_ID}/files",
        headers=headers,
    )
    resp.raise_for_status()
    return resp.json()

# Example: migrate a list of image URLs
source_urls = [
    "https://old-cdn.example.com/images/photo1.jpg",
    "https://old-cdn.example.com/images/photo2.png",
]

for url in source_urls:
    download_and_upload(url)
```

### Node.js example

```javascript
const fs = require("fs");
const path = require("path");

const API_URL = "https://cdn.mambuco.dev";
const API_KEY = "cdn_yourkey";
const PROJECT_ID = "your-project-uuid";

async function uploadFile(filePath) {
  const formData = new FormData();
  formData.append("files", new Blob([fs.readFileSync(filePath)]), path.basename(filePath));

  const resp = await fetch(`${API_URL}/api/projects/${PROJECT_ID}/files`, {
    method: "POST",
    headers: { "X-API-Key": API_KEY },
    body: formData,
  });

  if (!resp.ok) throw new Error(`Upload failed: ${resp.status}`);
  const data = await resp.json();
  return data[0];
}

async function downloadAndUpload(sourceUrl) {
  const filename = sourceUrl.split("/").pop();
  const resp = await fetch(sourceUrl);
  const buffer = Buffer.from(await resp.arrayBuffer());

  const tmpPath = `/tmp/${filename}`;
  fs.writeFileSync(tmpPath, buffer);

  const result = await uploadFile(tmpPath);
  fs.unlinkSync(tmpPath);

  console.log(`Uploaded: ${result.url}`);
  return result;
}
```

---

## Validation Rules

| Field | Rules |
|-------|-------|
| **Filename** | 1-255 chars, `a-zA-Z 0-9 . - _`, no `..` `/` `\`, cannot start with `.` |
| **Max file size** | 50 MB per file (configurable on server) |
