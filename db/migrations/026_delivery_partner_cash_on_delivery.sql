-- 026: cash-on-delivery repair workflow financed by delivery partners.
-- Additive migration. Existing prepaid repair orders keep their current behavior.

ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check
  CHECK (role IN ('admin','customer','technician','supplier','delivery_partner'));

ALTER TABLE repair_orders
  ADD COLUMN IF NOT EXISTS payment_mode text NOT NULL DEFAULT 'prepaid',
  ADD COLUMN IF NOT EXISTS customer_approved_at timestamptz;

ALTER TABLE repair_orders DROP CONSTRAINT IF EXISTS repair_orders_payment_mode_check;
ALTER TABLE repair_orders ADD CONSTRAINT repair_orders_payment_mode_check
  CHECK (payment_mode IN ('prepaid','cash_on_delivery'));

ALTER TABLE repair_orders DROP CONSTRAINT IF EXISTS repair_orders_status_check;
ALTER TABLE repair_orders ADD CONSTRAINT repair_orders_status_check
  CHECK (status = ANY (ARRAY[
    'quote_pending','awaiting_payment','customer_approved','awaiting_delivery_advance',
    'paid','assigned','repairing','ready','delivered','cancelled','warranty_review'
  ]));

CREATE TABLE IF NOT EXISTS delivery_partner_accounts (
  user_id uuid PRIMARY KEY REFERENCES app_users(id) ON DELETE RESTRICT,
  capital_limit_mxn numeric(12,2) NOT NULL DEFAULT 0 CHECK (capital_limit_mxn >= 0),
  reserved_capital_mxn numeric(12,2) NOT NULL DEFAULT 0 CHECK (reserved_capital_mxn >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_partner_reserved_within_limit CHECK (reserved_capital_mxn <= capital_limit_mxn)
);

CREATE TABLE IF NOT EXISTS repair_delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_order_id uuid NOT NULL UNIQUE REFERENCES repair_orders(id) ON DELETE RESTRICT,
  delivery_partner_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'awaiting_advance'
    CHECK (status IN (
      'awaiting_advance','advance_submitted','pickup_pending','picked_up',
      'awaiting_technician_receipt','at_technician','repairing','ready_for_return',
      'returning','delivered_pending_customer','awaiting_settlement','settlement_submitted',
      'settled','cancelled'
    )),
  advance_amount_mxn numeric(12,2) NOT NULL CHECK (advance_amount_mxn >= 0),
  advance_submitted_amount_mxn numeric(12,2) CHECK (advance_submitted_amount_mxn IS NULL OR advance_submitted_amount_mxn >= 0),
  advance_reference text,
  advance_submitted_at timestamptz,
  advance_verified_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  advance_verified_at timestamptz,
  customer_name_snapshot text NOT NULL,
  customer_phone text NOT NULL,
  pickup_address text NOT NULL,
  pickup_city text NOT NULL DEFAULT 'Tapachula',
  pickup_postal_code text,
  customer_delivery_note text,
  collected_amount_mxn numeric(12,2) CHECK (collected_amount_mxn IS NULL OR collected_amount_mxn >= 0),
  collection_method text CHECK (collection_method IS NULL OR collection_method IN ('cash','transfer')),
  collection_reference text,
  collected_at timestamptz,
  store_settlement_amount_mxn numeric(12,2) CHECK (store_settlement_amount_mxn IS NULL OR store_settlement_amount_mxn >= 0),
  settlement_reference text,
  settlement_submitted_at timestamptz,
  settlement_verified_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  settlement_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repair_delivery_assignments_partner_status_idx
  ON repair_delivery_assignments(delivery_partner_user_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS repair_delivery_assignments_status_idx
  ON repair_delivery_assignments(status,updated_at DESC);

CREATE TABLE IF NOT EXISTS delivery_partner_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_partner_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  assignment_id uuid REFERENCES repair_delivery_assignments(id) ON DELETE RESTRICT,
  repair_order_id uuid REFERENCES repair_orders(id) ON DELETE RESTRICT,
  movement_type text NOT NULL CHECK (movement_type IN (
    'capital_reserved','advance_submitted','advance_verified','customer_collected',
    'capital_released','store_settlement_submitted','store_settlement_verified','capital_limit_changed'
  )),
  amount_mxn numeric(12,2) NOT NULL CHECK (amount_mxn >= 0),
  payment_reference text,
  note text,
  actor_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_partner_ledger_partner_recent_idx
  ON delivery_partner_ledger(delivery_partner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS delivery_partner_ledger_assignment_idx
  ON delivery_partner_ledger(assignment_id,created_at DESC);

-- Private evidence images are stored in the database and served only after role checks.
-- Client-side compression and the API enforce a 1.2 MB per-image ceiling.
CREATE TABLE IF NOT EXISTS delivery_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES repair_delivery_assignments(id) ON DELETE RESTRICT,
  evidence_type text NOT NULL CHECK (evidence_type IN (
    'advance_transfer','device_pickup','technician_handover',
    'technician_receipt','ready_device_pickup','customer_delivery','store_settlement'
  )),
  actor_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  actor_role text NOT NULL CHECK (actor_role IN ('admin','delivery_partner','technician')),
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 1258291),
  image_data bytea NOT NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_evidence_assignment_recent_idx
  ON delivery_evidence(assignment_id,evidence_type,created_at DESC);

INSERT INTO schema_migrations(version) VALUES ('026_delivery_partner_cash_on_delivery')
ON CONFLICT (version) DO NOTHING;
