-- 033: restore the verified colour variants of the iPhone 13 family.
-- Migration 022 had archived these rows before the complete model catalogue was introduced.
BEGIN;
UPDATE store_backglass_products p
SET status='pending',updated_at=now()
FROM (VALUES
  ('iPhone 13','(PRODUCT)RED'),
  ('iPhone 13','Blanco estelar'),
  ('iPhone 13','Medianoche'),
  ('iPhone 13','Azul'),
  ('iPhone 13','Rosa'),
  ('iPhone 13','Verde'),
  ('iPhone 13 mini','(PRODUCT)RED'),
  ('iPhone 13 mini','Blanco estelar'),
  ('iPhone 13 mini','Medianoche'),
  ('iPhone 13 mini','Azul'),
  ('iPhone 13 mini','Rosa'),
  ('iPhone 13 mini','Verde'),
  ('iPhone 13 Pro','Grafito'),
  ('iPhone 13 Pro','Oro'),
  ('iPhone 13 Pro','Plata'),
  ('iPhone 13 Pro','Azul sierra'),
  ('iPhone 13 Pro','Verde alpino')
) AS v(model_name,color_name)
WHERE p.device_model=v.model_name AND p.color_name=v.color_name AND p.status='archived';

-- Keep one canonical spelling for the Sierra Blue finish; the duplicate has no supplier inventory.
UPDATE store_backglass_products
SET status='archived',updated_at=now()
WHERE device_model='iPhone 13 Pro' AND color_name='Azul sierra'
  AND EXISTS (
    SELECT 1 FROM store_backglass_products canonical
    WHERE canonical.device_model='iPhone 13 Pro' AND canonical.color_name='Azul Sierra'
  );

INSERT INTO schema_migrations(version)
VALUES('033_restore_iphone13_backglass_catalog')
ON CONFLICT(version) DO NOTHING;
COMMIT;
