use anyhow::{Context, Result};
use std::env;

/// Application configuration loaded from environment variables
#[derive(Clone, Debug)]
pub struct Config {
    // Server
    pub host: String,
    pub port: u16,

    // Database
    pub database_url: String,

    // JWT
    pub jwt_secret: String,
    pub jwt_access_expiry: String,
    pub jwt_refresh_expiry: String,

    // Storage
    pub storage_path: String,
    pub max_upload_size: usize,

    // CORS
    pub cors_origin: String,
}

impl Config {
    /// Load configuration from environment variables
    pub fn from_env() -> Result<Self> {
        Ok(Self {
            // Server
            host: env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string()),
            port: env::var("PORT")
                .unwrap_or_else(|_| "8080".to_string())
                .parse()
                .context("PORT must be a valid number")?,

            // Database
            database_url: env::var("DATABASE_URL")
                .unwrap_or_else(|_| "sqlite:./data/cdn.db?mode=rwc".to_string()),

            // JWT
            jwt_secret: env::var("JWT_SECRET")
                .context("JWT_SECRET must be set")?,
            jwt_access_expiry: env::var("JWT_ACCESS_EXPIRY")
                .unwrap_or_else(|_| "15m".to_string()),
            jwt_refresh_expiry: env::var("JWT_REFRESH_EXPIRY")
                .unwrap_or_else(|_| "7d".to_string()),

            // Storage
            storage_path: env::var("STORAGE_PATH")
                .unwrap_or_else(|_| "./storage/files".to_string()),
            max_upload_size: env::var("MAX_UPLOAD_SIZE")
                .unwrap_or_else(|_| "52428800".to_string())
                .parse()
                .context("MAX_UPLOAD_SIZE must be a valid number")?,

            // CORS
            cors_origin: env::var("CORS_ORIGIN")
                .unwrap_or_else(|_| "http://localhost:3000".to_string()),
        })
    }

    /// Parse duration string (e.g., "15m", "7d") to seconds
    pub fn parse_duration(&self, duration_str: &str) -> Result<i64> {
        let len = duration_str.len();
        if len < 2 {
            anyhow::bail!("Invalid duration format: {}", duration_str);
        }

        let (value, unit) = duration_str.split_at(len - 1);
        let value: i64 = value.parse().context("Invalid duration value")?;

        let seconds = match unit {
            "s" => value,
            "m" => value * 60,
            "h" => value * 60 * 60,
            "d" => value * 60 * 60 * 24,
            _ => anyhow::bail!("Invalid duration unit: {}", unit),
        };

        Ok(seconds)
    }

    /// Get access token expiry in seconds
    pub fn access_token_expiry_seconds(&self) -> Result<i64> {
        self.parse_duration(&self.jwt_access_expiry)
    }

    /// Get refresh token expiry in seconds
    pub fn refresh_token_expiry_seconds(&self) -> Result<i64> {
        self.parse_duration(&self.jwt_refresh_expiry)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_duration() {
        let config = Config {
            host: "".to_string(),
            port: 0,
            database_url: "".to_string(),
            jwt_secret: "".to_string(),
            jwt_access_expiry: "15m".to_string(),
            jwt_refresh_expiry: "7d".to_string(),
            storage_path: "".to_string(),
            max_upload_size: 0,
            cors_origin: "".to_string(),
        };

        assert_eq!(config.parse_duration("30s").unwrap(), 30);
        assert_eq!(config.parse_duration("15m").unwrap(), 900);
        assert_eq!(config.parse_duration("2h").unwrap(), 7200);
        assert_eq!(config.parse_duration("7d").unwrap(), 604800);
    }
}
