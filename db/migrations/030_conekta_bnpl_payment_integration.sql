-- 030: Conekta BNPL (Crédito Directo) payment integration.
-- Prerequisite: the base Tapachula Store schema, including store_orders,
-- store_order_lines and schema_migrations, must already be installed.
ALTER TABLE store_orders
  ADD COLUMN IF NOT EXISTS conekta_order_id text,
  ADD COLUMN IF NOT EXISTS conekta_provider text,
  ADD COLUMN IF NOT EXISTS conekta_livemode boolean,
  ADD COLUMN IF NOT EXISTS conekta_checkout_created_at timestamptz;

ALTER TABLE store_orders
  DROP CONSTRAINT IF EXISTS store_orders_payment_method_check,
  ADD CONSTRAINT store_orders_payment_method_check
    CHECK (payment_method IN ('stp','card','conekta_bnpl'));

ALTER TABLE store_orders
  DROP CONSTRAINT IF EXISTS store_orders_conekta_provider_check,
  ADD CONSTRAINT store_orders_conekta_provider_check
    CHECK (conekta_provider IS NULL OR conekta_provider IN (
      'azteca_bnpl','aplazo_bnpl','coppel_bnpl','creditea_bnpl'
    ));

CREATE UNIQUE INDEX IF NOT EXISTS store_orders_conekta_order_uq
  ON store_orders(conekta_order_id)
  WHERE conekta_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS conekta_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conekta_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  conekta_order_id text NOT NULL,
  store_order_id uuid REFERENCES store_orders(id),
  amount_cents bigint,
  currency text,
  livemode boolean NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conekta_webhook_events_order_idx
  ON conekta_webhook_events(conekta_order_id,received_at DESC);
CREATE INDEX IF NOT EXISTS conekta_webhook_events_store_order_idx
  ON conekta_webhook_events(store_order_id,received_at DESC);

CREATE OR REPLACE FUNCTION reject_conekta_webhook_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Conekta webhook event records are append-only';
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS conekta_webhook_events_append_only ON conekta_webhook_events;
CREATE TRIGGER conekta_webhook_events_append_only
BEFORE UPDATE OR DELETE ON conekta_webhook_events
FOR EACH ROW EXECUTE FUNCTION reject_conekta_webhook_event_mutation();

DROP TRIGGER IF EXISTS conekta_webhook_events_no_truncate ON conekta_webhook_events;
CREATE TRIGGER conekta_webhook_events_no_truncate
BEFORE TRUNCATE ON conekta_webhook_events
FOR EACH STATEMENT EXECUTE FUNCTION reject_conekta_webhook_event_mutation();

INSERT INTO schema_migrations(version)
VALUES ('030_conekta_bnpl_payment_integration')
ON CONFLICT (version) DO NOTHING;
