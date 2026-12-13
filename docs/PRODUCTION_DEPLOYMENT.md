# Despliegue de Tapachula Store sin dependencia de Vercel

## Runtime y construcción

- Node.js 22 LTS.
- PostgreSQL 18 administrado por Neon.
- Express sirve la API y el contenido estático de Vite en el mismo origen.
- No se requiere Vercel Functions ni variables VERCEL.
- El proceso escucha en 0.0.0.0 y usa PORT del alojamiento.

## Variables requeridas

Configura estos secretos directamente en el alojamiento. No los guardes en GitHub, en el frontend ni en cookies.

| Variable | Requisito |
|---|---|
| DATABASE_URL | Cadena TLS de Neon para tapachula_runtime, en la rama productiva. |
| SESSION_SECRET | Secreto aleatorio de al menos 32 caracteres. Mantenerlo estable; cambiarlo invalida sesiones/códigos cifrados y limitadores existentes. |
| OWNER_BOOTSTRAP_TOKEN | Token aleatorio de un solo uso para crear la primera cuenta propietaria. Retirarlo después del alta inicial. |
| APP_URL | URL HTTPS pública final. |
| NODE_ENV | production. |
| HOST | 0.0.0.0. |
| PORT | Puerto asignado por el proveedor. |

Si se usa un proxy inverso propio que sobrescribe de forma confiable X-Forwarded-*, configura TRUST_PROXY_HOPS con el número exacto de saltos administrados. No confíes en encabezados de proxy enviados directamente por clientes.

Conekta y el correo de recuperación permanecen deshabilitados mientras no se configuren sus claves privadas y dominios de remitente.

## Comandos

```sh
npm ci
npm run lint
npm run build
npm start
```

El health check es GET /api/health. Debe responder ok: true y database: connected. El alojamiento debe finalizar HTTPS antes de permitir sesiones de usuarios.

## Neon y permisos

No conectes el proceso web con neondb_owner ni con el rol administrador. Usa un rol de ejecución read_write limitado a la base y esquema de la aplicación. El backend debe ser la única capa que acceda a datos privados. No publiques DATABASE_URL ni abras las tablas a PUBLIC.

La primera cuenta propietaria se crea mediante el flujo de configuración inicial con OWNER_BOOTSTRAP_TOKEN. Después del alta, elimina ese secreto del entorno del alojamiento.

## Puesta en marcha comercial

Antes de anunciar disponibilidad:
1. Crear la cuenta propietaria y verificar los controles de seguridad.
2. Registrar proveedores reales y comprobar sus costos y existencias.
3. Publicar desde el panel propietario únicamente las fichas que tengan fotografía, compatibilidad, precio público y existencia real.
4. Configurar tarifas de instalación en el Centro de precios. Si no hay tarifa publicada, el checkout no ofrecerá una instalación inventada.
5. Probar una orden de transferencia de importe bajo en un circuito controlado, verificar el depósito real y cancelar/liberar pedidos de prueba.
6. Configurar aviso de privacidad, términos, políticas de cancelación/garantía y el contacto de atención.
7. Verificar el dominio, HTTPS, respaldos, alertas y el plan de capacidad del alojamiento.

El checkout inicial registra la orden con pago pendiente y solicita instrucciones bancarias al negocio. No acredita una transferencia automáticamente. El administrador comprueba el depósito real y registra su referencia antes de que la orden pase a preparación.

## Archivos e imágenes

Las imágenes promocionales de Apple enlazan a la tienda oficial; no son productos vendidos por Tapachula Store. Las imágenes de modelos de iPhone servidas por /api/iphone-image/:model todavía necesitan ser archivadas y verificadas como WebP local antes de quitar completamente la dependencia de la CDN externa. No declares ese catálogo de imágenes como autónomo hasta completar esa tarea.