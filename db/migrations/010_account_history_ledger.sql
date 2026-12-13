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
-- Backfill only operations already confirmed by the existing workflow.
INSERT INTO account_history_entries
  (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by,occurred_at)
SELECT r.customer_user_id,'customer','repair','repair_order',r.id,
       r.device_model || ' · ' || r.service_description,1,r.total_amount,
       'legacy_paid_and_customer_delivered',NULL,r.delivered_at
FROM repair_orders r
WHERE r.payment_status='paid' AND r.status='delivered' AND r.delivered_at IS NOT NULL
ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING;

INSERT INTO account_history_entries
  (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by,occurred_at)
SELECT r.assigned_technician_id,'technician','repair','repair_order',r.id,
       r.device_model || ' · ' || r.service_description,1,r.technician_amount,
       'legacy_paid_and_customer_delivered',NULL,r.delivered_at
FROM repair_orders r
WHERE r.payment_status='paid' AND r.status='delivered'
  AND r.delivered_at IS NOT NULL AND r.assigned_technician_id IS NOT NULL
ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING;

INSERT INTO account_history_entries
  (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by,occurred_at)
SELECT o.payee_user_id,'supplier','part_sale','supplier_payment',pe.id,
       pr.part_description,pr.quantity,pe.amount,
       'legacy_supplier_payment_recorded',pe.recorded_by,pe.paid_at
FROM payment_entries pe
JOIN payment_obligations o ON o.id=pe.obligation_id
JOIN part_requests pr ON pr.id=o.part_request_id
WHERE o.payee_role='supplier' AND o.status='paid'
  AND pr.status='paid' AND o.part_request_id IS NOT NULL
ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING;

-- Enforce the verified-write gate after the one-time verified backfill.
CREATE OR REPLACE FUNCTION guard_account_history_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.history_verified', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Account history entries require a verified backend operation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS account_history_verified_insert ON account_history_entries;
CREATE TRIGGER account_history_verified_insert BEFORE INSERT ON account_history_entries
FOR EACH ROW EXECUTE FUNCTION guard_account_history_insert();
DROP TRIGGER IF EXISTS account_history_no_truncate ON account_history_entries;
CREATE TRIGGER account_history_no_truncate BEFORE TRUNCATE ON account_history_entries
FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
