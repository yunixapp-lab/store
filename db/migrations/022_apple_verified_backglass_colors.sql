BEGIN;
UPDATE store_backglass_products SET status='archived',updated_at=now()
WHERE device_model NOT IN ('iPhone 13 Pro Max','iPhone 14','iPhone 14 Plus','iPhone 14 Pro','iPhone 14 Pro Max','iPhone 15','iPhone 15 Plus','iPhone 15 Pro','iPhone 15 Pro Max','iPhone 16e','iPhone 16','iPhone 16 Plus','iPhone 16 Pro','iPhone 16 Pro Max');
UPDATE store_backglass_products p SET color_name=v.new_color,updated_at=now()
FROM (VALUES
 ('iPhone 13 Pro Max','Azul sierra','Azul Sierra'),
 ('iPhone 14','Rojo','(PRODUCT)RED'),('iPhone 14','Blanco estrella','Blanco estelar'),('iPhone 14','Medianoche','Azul medianoche'),
 ('iPhone 14 Plus','Rojo','(PRODUCT)RED'),('iPhone 14 Plus','Blanco estrella','Blanco estelar'),('iPhone 14 Plus','Medianoche','Azul medianoche')
) AS v(model_name,old_color,new_color)
WHERE p.device_model=v.model_name AND p.color_name=v.old_color;
INSERT INTO store_backglass_products(device_model_id,device_model,color_name,status)
SELECT m.id,m.display_name,v.color_name,'pending'
FROM (VALUES ('iPhone 13 Pro Max','Grafito'),
('iPhone 13 Pro Max','Oro'),
('iPhone 13 Pro Max','Plata'),
('iPhone 13 Pro Max','Azul Sierra'),
('iPhone 13 Pro Max','Verde alpino'),
('iPhone 14','Azul medianoche'),
('iPhone 14','Blanco estelar'),
('iPhone 14','(PRODUCT)RED'),
('iPhone 14','Azul'),
('iPhone 14','Morado'),
('iPhone 14','Amarillo'),
('iPhone 14 Plus','Azul medianoche'),
('iPhone 14 Plus','Blanco estelar'),
('iPhone 14 Plus','(PRODUCT)RED'),
('iPhone 14 Plus','Azul'),
('iPhone 14 Plus','Morado'),
('iPhone 14 Plus','Amarillo'),
('iPhone 14 Pro','Plata'),
('iPhone 14 Pro','Oro'),
('iPhone 14 Pro','Negro espacial'),
('iPhone 14 Pro','Morado oscuro'),
('iPhone 14 Pro Max','Plata'),
('iPhone 14 Pro Max','Oro'),
('iPhone 14 Pro Max','Negro espacial'),
('iPhone 14 Pro Max','Morado oscuro'),
('iPhone 15','Negro'),
('iPhone 15','Azul'),
('iPhone 15','Verde'),
('iPhone 15','Amarillo'),
('iPhone 15','Rosa'),
('iPhone 15 Plus','Negro'),
('iPhone 15 Plus','Azul'),
('iPhone 15 Plus','Verde'),
('iPhone 15 Plus','Amarillo'),
('iPhone 15 Plus','Rosa'),
('iPhone 15 Pro','Titanio negro'),
('iPhone 15 Pro','Titanio blanco'),
('iPhone 15 Pro','Titanio azul'),
('iPhone 15 Pro','Titanio natural'),
('iPhone 15 Pro Max','Titanio negro'),
('iPhone 15 Pro Max','Titanio blanco'),
('iPhone 15 Pro Max','Titanio azul'),
('iPhone 15 Pro Max','Titanio natural'),
('iPhone 16e','Negro'),
('iPhone 16e','Blanco'),
('iPhone 16','Negro'),
('iPhone 16','Blanco'),
('iPhone 16','Rosa'),
('iPhone 16','Verde azulado'),
('iPhone 16','Ultramarino'),
('iPhone 16 Plus','Negro'),
('iPhone 16 Plus','Blanco'),
('iPhone 16 Plus','Rosa'),
('iPhone 16 Plus','Verde azulado'),
('iPhone 16 Plus','Ultramarino'),
('iPhone 16 Pro','Titanio negro'),
('iPhone 16 Pro','Titanio blanco'),
('iPhone 16 Pro','Titanio natural'),
('iPhone 16 Pro','Titanio del desierto'),
('iPhone 16 Pro Max','Titanio negro'),
('iPhone 16 Pro Max','Titanio blanco'),
('iPhone 16 Pro Max','Titanio natural'),
('iPhone 16 Pro Max','Titanio del desierto')) AS v(model_name,color_name)
JOIN apple_device_models m ON lower(m.display_name)=lower(v.model_name) AND m.is_active=true
ON CONFLICT(device_model_id,color_name) DO UPDATE SET device_model=EXCLUDED.device_model,status='pending',updated_at=now();
UPDATE store_backglass_products SET status='archived',updated_at=now()
WHERE device_model NOT IN ('iPhone 13 Pro Max','iPhone 14','iPhone 14 Plus','iPhone 14 Pro','iPhone 14 Pro Max','iPhone 15','iPhone 15 Plus','iPhone 15 Pro','iPhone 15 Pro Max','iPhone 16e','iPhone 16','iPhone 16 Plus','iPhone 16 Pro','iPhone 16 Pro Max');
INSERT INTO schema_migrations(version) VALUES('022_apple_verified_backglass_colors') ON CONFLICT(version) DO NOTHING;
COMMIT;