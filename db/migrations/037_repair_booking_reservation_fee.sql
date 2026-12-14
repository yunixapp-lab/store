-- 037: appointment booking and verified reservation deposit for repair-only MVP.
-- The reservation fee is an advance credited against the final repair quote.
BEGIN;

ALTER TABLE repair_orders
  ADD COLUMN IF NOT EXISTS requested_appointment_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_appointment_at timestamptz,
  ADD COLUMN IF NOT EXISTS appointment_status text NOT NULL DEFAULT 'not_requested'
    CHECK (appointment_status IN ('not_requested','requested','confirmed','cancelled','no_show')),
  ADD COLUMN IF NOT EXISTS reservation_fee_amount numeric(10,2) NOT NULL DEFAULT 0
    CHECK (reservation_fee_amount >= 0),
  ADD COLUMN IF NOT EXISTS reservation_fee_status text NOT NULL DEFAULT 'not_required'
    CHECK (reservation_fee_status IN ('not_required','pending','paid','refunded')),
  ADD COLUMN IF NOT EXISTS reservation_fee_reference text,
  ADD COLUMN IF NOT EXISTS reservation_fee_paid_at timestamptz;

CREATE TABLE IF NOT EXISTS repair_booking_settings (
  setting_key text PRIMARY KEY DEFAULT 'default' CHECK (setting_key = 'default'),
  enabled boolean NOT NULL DEFAULT false,
  reservation_fee_mxn numeric(10,2) NOT NULL DEFAULT 0 CHECK (reservation_fee_mxn >= 0),
  min_notice_hours integer NOT NULL DEFAULT 24 CHECK (min_notice_hours BETWEEN 1 AND 168),
  max_advance_days integer NOT NULL DEFAULT 30 CHECK (max_advance_days BETWEEN 1 AND 180),
  updated_by uuid REFERENCES app_users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO repair_booking_settings(setting_key, enabled, reservation_fee_mxn, min_notice_hours, max_advance_days)
VALUES ('default', false, 0, 24, 30)
ON CONFLICT (setting_key) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS repair_orders_reservation_fee_reference_uidx
  ON repair_orders(reservation_fee_reference)
  WHERE reservation_fee_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS repair_orders_appointment_queue_idx
  ON repair_orders(appointment_status, requested_appointment_at)
  WHERE requested_appointment_at IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tapachula_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON repair_booking_settings TO tapachula_runtime;
  END IF;
END $$;

INSERT INTO schema_migrations(version)
VALUES ('037_repair_booking_reservation_fee')
ON CONFLICT (version) DO NOTHING;

COMMIT;
