-- 018: explicit last-mile delivery expense for repair profitability.
ALTER TABLE repair_orders
  ADD COLUMN IF NOT EXISTS delivery_driver_amount numeric(12,2) NOT NULL DEFAULT 0
  CHECK (delivery_driver_amount >= 0);
CREATE INDEX IF NOT EXISTS repair_orders_financial_idx ON repair_orders(created_at DESC,status);
INSERT INTO schema_migrations(version) VALUES ('018_repair_delivery_cost') ON CONFLICT (version) DO NOTHING;