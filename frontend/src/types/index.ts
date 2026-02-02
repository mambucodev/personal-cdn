// User types
export interface User {
  id: string
  username: string
  email: string
  created_at: string
}

export interface AuthResponse {
  user: User
  access_token: string
  refresh_token: string
  expires_in: number
}

// Project types
export interface Project {
  id: string
  user_id: string
  name: string
  endpoint: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface ProjectWithStats extends Project {
  file_count: number
  total_size: number
}

export interface CreateProjectRequest {
  name: string
  endpoint: string
  description?: string
}

export interface UpdateProjectRequest {
  name?: string
  endpoint?: string
  description?: string
}

// File types
export interface File {
  id: string
  project_id: string
  storage_filename: string
  original_filename: string
  served_filename: string
  mime_type: string | null
  size_bytes: number
  created_at: string
  updated_at: string
}

export interface FileWithAliases extends File {
  aliases: string[]
  url: string
}

export interface UploadedFile {
  id: string
  served_filename: string
  original_filename: string
  mime_type: string | null
  size_bytes: number
  url: string
}

export interface RenameFileRequest {
  new_filename: string
  create_alias?: boolean
}

export interface RenameFileResponse {
  file: File
  old_filename: string
  alias_created: boolean
}

// Alias types
export interface Alias {
  id: string
  file_id: string
  project_id: string
  alias_name: string
  created_at: string
}

export interface CreateAliasRequest {
  alias_name: string
}

// System types
export interface StorageStats {
  total_bytes: number
  used_bytes: number
  available_bytes: number
  usage_percent: number
}

// API key types
export interface ApiKey {
  id: string
  project_id: string
  name: string
  key_prefix: string
  created_at: string
}

export interface ApiKeyWithSecret extends ApiKey {
  key: string
}

export interface CreateApiKeyRequest {
  name: string
}

// API error response
export interface ApiError {
  error: string
  message: string
  details?: string
}
