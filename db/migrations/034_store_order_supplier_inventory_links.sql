-- 034: link store orders to supplier inventory for batteries and backglass.
-- The listing remains independent from supplier stock. Order lines keep immutable
-- product names/prices and the exact supplier inventory allocation used at checkout.
BEGIN;

ALTER TABLE store_order_lines
  ADD COLUMN IF NOT EXISTS battery_product_id uuid
    REFERENCES store_battery_products(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS backglass_product_id uuid
    REFERENCES store_backglass_products(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS battery_supplier_inventory_id uuid
    REFERENCES supplier_battery_inventory(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS backglass_supplier_inventory_id uuid
    REFERENCES supplier_backglass_inventory(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS store_order_lines_battery_product_idx
  ON store_order_lines(battery_product_id);
CREATE INDEX IF NOT EXISTS store_order_lines_backglass_product_idx
  ON store_order_lines(backglass_product_id);
CREATE INDEX IF NOT EXISTS store_order_lines_battery_inventory_idx
  ON store_order_lines(battery_supplier_inventory_id);
CREATE INDEX IF NOT EXISTS store_order_lines_backglass_inventory_idx
  ON store_order_lines(backglass_supplier_inventory_id);

INSERT INTO schema_migrations(version)
VALUES ('034_store_order_supplier_inventory_links')
ON CONFLICT (version) DO NOTHING;

COMMIT;
