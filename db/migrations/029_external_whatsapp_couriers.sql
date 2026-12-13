-- 029: external WhatsApp couriers managed exclusively by Tapachula Store.
-- Legacy partner accounts, assignments and ledger rows remain intact for audit history.
ALTER TABLE repair_delivery_assignments
  ALTER COLUMN delivery_partner_user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS courier_name text,
  ADD COLUMN IF NOT EXISTS courier_phone text,
  ADD COLUMN IF NOT EXISTS pickup_zone text,
  ADD COLUMN IF NOT EXISTS whatsapp_posted_at timestamptz,
  ADD COLUMN IF NOT EXISTS courier_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS advance_payment_method text,
  ADD COLUMN IF NOT EXISTS advance_notes text,
  ADD COLUMN IF NOT EXISTS settlement_method text;

ALTER TABLE repair_delivery_assignments
  DROP CONSTRAINT IF EXISTS repair_delivery_advance_payment_method_check,
  ADD CONSTRAINT repair_delivery_advance_payment_method_check
    CHECK (advance_payment_method IS NULL OR advance_payment_method IN ('cash','transfer')),
  DROP CONSTRAINT IF EXISTS repair_delivery_settlement_method_check,
  ADD CONSTRAINT repair_delivery_settlement_method_check
    CHECK (settlement_method IS NULL OR settlement_method IN ('cash','transfer'));

CREATE INDEX IF NOT EXISTS repair_delivery_assignments_courier_recent_idx
  ON repair_delivery_assignments(courier_name,updated_at DESC)
  WHERE courier_name IS NOT NULL;

-- Disable any legacy app access without deleting the user or financial history.
UPDATE app_users SET is_active=false
WHERE role='delivery_partner' AND is_active=true;

UPDATE app_sessions SET revoked_at=now()
WHERE revoked_at IS NULL
  AND user_id IN (SELECT id FROM app_users WHERE role='delivery_partner');

INSERT INTO schema_migrations(version) VALUES ('029_external_whatsapp_couriers')
ON CONFLICT (version) DO NOTHING;
