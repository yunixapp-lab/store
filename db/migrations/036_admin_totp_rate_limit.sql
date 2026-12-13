-- 036: independent rate limiting for TOTP enrollment and step-up verification.
BEGIN;
ALTER TABLE api_rate_limits
  DROP CONSTRAINT IF EXISTS api_rate_limits_scope_check;
ALTER TABLE api_rate_limits
  ADD CONSTRAINT api_rate_limits_scope_check
  CHECK (scope IN ('login','login_ip','register','admin_claim','admin_recovery','admin_totp'));
INSERT INTO schema_migrations(version)
VALUES ('036_admin_totp_rate_limit')
ON CONFLICT(version) DO NOTHING;
COMMIT;
