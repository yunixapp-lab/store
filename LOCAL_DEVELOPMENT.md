# Desarrollo local con Neon

El proyecto utiliza el mismo backend en local y en producción. En local, `npm run dev` inicia explícitamente el servidor Express con Vite en modo desarrollo y conecta las rutas `/api/*` al mismo handler de Neon. No hay un backend alternativo con usuarios o estadísticas en memoria.

## Requisitos

- Node.js 22.12 o posterior.
- npm.
- Neon CLI y acceso al proyecto Tapachula Store.

## Preparar el entorno local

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

Usa únicamente la rama Neon `local-development` en tu equipo. Mantén su `DATABASE_URL` separada de la conexión de la rama `production`; no ejecutes pruebas ni cambios de desarrollo contra la base de datos pública.

## Iniciar

```powershell
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Comprueba la conexión de base de datos en [http://localhost:3000/api/health](http://localhost:3000/api/health). La respuesta correcta incluye `"ok": true` y `"database": "connected"`.

Para producción se utiliza `npm start`, que fuerza `NODE_ENV=production` y comprueba las variables críticas antes de iniciar. No uses `npm start` en local salvo que estés probando deliberadamente una configuración de producción completa.

## Primer acceso del propietario local

La rama `local-development` comienza sin cuentas de usuario. Para crear el primer administrador:

1. Abre `/cuenta` e inicia la configuración del acceso inicial del propietario.
2. Consulta el valor local de `OWNER_BOOTSTRAP_TOKEN` en `.env.local`.
3. Usa el token junto con una contraseña de al menos 12 caracteres.

El token y `SESSION_SECRET` se generan localmente mediante `npm run setup:local`; no los pegues en GitHub, en el chat ni en variables públicas del frontend.

## Seguridad y límites

- `.env`, `.env.local` y `.neon` están excluidos de Git. Nunca subas esos archivos.
- `DATABASE_URL` debe apuntar a `local-development`, nunca a `production`.
- El servidor utiliza un pool PostgreSQL compartido con un máximo de cuatro conexiones por proceso.
- Las cookies contienen identificadores aleatorios opacos; los datos de usuario permanecen en Neon.
- Conekta y el correo de recuperación siguen deshabilitados mientras no se configuren los secretos y servicios reales.
- El desarrollo local no despliega ni modifica automáticamente `main` o la base Neon de producción.
