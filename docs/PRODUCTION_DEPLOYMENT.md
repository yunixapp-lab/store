# Producción de Tapachula Store

## Modelo de publicación

- La rama `main` es la única rama de lanzamiento.
- GitHub Actions valida `main` y los pull requests dirigidos a `main`; no despliega.
- El repositorio no necesita Vercel ni Vercel Functions. La aplicación corre como un único proceso Node.js + Express y sirve la API y los archivos estáticos desde el mismo origen.
- El despliegue se realiza en un host Node.js 22 o Docker compatible. No se debe conectar una rama conceptual, diseño o preview al entorno público.
- `npm run dev` inicia explícitamente el modo de desarrollo. `npm start` inicia explícitamente producción y se niega a arrancar con variables de producción incompletas.

## Runtime y construcción

- Node.js 22 LTS.
- PostgreSQL administrado por Neon.
- Express sirve la API y el contenido estático de Vite en el mismo origen.
- El proceso escucha en `0.0.0.0` y usa `PORT` del alojamiento.
- El Dockerfile instala dependencias, ejecuta lint/build y arranca el proceso como usuario no privilegiado `node`.

## Variables de entorno

Configura estos valores directamente en el alojamiento. No los guardes en GitHub, el frontend ni cookies.

| Variable | Requisito |
|---|---|
| `DATABASE_URL` | Cadena TLS de Neon de la rama productiva, usando el rol `tapachula_runtime`. |
| `SESSION_SECRET` | Secreto aleatorio de al menos 32 caracteres. Mantenerlo estable; cambiarlo invalida sesiones y datos cifrados existentes. |
| `APP_URL` | Origen público definitivo con HTTPS; no localhost. |
| `NODE_ENV` | El comando `npm start` lo establece en `production`. |
| `HOST` | `0.0.0.0`; es el valor predeterminado del servidor. |
| `PORT` | Puerto asignado por el proveedor; el servidor usa 3000 si no existe. |
| `OWNER_BOOTSTRAP_TOKEN` | Temporal: token aleatorio de un solo uso para crear el primer propietario. Eliminarlo del entorno tras completar el alta. |

Si se usa un proxy inverso propio que sobrescribe de forma confiable `X-Forwarded-*`, configura `TRUST_PROXY_HOPS` con el número exacto de saltos administrados. Déjalo en 0 si no se administra ese proxy. No confíes en encabezados de proxy enviados por clientes.

Conekta y el correo de recuperación permanecen deshabilitados mientras no se configuren claves privadas, remitente verificado y pruebas de webhook/correo.

## Construcción y arranque

```sh
npm ci
npm run lint
npm run test:security
npm run build
npm start
```

El health check es `GET /api/health`. Debe responder `ok: true` y `database: connected`. El host debe finalizar HTTPS antes de permitir sesiones de usuarios. Si falta `DATABASE_URL`, un `SESSION_SECRET` seguro o un `APP_URL` HTTPS, el servidor de producción falla al arrancar en vez de abrir la tienda en modo desarrollo.

## Neon y permisos

No conectes el proceso web con `neondb_owner` ni con el rol administrador. Usa el rol de ejecución `tapachula_runtime`, limitado a los permisos de aplicación. El backend debe ser la única capa que acceda a datos privados. No publiques `DATABASE_URL` ni abras las tablas a `PUBLIC`.

La primera cuenta propietaria se crea mediante el flujo de configuración inicial con `OWNER_BOOTSTRAP_TOKEN`. Después del alta, elimina ese secreto del entorno del alojamiento y configura el segundo factor TOTP desde el panel de seguridad.

## Antes de abrir ventas reales

1. Configurar el host, dominio, HTTPS y secretos.
2. Crear la cuenta propietaria y verificar el inicio de sesión, TOTP y recuperación.
3. Registrar proveedores reales y comprobar costos y existencias.
4. Publicar únicamente fichas que tengan fotografía, compatibilidad, precio público y existencia real.
5. Configurar tarifas de instalación en el Centro de precios. Si no hay tarifa publicada, el checkout no ofrecerá instalación.
6. Configurar instrucciones bancarias reales y probar una orden controlada; verificar el depósito real y cancelar/liberar pedidos de prueba.
7. Completar identidad legal, domicilio, aviso de privacidad, términos, cancelación, garantías y contacto de atención.
8. Verificar respaldos, alertas y capacidad del alojamiento.

El checkout registra la orden como pendiente y no acredita transferencias automáticamente. El administrador comprueba el depósito real y registra su referencia antes de que la orden pase a preparación.

## Imágenes y dependencias externas pendientes

Las imágenes promocionales de Apple enlazan a la tienda oficial; no son productos vendidos por Tapachula Store. Las imágenes de modelos de iPhone servidas por `/api/iphone-image/:model` todavía dependen de una CDN externa y deben archivarse/verificarse como WebP local antes de declarar el catálogo de imágenes autónomo.

## Estado de apertura comercial

El código y las migraciones no sustituyen la configuración operativa: al día de hoy deben quedar configurados el host/dominio, los secretos, el propietario, los proveedores/stock, los precios de instalación y los datos legales/bancarios. No anuncies ventas reales hasta completar esos elementos y ejecutar una prueba de compra completa.
