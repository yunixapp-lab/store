# Conekta BNPL — preparación de integración

Esta integración prepara Crédito Directo (BNPL) de Conekta para Tapachula Store. No activa cobros por sí sola. El checkout solo muestra financiamiento cuando el comercio está aprobado, el proveedor está activo en Conekta y el servidor tiene las credenciales, el webhook y el modo configurados.

## Flujo implementado

1. El cliente elige un proveedor que el backend informa como habilitado.
2. El backend valida catálogo, existencia, dirección, importe y envío desde Neon.
3. El backend crea la orden en Conekta con `POST https://api.conekta.io/orders`, `charges[0].payment_method.type=bnpl` y el `product_type` seleccionado.
4. Conekta responde con `charges.data[0].payment_method.redirect_url`; el navegador redirige al proveedor.
5. El proveedor evalúa al cliente. Tapachula Store no captura documentos ni decisiones de crédito.
6. El cliente vuelve a `/pago-conekta?order=...`. Esa página consulta el estado privado del pedido; el parámetro de retorno del navegador nunca acredita un pago.
7. Conekta envía eventos a `/api/webhooks/conekta`. El servidor verifica el header `Digest` con RSA-SHA256, valida modo, importe y moneda, procesa eventos con idempotencia y solo `order.paid` marca el pedido como pagado.
8. `order.canceled` y `order.expired` cancelan la orden que continúe pendiente y devuelven las unidades reservadas al inventario.

## Variables de entorno del servidor

Configurar en el entorno de servidor, nunca con prefijo `VITE_` ni en código del navegador:

- `CONEKTA_CHECKOUT_ENABLED=true`
- `CONEKTA_MODE=test` para sandbox; `live` únicamente después de aprobación y certificación.
- `CONEKTA_PRIVATE_API_KEY`: llave privada del modo seleccionado.
- `CONEKTA_WEBHOOK_PUBLIC_KEY`: llave pública RSA que Conekta entrega al crear la webhook key. Guardar saltos de línea como `\n` si el panel de variables no conserva saltos reales.
- `CONEKTA_BNPL_PROVIDERS`: lista separada por comas que refleje exclusivamente los proveedores habilitados en la cuenta: `azteca_bnpl,aplazo_bnpl,coppel_bnpl,creditea_bnpl`.
- `APP_URL`: origen HTTPS canónico de Tapachula Store, sin ruta final.

En producción, el endpoint de configuración no revela proveedores ni muestra financiamiento hasta que el modo sea `live`, el checkout esté habilitado y existan llave privada, llave pública, APP_URL y al menos un proveedor autorizado. El modo de pruebas solo se expone fuera de `NODE_ENV=production`.

## Webhook en Conekta

Registrar esta URL en el panel de Conekta:

`https://TU-DOMINIO/api/webhooks/conekta`

Suscribirse a estos eventos:
- `order.paid`
- `order.pending_payment`
- `order.canceled`
- `order.expired`

Crear una webhook key con el API de Conekta o desde el panel y guardar únicamente su `public_key` en `CONEKTA_WEBHOOK_PUBLIC_KEY`. Conekta conserva la llave privada para firmar notificaciones. Nunca guardar la llave privada de API ni datos de tarjeta en el navegador.

## Migración y Neon

La migración `030_conekta_bnpl_payment_integration.sql` amplía `store_orders` y crea el registro de eventos firmado. Debe aplicarse después de instalar el esquema base y ejecutar las migraciones previas que crean `store_orders`, `store_order_lines` y `schema_migrations`.

Las ramas Neon consultadas para este trabajo no contienen tablas públicas ni `schema_migrations`; por eso la migración se deja versionada en GitHub, pero no se aplica hasta inicializar el esquema base. No ejecutar esta migración aislada.

## Reglas de seguridad y conciliación

- No se confía en la URL de éxito, en parámetros de navegador ni en texto del cliente como prueba de pago.
- No se guardan tarjetas, CVV, identificaciones ni respuestas de evaluación crediticia.
- Los proveedores se obtienen de variables privadas del servidor y deben coincidir con los que Conekta haya activado.
- La creación de órdenes usa `Idempotency-Key` basado en el ID de la orden interna.
- Un error de red o respuesta ambigua deja el pedido pendiente para conciliación; no se marca pagado ni se intenta un segundo cobro automáticamente.
- Los eventos quedan en una tabla de solo inserción y se deduplican por el ID de evento de Conekta.
- El historial de compra se registra únicamente después de recibir y verificar `order.paid`.

## Referencias oficiales

- Crédito Directo, proveedores, `product_type`, `redirect_url` y eventos: https://developers.conekta.com/docs/cargo-%C3%BAnico
- Verificación RSA del header `Digest`: https://developers.conekta.com/docs/autenticaci%C3%B3n-webhooks
- Crear órdenes e Idempotency-Key: https://developers.conekta.com/reference/createorder
- Protección de llaves privadas: https://developers.conekta.com/docs/seguridad-de-tus-api-keys
