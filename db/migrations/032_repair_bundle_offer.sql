-- 032: transparent owner-managed bundle savings for screen + backglass.
-- No discount is advertised until the owner sets a real MXN amount and activates it.
BEGIN;
CREATE TABLE IF NOT EXISTS store_repair_bundle_settings (
  id text PRIMARY KEY CHECK (id='default'),
  screen_backglass_discount_mxn numeric(12,2) NOT NULL DEFAULT 0
    CHECK (screen_backglass_discount_mxn >= 0),
  active boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO store_repair_bundle_settings(id,screen_backglass_discount_mxn,active)
VALUES('default',0,false)
ON CONFLICT(id) DO NOTHING;
INSERT INTO schema_migrations(version)
VALUES('032_repair_bundle_offer')
ON CONFLICT(version) DO NOTHING;
COMMIT;
