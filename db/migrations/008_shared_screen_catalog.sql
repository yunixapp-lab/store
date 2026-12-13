-- 008: shared commercial catalog with independent supplier offers.
CREATE TABLE IF NOT EXISTS store_screen_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_model text NOT NULL,
  device_model_key text NOT NULL,
  screen_type text NOT NULL CHECK (screen_type IN ('incell','oled','soft_oled','remanufactured')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_screen_products_model_type_uq UNIQUE (device_model_key, screen_type)
);
ALTER TABLE supplier_screen_inventory
  ADD COLUMN IF NOT EXISTS store_product_id uuid REFERENCES store_screen_products(id) ON DELETE RESTRICT;
INSERT INTO store_screen_products(device_model,device_model_key,screen_type,status)
SELECT DISTINCT ON (device_model_key,screen_type)
  device_model,device_model_key,screen_type,
  CASE WHEN EXISTS (
    SELECT 1 FROM store_screen_listings l
    JOIN supplier_screen_inventory i2 ON i2.id=l.inventory_id
    WHERE i2.device_model_key=i.device_model_key
      AND i2.screen_type=i.screen_type AND l.published=true
  ) THEN 'active' ELSE 'pending' END
FROM supplier_screen_inventory i
ORDER BY device_model_key,screen_type,created_at ASC
ON CONFLICT (device_model_key,screen_type) DO NOTHING;
UPDATE supplier_screen_inventory i
SET store_product_id=p.id
FROM store_screen_products p
WHERE p.device_model_key=i.device_model_key
  AND p.screen_type=i.screen_type
  AND i.store_product_id IS NULL;
CREATE INDEX IF NOT EXISTS supplier_screen_inventory_product_idx
  ON supplier_screen_inventory(store_product_id,is_active,quantity);
CREATE TABLE IF NOT EXISTS store_screen_product_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES store_screen_products(id) ON DELETE RESTRICT,
  store_title text NOT NULL DEFAULT '',
  sales_description text NOT NULL DEFAULT '',
  image_url text,
  sale_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  published boolean NOT NULL DEFAULT false,
  published_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_screen_product_listings_published_content_check CHECK (
    NOT published OR (length(btrim(store_title))>0 AND length(btrim(sales_description))>0
      AND image_url IS NOT NULL AND length(btrim(image_url))>0 AND sale_price>0)
  )
);
INSERT INTO store_screen_product_listings(product_id,store_title,sales_description,image_url,sale_price,published,published_by)
SELECT DISTINCT ON (i.store_product_id)
  i.store_product_id,l.store_title,l.sales_description,l.image_url,l.sale_price,l.published,l.published_by
FROM supplier_screen_inventory i
JOIN store_screen_listings l ON l.inventory_id=i.id
WHERE i.store_product_id IS NOT NULL
ORDER BY i.store_product_id,l.updated_at DESC
ON CONFLICT (product_id) DO NOTHING;
CREATE INDEX IF NOT EXISTS store_screen_product_listings_public_idx
  ON store_screen_product_listings(published,updated_at DESC);
INSERT INTO schema_migrations(version)
VALUES ('008_shared_screen_catalog')
ON CONFLICT (version) DO NOTHING;