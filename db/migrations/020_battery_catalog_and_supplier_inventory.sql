-- 020: independent battery catalog, supplier offers and owner-managed storefront pricing.
CREATE TABLE IF NOT EXISTS store_battery_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_model_id uuid NOT NULL REFERENCES apple_device_models(id) ON DELETE RESTRICT,
  device_model text NOT NULL,
  device_model_key text NOT NULL,
  battery_type text NOT NULL CHECK (battery_type IN ('generic','original_new','remanufactured')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(device_model_id,battery_type)
);
CREATE INDEX IF NOT EXISTS store_battery_products_model_idx ON store_battery_products(device_model_id,battery_type);
CREATE TABLE IF NOT EXISTS supplier_battery_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  battery_product_id uuid NOT NULL REFERENCES store_battery_products(id) ON DELETE RESTRICT,
  supplier_sku text,
  supplier_cost numeric(12,2) NOT NULL CHECK (supplier_cost >= 0),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(supplier_user_id,battery_product_id)
);
CREATE INDEX IF NOT EXISTS supplier_battery_inventory_supplier_idx ON supplier_battery_inventory(supplier_user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS supplier_battery_inventory_product_idx ON supplier_battery_inventory(battery_product_id,is_active,quantity);
CREATE TABLE IF NOT EXISTS store_battery_product_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES store_battery_products(id) ON DELETE RESTRICT,
  store_title text NOT NULL DEFAULT '',
  sales_description text NOT NULL DEFAULT '',
  image_url text,
  sale_price numeric(12,2) CHECK (sale_price IS NULL OR sale_price >= 0),
  published boolean NOT NULL DEFAULT false,
  published_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT published OR (length(btrim(store_title))>0 AND length(btrim(sales_description))>0 AND image_url IS NOT NULL AND length(btrim(image_url))>0 AND sale_price>0))
);
CREATE INDEX IF NOT EXISTS store_battery_listings_public_idx ON store_battery_product_listings(published,updated_at DESC);
CREATE TABLE IF NOT EXISTS battery_inventory_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id uuid REFERENCES supplier_battery_inventory(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin','supplier')),
  event_type text NOT NULL,
  event_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS battery_inventory_events_inventory_idx ON battery_inventory_events(inventory_id,created_at DESC);
INSERT INTO store_battery_products(device_model_id,device_model,device_model_key,battery_type)
SELECT m.id,m.display_name,m.model_key,t.battery_type
FROM apple_device_models m
CROSS JOIN LATERAL (
  SELECT unnest(CASE WHEN m.generation IN (11,12)
    THEN ARRAY['generic','original_new']::text[]
    ELSE ARRAY['generic','original_new','remanufactured']::text[] END) AS battery_type
) t
WHERE m.generation>=11 AND m.display_name NOT LIKE 'iPhone SE%'
ON CONFLICT(device_model_id,battery_type) DO UPDATE
SET device_model=EXCLUDED.device_model,device_model_key=EXCLUDED.device_model_key,updated_at=now();
INSERT INTO schema_migrations(version) VALUES ('020_battery_catalog_and_supplier_inventory') ON CONFLICT (version) DO NOTHING;