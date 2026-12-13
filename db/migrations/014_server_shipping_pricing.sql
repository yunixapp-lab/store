-- 014: authoritative server-side shipping and repair pickup pricing.
CREATE TABLE IF NOT EXISTS store_shipping_settings (
  id text PRIMARY KEY CHECK (id='default'),
  config jsonb NOT NULL,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO store_shipping_settings(id,config)
VALUES (
  'default',
  '{
    "express24hEnabled":true,
    "express24hLabel":"Envío en 24 horas",
    "express24hPriceMxn":150,
    "express24hFreeThresholdMxn":1000,
    "tapachula1hEnabled":true,
    "tapachula1hLabel":"Recíbelo en 1 hora en Tapachula",
    "tapachulaMaxAutoKm":10,
    "distanceTiers":[
      {"id":"tier-3km","label":"Hasta 3 km","maxKm":3,"priceMxn":50},
      {"id":"tier-5km","label":"De 3.1 a 5 km","maxKm":5,"priceMxn":60},
      {"id":"tier-10km","label":"De 6 a 10 km","maxKm":10,"priceMxn":100}
    ],
    "repairPickupReturnFeeMxn":100,
    "repairPickupReturnFreeThresholdMxn":2000
  }'::jsonb
)
ON CONFLICT(id) DO NOTHING;
INSERT INTO schema_migrations(version) VALUES ('014_server_shipping_pricing')
ON CONFLICT(version) DO NOTHING;
