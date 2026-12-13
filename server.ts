import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { fetchMacStoreIphoneImage, MacStoreImageError, setMacStoreImageCacheHeaders } from './server/iphoneImageProxy';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'admin@applerepuesto.mx'
)
  .trim()
  .toLowerCase();
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

type AccountRole = 'customer' | 'admin';

interface CustomerRecord {
  email: string;
  name: string;
  passwordHash: string;
  registeredAt: number;
}

interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: AccountRole;
  permissions: string[];
  exp: number;
}

const CUSTOMER_PERMISSIONS = [
  'Explorar catálogo y comprar repuestos Apple',
  'Gestionar direcciones de envío guardadas',
  'Consultar pedidos y completar transferencias SPEI',
];

const ADMIN_PERMISSIONS = [
  'Publicar, pausar y eliminar refacciones Apple',
  'Actualizar precios e inventario en tiempo real',
  'Acreditar transferencias SPEI y gestionar estado de pedidos',
  'Exportar sitemap.xml para posicionamiento SEO',
];

// One-time claimed fallback hash when ADMIN_PASSCODE env var is unset
let claimedAdminHash: string | null = null;

// In-memory customer credential registry
const customerAccounts = new Map<string, CustomerRecord>();

// Real-time site visit & geo analytics store
let totalVisits = 0;
const uniqueVisitorIds = new Set<string>();
const countryVisitCounts = new Map<string, number>();
const cityVisitCounts = new Map<string, { city: string; country: string; visits: number }>();
const routeVisitCounts = new Map<string, number>();
const monthlyUniqueVisitors = new Map<string, Set<string>>();
const monthlyRegisteredAccounts = new Map<string, Set<string>>();

const SHORT_MONTH_NAMES_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function getMonthKeyFromTimestamp(ts: number): string {
  const date = new Date(ts);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatMonthKeyLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthLabel = SHORT_MONTH_NAMES_ES[monthIdx] ?? monthStr;
  return `${monthLabel} ${yearStr}`;
}

function trackMonthlyVisitor(ts: number, visitorId: string): void {
  if (!visitorId) return;
  const key = getMonthKeyFromTimestamp(ts);
  let bucket = monthlyUniqueVisitors.get(key);
  if (!bucket) {
    bucket = new Set<string>();
    monthlyUniqueVisitors.set(key, bucket);
  }
  if (bucket.size < 5000) {
    bucket.add(visitorId);
  }
}

function trackMonthlyRegisteredAccount(ts: number, email: string): void {
  const key = getMonthKeyFromTimestamp(ts);
  let bucket = monthlyRegisteredAccounts.get(key);
  if (!bucket) {
    bucket = new Set<string>();
    monthlyRegisteredAccounts.set(key, bucket);
  }
  if (bucket.size < 5000) {
    bucket.add(email);
  }
}

const TIMEZONE_GEO_MAP: Record<string, { country: string; city: string }> = {
  'America/Mexico_City': { country: 'México', city: 'Ciudad de México' },
  'America/Monterrey': { country: 'México', city: 'Monterrey' },
  'America/Guadalajara': { country: 'México', city: 'Guadalajara' },
  'America/Tijuana': { country: 'México', city: 'Tijuana' },
  'America/Cancun': { country: 'México', city: 'Cancún' },
  'America/Merida': { country: 'México', city: 'Mérida' },
  'America/Bogota': { country: 'Colombia', city: 'Bogotá' },
  'America/Lima': { country: 'Perú', city: 'Lima' },
  'America/Santiago': { country: 'Chile', city: 'Santiago' },
  'America/Argentina/Buenos_Aires': { country: 'Argentina', city: 'Buenos Aires' },
  'America/Los_Angeles': { country: 'Estados Unidos', city: 'Los Ángeles' },
  'America/New_York': { country: 'Estados Unidos', city: 'Nueva York' },
  'America/Chicago': { country: 'Estados Unidos', city: 'Chicago' },
  'Europe/Madrid': { country: 'España', city: 'Madrid' },
};

const COUNTRY_CODE_MAP: Record<string, string> = {
  MX: 'México',
  US: 'Estados Unidos',
  ES: 'España',
  CO: 'Colombia',
  CL: 'Chile',
  PE: 'Perú',
  AR: 'Argentina',
};

function readHeaderString(req: Request, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

function resolveVisitorGeo(
  req: Request,
  timezoneInput: string,
  localeInput: string
): { country: string; city: string } {
  // 1. Prefer real edge / Cloud Run proxy geo headers when present
  const edgeCountryCode = (
    readHeaderString(req, 'x-appengine-country') ||
    readHeaderString(req, 'cf-ipcountry') ||
    readHeaderString(req, 'x-vercel-ip-country')
  ).toUpperCase();

  const edgeCity = decodeURIComponent(
    readHeaderString(req, 'x-appengine-city') ||
      readHeaderString(req, 'x-vercel-ip-city') ||
      ''
  ).trim();

  if (edgeCountryCode && edgeCountryCode !== 'ZZ') {
    const countryName = COUNTRY_CODE_MAP[edgeCountryCode] || edgeCountryCode;
    const formattedCity = edgeCity
      ? edgeCity
          .split(/[\s_-]+/)
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
          .join(' ')
      : TIMEZONE_GEO_MAP[timezoneInput]?.city || 'Área metropolitana';
    return { country: countryName, city: formattedCity };
  }

  // 2. Fallback to browser IANA timezone (e.g. America/Mexico_City)
  if (timezoneInput && TIMEZONE_GEO_MAP[timezoneInput]) {
    return TIMEZONE_GEO_MAP[timezoneInput];
  }

  if (timezoneInput.includes('/')) {
    const rawSegment = timezoneInput.split('/').pop() || '';
    const cleanCity = rawSegment.replace(/_/g, ' ').trim();
    if (cleanCity) {
      const region = timezoneInput.startsWith('America/')
        ? localeInput.toLowerCase().includes('mx')
          ? 'México'
          : 'América'
        : timezoneInput.startsWith('Europe/')
          ? 'Europa'
          : 'Internacional';
      return { country: region, city: cleanCity };
    }
  }

  // 3. Fallback to Accept-Language / browser locale
  if (localeInput.toLowerCase().includes('mx')) {
    return { country: 'México', city: 'Ciudad de México' };
  }
  return { country: 'México', city: 'No especificada' };
}

function classifyRouteLabel(pathInput: string): string {
  if (pathInput === '/' || pathInput === '/catalogo') return 'Tienda / Catálogo';
  if (pathInput.startsWith('/repuesto/')) return 'Ficha de repuesto';
  if (pathInput === '/carrito') return 'Bolsa de compras';
  if (pathInput === '/envio') return 'Checkout / Pago';
  if (pathInput.startsWith('/pago-stp')) return 'Pasarela SPEI (STP)';
  if (pathInput === '/cuenta') return 'Cuenta de usuario';
  return 'Otras vistas';
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function isAdminConfigured(): boolean {
  return getEnvAdminPasscode().length > 0 || claimedAdminHash !== null;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function constantTimeCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPassword(candidate: string): boolean {
  const envPasscode = getEnvAdminPasscode();
  if (envPasscode.length > 0) {
    // Configured process.env passcode always overrides any claimed fallback hash
    return constantTimeCompare(candidate, envPasscode);
  }
  if (claimedAdminHash !== null) {
    return verifyPasswordHash(candidate, claimedAdminHash);
  }
  return false;
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function createSessionResponse(
  email: string,
  name: string,
  role: AccountRole
) {
  const permissions =
    role === 'admin' ? ADMIN_PERMISSIONS : CUSTOMER_PERMISSIONS;
  const payload: SessionPayload = {
    sub: email,
    email,
    name,
    role,
    permissions,
    exp: Date.now() + SESSION_TTL_MS,
  };
  return {
    token: signToken(payload),
    email,
    name,
    role,
    permissions,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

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

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sesión no iniciada.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesión inválida o expirada.' });
      return;
    }
    res.json({
      email: payload.email,
      name: payload.name,
      role: payload.role,
      permissions: payload.permissions,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
      res.status(400).json({ error: 'Ingresa correo y contraseña válidos.' });
      return;
    }

    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Formato de correo electrónico inválido.' });
      return;
    }

    // Administrator login check (verified strictly server-side)
    if (email === ADMIN_EMAIL) {
      if (!isAdminConfigured()) {
        res.status(409).json({
          code: 'ADMIN_SETUP_REQUIRED',
          error:
            'El acceso de administrador aún no tiene contraseña configurada en este servidor.',
        });
        return;
      }

      if (!password || !verifyAdminPassword(password)) {
        res.status(401).json({ error: 'Credenciales de acceso incorrectas.' });
        return;
      }

      res.json(
        createSessionResponse(ADMIN_EMAIL, 'Administrador Tapachula Store', 'admin')
      );
      return;
    }

    // Standard customer account login
    const existingCustomer = customerAccounts.get(email);
    if (!existingCustomer) {
      res.status(401).json({
        error:
          'No encontramos una cuenta con ese correo. Crea tu cuenta de cliente o verifica tus datos.',
      });
      return;
    }

    if (!password || !verifyPasswordHash(password, existingCustomer.passwordHash)) {
      res.status(401).json({ error: 'Credenciales de acceso incorrectas.' });
      return;
    }

    res.json(
      createSessionResponse(
        existingCustomer.email,
        existingCustomer.name,
        'customer'
      )
    );
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const rawEmail = req.body?.email;
    const rawName = req.body?.name;
    const rawPassword = req.body?.password;

    if (
      typeof rawEmail !== 'string' ||
      typeof rawName !== 'string' ||
      typeof rawPassword !== 'string'
    ) {
      res.status(400).json({ error: 'Completa todos los campos requeridos.' });
      return;
    }

    const email = rawEmail.trim().toLowerCase();
    const name = rawName.trim();
    const password = rawPassword;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (email === ADMIN_EMAIL) {
      res.status(403).json({
        error: 'Ese correo está reservado. Inicia sesión directamente con él.',
      });
      return;
    }
    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Ingresa tu nombre completo.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'La contraseña debe tener al menos 6 caracteres.',
      });
      return;
    }
    if (customerAccounts.has(email)) {
      res.status(409).json({
        error: 'Ya existe una cuenta registrada con ese correo. Inicia sesión.',
      });
      return;
    }

    const now = Date.now();
    customerAccounts.set(email, {
      email,
      name,
      passwordHash: hashPassword(password),
      registeredAt: now,
    });
    trackMonthlyRegisteredAccount(now, email);

    res.status(201).json(createSessionResponse(email, name, 'customer'));
  });

  // Standard guest/customer preview session (never elevates to admin)
  app.post('/api/auth/customer-session', (req: Request, res: Response) => {
    const rawName =
      typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
        ? req.body.name.trim().slice(0, 80)
        : 'Carlos Mendoza';
    const rawEmail =
      typeof req.body?.email === 'string' && isValidEmail(req.body.email.trim())
        ? req.body.email.trim().toLowerCase()
        : 'carlos.mendoza@correo.mx';

    if (rawEmail === ADMIN_EMAIL) {
      res.status(403).json({ error: 'Operación no permitida.' });
      return;
    }

    trackMonthlyRegisteredAccount(Date.now(), rawEmail);
    res.json(createSessionResponse(rawEmail, rawName, 'customer'));
  });

  // One-time first-run admin bootstrap when ADMIN_PASSCODE is unset
  app.post('/api/auth/admin/claim', (req: Request, res: Response) => {
    if (isAdminConfigured()) {
      res.status(403).json({
        error:
          'El acceso administrador ya fue configurado. Inicia sesión con tu contraseña.',
      });
      return;
    }

    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
      res.status(400).json({ error: 'Datos inválidos.' });
      return;
    }

    const email = rawEmail.trim().toLowerCase();
    if (email !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'Correo no autorizado para configuración.' });
      return;
    }

    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({
        error: 'La contraseña de administrador debe tener al menos 8 caracteres.',
      });
      return;
    }

    claimedAdminHash = hashPassword(rawPassword);

    res.status(201).json(
      createSessionResponse(ADMIN_EMAIL, 'Administrador Tapachula Store', 'admin')
    );
  });

  // Public lightweight site visit & geo tracker
  app.post('/api/analytics/visit', (req: Request, res: Response) => {
    const rawPath = typeof req.body?.path === 'string' ? req.body.path.trim() : '/';
    const rawVisitorId =
      typeof req.body?.visitorId === 'string' ? req.body.visitorId.trim() : '';
    const rawTimezone =
      typeof req.body?.timezone === 'string' ? req.body.timezone.trim() : '';
    const rawLocale =
      typeof req.body?.locale === 'string'
        ? req.body.locale.trim()
        : readHeaderString(req, 'accept-language');

    const safePath = rawPath.startsWith('/') ? rawPath.slice(0, 120) : '/';
    const { country, city } = resolveVisitorGeo(
      req,
      rawTimezone.slice(0, 80),
      rawLocale.slice(0, 32)
    );

    const now = Date.now();
    totalVisits += 1;
    if (rawVisitorId && uniqueVisitorIds.size < 5000) {
      const safeVisitorId = rawVisitorId.slice(0, 64);
      uniqueVisitorIds.add(safeVisitorId);
      trackMonthlyVisitor(now, safeVisitorId);
    }

    countryVisitCounts.set(country, (countryVisitCounts.get(country) ?? 0) + 1);

    const cityKey = `${country}::${city}`;
    const existingCity = cityVisitCounts.get(cityKey);
    if (existingCity) {
      existingCity.visits += 1;
    } else if (cityVisitCounts.size < 500) {
      cityVisitCounts.set(cityKey, { city, country, visits: 1 });
    }

    const routeLabel = classifyRouteLabel(safePath);
    routeVisitCounts.set(routeLabel, (routeVisitCounts.get(routeLabel) ?? 0) + 1);

    res.status(202).json({ recorded: true });
  });

  // Admin-only site analytics endpoint (strictly requires verified admin Bearer token)
  app.get('/api/admin/analytics', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesión inválida o expirada.' });
      return;
    }
    if (payload.role !== 'admin') {
      res.status(403).json({ error: 'Permisos insuficientes.' });
      return;
    }

    const countries = Array.from(countryVisitCounts.entries())
      .map(([name, visits]) => ({ name, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8);

    const cities = Array.from(cityVisitCounts.values())
      .map(({ city, country, visits }) => ({ name: city, country, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8);

    const routes = Array.from(routeVisitCounts.entries())
      .map(([label, visits]) => ({ path: label, label, visits }))
      .sort((a, b) => b.visits - a.visits);

    const monthKeys = new Set<string>([getMonthKeyFromTimestamp(Date.now())]);
    for (const key of monthlyUniqueVisitors.keys()) monthKeys.add(key);
    for (const key of monthlyRegisteredAccounts.keys()) monthKeys.add(key);

    const monthlyUsers = Array.from(monthKeys)
      .sort((a, b) => b.localeCompare(a))
      .map((monthKey) => {
        const regCount = monthlyRegisteredAccounts.get(monthKey)?.size ?? 0;
        const visCount = monthlyUniqueVisitors.get(monthKey)?.size ?? 0;
        return {
          monthKey,
          label: formatMonthKeyLabel(monthKey),
          registeredUsers: regCount,
          uniqueVisitors: visCount,
          totalUsers: regCount + visCount,
        };
      });

    res.json({
      totalVisits,
      uniqueVisitors: uniqueVisitorIds.size,
      totalRegisteredUsers: customerAccounts.size,
      monthlyUsers,
      countries,
      cities,
      routes,
      lastUpdatedAt: Date.now(),
    });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
