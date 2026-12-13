-- 016: add an independent IP-level login throttle in addition to account-level throttling.
ALTER TABLE api_rate_limits DROP CONSTRAINT IF EXISTS api_rate_limits_scope_check;
ALTER TABLE api_rate_limits ADD CONSTRAINT api_rate_limits_scope_check
  CHECK (scope IN ('login','login_ip','register','admin_claim'));
INSERT INTO schema_migrations(version) VALUES ('016_login_ip_rate_limit')
ON CONFLICT(version) DO NOTHING;
