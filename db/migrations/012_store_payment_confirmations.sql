CREATE TABLE IF NOT EXISTS store_order_payment_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES store_orders(id),
  payment_reference text NOT NULL UNIQUE,
  received_amount numeric(12,2) NOT NULL CHECK (received_amount >= 0),
  verified_by uuid NOT NULL REFERENCES app_users(id),
  verified_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION guard_store_payment_confirmation_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.payment_verified', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Payment confirmations require an authorized backend operation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION reject_store_payment_confirmation_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payment confirmation records are immutable';
END;
$$;
DROP TRIGGER IF EXISTS store_payment_confirmation_verified_insert ON store_order_payment_confirmations;
CREATE TRIGGER store_payment_confirmation_verified_insert BEFORE INSERT ON store_order_payment_confirmations
FOR EACH ROW EXECUTE FUNCTION guard_store_payment_confirmation_insert();
DROP TRIGGER IF EXISTS store_payment_confirmation_append_only ON store_order_payment_confirmations;
CREATE TRIGGER store_payment_confirmation_append_only BEFORE UPDATE OR DELETE ON store_order_payment_confirmations
FOR EACH ROW EXECUTE FUNCTION reject_store_payment_confirmation_mutation();
DROP TRIGGER IF EXISTS store_payment_confirmation_no_truncate ON store_order_payment_confirmations;
CREATE TRIGGER store_payment_confirmation_no_truncate BEFORE TRUNCATE ON store_order_payment_confirmations
FOR EACH STATEMENT EXECUTE FUNCTION reject_store_payment_confirmation_mutation();

INSERT INTO schema_migrations(version) VALUES ('012_store_payment_confirmations') ON CONFLICT (version) DO NOTHING;
