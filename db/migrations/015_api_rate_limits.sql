-- 015: database-backed rate limiting for public authentication endpoints.
CREATE TABLE IF NOT EXISTS api_rate_limits (
  scope text NOT NULL CHECK (scope IN ('login','register','admin_claim')),
  key_hash char(64) NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz,
  PRIMARY KEY(scope,key_hash)
);
CREATE INDEX IF NOT EXISTS api_rate_limits_window_idx ON api_rate_limits(window_started_at);
INSERT INTO schema_migrations(version) VALUES ('015_api_rate_limits')
ON CONFLICT(version) DO NOTHING;
