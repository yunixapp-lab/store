import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  fetchMacStoreIphoneImage,
  MacStoreImageError,
  setMacStoreImageCacheHeaders,
} from './server/iphoneImageProxy';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function assertProductionConfiguration(): void {
  const missing: string[] = [];
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';
  const sessionSecret = process.env.SESSION_SECRET ?? '';
  const publicUrl = process.env.APP_URL?.trim() ?? '';

  if (!databaseUrl) missing.push('DATABASE_URL');
  if (sessionSecret.length < 32) missing.push('SESSION_SECRET (mínimo 32 caracteres)');

  let parsedPublicUrl: URL | null = null;
  try {
    parsedPublicUrl = new URL(publicUrl);
  } catch {
    // Se informa como configuración inválida más abajo.
  }
  if (
    !parsedPublicUrl ||
    parsedPublicUrl.protocol !== 'https:' ||
    !parsedPublicUrl.hostname ||
    parsedPublicUrl.hostname === 'localhost'
  ) {
    missing.push('APP_URL (dominio público HTTPS)');
  }

  if (missing.length > 0) {
    throw new Error(`Configuración de producción incompleta: ${missing.join(', ')}. El servidor no se iniciará en modo público.`);
  }
}
async function startServer(): Promise<void> {
  // Neon CLI writes to .env when it exists, or .env.local otherwise.
  // Load both safely; the first file wins and no secret is ever bundled into Vite.
  dotenv.config({
    path: [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(process.cwd(), '.env'),
    ],
  });

  if (process.env.NODE_ENV === 'production') {
    assertProductionConfiguration();
  }

  // Import only after dotenv has loaded: the shared API module creates its
  // PostgreSQL pool when it is evaluated.
  const { default: apiHandler } = await import('./api/[...path].ts');
  const port = Number(process.env.PORT) || 3000;

  const app = express();
  app.disable('x-powered-by');
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops > 0 ? trustProxyHops : 0);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; upgrade-insecure-requests"
      );
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (
      req.path === '/api' || req.path.startsWith('/api/') ||
      ['/cuenta','/admin','/carrito','/checkout','/envio','/pago-stp','/pago-conekta'].includes(req.path)
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    if (['/cuenta','/admin','/carrito','/checkout','/envio','/pago-stp','/pago-conekta'].includes(req.path)) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    }
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/iphone-image/:model', async (req: Request, res: Response) => {
    try {
      const image = await fetchMacStoreIphoneImage(req.params.model);
      setMacStoreImageCacheHeaders(res, image.etag, image.contentType);
      res.setHeader('Content-Length', String(image.body.byteLength));
      res.status(200).send(image.body);
    } catch (error) {
      res.setHeader('Cache-Control', 'no-store');
      if (error instanceof MacStoreImageError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(502).json({ error: 'No fue posible cargar la imagen.' });
    }
  });

  // Use the exact same API implementation locally and on any future host.
  // Keep this as a root middleware (not app.use('/api', ...)) so req.url
  // retains the /api prefix expected by the shared handler.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      Promise.resolve(apiHandler(req, res)).catch(next);
      return;
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const host = process.env.HOST || '0.0.0.0';
  app.listen(port, host, () => {
    console.log(`Tapachula Store server listening on ${host}:${port}`);
    if (process.env.DATABASE_URL) {
      console.log('API: Neon habilitado; usa la misma API y permisos del entorno remoto.');
    } else {
      console.error('DATABASE_URL no está configurada. Las rutas /api responderán 503 hasta enlazar Neon.');
    }
  });
}

startServer().catch((error) => {
  console.error('No se pudo iniciar Tapachula Store:', error);
  process.exit(1);
});
