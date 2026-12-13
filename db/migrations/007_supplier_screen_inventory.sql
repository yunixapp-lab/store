-- 007_supplier_screen_inventory.sql
-- Development inventory for supplier-priced screen variants and owner-managed storefront listings.
-- Supplier cost remains on supplier_screen_inventory and is never selected by public endpoints.

CREATE TABLE IF NOT EXISTS supplier_screen_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  device_model text NOT NULL,
  device_model_key text NOT NULL,
  screen_type text NOT NULL CHECK (screen_type IN ('incell', 'oled', 'soft_oled', 'remanufactured')),
  supplier_sku text,
  supplier_cost numeric(12,2) NOT NULL CHECK (supplier_cost >= 0),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_screen_inventory_supplier_model_type_uq
    UNIQUE (supplier_user_id, device_model_key, screen_type)
);

CREATE INDEX IF NOT EXISTS supplier_screen_inventory_model_idx
  ON supplier_screen_inventory (device_model_key, screen_type, is_active, quantity);

CREATE INDEX IF NOT EXISTS supplier_screen_inventory_supplier_idx
  ON supplier_screen_inventory (supplier_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS store_screen_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id uuid NOT NULL UNIQUE REFERENCES supplier_screen_inventory(id) ON DELETE RESTRICT,
  store_title text NOT NULL DEFAULT '',
  sales_description text NOT NULL DEFAULT '',
  image_url text,
  sale_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  published boolean NOT NULL DEFAULT false,
  published_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_screen_listings_published_content_check CHECK (
    NOT published OR (
      length(btrim(store_title)) > 0
      AND length(btrim(sales_description)) > 0
      AND image_url IS NOT NULL
      AND length(btrim(image_url)) > 0
      AND sale_price > 0
    )
  )
);

CREATE INDEX IF NOT EXISTS store_screen_listings_public_idx
  ON store_screen_listings (published, updated_at DESC);

CREATE TABLE IF NOT EXISTS screen_inventory_events (
  id bigserial PRIMARY KEY,
  inventory_id uuid NOT NULL REFERENCES supplier_screen_inventory(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'supplier')),
  event_type text NOT NULL,
  event_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS screen_inventory_events_inventory_idx
  ON screen_inventory_events (inventory_id, created_at DESC);

INSERT INTO schema_migrations(version)
VALUES ('007_supplier_screen_inventory')
ON CONFLICT (version) DO NOTHING;