-- 019: preserve canonical screen product identity through cart catalog sync and order snapshots.
ALTER TABLE store_catalog_products
  ADD COLUMN IF NOT EXISTS screen_product_id uuid REFERENCES store_screen_products(id) ON DELETE RESTRICT;
ALTER TABLE store_order_lines
  ADD COLUMN IF NOT EXISTS screen_product_id uuid REFERENCES store_screen_products(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS store_catalog_products_screen_product_idx ON store_catalog_products(screen_product_id);
CREATE INDEX IF NOT EXISTS store_order_lines_screen_product_idx ON store_order_lines(screen_product_id);
INSERT INTO schema_migrations(version) VALUES ('019_order_screen_product_link') ON CONFLICT (version) DO NOTHING;