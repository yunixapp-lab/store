BEGIN;
CREATE TABLE IF NOT EXISTS store_service_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('screen_installation','battery_installation','backglass_installation','port_maintenance','technical_service','local_delivery','other')),
  device_model text NOT NULL DEFAULT '',
  variant text NOT NULL DEFAULT '',
  service_name text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_service_prices_unique UNIQUE(category,device_model,variant,service_name)
);
CREATE INDEX IF NOT EXISTS store_service_prices_active_idx
  ON store_service_prices(category,device_model) WHERE is_active=true;
CREATE TABLE IF NOT EXISTS store_price_history (
  id bigserial PRIMARY KEY,
  target_type text NOT NULL CHECK (target_type IN ('screen','battery','backglass','service')),
  target_id uuid NOT NULL,
  old_price numeric(12,2),
  new_price numeric(12,2),
  changed_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_price_history_target_idx
  ON store_price_history(target_type,target_id,changed_at DESC);
INSERT INTO schema_migrations(version)
VALUES('023_central_store_pricing')
ON CONFLICT(version) DO NOTHING;
COMMIT;