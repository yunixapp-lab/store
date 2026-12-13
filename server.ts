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
async function startServer(): Promise<void> {
  // Neon CLI writes to .env when it exists, or .env.local otherwise.
  // Load both safely; the first file wins and no secret is ever bundled into Vite.
  dotenv.config({
    path: [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(process.cwd(), '.env'),
    ],
  });

  // Import only after dotenv has loaded: the shared API module creates its
  // PostgreSQL pool when it is evaluated.
  const { default: apiHandler } = await import('./api/[...path].ts');
  const port = Number(process.env.PORT) || 3000;

  const app = express();
  app.disable('x-powered-by');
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
    const distDir = path.resolve(__dirname, 'dist');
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

  app.listen(port, '127.0.0.1', () => {
    console.log(`Tapachula Store local: http://localhost:${port}`);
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
