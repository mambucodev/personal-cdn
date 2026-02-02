-- Add missing index on refresh_tokens.token_hash for faster token lookups
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash);
