-- 009: generic, authenticated external API integration foundation.
-- Incoming payloads are stored as pending events; no source-specific product schema is assumed.
CREATE TABLE IF NOT EXISTS external_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  credential_hash text NOT NULL UNIQUE,
  credential_prefix text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['events:write']::text[],
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES app_users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS external_integrations_owner_idx
  ON external_integrations(owner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS external_integrations_active_idx
  ON external_integrations(status,expires_at) WHERE status='active';

CREATE TABLE IF NOT EXISTS external_integration_syncs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES external_integrations(id) ON DELETE CASCADE,
  external_batch_id text,
  received_count integer NOT NULL DEFAULT 0 CHECK (received_count >= 0),
  accepted_count integer NOT NULL DEFAULT 0 CHECK (accepted_count >= 0),
  duplicate_count integer NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS external_integration_syncs_recent_idx
  ON external_integration_syncs(integration_id,started_at DESC);

CREATE TABLE IF NOT EXISTS external_integration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES external_integrations(id) ON DELETE CASCADE,
  sync_id uuid NOT NULL REFERENCES external_integration_syncs(id) ON DELETE CASCADE,
  external_event_id text NOT NULL CHECK (length(external_event_id) BETWEEN 1 AND 180),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 120),
  occurred_at timestamptz,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_error text,
  CONSTRAINT external_integration_events_idempotency_uq UNIQUE (integration_id,external_event_id)
);
CREATE INDEX IF NOT EXISTS external_integration_events_queue_idx
  ON external_integration_events(status,received_at ASC);
CREATE INDEX IF NOT EXISTS external_integration_events_integration_idx
  ON external_integration_events(integration_id,received_at DESC);

INSERT INTO schema_migrations(version)
VALUES ('009_external_api_foundation')
ON CONFLICT (version) DO NOTHING;
