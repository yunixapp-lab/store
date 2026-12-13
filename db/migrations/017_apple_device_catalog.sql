-- 017: canonical Apple device catalog, independent from supplier stock and commercial pricing.
CREATE TABLE IF NOT EXISTS apple_device_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_key text NOT NULL UNIQUE,
  display_name text NOT NULL,
  generation integer NOT NULL CHECK (generation BETWEEN 2 AND 18),
  sort_order integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO apple_device_models(model_key,display_name,generation,sort_order,is_active)
VALUES
  ('iphone 11','iPhone 11',11,1,true),
  ('iphone 11 pro','iPhone 11 Pro',11,2,true),
  ('iphone 11 pro max','iPhone 11 Pro Max',11,3,true),
  ('iphone se (2.ª generacion)','iPhone SE (2.ª generación)',2,4,true),
  ('iphone 12 mini','iPhone 12 mini',12,5,true),
  ('iphone 12','iPhone 12',12,6,true),
  ('iphone 12 pro','iPhone 12 Pro',12,7,true),
  ('iphone 12 pro max','iPhone 12 Pro Max',12,8,true),
  ('iphone 13 mini','iPhone 13 mini',13,9,true),
  ('iphone 13','iPhone 13',13,10,true),
  ('iphone 13 pro','iPhone 13 Pro',13,11,true),
  ('iphone 13 pro max','iPhone 13 Pro Max',13,12,true),
  ('iphone se (3.ª generacion)','iPhone SE (3.ª generación)',3,13,true),
  ('iphone 14','iPhone 14',14,14,true),
  ('iphone 14 plus','iPhone 14 Plus',14,15,true),
  ('iphone 14 pro','iPhone 14 Pro',14,16,true),
  ('iphone 14 pro max','iPhone 14 Pro Max',14,17,true),
  ('iphone 15','iPhone 15',15,18,true),
  ('iphone 15 plus','iPhone 15 Plus',15,19,true),
  ('iphone 15 pro','iPhone 15 Pro',15,20,true),
  ('iphone 15 pro max','iPhone 15 Pro Max',15,21,true),
  ('iphone 16e','iPhone 16e',16,22,true),
  ('iphone 16','iPhone 16',16,23,true),
  ('iphone 16 plus','iPhone 16 Plus',16,24,true),
  ('iphone 16 pro','iPhone 16 Pro',16,25,true),
  ('iphone 16 pro max','iPhone 16 Pro Max',16,26,true),
  ('iphone 17e','iPhone 17e',17,27,true),
  ('iphone 17','iPhone 17',17,28,true),
  ('iphone air','iPhone Air',17,29,true),
  ('iphone 17 pro','iPhone 17 Pro',17,30,true),
  ('iphone 17 pro max','iPhone 17 Pro Max',17,31,true),
  ('iphone 18 pro','iPhone 18 Pro',18,32,true),
  ('iphone 18 pro max','iPhone 18 Pro Max',18,33,true)
ON CONFLICT (model_key) DO UPDATE
SET display_name=EXCLUDED.display_name,generation=EXCLUDED.generation,
    sort_order=EXCLUDED.sort_order,is_active=true,updated_at=now();

ALTER TABLE store_screen_products
  ADD COLUMN IF NOT EXISTS device_model_id uuid REFERENCES apple_device_models(id) ON DELETE RESTRICT;
ALTER TABLE supplier_screen_inventory
  ADD COLUMN IF NOT EXISTS device_model_id uuid REFERENCES apple_device_models(id) ON DELETE RESTRICT;

UPDATE store_screen_products p
SET device_model_id=m.id
FROM apple_device_models m
WHERE p.device_model_key=m.model_key AND p.device_model_id IS NULL;

UPDATE supplier_screen_inventory i
SET device_model_id=m.id
FROM apple_device_models m
WHERE i.device_model_key=m.model_key AND i.device_model_id IS NULL;

INSERT INTO store_screen_products(device_model,device_model_key,screen_type,status,device_model_id)
SELECT m.display_name,m.model_key,t.screen_type,'pending',m.id
FROM apple_device_models m
CROSS JOIN (VALUES ('incell'),('oled'),('soft_oled'),('remanufactured')) AS t(screen_type)
WHERE m.is_active=true
ON CONFLICT (device_model_key,screen_type) DO UPDATE
SET device_model_id=EXCLUDED.device_model_id,device_model=EXCLUDED.device_model,updated_at=now();

CREATE INDEX IF NOT EXISTS apple_device_models_active_sort_idx ON apple_device_models(is_active,sort_order);
CREATE INDEX IF NOT EXISTS store_screen_products_model_id_idx ON store_screen_products(device_model_id,screen_type);
CREATE INDEX IF NOT EXISTS supplier_screen_inventory_model_id_idx ON supplier_screen_inventory(device_model_id,supplier_user_id,is_active,quantity);

INSERT INTO schema_migrations(version) VALUES ('017_apple_device_catalog') ON CONFLICT (version) DO NOTHING;