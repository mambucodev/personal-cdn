use std::path::Path;
use anyhow::Result;

use crate::handlers::system::StorageStats;

/// Ensure the storage directory exists
pub fn ensure_storage_dir(path: &str) -> Result<()> {
    std::fs::create_dir_all(path)?;
    Ok(())
}

/// Get storage statistics for the storage directory
pub fn get_storage_stats(storage_path: &str) -> Result<StorageStats, crate::error::AppError> {
    use std::process::Command;

    // Use `df` command to get disk usage (works on Linux)
    let output = Command::new("df")
        .arg("-B1") // Output in bytes
        .arg(storage_path)
        .output()
        .map_err(|e| crate::error::AppError::Storage(format!("Failed to get disk stats: {}", e)))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let lines: Vec<&str> = stdout.lines().collect();

    if lines.len() < 2 {
        return Err(crate::error::AppError::Storage(
            "Unexpected df output format".to_string(),
        ));
    }

    // Parse the second line (first is header)
    let parts: Vec<&str> = lines[1].split_whitespace().collect();
    if parts.len() < 4 {
        return Err(crate::error::AppError::Storage(
            "Unexpected df output format".to_string(),
        ));
    }

    let total_bytes: u64 = parts[1].parse().unwrap_or(0);
    let used_bytes: u64 = parts[2].parse().unwrap_or(0);
    let available_bytes: u64 = parts[3].parse().unwrap_or(0);

    let usage_percent = if total_bytes > 0 {
        (used_bytes as f64 / total_bytes as f64) * 100.0
    } else {
        0.0
    };

    Ok(StorageStats {
        total_bytes,
        used_bytes,
        available_bytes,
        usage_percent,
    })
}

/// Generate a storage filename (UUID-based)
pub fn generate_storage_filename(original_extension: Option<&str>) -> String {
    let uuid = uuid::Uuid::new_v4();
    match original_extension {
        Some(ext) => format!("{}.{}", uuid, ext),
        None => uuid.to_string(),
    }
}

/// Get the full path for a stored file
pub fn get_file_path(storage_path: &str, storage_filename: &str) -> std::path::PathBuf {
    Path::new(storage_path).join(storage_filename)
}

/// Delete a file from storage
pub fn delete_file(storage_path: &str, storage_filename: &str) -> Result<()> {
    let path = get_file_path(storage_path, storage_filename);
    if path.exists() {
        std::fs::remove_file(path)?;
    }
    Ok(())
}

/// Validate filename for serving (no path traversal, valid characters)
pub fn validate_filename(filename: &str) -> bool {
    // Check for path traversal attempts
    if filename.contains("..") || filename.contains('/') || filename.contains('\\') {
        return false;
    }

    // Check length
    if filename.is_empty() || filename.len() > 255 {
        return false;
    }

    // Must not start with a dot (hidden file)
    if filename.starts_with('.') {
        return false;
    }

    // Allow alphanumeric, dots, hyphens, underscores
    filename.chars().all(|c| {
        c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_'
    })
}

/// Validate project endpoint format
pub fn validate_endpoint(endpoint: &str) -> bool {
    // Must be 2-50 characters
    if endpoint.len() < 2 || endpoint.len() > 50 {
        return false;
    }

    // Must start and end with alphanumeric
    let chars: Vec<char> = endpoint.chars().collect();
    if !chars.first().map(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).unwrap_or(false) {
        return false;
    }
    if !chars.last().map(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).unwrap_or(false) {
        return false;
    }

    // Only lowercase alphanumeric and hyphens
    endpoint.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_filename() {
        assert!(validate_filename("image.png"));
        assert!(validate_filename("my-file_v2.jpg"));
        assert!(validate_filename("document.pdf"));

        assert!(!validate_filename(""));
        assert!(!validate_filename(".hidden"));
        assert!(!validate_filename("../etc/passwd"));
        assert!(!validate_filename("path/to/file.txt"));
        assert!(!validate_filename("file<script>.txt"));
    }

    #[test]
    fn test_validate_endpoint() {
        assert!(validate_endpoint("my-cdn"));
        assert!(validate_endpoint("project123"));
        assert!(validate_endpoint("ab"));

        assert!(!validate_endpoint("a")); // too short
        assert!(!validate_endpoint("-invalid"));
        assert!(!validate_endpoint("invalid-"));
        assert!(!validate_endpoint("UPPERCASE"));
        assert!(!validate_endpoint("has space"));
    }
}
