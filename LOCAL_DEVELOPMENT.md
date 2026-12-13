# Desarrollo local con Neon

Este proyecto ya comparte el mismo backend para local y para cualquier host compatible. En local, `npm run dev` sirve la interfaz de Vite y envía las rutas `/api/*` al mismo handler que consulta Neon. No hay un backend alterno con usuarios o estadísticas en memoria.

## Requisitos

- Node.js 22.12 o posterior.
- npm.
- Neon CLI y acceso a la cuenta Neon que contiene el proyecto Tapachula Store.

## Preparar el proyecto una sola vez

Desde PowerShell, en la carpeta raíz del repositorio:

```powershell
npm install
npm install -g neon
neon auth
neon link --project-id red-queen-88953812 --no-env-pull -y
neon checkout local-development --no-env-pull
neon env pull --file .env.local
npm run setup:local
```

El proyecto Neon ya tiene una rama `local-development`, derivada de `vercel-dev`. Tiene las tablas y el catálogo de desarrollo. Los cambios hechos desde tu equipo se guardan en esa rama y no en `production`.

## Iniciar

```powershell
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Comprueba la conexión de base de datos en [http://localhost:3000/api/health](http://localhost:3000/api/health). La respuesta correcta incluye `"ok": true` y `"database": "connected"`.

## Primer acceso del propietario

La rama local-development empieza sin cuentas de usuario. Para crear el primer administrador:

1. Abre `/cuenta` e intenta iniciar sesión con el correo que usarás como propietario.
2. La aplicación mostrará la opción **Configurar acceso inicial del propietario**.
3. Consulta el valor local de `OWNER_BOOTSTRAP_TOKEN` en `.env.local` y úsalo en el formulario junto con una contraseña de al menos 12 caracteres.

El token y `SESSION_SECRET` se generan de forma local mediante `npm run setup:local`; no los pegues en GitHub, en el chat ni en variables públicas del frontend.

## Seguridad y límites

- `.env`, `.env.local` y `.neon` están excluidos de Git. Nunca subas esos archivos.
- `DATABASE_URL` debe ser la conexión de la rama `local-development`, no de `production`.
- El servidor usa un único pool compartido de PostgreSQL con un máximo de cuatro conexiones para este proceso.
- Las cookies siguen siendo identificadores aleatorios opacos; los datos de usuario permanecen en Neon.
- Conekta se deja deshabilitado en local mientras no estén configurados los secretos y el webhook de producción.
- Esta configuración no despliega nada a Vercel ni modifica la rama `main`.
