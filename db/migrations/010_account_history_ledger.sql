CREATE TABLE IF NOT EXISTS account_history_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_user_id uuid NOT NULL REFERENCES app_users(id),
  subject_role text NOT NULL CHECK (subject_role IN ('customer','technician','supplier')),
  history_type text NOT NULL CHECK (history_type IN ('purchase','repair','part_sale')),
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  item_label text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL DEFAULT 'MXN',
  verification_type text NOT NULL,
  verified_by uuid REFERENCES app_users(id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_user_id, history_type, source_type, source_id)
);
CREATE INDEX IF NOT EXISTS account_history_subject_recent_idx ON account_history_entries(subject_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS account_history_role_recent_idx ON account_history_entries(subject_role, occurred_at DESC);
CREATE INDEX IF NOT EXISTS account_history_type_recent_idx ON account_history_entries(history_type, occurred_at DESC);
DROP TRIGGER IF EXISTS account_history_append_only ON account_history_entries;
CREATE TRIGGER account_history_append_only BEFORE UPDATE OR DELETE ON account_history_entries FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
INSERT INTO schema_migrations(version) VALUES ('010_account_history_ledger') ON CONFLICT (version) DO NOTHING;