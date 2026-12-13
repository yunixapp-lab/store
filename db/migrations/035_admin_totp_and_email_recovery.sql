-- 035: owner TOTP authentication, time-limited admin step-up and email recovery.
BEGIN;

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS admin_totp_secret_encrypted text,
  ADD COLUMN IF NOT EXISTS admin_totp_pending_secret_encrypted text,
  ADD COLUMN IF NOT EXISTS admin_totp_pending_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_totp_enabled_at timestamptz;

ALTER TABLE app_sessions
  ADD COLUMN IF NOT EXISTS admin_step_up_until timestamptz,
  ADD COLUMN IF NOT EXISTS admin_last_totp_step bigint;

CREATE INDEX IF NOT EXISTS app_sessions_admin_step_up_idx
  ON app_sessions(user_id,admin_step_up_until)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS admin_totp_recovery_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  code_hash char(64) NOT NULL,
  request_ip_hash char(64) NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 10),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_totp_recovery_user_recent_idx
  ON admin_totp_recovery_challenges(user_id,created_at DESC);

CREATE INDEX IF NOT EXISTS admin_totp_recovery_expiry_idx
  ON admin_totp_recovery_challenges(expires_at)
  WHERE consumed_at IS NULL;

ALTER TABLE api_rate_limits
  DROP CONSTRAINT IF EXISTS api_rate_limits_scope_check;
ALTER TABLE api_rate_limits
  ADD CONSTRAINT api_rate_limits_scope_check
  CHECK (scope IN ('login','login_ip','register','admin_claim','admin_recovery'));

INSERT INTO schema_migrations(version)
VALUES ('035_admin_totp_and_email_recovery')
ON CONFLICT(version) DO NOTHING;

COMMIT;
