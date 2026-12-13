-- 031: complete public device catalogue for every supported iPhone model.
-- These are catalogue options only. They do not create supplier stock, public prices,
-- or published listings. Admin controls price and publication; supplier offers determine live stock.
BEGIN;

INSERT INTO store_backglass_products(device_model_id,device_model,color_name)
SELECT m.id,m.display_name,v.color_name
FROM (VALUES
  ('iPhone 11','Negro'),('iPhone 11','Verde'),('iPhone 11','Amarillo'),('iPhone 11','Morado'),('iPhone 11','(PRODUCT)RED'),('iPhone 11','Blanco'),
  ('iPhone 11 Pro','Oro'),('iPhone 11 Pro','Gris espacial'),('iPhone 11 Pro','Plata'),('iPhone 11 Pro','Verde medianoche'),
  ('iPhone 11 Pro Max','Oro'),('iPhone 11 Pro Max','Gris espacial'),('iPhone 11 Pro Max','Plata'),('iPhone 11 Pro Max','Verde medianoche'),
  ('iPhone SE (2.ª generación)','Negro'),('iPhone SE (2.ª generación)','Blanco'),('iPhone SE (2.ª generación)','(PRODUCT)RED'),
  ('iPhone 12 mini','Negro'),('iPhone 12 mini','Blanco'),('iPhone 12 mini','(PRODUCT)RED'),('iPhone 12 mini','Verde'),('iPhone 12 mini','Azul'),('iPhone 12 mini','Morado'),
  ('iPhone 12','Negro'),('iPhone 12','Blanco'),('iPhone 12','(PRODUCT)RED'),('iPhone 12','Verde'),('iPhone 12','Azul'),('iPhone 12','Morado'),
  ('iPhone 12 Pro','Plata'),('iPhone 12 Pro','Grafito'),('iPhone 12 Pro','Oro'),('iPhone 12 Pro','Azul pacífico'),
  ('iPhone 12 Pro Max','Plata'),('iPhone 12 Pro Max','Grafito'),('iPhone 12 Pro Max','Oro'),('iPhone 12 Pro Max','Azul pacífico'),
  ('iPhone 13 mini','(PRODUCT)RED'),('iPhone 13 mini','Blanco estelar'),('iPhone 13 mini','Medianoche'),('iPhone 13 mini','Azul'),('iPhone 13 mini','Rosa'),('iPhone 13 mini','Verde'),
  ('iPhone 13','(PRODUCT)RED'),('iPhone 13','Blanco estelar'),('iPhone 13','Medianoche'),('iPhone 13','Azul'),('iPhone 13','Rosa'),('iPhone 13','Verde'),
  ('iPhone 13 Pro','Grafito'),('iPhone 13 Pro','Oro'),('iPhone 13 Pro','Plata'),('iPhone 13 Pro','Azul Sierra'),('iPhone 13 Pro','Verde alpino'),
  ('iPhone SE (3.ª generación)','(PRODUCT)RED'),('iPhone SE (3.ª generación)','Blanco estelar'),('iPhone SE (3.ª generación)','Medianoche'),
  ('iPhone 17e','Negro'),('iPhone 17e','Blanco'),('iPhone 17e','Rosa pálido'),
  ('iPhone 17','Negro'),('iPhone 17','Blanco'),('iPhone 17','Azul neblina'),('iPhone 17','Salvia'),('iPhone 17','Lavanda'),
  ('iPhone Air','Negro espacial'),('iPhone Air','Blanco nube'),('iPhone Air','Oro claro'),('iPhone Air','Azul cielo'),
  ('iPhone 17 Pro','Plata'),('iPhone 17 Pro','Naranja cósmico'),('iPhone 17 Pro','Azul profundo'),
  ('iPhone 17 Pro Max','Plata'),('iPhone 17 Pro Max','Naranja cósmico'),('iPhone 17 Pro Max','Azul profundo'),
  ('iPhone 18 Pro','Negro'),('iPhone 18 Pro','Plata'),('iPhone 18 Pro','Glaciar'),('iPhone 18 Pro','Borgoña'),
  ('iPhone 18 Pro Max','Negro'),('iPhone 18 Pro Max','Plata'),('iPhone 18 Pro Max','Glaciar'),('iPhone 18 Pro Max','Borgoña')
) AS v(model_name,color_name)
JOIN apple_device_models m ON lower(m.display_name)=lower(v.model_name) AND m.is_active=true
ON CONFLICT(device_model_id,color_name) DO NOTHING;

INSERT INTO store_battery_products(device_model_id,device_model,device_model_key,battery_type)
SELECT m.id,m.display_name,m.model_key,t.battery_type
FROM apple_device_models m
JOIN (VALUES ('iPhone SE (2.ª generación)'),('iPhone SE (3.ª generación)')) AS se(model_name)
  ON lower(m.display_name)=lower(se.model_name)
CROSS JOIN (VALUES ('generic'),('original_new')) AS t(battery_type)
ON CONFLICT(device_model_id,battery_type) DO NOTHING;

INSERT INTO schema_migrations(version)
VALUES ('031_complete_public_device_catalog')
ON CONFLICT (version) DO NOTHING;

COMMIT;
