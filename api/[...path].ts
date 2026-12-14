import { Pool, type PoolClient } from 'pg';
import crypto from 'node:crypto';
import { createTotpProvisioningUri, generateTotpSecret, verifyTotpCode } from '../server/totp';

type Role = 'admin' | 'customer' | 'technician' | 'supplier';
type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  sessionId?: string;
  adminTotpEnabledAt?: string | null;
  adminStepUpUntil?: string | null;
  adminLastTotpStep?: number | null;
};

const globalPool = globalThis as typeof globalThis & { __tapachulaPool?: Pool };
const pool = globalPool.__tapachulaPool || new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 4,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: true },
});
globalPool.__tapachulaPool = pool;

const permissions: Record<Role, string[]> = {
  admin: ['Administrar solicitudes, cotizaciones, pagos y técnicos.'],
  customer: ['Solicitar reparaciones, aceptar cotizaciones y consultar tus órdenes.'],
  technician: ['Consultar órdenes asignadas, validar códigos y actualizar tu trabajo.'],
  supplier: ['Rol pausado durante el MVP local.'],
};

function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}
function hashCode(value: string): string {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) throw new Error('SESSION_SECRET is missing or too short.');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}
function encryptCode(value: string): string {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) throw new Error('SESSION_SECRET is missing or too short.');
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('hex'), tag.toString('hex'), encrypted.toString('hex')].join('.');
}
function decryptCode(value: string): string {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) throw new Error('SESSION_SECRET is missing or too short.');
  const [ivHex, tagHex, cipherHex] = value.split('.');
  if (!ivHex || !tagHex || !cipherHex) throw new Error('Encrypted code is malformed.');
  const key = crypto.createHash('sha256').update(secret).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(cipherHex, 'hex')), decipher.final()]).toString('utf8');
}
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const actual = crypto.scryptSync(password, parts[0], 64);
  const expected = Buffer.from(parts[1], 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
function safeEqual(a: string, b: string): boolean {
  const aa = crypto.createHash('sha256').update(a).digest();
  const bb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aa, bb);
}
async function makeUniqueCode(
  client: PoolClient,
  intendedUserId: string,
  codeType: 'customer_authorization' | 'supplier_delivery'
): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = makeCode();
    const existing = await client.query(
      `SELECT id FROM authorization_codes
       WHERE code_hash=$1 AND intended_user_id=$2 AND code_type=$3
       AND used_at IS NULL AND revoked_at IS NULL LIMIT 1`,
      [hashCode(candidate), intendedUserId, codeType]
    );
    if (!existing.rowCount) return candidate;
  }
  throw new Error('No se pudo generar un código único. Intenta nuevamente.');
}
function makeCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}
function makeOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return 'TS-' + date + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}
function bodyOf(req: any): Record<string, any> {
  if (isPlainObject(req.body)) return req.body;
  if (typeof req.body === 'string') {
    try { const parsed = JSON.parse(req.body); return isPlainObject(parsed) ? parsed : {}; } catch { return {}; }
  }
  return {};
}
function send(res: any, status: number, data: unknown): void {
  res.status(status).json(data);
}
function fail(res: any, status: number, error: string): void {
  send(res, status, { error });
}
function cleanString(value: unknown, max = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function amount(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 10000000 ? Number(n.toFixed(2)) : null;
}

type ExternalIntegration = {
  id: string;
  owner_user_id: string;
  integration_name: string;
  scopes: string[];
};

function isPlainObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function authenticateExternalIntegration(req: any): Promise<ExternalIntegration | null> {
  const header = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
  if (!header.startsWith('Bearer ts_live_')) return null;
  const token = header.slice(7).trim();
  if (token.length < 40 || token.length > 200) return null;
  const result = await pool.query(
    `SELECT e.id,e.owner_user_id,e.name,e.scopes
     FROM external_integrations e
     JOIN app_users u ON u.id=e.owner_user_id
     WHERE e.credential_hash=$1 AND e.status='active'
       AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at>now())
       AND u.is_active=true AND u.role='supplier'
     LIMIT 1`,
    [hash(token)]
  );
  if (!result.rowCount) return null;
  const row = result.rows[0];
  if (!Array.isArray(row.scopes) || !row.scopes.includes('events:write')) return null;
  return {
    id: row.id,
    owner_user_id: row.owner_user_id,
    integration_name: row.name,
    scopes: row.scopes,
  };
}

const SCREEN_TYPES = ['incell', 'oled', 'soft_oled', 'remanufactured'] as const;
type ScreenType = typeof SCREEN_TYPES[number];
function isScreenType(value: unknown): value is ScreenType {
  return typeof value === 'string' && SCREEN_TYPES.includes(value as ScreenType);
}
function normalizeDeviceModel(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function isSafeImageUrl(value: string): boolean {
  return (value.startsWith('/') && !value.startsWith('//')) || /^https:\/\//i.test(value);
}
function rateLimitHash(scope: string, key: string): string {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) throw new Error('SESSION_SECRET is missing or too short.');
  return crypto.createHmac('sha256', secret).update(scope + ':' + key).digest('hex');
}
function requestIp(req: any): string {
  // Trust platform-provided headers only when the request is known to come
  // through Vercel. On standalone Node, Express req.ip respects TRUST_PROXY_HOPS;
  // otherwise the direct socket address is used, never a client-supplied XFF.
  const candidate = process.env.VERCEL === '1'
    ? String(req.headers?.['x-real-ip'] || '')
    : String(req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || '');
  const normalized = candidate.trim().replace(/^::ffff:/i,'');
  return /^[a-f0-9:.]{3,64}$/i.test(normalized) ? normalized : 'unknown';
}
async function consumeRateLimit(scope: string, key: string, maxAttempts: number, windowMinutes: number): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO api_rate_limits(scope,key_hash,attempts,window_started_at)
     VALUES($1,$2,1,now())
     ON CONFLICT(scope,key_hash) DO UPDATE SET
       attempts=CASE WHEN api_rate_limits.window_started_at <= now()-($3::int*interval '1 minute') THEN 1 ELSE api_rate_limits.attempts+1 END,
       window_started_at=CASE WHEN api_rate_limits.window_started_at <= now()-($3::int*interval '1 minute') THEN now() ELSE api_rate_limits.window_started_at END,
       blocked_until=CASE
         WHEN api_rate_limits.window_started_at <= now()-($3::int*interval '1 minute') THEN NULL
         WHEN api_rate_limits.blocked_until > now() THEN api_rate_limits.blocked_until
         WHEN api_rate_limits.attempts+1 >= $4::int THEN now()+($3::int*interval '1 minute')
         ELSE NULL END
     RETURNING attempts,blocked_until,COALESCE(blocked_until>now(),false) AS blocked`,
    [scope,rateLimitHash(scope,key),windowMinutes,maxAttempts]
  );
  return !result.rows[0]?.blocked && Number(result.rows[0]?.attempts || 0) <= maxAttempts;
}
async function clearRateLimit(scope: string, key: string): Promise<void> {
  await pool.query('DELETE FROM api_rate_limits WHERE scope=$1 AND key_hash=$2',[scope,rateLimitHash(scope,key)]);
}
function usesSecureCookies(): boolean {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}
function sessionCookieName(): string {
  // __Host- cookies are host-only, Secure, and cannot be scoped to a parent domain.
  return usesSecureCookies() ? '__Host-ts_session' : 'ts_session';
}
function readSessionCookie(req: any): string {
  const raw = typeof req.headers?.cookie === 'string' ? req.headers.cookie : '';
  const name = sessionCookieName();
  const matches = raw.split(';').map((part: string) => part.trim())
    .filter((part: string) => part.startsWith(name + '='));
  // Reject duplicate cookie names rather than choosing an ambiguous value.
  if (matches.length !== 1) return '';
  const token = matches[0].slice(name.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
}
function hasSessionCookie(req: any): boolean {
  const raw = typeof req.headers?.cookie === 'string' ? req.headers.cookie : '';
  return raw.split(';').some((part: string) => {
    const name = part.trim().split('=', 1)[0];
    return name === '__Host-ts_session' || name === 'ts_session';
  });
}
function setSessionCookie(res: any, token: string, maxAge = 8 * 60 * 60): void {
  const secure = usesSecureCookies();
  const name = sessionCookieName();
  const attributes = [
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(1, Math.min(8 * 60 * 60, Math.floor(maxAge)))}`,
    ...(secure ? ['Secure'] : []),
    'Priority=High',
  ];
  // Cookie value is only a 256-bit random bearer token: no identity, role, or profile data.
  res.setHeader('Set-Cookie', `${name}=${token}; ${attributes.join('; ')}`);
}
function clearSessionCookie(res: any): void {
  const secure = usesSecureCookies();
  const names = ['__Host-ts_session', 'ts_session'];
  res.setHeader('Set-Cookie', names.map((name) =>
    `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`
  ));
}
async function createSession(user: SessionUser, res: any): Promise<Record<string, unknown>> {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')`,
    [hash(token), user.id]
  );
  setSessionCookie(res, token);
  return {
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: permissions[user.role],
  };
}
async function authenticate(req: any): Promise<SessionUser | null> {
  const token = readSessionCookie(req);
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id,u.email,u.full_name,u.role,u.admin_totp_enabled_at,
            s.id AS session_id,s.admin_step_up_until,s.admin_last_totp_step
     FROM app_sessions s JOIN app_users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now()
       AND u.is_active=true AND u.role IN ('admin','customer','technician')
     LIMIT 1`,
    [hash(token)]
  );
  if (!result.rowCount) return null;
  const row = result.rows[0];
  return {
    id: row.id, email: row.email, name: row.full_name, role: row.role,
    sessionId: row.session_id,
    adminTotpEnabledAt: row.admin_totp_enabled_at,
    adminStepUpUntil: row.admin_step_up_until,
    adminLastTotpStep: row.admin_last_totp_step === null ? null : Number(row.admin_last_totp_step),
  };
}
function validateSameOrigin(req: any): boolean {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  const behindTrustedProxy = process.env.VERCEL === '1' ||
    (Number.isInteger(Number(process.env.TRUST_PROXY_HOPS)) && Number(process.env.TRUST_PROXY_HOPS) > 0);
  const hostHeader = behindTrustedProxy
    ? (req.headers?.['x-forwarded-host'] || req.headers?.host)
    : req.headers?.host;
  const protocol = process.env.VERCEL === '1'
    ? String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim()
    : String(req.protocol || (req.socket?.encrypted ? 'https' : process.env.NODE_ENV === 'production' ? 'https' : 'http')).toLowerCase();
  const host = String(hostHeader || '').split(',')[0].trim().toLowerCase();
  if (!origin || !host || !['http','https'].includes(protocol)) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host && parsed.protocol === `${protocol}:`;
  } catch {
    return false;
  }
}
async function requireRole(req: any, res: any, allowed: Role[]): Promise<SessionUser | null> {
  let user: SessionUser | null;
  try { user = await authenticate(req); }
  catch { fail(res, 503, 'No se pudo validar la sesión.'); return null; }
  if (!user) { fail(res, 401, 'Sesión inválida o expirada.'); return null; }
  if (!allowed.includes(user.role)) { fail(res, 403, 'No tienes permiso para esta operación.'); return null; }

  const method = String(req.method || 'GET').toUpperCase();
  const pathname = new URL(req.url || '/', 'https://tapachulastore.invalid').pathname;
  const mutating = ['POST','PUT','PATCH','DELETE'].includes(method);
  const totpManagementRoute = pathname.startsWith('/api/admin/security/totp/');
  if (user.role === 'admin' && mutating && !totpManagementRoute) {
    if (!user.adminTotpEnabledAt) {
      send(res, 428, { code:'ADMIN_TOTP_SETUP_REQUIRED', error:'Antes de administrar la tienda, activa la autenticación en dos pasos del propietario.' });
      return null;
    }
    const stepUpUntil = user.adminStepUpUntil ? new Date(user.adminStepUpUntil).getTime() : 0;
    if (!Number.isFinite(stepUpUntil) || stepUpUntil <= Date.now()) {
      send(res, 428, { code:'ADMIN_TOTP_REQUIRED', error:'Verifica el código de tu aplicación autenticadora para autorizar esta acción administrativa.' });
      return null;
    }
  }
  return user;
}
async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(`BEGIN`);
    const result = await fn(client);
    await client.query(`COMMIT`);
    return result;
  } catch (error) {
    await client.query(`ROLLBACK`);
    throw error;
  } finally {
    client.release();
  }
}
async function event(
  client: PoolClient,
  orderId: string,
  user: SessionUser | null,
  eventType: string,
  eventData: Record<string, unknown> = {}
): Promise<void> {
  await client.query(
    `INSERT INTO repair_order_events(repair_order_id,actor_user_id,actor_role,event_type,event_data) VALUES($1,$2,$3,$4,$5)`,
    [orderId, user?.id || null, user?.role || 'system', eventType, JSON.stringify(eventData)]
  );
}

async function recordAccountHistory(client: PoolClient, entry: {
 subjectUserId: string; subjectRole: 'customer' | 'technician' | 'supplier';
 historyType: 'purchase' | 'repair' | 'part_sale'; sourceType: string; sourceId: string;
 itemLabel: string; quantity?: number; amount: number; verificationType: string; verifiedBy?: string | null;
}): Promise<void> {
 await client.query("SET LOCAL app.history_verified = 'true'");
 await client.query(
  `INSERT INTO account_history_entries
   (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
   ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING`,
  [entry.subjectUserId,entry.subjectRole,entry.historyType,entry.sourceType,entry.sourceId,entry.itemLabel,
   entry.quantity ?? 1,entry.amount,entry.verificationType,entry.verifiedBy ?? null]
 );
}

async function checkCodeRateLimit(
  client: PoolClient,
  userId: string,
  codeType: 'customer_authorization' | 'supplier_delivery'
): Promise<boolean> {
  const count = await client.query(
    `SELECT count(*)::int AS total FROM authorization_code_attempts WHERE user_id=$1 AND code_type=$2 AND created_at>now()-interval '15 minutes'`,
    [userId, codeType]
  );
  if (Number(count.rows[0]?.total || 0) >= 8) return false;
  await client.query(
    `INSERT INTO authorization_code_attempts(user_id,code_type) VALUES($1,$2)`,
    [userId, codeType]
  );
  return true;
}

type ConektaBnplProvider = 'azteca_bnpl' | 'aplazo_bnpl' | 'coppel_bnpl' | 'creditea_bnpl';

const CONEKTA_PROVIDER_LABELS: Record<ConektaBnplProvider, string> = {
  azteca_bnpl: 'Préstamo Banco Azteca',
  aplazo_bnpl: 'Aplazo',
  coppel_bnpl: 'Coppel Pay',
  creditea_bnpl: 'Creditea',
};

function getConektaSettings() {
  const mode = (process.env.CONEKTA_MODE || '').trim().toLowerCase();
  const privateApiKey = (process.env.CONEKTA_PRIVATE_API_KEY || '').trim();
  const webhookPublicKey = (process.env.CONEKTA_WEBHOOK_PUBLIC_KEY || '').replace(/\\n/g, '\n').trim();
  const rawAppUrl = (process.env.APP_URL || '').trim();
  let appUrl = '';
  try {
    const parsed = new URL(rawAppUrl);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
      appUrl = parsed.origin;
    }
  } catch {
    // Checkout remains disabled until APP_URL is a valid absolute URL.
  }
  const providers = [...new Set((process.env.CONEKTA_BNPL_PROVIDERS || '')
    .split(',')
    .map(value => value.trim())
    .filter((value): value is ConektaBnplProvider =>
      value === 'azteca_bnpl' || value === 'aplazo_bnpl' ||
      value === 'coppel_bnpl' || value === 'creditea_bnpl'
    ))];
  const modeAllowed = mode === 'live' || (mode === 'test' && process.env.NODE_ENV !== 'production');
  const enabled = process.env.CONEKTA_CHECKOUT_ENABLED === 'true' &&
    privateApiKey.startsWith('key_') &&
    webhookPublicKey.includes('-----BEGIN PUBLIC KEY-----') &&
    Boolean(appUrl) &&
    providers.length > 0 &&
    modeAllowed;
  return { mode, privateApiKey, webhookPublicKey, appUrl, providers, enabled };
}

async function createConektaBnplOrder(input: {
  order: Record<string, any>;
  provider: ConektaBnplProvider;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  postalCode: string;
}) {
  const settings = getConektaSettings();
  if (!settings.enabled || !settings.providers.includes(input.provider)) {
    throw new Error('CONEKTA_NOT_AVAILABLE');
  }

  const order = input.order;
  const orderNumber = String(order.id);
  const makeReturnUrl = (result: string) => {
    const url = new URL('/pago-conekta', settings.appUrl);
    url.searchParams.set('order', orderNumber);
    url.searchParams.set('result', result);
    return url.toString();
  };

  const phoneDigits = input.customerPhone.replace(/\D/g, '');
  const phone = input.customerPhone.startsWith('+')
    ? '+' + phoneDigits
    : phoneDigits.startsWith('52') ? '+' + phoneDigits : '+52' + phoneDigits;

  const lineItems = (Array.isArray(order.items) ? order.items : []).map((item: any) => ({
    name: cleanString(item.name, 120) || 'Refacción para iPhone',
    unit_price: Math.round((Number(item.unitPrice) + Number(item.repairUnitPrice || 0)) * 100),
    quantity: Number(item.quantity),
  }));
  if (!lineItems.length || lineItems.some((item: any) =>
    !Number.isInteger(item.unit_price) || item.unit_price <= 0 ||
    !Number.isInteger(item.quantity) || item.quantity < 1
  )) {
    throw new Error('CONEKTA_INVALID_ORDER_LINES');
  }

  const requestBody: Record<string, any> = {
    currency: 'MXN',
    customer_info: {
      name: cleanString(order.customerName, 160),
      email: input.customerEmail,
      phone,
    },
    line_items: lineItems,
    shipping_contact: {
      receiver: cleanString(order.customerName, 160),
      phone,
      address: {
        street1: cleanString(input.shippingAddress, 250),
        city: cleanString(input.shippingCity, 100),
        state: 'Chiapas',
        postal_code: cleanString(input.postalCode, 12),
        country: 'MX',
      },
    },
    charges: [{
      payment_method: {
        type: 'bnpl',
        product_type: input.provider,
        success_url: makeReturnUrl('success'),
        failure_url: makeReturnUrl('failure'),
        cancel_url: makeReturnUrl('cancelled'),
      },
    }],
    metadata: {
      tapachula_store_order_id: String(order.recordId),
      tapachula_store_order_number: orderNumber,
      tapachula_store_payment_provider: input.provider,
    },
  };

  if (Number(order.shippingCost) > 0) {
    requestBody.shipping_lines = [{
      amount: Math.round(Number(order.shippingCost) * 100),
      carrier: 'Tapachula Store',
    }];
  }

  const response = await fetch('https://api.conekta.io/orders', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + settings.privateApiKey,
      Accept: 'application/vnd.conekta-v2.3.0+json',
      'Accept-Language': 'es',
      'Content-Type': 'application/json',
      'Idempotency-Key': String(order.recordId),
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) {
    const error = new Error('CONEKTA_API_REJECTED') as Error & { conektaHttpStatus?: number };
    error.conektaHttpStatus = response.status;
    throw error;
  }

  const externalOrderId = cleanString(payload.id, 100);
  const redirectUrl = payload.charges?.data?.[0]?.payment_method?.redirect_url;
  if (!externalOrderId || typeof redirectUrl !== 'string') {
    throw new Error('CONEKTA_RESPONSE_INCOMPLETE');
  }
  let safeRedirect: URL;
  try {
    safeRedirect = new URL(redirectUrl);
  } catch {
    throw new Error('CONEKTA_RESPONSE_INCOMPLETE');
  }
  if (safeRedirect.protocol !== 'https:') throw new Error('CONEKTA_RESPONSE_INCOMPLETE');
  if (Boolean(payload.livemode) !== (settings.mode === 'live')) throw new Error('CONEKTA_MODE_MISMATCH');

  return { externalOrderId, redirectUrl: safeRedirect.toString(), livemode: Boolean(payload.livemode) };
}

export default async function handler(req: any, res: any): Promise<void> {
  // Private API responses must never be stored by browsers, proxies, or shared caches.
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method === 'OPTIONS') {
    const preflightPath = new URL(req.url || '/', 'https://tapachulastore.invalid').pathname;
    if (preflightPath.startsWith('/api/agents/v1/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    res.status(204).end();
    return;
  }
  const method = String(req.method || 'GET').toUpperCase();
  if (['POST','PUT','PATCH','DELETE'].includes(method)) {
    const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      fail(res, 415, 'El formato de solicitud no es compatible.');
      return;
    }
    try {
      const requestPath = new URL(req.url || '/', 'https://tapachulastore.invalid').pathname;
      const evidenceUpload = /^\/api\/delivery\/assignments\/[a-f0-9-]{36}\/evidence$/i.test(requestPath);
      const bodySize = Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');
      if (bodySize > (evidenceUpload ? 1800000 : 65536)) { fail(res, 413, 'La solicitud supera el tamaño permitido.'); return; }
    } catch { fail(res, 400, 'El cuerpo de la solicitud no es válido.'); return; }
  }
  const pathname = new URL(req.url || '/', 'https://tapachulastore.invalid').pathname.replace(/\/+$/, '') || '/';
  const body = bodyOf(req);
  // MVP Tapachula local: supplier, third-party inventory and marketplace flows are paused.
  if (pathname.startsWith('/api/supplier/') || pathname.startsWith('/api/integrations/v1/') ||
      pathname.startsWith('/api/admin/delivery/') || pathname.startsWith('/api/delivery/assignments/') ||
      pathname.startsWith('/api/admin/payment-obligations/') ||
      pathname === '/api/admin/integrations' || pathname === '/api/admin/integration-events' ||
      pathname === '/api/admin/repair-orders' ||
      pathname === '/api/store/orders' || pathname === '/api/admin/store/orders' ||
      pathname === '/api/customer/store/orders' || pathname.startsWith('/api/admin/store-pricing') ||
      pathname === '/api/admin/store-catalog/sync' ||
      pathname === '/api/storefront/catalog' || pathname === '/api/storefront/screen-models' ||
      pathname.startsWith('/api/storefront/screen-options') ||
      pathname.startsWith('/api/storefront/battery-options') ||
      pathname.startsWith('/api/storefront/backglass-options') ||
      pathname === '/api/agents/v1/catalog' || pathname === '/api/agents/v1/manifest' ||
      pathname.startsWith('/api/customer/repair-orders/') && pathname.endsWith('/approve-cash-on-delivery') ||
      pathname.startsWith('/api/technician/orders/') && pathname.endsWith('/confirm-receipt')) {
    fail(res, 410, 'Esta función está pausada durante el MVP local de reparaciones.');
    return;
  }

  // Cookie-authenticated writes and authentication mutations are same-origin only.
  if (['POST','PUT','PATCH','DELETE'].includes(method) &&
      (hasSessionCookie(req) || pathname.startsWith('/api/auth/')) &&
      !validateSameOrigin(req)) {
    fail(res, 403, 'Solicitud de origen no válido.');
    return;
  }

  try {
    if (pathname === '/api/payments/conekta/config' && method === 'GET') {
      const settings = getConektaSettings();
      send(res, 200, {
        enabled: settings.enabled,
        providers: settings.enabled ? settings.providers.map(id => ({ id, label: CONEKTA_PROVIDER_LABELS[id] })) : [],
      });
      return;
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      if (!process.env.DATABASE_URL) {
        fail(res, 503, 'La conexión de Neon no está configurada en este entorno.');
        return;
      }
      try {
        await pool.query('SELECT 1');
        send(res, 200, { ok: true, database: 'connected', runtime: 'shared-api' });
      } catch {
        fail(res, 503, 'No se pudo conectar con Neon. Revisa DATABASE_URL y el estado de la rama.');
      }
      return;
    }

    if (!process.env.DATABASE_URL) {
      fail(res, 503, 'La conexión de base de datos no está configurada.');
      return;
    }


    // MVP repair booking: the customer selects services, requests an appointment and pays a verified reservation advance.
    if (pathname === '/api/repair-booking/config' && req.method === 'GET') {
      const result = await pool.query(
        `SELECT enabled,reservation_fee_mxn,min_notice_hours,max_advance_days
         FROM repair_booking_settings WHERE setting_key='default' LIMIT 1`
      );
      const setting = result.rows[0];
      const reservationFeeMxn = Number(setting?.reservation_fee_mxn || 0);
      send(res,200,{
        enabled:Boolean(setting?.enabled) && reservationFeeMxn > 0,
        reservationFeeMxn,
        minNoticeHours:Number(setting?.min_notice_hours || 24),
        maxAdvanceDays:Number(setting?.max_advance_days || 30),
        reservationFeeCredit:true,
      });
      return;
    }

    if (pathname === '/api/admin/repair-booking/settings' && req.method === 'GET') {
      const admin = await requireRole(req,res,['admin']);
      if (!admin) return;
      const result = await pool.query(
        `SELECT enabled,reservation_fee_mxn,min_notice_hours,max_advance_days,updated_at
         FROM repair_booking_settings WHERE setting_key='default' LIMIT 1`
      );
      send(res,200,{settings:result.rows[0] || {enabled:false,reservation_fee_mxn:0,min_notice_hours:24,max_advance_days:30}});
      return;
    }

    if (pathname === '/api/admin/repair-booking/settings' && req.method === 'PUT') {
      const admin = await requireRole(req,res,['admin']);
      if (!admin) return;
      const fee = amount(body.reservationFeeMxn);
      const enabled = body.enabled === true;
      const minNoticeHours = Number(body.minNoticeHours ?? 24);
      const maxAdvanceDays = Number(body.maxAdvanceDays ?? 30);
      if (fee === null || fee > 5000 || (enabled && fee <= 0) ||
          !Number.isInteger(minNoticeHours) || minNoticeHours < 1 || minNoticeHours > 168 ||
          !Number.isInteger(maxAdvanceDays) || maxAdvanceDays < 1 || maxAdvanceDays > 180) {
        fail(res,400,'Configura una cuota válida y un plazo de agenda entre 1 y 168 horas y entre 1 y 180 días.');
        return;
      }
      const saved = await pool.query(
        `INSERT INTO repair_booking_settings(setting_key,enabled,reservation_fee_mxn,min_notice_hours,max_advance_days,updated_by,updated_at)
         VALUES('default',$1,$2,$3,$4,$5,now())
         ON CONFLICT(setting_key) DO UPDATE SET enabled=EXCLUDED.enabled,reservation_fee_mxn=EXCLUDED.reservation_fee_mxn,
           min_notice_hours=EXCLUDED.min_notice_hours,max_advance_days=EXCLUDED.max_advance_days,
           updated_by=EXCLUDED.updated_by,updated_at=now()
         RETURNING enabled,reservation_fee_mxn,min_notice_hours,max_advance_days,updated_at`,
        [enabled,fee,minNoticeHours,maxAdvanceDays,admin.id]
      );
      send(res,200,{settings:saved.rows[0],message:enabled?'Agenda con anticipo habilitada.':'Agenda con anticipo pausada.'});
      return;
    }

    if (pathname === '/api/customer/repair-orders' && req.method === 'POST') {
      const customer = await requireRole(req, res, ['customer']);
      if (!customer) return;
      const deviceModel = cleanString(body.deviceModel, 100);
      const issue = cleanString(body.issue, 1000);
      const phone = cleanString(body.phone, 30);
      const paymentMode = body.paymentMode === 'cash_on_delivery' ? 'cash_on_delivery' : 'prepaid';
      const allowedServices: Record<string,string> = {
        screen:'Cambio de pantalla',
        backglass:'Cambio de tapa trasera',
        battery:'Cambio de batería',
        diagnosis:'Diagnóstico general',
      };
      const selectedServices = Array.isArray(body.services)
        ? [...new Set(body.services.map((value:any)=>cleanString(value,30)).filter((value:string)=>Object.prototype.hasOwnProperty.call(allowedServices,value)))]
        : [];
      const serviceDescription = selectedServices.map((key:string)=>allowedServices[key]).join(', ');
      const requestedAtText = cleanString(body.requestedAppointmentAt,80);
      const requestedAt = requestedAtText ? new Date(requestedAtText) : null;
      if (deviceModel.length < 3 || issue.length < 5 || selectedServices.length === 0 ||
          !requestedAt || !Number.isFinite(requestedAt.getTime())) {
        fail(res,400,'Completa el modelo, la falla, los servicios y la fecha de visita.');
        return;
      }
      const settingResult = await pool.query(
        `SELECT enabled,reservation_fee_mxn,min_notice_hours,max_advance_days
         FROM repair_booking_settings WHERE setting_key='default' LIMIT 1`
      );
      const setting = settingResult.rows[0];
      const reservationFee = Number(setting?.reservation_fee_mxn || 0);
      if (!setting?.enabled || reservationFee <= 0) {
        fail(res,409,'La agenda con anticipo todavía no está habilitada. Contacta a Tapachula Store.');
        return;
      }
      const now = Date.now();
      const requestedTime = requestedAt.getTime();
      const minTime = now + Number(setting.min_notice_hours || 24) * 60 * 60 * 1000;
      const maxTime = now + Number(setting.max_advance_days || 30) * 24 * 60 * 60 * 1000;
      if (requestedTime < minTime || requestedTime > maxTime) {
        fail(res,400,'La fecha debe respetar el tiempo mínimo de anticipación y el periodo de agenda disponible.');
        return;
      }
      const created = await withTransaction(async (client) => {
        if (phone) await client.query('UPDATE app_users SET phone=$2 WHERE id=$1', [customer.id, phone]);
        const orderNumber = makeOrderNumber();
        const result = await client.query(
          `INSERT INTO repair_orders(
             order_number,customer_user_id,device_model,reported_issue,service_description,part_quality,
             parts_amount,labor_amount,total_amount,status,payment_status,payment_mode,
             requested_appointment_at,appointment_status,reservation_fee_amount,reservation_fee_status
           ) VALUES($1,$2,$3,$4,$5,'Por definir',0,0,0,'quote_pending','unpaid',$6,$7,'requested',$8,'pending')
           RETURNING id,order_number,device_model,reported_issue,service_description,status,payment_status,payment_mode,
             total_amount,created_at,requested_appointment_at,appointment_status,reservation_fee_amount,reservation_fee_status`,
          [orderNumber,customer.id,deviceModel,issue,serviceDescription,paymentMode,requestedAt.toISOString(),reservationFee]
        );
        await event(client,result.rows[0].id,customer,'customer_repair_booking_requested',{
          orderNumber,paymentMode,services:selectedServices,requestedAppointmentAt:requestedAt.toISOString(),
          reservationFeeMxn:reservationFee,reservationFeeMustBeVerified:true,source:'local_repair_booking_mvp'
        });
        return result.rows[0];
      });
      send(res,201,{
        order:created,
        message:'Solicitud de cita recibida. La fecha se confirma cuando Tapachula Store verifique el anticipo y la disponibilidad. El anticipo se descuenta del total de reparación.'
      });
      return;
    }

    const confirmReservationMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]{36})\/confirm-reservation-payment$/i);
    if (confirmReservationMatch && req.method === 'POST') {
      const admin = await requireRole(req,res,['admin']);
      if (!admin) return;
      const reference = cleanString(body.paymentReference,120);
      if (!reference) { fail(res,400,'Registra la referencia de la transferencia del anticipo.'); return; }
      const result = await withTransaction(async(client)=>{
        const locked = await client.query(
          `SELECT id,order_number,reservation_fee_amount,reservation_fee_status,appointment_status
           FROM repair_orders WHERE id=$1 FOR UPDATE`,[confirmReservationMatch[1]]);
        if (!locked.rowCount) return {error:'Reserva no encontrada.'};
        const order = locked.rows[0];
        if (order.appointment_status !== 'requested' || order.reservation_fee_status !== 'pending' || Number(order.reservation_fee_amount) <= 0) {
          return {error:'La reserva no tiene un anticipo pendiente de verificación.'};
        }
        const duplicate = await client.query(
          `SELECT id FROM repair_orders WHERE reservation_fee_reference=$1 AND id<>$2 LIMIT 1`,[reference,order.id]);
        if (duplicate.rowCount) return {error:'Esta referencia ya fue utilizada en otra reserva.'};
        await client.query(
          `UPDATE repair_orders SET reservation_fee_status='paid',reservation_fee_reference=$2,
             reservation_fee_paid_at=now(),updated_at=now() WHERE id=$1`,[order.id,reference]);
        await event(client,order.id,admin,'repair_reservation_fee_verified',{
          orderNumber:order.order_number,reservationFeeMxn:Number(order.reservation_fee_amount),paymentReference:reference
        });
        return {verified:true,orderNumber:order.order_number,reservationFeeMxn:Number(order.reservation_fee_amount)};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{...result,message:'Anticipo verificado. Ahora puedes confirmar el horario solicitado.'});
      return;
    }

    const confirmAppointmentMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]{36})\/confirm-appointment$/i);
    if (confirmAppointmentMatch && req.method === 'POST') {
      const admin = await requireRole(req,res,['admin']);
      if (!admin) return;
      const result = await withTransaction(async(client)=>{
        const locked = await client.query(
          `SELECT id,order_number,requested_appointment_at,appointment_status,reservation_fee_status
           FROM repair_orders WHERE id=$1 FOR UPDATE`,[confirmAppointmentMatch[1]]);
        if (!locked.rowCount) return {error:'Reserva no encontrada.'};
        const order = locked.rows[0];
        if (order.appointment_status !== 'requested' || order.reservation_fee_status !== 'paid' || !order.requested_appointment_at) {
          return {error:'Primero verifica el anticipo y confirma que el horario esté disponible.'};
        }
        await client.query(
          `UPDATE repair_orders SET appointment_status='confirmed',confirmed_appointment_at=requested_appointment_at,updated_at=now()
           WHERE id=$1`,[order.id]);
        await event(client,order.id,admin,'repair_appointment_confirmed',{
          orderNumber:order.order_number,appointmentAt:order.requested_appointment_at
        });
        return {confirmed:true,orderNumber:order.order_number,appointmentAt:order.requested_appointment_at};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{...result,message:'Visita confirmada. El cliente ya puede acudir en el horario acordado.'});
      return;
    }

    const quoteRepairMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]{36})\/quote$/i);
    if (quoteRepairMatch && req.method === 'POST') {
      const admin = await requireRole(req, res, ['admin']);
      if (!admin) return;
      const partsAmount = amount(body.partsAmount);
      const laborAmount = amount(body.laborAmount);
      const serviceDescription = cleanString(body.serviceDescription, 300);
      const partQuality = cleanString(body.partQuality || 'Por definir', 80);
      if (partsAmount === null || laborAmount === null || !serviceDescription) {
        fail(res, 400, 'Indica el precio de la pieza, la mano de obra y el servicio propuesto.');
        return;
      }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(
          'SELECT id,order_number,status FROM repair_orders WHERE id=$1 FOR UPDATE',
          [quoteRepairMatch[1]]
        );
        if (!locked.rowCount) return { error: 'Solicitud no encontrada.' };
        if (locked.rows[0].status !== 'quote_pending') return { error: 'Esta solicitud ya tiene una cotización o fue procesada.' };
        const total = Number((partsAmount + laborAmount).toFixed(2));
        const saved = await client.query(
          `UPDATE repair_orders SET parts_amount=$2,labor_amount=$3,total_amount=$4,
             service_description=$5,part_quality=$6,status='awaiting_payment',
             quote_valid_until=now()+interval '48 hours',updated_at=now()
           WHERE id=$1 RETURNING id,order_number,status,total_amount,payment_mode`,
          [locked.rows[0].id,partsAmount,laborAmount,total,serviceDescription,partQuality]
        );
        await event(client, locked.rows[0].id, admin, 'repair_quote_sent', {
          orderNumber: locked.rows[0].order_number, partsAmount, laborAmount, total, partQuality
        });
        return saved.rows[0];
      });
      if ('error' in result && result.error) { fail(res, 409, result.error); return; }
      send(res, 200, { order: result, message: 'Cotización enviada a la cuenta del cliente.' });
      return;
    }


    const customerCodeMatch = pathname.match(new RegExp('^/api/customer/repair-orders/([a-f0-9-]{36})/customer-code$', 'i'));
    if (customerCodeMatch && req.method === 'GET') {
      const customer = await requireRole(req,res,['customer']);
      if (!customer) return;
      const result = await pool.query(
        `SELECT ac.code_ciphertext,ac.expires_at
         FROM repair_orders r JOIN authorization_codes ac ON ac.repair_order_id=r.id
         WHERE r.id=$1 AND r.customer_user_id=$2 AND r.status='assigned'
           AND ac.code_type='customer_authorization' AND ac.intended_user_id=r.assigned_technician_id
           AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now()
         ORDER BY ac.created_at DESC LIMIT 1`,
        [customerCodeMatch[1],customer.id]
      );
      if (!result.rowCount || !result.rows[0].code_ciphertext) {
        fail(res,404,'El código de recepción no está disponible. Contacta al administrador para reemitirlo.');
        return;
      }
      send(res,200,{customerCodeA:decryptCode(result.rows[0].code_ciphertext),expiresAt:result.rows[0].expires_at});
      return;
    }

    const acceptRepairQuoteMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]{36})\/accept-quote$/i);
    if (acceptRepairQuoteMatch && req.method === 'POST') {
      const customer = await requireRole(req, res, ['customer']);
      if (!customer) return;
      const result = await withTransaction(async (client) => {
        const locked = await client.query(
          'SELECT id,order_number,status,payment_mode,total_amount,reservation_fee_amount,reservation_fee_status FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE',
          [acceptRepairQuoteMatch[1],customer.id]
        );
        if (!locked.rowCount) return { error: 'Cotización no encontrada.', status: 404 };
        if (locked.rows[0].status !== 'awaiting_payment' || Number(locked.rows[0].total_amount) <= 0) {
          return { error: 'La cotización no está disponible para aceptación.', status: 409 };
        }
        const reservationCredit = locked.rows[0].reservation_fee_status === 'paid'
          ? Number(locked.rows[0].reservation_fee_amount || 0) : 0;
        const balanceDue = Math.max(0,Number(locked.rows[0].total_amount)-reservationCredit);
        const fullyCovered = reservationCredit > 0 && balanceDue <= 0;
        const saved = await client.query(
          `UPDATE repair_orders SET status=$2,payment_status=CASE WHEN $2='paid' THEN 'paid' ELSE payment_status END,
             payment_reference=CASE WHEN $2='paid' THEN 'RESERVATION-CREDIT' ELSE payment_reference END,
             paid_at=CASE WHEN $2='paid' THEN now() ELSE paid_at END,
             customer_approved_at=now(),updated_at=now()
           WHERE id=$1 RETURNING id,order_number,status,payment_mode,total_amount,reservation_fee_amount,reservation_fee_status`,
          [locked.rows[0].id,fullyCovered?'paid':'customer_approved']
        );
        (saved.rows[0] as any).balance_due = balanceDue;
        await event(client, locked.rows[0].id, customer, 'customer_accepted_repair_quote', {
          orderNumber: locked.rows[0].order_number, paymentMode: locked.rows[0].payment_mode
        });
        return saved.rows[0];
      });
      if ('error' in result && result.error) { fail(res, (result as any).status || 409, result.error); return; }
      const message = result.status === 'paid'
        ? 'Cotización aceptada. Tu anticipo cubre el total; no queda saldo de reparación.'
        : result.payment_mode === 'cash_on_delivery'
          ? 'Cotización aceptada. El anticipo de reserva se descuenta del total y el saldo se paga al recibir el equipo reparado.'
          : 'Cotización aceptada. El anticipo de reserva se descuenta del total; coordina la transferencia del saldo restante y espera la verificación del administrador.';
      send(res, 200, { order: result, message });
      return;
    }

    // MVP workspace: only the administrator, customers and technicians can see operational data.
    if (pathname === '/api/operations/workspace' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin','customer','technician']);
      if (!user) return;
      if (user.role === 'admin') {
        const [staff,orders] = await Promise.all([
          pool.query(
            `SELECT u.id,u.email,u.full_name,u.phone,u.is_active,COALESCE(tp.specialties,'{}') AS specialties,
              COALESCE(rating.rating_count,0)::int AS rating_count,rating.average_rating
             FROM app_users u LEFT JOIN technician_profiles tp ON tp.user_id=u.id
             LEFT JOIN LATERAL (
               SELECT count(*)::int AS rating_count,round(avg(overall_score)::numeric,2) AS average_rating
               FROM technician_service_ratings WHERE technician_user_id=u.id
             ) rating ON true
             WHERE u.role='technician' ORDER BY rating.average_rating DESC NULLS LAST,u.created_at DESC`
          ),
          pool.query(
            `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,
              r.parts_amount,r.labor_amount,r.total_amount,r.status,r.payment_status,r.payment_mode,
              r.payment_reference,r.customer_approved_at,r.technician_amount,r.created_at,
              r.requested_appointment_at,r.confirmed_appointment_at,r.appointment_status,
              r.reservation_fee_amount,r.reservation_fee_status,r.reservation_fee_reference,r.reservation_fee_paid_at,
              c.full_name AS customer_name,c.email AS customer_email,c.phone AS customer_phone,
              t.full_name AS technician_name
             FROM repair_orders r JOIN app_users c ON c.id=r.customer_user_id
             LEFT JOIN app_users t ON t.id=r.assigned_technician_id
             ORDER BY r.created_at DESC LIMIT 200`
          )
        ]);
        send(res,200,{role:user.role,staff:staff.rows,orders:orders.rows});
        return;
      }
      if (user.role === 'technician') {
        const orders = await pool.query(
          `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,
             r.status,r.payment_status,r.payment_mode,r.technician_amount,r.created_at
           FROM repair_orders r WHERE r.assigned_technician_id=$1
           ORDER BY r.created_at DESC LIMIT 100`,
          [user.id]
        );
        send(res,200,{role:user.role,orders:orders.rows});
        return;
      }
      const orders = await pool.query(
        `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,
          r.parts_amount,r.labor_amount,r.total_amount,r.status,r.payment_status,r.payment_mode,
          r.payment_reference,r.customer_approved_at,r.created_at,r.delivered_at,
          r.requested_appointment_at,r.confirmed_appointment_at,r.appointment_status,
          r.reservation_fee_amount,r.reservation_fee_status,r.reservation_fee_reference,r.reservation_fee_paid_at,
          (r.assigned_technician_id IS NOT NULL) AS has_technician,
          t.full_name AS technician_name,rt.id AS rating_id,rt.overall_score
         FROM repair_orders r LEFT JOIN app_users t ON t.id=r.assigned_technician_id
         LEFT JOIN technician_service_ratings rt ON rt.repair_order_id=r.id
         WHERE r.customer_user_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
        [user.id]
      );
      send(res,200,{role:user.role,orders:orders.rows});
      return;
    }


    const conektaStatusMatch = pathname.match(/^\/api\/store\/orders\/([A-Za-z0-9-]{8,80})\/conekta-status$/i);
    if (conektaStatusMatch && req.method === 'GET') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const result = await pool.query(
        `SELECT order_number,payment_status,order_status,total_amount,conekta_provider
         FROM store_orders WHERE order_number=$1 AND customer_user_id=$2 LIMIT 1`,
        [conektaStatusMatch[1], user.id]
      );
      if (!result.rowCount) { fail(res, 404, 'No encontramos ese pedido en tu cuenta.'); return; }
      const row = result.rows[0];
      send(res, 200, {
        orderNumber: row.order_number,
        paymentStatus: row.payment_status,
        orderStatus: row.order_status,
        totalAmount: Number(row.total_amount),
        provider: row.conekta_provider ? (CONEKTA_PROVIDER_LABELS[row.conekta_provider as ConektaBnplProvider] || null) : null,
      });
      return;
    }

    if (pathname === '/api/admin/integrations' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await pool.query(
        `SELECT e.id,e.name,e.credential_prefix,e.status,e.scopes,e.created_at,e.last_used_at,
                e.expires_at,e.revoked_at,u.id AS supplier_user_id,u.full_name AS supplier_name,
                COALESCE(sp.business_name,'') AS business_name,
                (SELECT count(*)::int FROM external_integration_events ev WHERE ev.integration_id=e.id) AS received_events,
                (SELECT count(*)::int FROM external_integration_events ev WHERE ev.integration_id=e.id AND ev.status='pending') AS pending_events
         FROM external_integrations e
         JOIN app_users u ON u.id=e.owner_user_id
         LEFT JOIN supplier_profiles sp ON sp.user_id=u.id
         ORDER BY e.created_at DESC LIMIT 200`
      );
      send(res, 200, { integrations: result.rows });
      return;
    }

    if (pathname === '/api/admin/integrations' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const supplierUserId = cleanString(body.supplierUserId, 64);
      const integrationName = cleanString(body.name, 120);
      const expiresInDays = body.expiresInDays === undefined ? 365 : Number(body.expiresInDays);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supplierUserId) || integrationName.length < 2 ||
          !Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 730) {
        fail(res, 400, 'Selecciona un proveedor, indica un nombre y una vigencia de 1 a 730 días.');
        return;
      }
      const supplier = await pool.query(
        `SELECT id,full_name FROM app_users WHERE id=$1 AND role='supplier' AND is_active=true LIMIT 1`,
        [supplierUserId]
      );
      if (!supplier.rowCount) { fail(res, 404, 'No encontramos un proveedor activo para esta integración.'); return; }
      const apiKey = 'ts_live_' + crypto.randomBytes(32).toString('base64url');
      const prefix = apiKey.slice(0, 15);
      const created = await pool.query(
        `INSERT INTO external_integrations
          (owner_user_id,name,credential_hash,credential_prefix,scopes,created_by,expires_at)
         VALUES($1,$2,$3,$4,ARRAY['events:write']::text[],$5,now()+($6::int * interval '1 day'))
         RETURNING id,name,credential_prefix,scopes,created_at,expires_at,status`,
        [supplierUserId, integrationName, hash(apiKey), prefix, user.id, expiresInDays]
      );
      send(res, 201, {
        integration: { ...created.rows[0], supplierUserId, supplierName: supplier.rows[0].full_name },
        apiKey,
        warning: 'Esta credencial se muestra una sola vez. Guárdala en el sistema que realizará la conexión.',
      });
      return;
    }

    const revokeIntegrationMatch = pathname.match(/^\/api\/admin\/integrations\/([a-f0-9-]{36})\/revoke$/i);
    if (revokeIntegrationMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const revoked = await pool.query(
        `UPDATE external_integrations
         SET status='revoked',revoked_at=COALESCE(revoked_at,now()),revoked_by=$2
         WHERE id=$1 AND status='active'
         RETURNING id,status,revoked_at`,
        [revokeIntegrationMatch[1], user.id]
      );
      if (!revoked.rowCount) { fail(res, 404, 'La integración no existe o ya fue revocada.'); return; }
      send(res, 200, { integration: revoked.rows[0], message: 'La credencial quedó revocada y ya no puede conectarse.' });
      return;
    }

    if (pathname === '/api/admin/integration-events' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const parsedUrl = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const status = cleanString(parsedUrl.searchParams.get('status'), 20) || 'pending';
      const integrationIdValue = cleanString(parsedUrl.searchParams.get('integrationId'), 64);
      const integrationId = integrationIdValue || null;
      const limitRaw = Number(parsedUrl.searchParams.get('limit') || 50);
      const limit = Number.isInteger(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;
      if (!['pending','processed','failed','all'].includes(status) ||
          (integrationId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(integrationId))) {
        fail(res, 400, 'Filtro de estado o identificador de integración no válido.');
        return;
      }
      const result = await pool.query(
        `SELECT ev.id,ev.integration_id,ev.sync_id,ev.external_event_id,ev.event_type,
                ev.occurred_at,ev.payload,ev.status,ev.received_at,ev.processed_at,ev.processing_error,
                e.name AS integration_name,u.full_name AS supplier_name
         FROM external_integration_events ev
         JOIN external_integrations e ON e.id=ev.integration_id
         JOIN app_users u ON u.id=e.owner_user_id
         WHERE ($1='all' OR ev.status=$1)
           AND ($2::uuid IS NULL OR ev.integration_id=$2::uuid)
         ORDER BY ev.received_at DESC LIMIT $3`,
        [status, integrationId, limit]
      );
      send(res, 200, { events: result.rows });
      return;
    }

    if (pathname === '/api/integrations/v1/ping' && req.method === 'GET') {
      let integration: ExternalIntegration | null;
      try { integration = await authenticateExternalIntegration(req); }
      catch { fail(res, 503, 'No se pudo validar la credencial de integración.'); return; }
      if (!integration) { fail(res, 401, 'Credencial de integración inválida, vencida o revocada.'); return; }
      await pool.query(`UPDATE external_integrations SET last_used_at=now() WHERE id=$1`, [integration.id]);
      send(res, 200, {
        connected: true,
        apiVersion: 'v1',
        integration: integration.integration_name,
        capabilities: ['events:write'],
      });
      return;
    }

    if (pathname === '/api/integrations/v1/events' && req.method === 'POST') {
      let integration: ExternalIntegration | null;
      try { integration = await authenticateExternalIntegration(req); }
      catch { fail(res, 503, 'No se pudo validar la credencial de integración.'); return; }
      if (!integration) { fail(res, 401, 'Credencial de integración inválida, vencida o revocada.'); return; }

      let serialized: string;
      try { serialized = JSON.stringify(body); }
      catch { fail(res, 400, 'El contenido enviado no es JSON válido.'); return; }
      if (Buffer.byteLength(serialized, 'utf8') > 1024 * 1024) {
        fail(res, 413, 'El lote supera el límite de 1 MB.');
        return;
      }
      const events = body.events;
      if (!Array.isArray(events) || events.length < 1 || events.length > 25) {
        fail(res, 400, 'Envía entre 1 y 25 eventos en el lote.');
        return;
      }
      const normalizedEvents: Array<{ eventId: string; eventType: string; occurredAt: string | null; payload: Record<string, any> }> = [];
      for (const item of events) {
        if (!isPlainObject(item)) { fail(res, 400, 'Cada evento debe ser un objeto JSON.'); return; }
        const eventId = typeof item.eventId === 'string' ? item.eventId.trim() : '';
        const eventType = typeof item.eventType === 'string' ? item.eventType.trim() : '';
        const occurredAtText = typeof item.occurredAt === 'string' ? item.occurredAt.trim() : '';
        const invalidOccurredAtType = item.occurredAt !== undefined && item.occurredAt !== null && typeof item.occurredAt !== 'string';
        const occurredAtDate = occurredAtText ? new Date(occurredAtText) : null;
        if (!eventId || eventId.length > 180 || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/.test(eventType) ||
            !isPlainObject(item.payload) || invalidOccurredAtType ||
            (occurredAtText && (!occurredAtDate || Number.isNaN(occurredAtDate.getTime())))) {
          fail(res, 400, 'Cada evento requiere eventId, eventType, un payload de objeto JSON y una fecha válida opcional.');
          return;
        }
        normalizedEvents.push({
          eventId,
          eventType,
          occurredAt: occurredAtDate ? occurredAtDate.toISOString() : null,
          payload: item.payload,
        });
      }

      const received = await withTransaction(async (client) => {
        const sync = await client.query(
          `INSERT INTO external_integration_syncs(integration_id,external_batch_id,received_count)
           VALUES($1,$2,$3) RETURNING id`,
          [integration.id, cleanString(body.batchId, 180) || null, normalizedEvents.length]
        );
        let accepted = 0;
        let duplicates = 0;
        for (const item of normalizedEvents) {
          const inserted = await client.query(
            `INSERT INTO external_integration_events
              (integration_id,sync_id,external_event_id,event_type,occurred_at,payload)
             VALUES($1,$2,$3,$4,$5,$6::jsonb)
             ON CONFLICT (integration_id,external_event_id) DO NOTHING
             RETURNING id`,
            [integration.id, sync.rows[0].id, item.eventId, item.eventType, item.occurredAt, JSON.stringify(item.payload)]
          );
          if (inserted.rowCount) accepted += 1;
          else duplicates += 1;
        }
        await client.query(
          `UPDATE external_integration_syncs
           SET accepted_count=$2,duplicate_count=$3,completed_at=now()
           WHERE id=$1`,
          [sync.rows[0].id, accepted, duplicates]
        );
        await client.query(`UPDATE external_integrations SET last_used_at=now() WHERE id=$1`, [integration.id]);
        return { syncId: sync.rows[0].id, received: normalizedEvents.length, accepted, duplicates };
      });
      send(res, 202, {
        ...received,
        status: 'received',
        message: 'Los eventos quedaron almacenados para revisión y adaptación. Aún no modifican el catálogo.',
      });
      return;
    }


    if (pathname.startsWith('/api/agents/v1/') && req.method === 'GET') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    }

    if (pathname === '/api/agents/v1/manifest' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
      const baseUrl = (process.env.APP_URL || 'https://reparacelstore.vercel.app').replace(/\/+$/, '');
      const conektaSettings = getConektaSettings();
      const activePaymentMethods = conektaSettings.enabled
        ? conektaSettings.providers.map(id => CONEKTA_PROVIDER_LABELS[id])
        : [];
      send(res, 200, {
        name: 'Tapachula Store',
        description: 'Tienda y servicio técnico independiente de refacciones compatibles con iPhone en Tapachula, Chiapas, México. No afiliada ni autorizada por Apple Inc.',
        website: baseUrl,
        locale: 'es-MX',
        currency: 'MXN',
        areaServed: { city: 'Tapachula', region: 'Chiapas', country: 'MX' },
        discovery: { catalog: baseUrl + '/api/agents/v1/catalog', documentation: baseUrl + '/llms.txt' },
        capabilities: ['public_product_discovery','live_availability','public_prices','merchant_website_checkout'],
        protocols: { schemaOrgJsonLd: true, httpJsonCatalog: true, universalCommerceProtocol: 'not_yet_integrated', agenticCommerceProtocol: 'not_yet_integrated', modelContextProtocol: 'not_yet_integrated' },
        checkout: { mode: 'merchant_website', url: baseUrl + '/carrito', requiresCustomerAccount: true, agentCartHandoff: false, directAgentPayment: false, paymentMethods: activePaymentMethods, note: activePaymentMethods.length ? 'Solo se muestran métodos Conekta habilitados y validados por el servidor; no se aceptan pagos delegados de agentes externos.' : 'Los pagos en línea todavía no están habilitados. Conekta está pendiente de activación; el cliente debe contactar a un asesor para coordinar su pedido.' },
        privacy: { supplierIdentityPublic: false, supplierCostsPublic: false, internalMarginsPublic: false, customerDataPublic: false },
        updatedAt: new Date().toISOString()
      });
      return;
    }

    if (pathname === '/api/agents/v1/catalog' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      const baseUrl = (process.env.APP_URL || 'https://reparacelstore.vercel.app').replace(/\/+$/, '');
      const [products, screens, batteries, backglasses] = await Promise.all([
        pool.query(
          `SELECT product_id,name,category,unit_price,stock
           FROM store_catalog_products
           WHERE published=true AND unit_price>0
           ORDER BY category,name LIMIT 500`
        ),
        pool.query(
          `SELECT p.id,p.device_model,p.screen_type,l.store_title,l.sales_description,l.image_url,l.sale_price,
             EXISTS(SELECT 1 FROM supplier_screen_inventory i JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
                    WHERE i.store_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
           FROM store_screen_products p JOIN store_screen_product_listings l ON l.product_id=p.id
           WHERE p.status<>'archived' AND l.published=true AND l.sale_price>0
           ORDER BY p.device_model,p.screen_type LIMIT 500`
        ),
        pool.query(
          `SELECT p.id,p.device_model,p.battery_type,l.store_title,l.sales_description,l.image_url,l.sale_price,
             EXISTS(SELECT 1 FROM supplier_battery_inventory i JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
                    WHERE i.battery_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
           FROM store_battery_products p JOIN store_battery_product_listings l ON l.product_id=p.id
           WHERE p.status<>'archived' AND l.published=true AND l.sale_price>0
           ORDER BY p.device_model,p.battery_type LIMIT 500`
        ),
        pool.query(
          `SELECT p.id,p.device_model,p.color_name,l.store_title,l.sales_description,l.image_url,l.sale_price,
             EXISTS(SELECT 1 FROM supplier_backglass_inventory i JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
                    WHERE i.backglass_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
           FROM store_backglass_products p JOIN store_backglass_product_listings l ON l.product_id=p.id
           WHERE p.status='active' AND l.published=true AND l.sale_price>0
           ORDER BY p.device_model,p.color_name LIMIT 500`
        )
      ]);
      const itemUrl = (name: string) => baseUrl + '/catalogo?q=' + encodeURIComponent(name);
      const items = [
        ...products.rows.map((row: any) => ({
          id: String(row.product_id), name: row.name, category: row.category,
          price: Number(row.unit_price), currency: 'MXN',
          availability: Number(row.stock)>0?'https://schema.org/InStock':'https://schema.org/OutOfStock',
          available: Number(row.stock)>0, url: itemUrl(row.name), image: null,
          description: row.name + ' · ' + row.category
        })),
        ...screens.rows.map((row: any) => {
          const name=row.store_title || 'Pantalla ' + row.screen_type + ' para ' + row.device_model;
          return {id:'screen:'+row.id,name,category:'Pantallas para iPhone',model:row.device_model,variant:row.screen_type,
            description:row.sales_description||name,price:Number(row.sale_price),currency:'MXN',
            available:Boolean(row.available),availability:row.available?'https://schema.org/InStock':'https://schema.org/OutOfStock',
            image:row.image_url||null,url:itemUrl(name)};
        }),
        ...batteries.rows.map((row: any) => {
          const name=row.store_title || 'Batería ' + row.battery_type + ' para ' + row.device_model;
          return {id:'battery:'+row.id,name,category:'Baterías para iPhone',model:row.device_model,variant:row.battery_type,
            description:row.sales_description||name,price:Number(row.sale_price),currency:'MXN',
            available:Boolean(row.available),availability:row.available?'https://schema.org/InStock':'https://schema.org/OutOfStock',
            image:row.image_url||null,url:itemUrl(name)};
        }),
        ...backglasses.rows.map((row: any) => {
          const name=row.store_title || 'Tapa trasera ' + row.color_name + ' para ' + row.device_model;
          return {id:'backglass:'+row.id,name,category:'Tapas traseras para iPhone',model:row.device_model,variant:row.color_name,
            description:row.sales_description||name,price:Number(row.sale_price),currency:'MXN',
            available:Boolean(row.available),availability:row.available?'https://schema.org/InStock':'https://schema.org/OutOfStock',
            image:row.image_url||null,url:itemUrl(name)};
        })
      ];
      send(res,200,{
        merchant:{name:'Tapachula Store',url:baseUrl,areaServed:'Tapachula, Chiapas, México'},
        currency:'MXN',locale:'es-MX',count:items.length,items,
        rules:{pricesArePublicSalePrices:true,availabilityIsLiveBoolean:true,supplierCostsExposed:false,supplierIdentityExposed:false,exactStockExposed:false},
        updatedAt:new Date().toISOString()
      });
      return;
    }

    if (pathname === '/api/storefront/config' && req.method === 'GET') {
      res.setHeader('Cache-Control','public, max-age=60, stale-while-revalidate=300');
      const [shipping,services]=await Promise.all([
        pool.query(`SELECT config FROM store_shipping_settings WHERE id='default' LIMIT 1`),
        pool.query(`SELECT category,price FROM store_service_prices
          WHERE is_active=true AND device_model='' AND variant=''
          ORDER BY updated_at DESC`)
      ]);
      if (!shipping.rowCount) {
        fail(res,503,'Las opciones de entrega todavía no están configuradas.');
        return;
      }
      const repairPricesByCategory: Record<string,number> = {};
      for (const service of services.rows) {
        const key = service.category === 'screen_installation' ? 'Pantalla OLED'
          : service.category === 'battery_installation' ? 'Batería'
          : service.category === 'backglass_installation' ? 'Tapa trasera'
          : service.category === 'port_maintenance' ? 'Flex de carga' : '';
        if (key) repairPricesByCategory[key] = Number(service.price);
      }
      send(res,200,{config:{
        ...shipping.rows[0].config,
        sellerName:'Tapachula Store',
        repairPricesByCategory,
        repairServiceEnabled:Object.keys(repairPricesByCategory).length>0
      }});
      return;
    }

    if (pathname === '/api/storefront/catalog' && req.method === 'GET') {
      // Public catalogue is independent from supplier stock and owner publication.
      // Only public prices and a boolean availability flag leave the server.
      res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=15');
      const [models,otherProducts,services,bundleOffer] = await Promise.all([
        pool.query(`SELECT id,display_name,generation,sort_order
          FROM apple_device_models WHERE is_active=true ORDER BY sort_order,display_name`),
        pool.query(`SELECT product_id,name,category,unit_price,stock,published
          FROM store_catalog_products ORDER BY category,name LIMIT 1000`),
        pool.query(`SELECT id,category,device_model,variant,service_name,price
          FROM store_service_prices WHERE is_active=true
          ORDER BY category,device_model,variant,service_name`),
        pool.query(`SELECT active,screen_backglass_discount_mxn
          FROM store_repair_bundle_settings WHERE id='default' LIMIT 1`)
      ]);
      send(res,200,{
        models:models.rows.map((row:any)=>({
          id:String(row.id),displayName:row.display_name,
          generation:Number(row.generation),sortOrder:Number(row.sort_order)
        })),
        otherProducts:otherProducts.rows.map((row:any)=>({
          id:String(row.product_id),name:row.name,category:row.category,
          description:row.name+' · '+row.category,
          salePrice:Number(row.unit_price)>0?Number(row.unit_price):null,
          priceConfigured:Number(row.unit_price)>0,published:Boolean(row.published),
          available:Number(row.stock)>0
        })),
        services:services.rows.map((row:any)=>({
          id:String(row.id),category:row.category,deviceModel:row.device_model,
          variant:row.variant,serviceName:row.service_name,price:Number(row.price)
        })),
        bundleOffer:{
          active:Boolean(bundleOffer.rows[0]?.active) && Number(bundleOffer.rows[0]?.screen_backglass_discount_mxn)>0,
          discountMxn:Number(bundleOffer.rows[0]?.screen_backglass_discount_mxn||0)
        },
        updatedAt:new Date().toISOString()
      });
      return;
    }

    if (pathname === '/api/storefront/model-catalog' && req.method === 'GET') {
      const parsedUrl=new URL(req.url||'/','https://tapachulastore.invalid');
      const model=cleanString(parsedUrl.searchParams.get('model'),120);
      if(!model){fail(res,400,'Selecciona un modelo de iPhone.');return;}
      res.setHeader('Cache-Control','public, s-maxage=5, stale-while-revalidate=15');
      const modelResult=await pool.query(
        `SELECT id,display_name,model_key FROM apple_device_models
         WHERE is_active=true AND model_key=$1 LIMIT 1`,
        [normalizeDeviceModel(model)]
      );
      if(!modelResult.rowCount){fail(res,404,'No encontramos ese modelo en el catálogo.');return;}
      const modelRow=modelResult.rows[0];
      const [screens,batteries,backglasses]=await Promise.all([
        pool.query(`SELECT p.id,p.device_model,p.screen_type,
          COALESCE(NULLIF(l.store_title,''),'Pantalla ' ||
            CASE p.screen_type WHEN 'soft_oled' THEN 'Soft OLED'
              WHEN 'remanufactured' THEN 'Remanufacturada'
              WHEN 'incell' THEN 'Incell' ELSE 'OLED' END || ' para ' || p.device_model) AS title,
          COALESCE(l.sales_description,'') AS description,COALESCE(l.image_url,'') AS image_url,
          CASE WHEN l.sale_price>0 THEN l.sale_price ELSE NULL END AS sale_price,
          COALESCE(l.sale_price,0)>0 AS price_configured,COALESCE(l.published,false) AS published,
          EXISTS(SELECT 1 FROM supplier_screen_inventory i
            JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
            WHERE i.store_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
          FROM store_screen_products p
          LEFT JOIN store_screen_product_listings l ON l.product_id=p.id
          WHERE p.device_model_id=$1 AND p.status<>'archived'
          ORDER BY CASE p.screen_type WHEN 'incell' THEN 1 WHEN 'oled' THEN 2 WHEN 'soft_oled' THEN 3 ELSE 4 END`,[modelRow.id]),
        pool.query(`SELECT p.id,p.device_model,p.battery_type,
          COALESCE(NULLIF(l.store_title,''),'Batería ' ||
            CASE p.battery_type WHEN 'original_new' THEN 'Original nueva'
              WHEN 'remanufactured' THEN 'Remanufacturada' ELSE 'Genérica' END || ' para ' || p.device_model) AS title,
          COALESCE(l.sales_description,'') AS description,COALESCE(l.image_url,'') AS image_url,
          CASE WHEN l.sale_price>0 THEN l.sale_price ELSE NULL END AS sale_price,
          COALESCE(l.sale_price,0)>0 AS price_configured,COALESCE(l.published,false) AS published,
          EXISTS(SELECT 1 FROM supplier_battery_inventory i
            JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
            WHERE i.battery_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
          FROM store_battery_products p
          LEFT JOIN store_battery_product_listings l ON l.product_id=p.id
          WHERE p.device_model_id=$1 AND p.status<>'archived'
          ORDER BY CASE p.battery_type WHEN 'generic' THEN 1 WHEN 'original_new' THEN 2 ELSE 3 END`,[modelRow.id]),
        pool.query(`SELECT p.id,p.device_model,p.color_name,
          COALESCE(NULLIF(l.store_title,''),'Tapa trasera ' || p.color_name || ' para ' || p.device_model) AS title,
          COALESCE(l.sales_description,'') AS description,COALESCE(l.image_url,'') AS image_url,
          CASE WHEN l.sale_price>0 THEN l.sale_price ELSE NULL END AS sale_price,
          COALESCE(l.sale_price,0)>0 AS price_configured,COALESCE(l.published,false) AS published,
          EXISTS(SELECT 1 FROM supplier_backglass_inventory i
            JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
            WHERE i.backglass_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
          FROM store_backglass_products p
          LEFT JOIN store_backglass_product_listings l ON l.product_id=p.id
          WHERE p.device_model_id=$1 AND p.status<>'archived'
          ORDER BY p.color_name`,[modelRow.id])
      ]);
      const mapVariant=(row:any,variant:string)=>({
        id:String(row.id),deviceModel:row.device_model,variant,title:row.title,
        description:row.description||'',imageUrl:row.image_url||'',
        salePrice:row.sale_price===null?null:Number(row.sale_price),
        priceConfigured:Boolean(row.price_configured),published:Boolean(row.published),
        available:Boolean(row.available)
      });
      send(res,200,{
        model:{id:String(modelRow.id),displayName:modelRow.display_name},
        screens:screens.rows.map((row:any)=>mapVariant(row,row.screen_type)),
        batteries:batteries.rows.map((row:any)=>mapVariant(row,row.battery_type)),
        backglasses:backglasses.rows.map((row:any)=>mapVariant(row,row.color_name))
      });
      return;
    }

    if (pathname === '/api/storefront/screen-models' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
      const result = await pool.query(`SELECT display_name FROM apple_device_models WHERE is_active=true ORDER BY sort_order,display_name`);
      send(res, 200, { models: result.rows.map((row: any) => row.display_name) });
      return;
    }

    if (pathname === '/api/storefront/screen-options' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      const parsedUrl = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const model = cleanString(parsedUrl.searchParams.get('model'), 120);
      if (!model) { fail(res, 400, 'Selecciona el modelo del dispositivo.'); return; }
      const modelKey = normalizeDeviceModel(model);
      const result = await pool.query(
        `SELECT p.id,p.device_model,p.screen_type,
                CASE WHEN COALESCE(l.published,false) THEN l.store_title
                     ELSE 'Pantalla ' || CASE p.screen_type WHEN 'soft_oled' THEN 'Soft OLED' WHEN 'remanufactured' THEN 'Remanufacturada' WHEN 'incell' THEN 'Incell' ELSE 'OLED' END END AS store_title,
                CASE WHEN COALESCE(l.published,false) THEN l.sales_description ELSE '' END AS sales_description,
                CASE WHEN COALESCE(l.published,false) THEN l.image_url ELSE NULL END AS image_url,
                CASE WHEN COALESCE(l.published,false) AND l.sale_price>0 THEN l.sale_price ELSE NULL END AS sale_price,
                (COALESCE(l.published,false) AND l.sale_price>0) AS price_configured,
                EXISTS (SELECT 1 FROM supplier_screen_inventory i WHERE i.store_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
         FROM store_screen_products p
         JOIN apple_device_models m ON m.id=p.device_model_id AND m.is_active=true
         LEFT JOIN store_screen_product_listings l ON l.product_id=p.id
         WHERE p.device_model_key=$1
         ORDER BY p.screen_type ASC`,
        [modelKey]
      );
      send(res, 200, {
        model,
        options: result.rows.map((row: any) => ({
          id: row.id,
          deviceModel: row.device_model,
          screenType: row.screen_type,
          storeTitle: row.store_title,
          description: row.sales_description,
          imageUrl: row.image_url || '',
          salePrice: row.sale_price === null ? null : Number(row.sale_price),
          priceConfigured: Boolean(row.price_configured),
          available: Boolean(row.available),
        })),
      });
      return;
    }

    if (pathname === '/api/storefront/battery-options' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      const parsedUrl = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const model = cleanString(parsedUrl.searchParams.get('model'), 120);
      if (!model) { fail(res, 400, 'Selecciona el modelo del dispositivo.'); return; }
      const result = await pool.query(
        `SELECT p.id,p.device_model,p.battery_type,
                COALESCE(NULLIF(l.store_title,''),'Batería ' || CASE p.battery_type WHEN 'generic' THEN 'Genérica' WHEN 'original_new' THEN 'Original nueva' ELSE 'Remanufacturada' END) AS store_title,
                COALESCE(l.sales_description,'') AS sales_description,
                COALESCE(l.image_url,'') AS image_url,
                l.sale_price,
                (COALESCE(l.published,false) AND l.sale_price>0) AS price_configured,
                EXISTS (SELECT 1 FROM supplier_battery_inventory i JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true WHERE i.battery_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
         FROM store_battery_products p
         JOIN apple_device_models m ON m.id=p.device_model_id AND m.is_active=true
         LEFT JOIN store_battery_product_listings l ON l.product_id=p.id
         WHERE m.model_key=$1 AND p.status<>'archived'
         ORDER BY CASE p.battery_type WHEN 'generic' THEN 1 WHEN 'original_new' THEN 2 ELSE 3 END`,
        [normalizeDeviceModel(model)]
      );
      send(res, 200, { model, options: result.rows.map((row: any) => ({
        id: row.id, deviceModel: row.device_model, batteryType: row.battery_type,
        storeTitle: row.store_title, description: row.sales_description, imageUrl: row.image_url,
        salePrice: row.sale_price === null ? null : Number(row.sale_price),
        priceConfigured: Boolean(row.price_configured), available: Boolean(row.available),
      })) });
      return;
    }


    if (pathname === '/api/storefront/backglass-options' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      const parsedUrl = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const model = cleanString(parsedUrl.searchParams.get('model'), 120);
      if (!model) { fail(res, 400, 'Selecciona el modelo del dispositivo.'); return; }
      const result = await pool.query(
        `SELECT p.id,p.device_model,p.color_name,
                COALESCE(NULLIF(l.store_title,''),'Tapa trasera ' || p.color_name || ' para ' || p.device_model) AS store_title,
                COALESCE(l.sales_description,'') AS sales_description,COALESCE(l.image_url,'') AS image_url,
                l.sale_price,(COALESCE(l.published,false) AND l.sale_price>0) AS price_configured,
                EXISTS (SELECT 1 FROM supplier_backglass_inventory i JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true
                        WHERE i.backglass_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
         FROM store_backglass_products p JOIN apple_device_models m ON m.id=p.device_model_id AND m.is_active=true
         LEFT JOIN store_backglass_product_listings l ON l.product_id=p.id
         WHERE m.model_key=$1 AND p.status<>'archived'
         ORDER BY p.color_name`,
        [normalizeDeviceModel(model)]
      );
      send(res, 200, { model, options: result.rows.map((row: any) => ({
        id: row.id, deviceModel: row.device_model, colorName: row.color_name,
        storeTitle: row.store_title, description: row.sales_description, imageUrl: row.image_url,
        salePrice: row.sale_price === null ? null : Number(row.sale_price),
        priceConfigured: Boolean(row.price_configured), available: Boolean(row.available),
      })) });
      return;
    }

    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const ip = requestIp(req);
      if (!await consumeRateLimit('register',ip,5,60)) { fail(res,429,'Demasiados intentos de registro. Intenta nuevamente más tarde.'); return; }
      const email = cleanString(body.email, 160).toLowerCase();
      const name = cleanString(body.name, 80);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fail(res, 400, 'Correo electrónico inválido.'); return; }
      if (name.length < 2 || password.length < 8 || password.length > 128) {
        fail(res, 400, 'Usa tu nombre y una contraseña de al menos 8 caracteres.');
        return;
      }
      const result = await pool.query(
        `INSERT INTO app_users(email,full_name,password_hash,role) VALUES($1,$2,$3,'customer') ON CONFLICT DO NOTHING RETURNING id,email,full_name,role`,
        [email, name, hashPassword(password)]
      );
      if (!result.rowCount) { fail(res, 409, 'Ya existe una cuenta con ese correo.'); return; }
      const row = result.rows[0];
      send(res, 201, await createSession({ id: row.id, email: row.email, name: row.full_name, role: row.role }, res));
      return;
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const email = cleanString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password.slice(0,128) : '';
      const loginKey = email;
      if (!await consumeRateLimit('login',loginKey,8,15) ||
          !await consumeRateLimit('login_ip',requestIp(req),30,15)) {
        fail(res,429,'Demasiados intentos de acceso. Espera 15 minutos antes de volver a intentarlo.'); return;
      }
      const result = await pool.query(
        `SELECT id,email,full_name,password_hash,role FROM app_users WHERE lower(email)=lower($1) AND is_active=true AND role IN ('admin','customer','technician') LIMIT 1`,
        [email]
      );
      if (!result.rowCount) {
        crypto.scryptSync(password, 'tapachula-store-login-dummy-salt', 64);
        const owner = await pool.query(`SELECT id FROM app_users WHERE role='admin' LIMIT 1`);
        if (!owner.rowCount && process.env.OWNER_BOOTSTRAP_TOKEN) {
          send(res, 409, { code: 'ADMIN_SETUP_REQUIRED', error: 'El acceso de propietario debe activarse con el código privado de configuración.' });
          return;
        }
        fail(res, 401, 'Credenciales de acceso incorrectas.');
        return;
      }
      if (!verifyPassword(password, result.rows[0].password_hash)) {
        fail(res, 401, 'Credenciales de acceso incorrectas.');
        return;
      }
      const row = result.rows[0];
      await clearRateLimit('login',loginKey);
      send(res, 200, await createSession({ id: row.id, email: row.email, name: row.full_name, role: row.role }, res));
      return;
    }

    if (pathname === '/api/auth/admin/claim' && req.method === 'POST') {
      const claimIp = requestIp(req);
      if (!await consumeRateLimit('admin_claim',claimIp,3,60)) { fail(res,429,'Demasiados intentos de activación. Intenta más tarde.'); return; }
      const email = cleanString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const suppliedToken = typeof body.bootstrapToken === 'string' ? body.bootstrapToken : '';
      const expectedToken = process.env.OWNER_BOOTSTRAP_TOKEN || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !expectedToken || !safeEqual(suppliedToken, expectedToken)) {
        fail(res, 403, 'El correo o el código privado de activación no son válidos.');
        return;
      }
      if (password.length < 12 || password.length > 128) {
        fail(res, 400, 'La contraseña del propietario debe tener al menos 12 caracteres.');
        return;
      }
      const created = await withTransaction(async (client) => {
        const exists = await client.query(`SELECT id FROM app_users WHERE role='admin' LIMIT 1`);
        if (exists.rowCount) return null;
        const result = await client.query(
          `INSERT INTO app_users(email,full_name,password_hash,role) VALUES($1,$2,$3,'admin') RETURNING id,email,full_name,role`,
          [email, 'Propietario Tapachula Store', hashPassword(password)]
        );
        return result.rows[0];
      });
      if (!created) { fail(res, 409, 'El acceso de propietario ya fue activado.'); return; }
      send(res, 201, await createSession({ id: created.id, email: created.email, name: created.full_name, role: created.role }, res));
      return;
    }

    if (pathname === '/api/auth/customer-session' && req.method === 'POST') {
      if (process.env.NODE_ENV === 'production') { fail(res, 403, 'El acceso de demostración está desactivado.'); return; }
      fail(res, 410, 'Usa el registro de cliente para crear una cuenta persistente.');
      return;
    }

    if (pathname === '/api/admin/security/totp' && req.method === 'GET') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const result = await pool.query(
        `SELECT admin_totp_enabled_at,admin_totp_pending_expires_at
         FROM app_users WHERE id=$1 AND role='admin' LIMIT 1`,
        [user.id]
      );
      if (!result.rowCount) { fail(res,404,'Cuenta propietaria no encontrada.'); return; }
      send(res,200,{
        enabled:Boolean(result.rows[0].admin_totp_enabled_at),
        pending:Boolean(result.rows[0].admin_totp_pending_expires_at &&
          new Date(result.rows[0].admin_totp_pending_expires_at).getTime()>Date.now()),
        stepUpUntil:user.adminStepUpUntil || null,
        stepUpActive:Boolean(user.adminStepUpUntil && new Date(user.adminStepUpUntil).getTime()>Date.now()),
      });
      return;
    }

    if (pathname === '/api/admin/security/totp/setup' && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      if (user.adminTotpEnabledAt) { fail(res,409,'La autenticación en dos pasos ya está activa. Usa la recuperación por correo si perdiste el dispositivo.'); return; }
      const secret = generateTotpSecret();
      const expiresAt = new Date(Date.now()+10*60*1000).toISOString();
      await pool.query(
        `UPDATE app_users SET admin_totp_pending_secret_encrypted=$2,
          admin_totp_pending_expires_at=now()+interval '10 minutes'
         WHERE id=$1 AND role='admin'`,
        [user.id,encryptCode(secret)]
      );
      send(res,200,{
        secret,
        provisioningUri:createTotpProvisioningUri(secret,user.email),
        expiresAt,
      });
      return;
    }

    if (pathname === '/api/admin/security/totp/enable' && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      if (!await consumeRateLimit('admin_totp',user.id,10,15)) {
        fail(res,429,'Demasiados intentos de activar el autenticador. Espera 15 minutos.');
        return;
      }
      if (user.adminTotpEnabledAt) { fail(res,409,'La autenticación en dos pasos ya está activa.'); return; }
      const code = cleanString(body.code,6);
      const pending = await pool.query(
        `SELECT admin_totp_pending_secret_encrypted,admin_totp_pending_expires_at
         FROM app_users WHERE id=$1 AND role='admin' FOR UPDATE`,
        [user.id]
      );
      const row = pending.rows[0];
      if (!row?.admin_totp_pending_secret_encrypted || !row.admin_totp_pending_expires_at ||
          new Date(row.admin_totp_pending_expires_at).getTime()<=Date.now()) {
        fail(res,409,'El código QR expiró. Genera uno nuevo y vuelve a escanearlo.'); return;
      }
      let secret = '';
      try { secret = decryptCode(row.admin_totp_pending_secret_encrypted); }
      catch { fail(res,503,'No se pudo recuperar la configuración del autenticador.'); return; }
      const matchedStep = verifyTotpCode(secret,code);
      if (matchedStep === null) { fail(res,400,'El código de seis dígitos no es válido. Comprueba la hora del teléfono y vuelve a intentarlo.'); return; }
      if (!user.sessionId) { fail(res,401,'Inicia sesión nuevamente para activar el autenticador.'); return; }
      await withTransaction(async(client)=>{
        await client.query(
          `UPDATE app_users SET admin_totp_secret_encrypted=$2,admin_totp_pending_secret_encrypted=NULL,
            admin_totp_pending_expires_at=NULL,admin_totp_enabled_at=now()
           WHERE id=$1 AND role='admin'`,
          [user.id,encryptCode(secret)]
        );
        const updated = await client.query(
          `UPDATE app_sessions SET admin_step_up_until=now()+interval '15 minutes',admin_last_totp_step=$3
           WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id`,
          [user.sessionId,user.id,matchedStep]
        );
        if (!updated.rowCount) throw new Error('ADMIN_SESSION_NOT_FOUND');
        await client.query(
          `UPDATE app_sessions SET revoked_at=now(),admin_step_up_until=NULL
           WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL`,
          [user.id,user.sessionId]
        );
      });
      await clearRateLimit('admin_totp',user.id);
      send(res,200,{enabled:true,stepUpMinutes:15,message:'Autenticación en dos pasos activada. Guarda el acceso a tu aplicación autenticadora y tu correo de recuperación.'});
      return;
    }

    if (pathname === '/api/admin/security/totp/step-up' && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      if (!await consumeRateLimit('admin_totp',user.id,10,15)) {
        fail(res,429,'Demasiados intentos de verificación. Espera 15 minutos.');
        return;
      }
      if (!user.adminTotpEnabledAt || !user.sessionId) { fail(res,409,'Primero activa la autenticación en dos pasos del propietario.'); return; }
      const result = await pool.query(
        `SELECT admin_totp_secret_encrypted FROM app_users WHERE id=$1 AND role='admin' LIMIT 1`,
        [user.id]
      );
      if (!result.rowCount || !result.rows[0].admin_totp_secret_encrypted) { fail(res,409,'La autenticación en dos pasos no está configurada.'); return; }
      let secret = '';
      try { secret=decryptCode(result.rows[0].admin_totp_secret_encrypted); }
      catch { fail(res,503,'No se pudo validar el autenticador.'); return; }
      const matchedStep = verifyTotpCode(secret,cleanString(body.code,6));
      if (matchedStep === null) { fail(res,400,'Código incorrecto o expirado.'); return; }
      const updated = await pool.query(
        `UPDATE app_sessions SET admin_step_up_until=now()+interval '15 minutes',admin_last_totp_step=$2
         WHERE id=$1 AND user_id=$3 AND revoked_at IS NULL
           AND (admin_last_totp_step IS NULL OR admin_last_totp_step<$2)
         RETURNING admin_step_up_until`,
        [user.sessionId,matchedStep,user.id]
      );
      if (!updated.rowCount) { fail(res,409,'Ese código ya se utilizó. Espera al siguiente código de tu aplicación.'); return; }
      await clearRateLimit('admin_totp',user.id);
      send(res,200,{verified:true,stepUpUntil:updated.rows[0].admin_step_up_until,stepUpMinutes:15});
      return;
    }

    if (pathname === '/api/auth/admin/recovery/request' && req.method === 'POST') {
      const email = cleanString(body.email,160).toLowerCase();
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        fail(res,400,'Escribe el correo asociado a la cuenta propietaria.'); return;
      }
      if (!await consumeRateLimit('admin_recovery','email:'+email,5,60) ||
          !await consumeRateLimit('admin_recovery','ip:'+requestIp(req),20,60)) {
        fail(res,429,'Se alcanzó el límite de solicitudes de recuperación. Intenta más tarde.'); return;
      }
      const apiKey = process.env.RESEND_API_KEY || '';
      const from = process.env.RESEND_FROM_EMAIL || '';
      if (!apiKey || !from) {
        fail(res,503,'El correo de recuperación aún no está configurado en el servidor.'); return;
      }
      const admin = await pool.query(
        `SELECT id,email FROM app_users
         WHERE lower(email)=lower($1) AND role='admin' AND is_active=true
           AND admin_totp_enabled_at IS NOT NULL LIMIT 1`,
        [email]
      );
      if (admin.rowCount) {
        const recoveryCode = makeCode();
        await pool.query(
          `UPDATE admin_totp_recovery_challenges SET consumed_at=now()
           WHERE user_id=$1 AND consumed_at IS NULL`,
          [admin.rows[0].id]
        );
        const challenge = await pool.query(
          `INSERT INTO admin_totp_recovery_challenges(user_id,code_hash,request_ip_hash,expires_at)
           VALUES($1,$2,$3,now()+interval '10 minutes') RETURNING id`,
          [admin.rows[0].id,hashCode(recoveryCode),rateLimitHash('admin_recovery_ip',requestIp(req))]
        );
        const sent = await fetch('https://api.resend.com/emails',{
          method:'POST',
          headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
          body:JSON.stringify({
            from,
            to:[admin.rows[0].email],
            subject:'Código de recuperación de Tapachula Store',
            text:'Tu código para recuperar el autenticador de Tapachula Store es '+recoveryCode+'. Caduca en 10 minutos. Si no solicitaste este código, ignora este mensaje.',
            html:'<p>Se solicitó recuperar el acceso al autenticador de Tapachula Store.</p><p>Tu código de un solo uso es:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">'+recoveryCode+'</p><p>Caduca en 10 minutos. Si no solicitaste este código, ignora este mensaje.</p>',
          }),
        });
        if (!sent.ok) {
          await pool.query('UPDATE admin_totp_recovery_challenges SET consumed_at=now() WHERE id=$1',[challenge.rows[0].id]);
          console.error('Admin recovery email provider rejected the request:',sent.status);
          fail(res,503,'No se pudo enviar el correo de recuperación. Intenta más tarde.'); return;
        }
      }
      send(res,202,{sent:true,message:'Si el correo corresponde a una cuenta propietaria con autenticador activo, recibirás un código de recuperación. Revisa también correo no deseado.'});
      return;
    }

    if (pathname === '/api/auth/admin/recovery/verify' && req.method === 'POST') {
      const email = cleanString(body.email,160).toLowerCase();
      const code = cleanString(body.code,6);
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !/^\\d{6}$/.test(code)) {
        fail(res,400,'El correo o el código de recuperación no son válidos.'); return;
      }
      if (!await consumeRateLimit('admin_recovery','email:'+email,8,60) ||
          !await consumeRateLimit('admin_recovery','ip:'+requestIp(req),30,60)) {
        fail(res,429,'Se alcanzó el límite de intentos de recuperación.'); return;
      }
      const outcome = await withTransaction(async(client)=>{
        const latest = await client.query(
          `SELECT c.id,c.user_id,c.code_hash,c.attempts
           FROM admin_totp_recovery_challenges c
           JOIN app_users u ON u.id=c.user_id
           WHERE lower(u.email)=lower($1) AND u.role='admin' AND u.is_active=true
             AND c.consumed_at IS NULL AND c.expires_at>now() AND c.attempts<5
           ORDER BY c.created_at DESC LIMIT 1 FOR UPDATE OF c`,
          [email]
        );
        if (!latest.rowCount) return {ok:false};
        const challenge = latest.rows[0];
        if (!safeEqual(hashCode(code),String(challenge.code_hash).trim())) {
          const nextAttempts = Number(challenge.attempts)+1;
          await client.query(
            `UPDATE admin_totp_recovery_challenges SET attempts=$2,
              consumed_at=CASE WHEN $2>=5 THEN now() ELSE consumed_at END WHERE id=$1`,
            [challenge.id,nextAttempts]
          );
          return {ok:false};
        }
        await client.query(
          `UPDATE app_users SET admin_totp_secret_encrypted=NULL,admin_totp_pending_secret_encrypted=NULL,
            admin_totp_pending_expires_at=NULL,admin_totp_enabled_at=NULL
           WHERE id=$1 AND role='admin'`,
          [challenge.user_id]
        );
        await client.query(
          `UPDATE app_sessions SET revoked_at=now(),admin_step_up_until=NULL
           WHERE user_id=$1 AND revoked_at IS NULL`,
          [challenge.user_id]
        );
        await client.query(
          `UPDATE admin_totp_recovery_challenges SET consumed_at=now() WHERE id=$1`,
          [challenge.id]
        );
        return {ok:true};
      });
      if (!outcome.ok) { fail(res,400,'El código de recuperación no es válido o ha caducado.'); return; }
      clearSessionCookie(res);
      send(res,200,{reset:true,message:'El autenticador se restableció. Inicia sesión y configura nuevamente tu aplicación de autenticación antes de realizar operaciones administrativas.'});
      return;
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin','customer','technician']);
      if (!user) return;
      send(res, 200, { email: user.email, name: user.name, role: user.role, permissions: permissions[user.role] });
      return;
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const token = readSessionCookie(req);
      if (token) {
        await pool.query(`UPDATE app_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL`, [hash(token)]);
      }
      clearSessionCookie(res);
      send(res, 200, { loggedOut: true });
      return;
    }



    if (pathname === '/api/admin/store-shipping-config' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const config = isPlainObject(body.config) ? body.config : {};
      const numeric = (value: unknown, min: number, max: number) => {
        const n = Number(value);
        return Number.isFinite(n) && n >= min && n <= max ? n : null;
      };
      const distanceTiers = Array.isArray(config.distanceTiers)
        ? config.distanceTiers.slice(0, 20).map((tier: any) => ({
            id: cleanString(tier?.id, 40),
            label: cleanString(tier?.label, 80),
            maxKm: numeric(tier?.maxKm, 0.1, 100),
            priceMxn: numeric(tier?.priceMxn, 0, 10000),
          })).filter((tier: any) => tier.id && tier.label && tier.maxKm !== null && tier.priceMxn !== null)
        : [];
      const safeConfig = {
        express24hEnabled: config.express24hEnabled === true,
        express24hLabel: cleanString(config.express24hLabel, 100) || 'Envío en 24 horas',
        express24hPriceMxn: numeric(config.express24hPriceMxn, 0, 10000),
        express24hFreeThresholdMxn: numeric(config.express24hFreeThresholdMxn, 0, 1000000),
        tapachula1hEnabled: config.tapachula1hEnabled === true,
        tapachula1hLabel: cleanString(config.tapachula1hLabel, 100) || 'Entrega local en Tapachula',
        tapachulaMaxAutoKm: numeric(config.tapachulaMaxAutoKm, 0.1, 100),
        distanceTiers,
        repairPickupReturnFeeMxn: numeric(config.repairPickupReturnFeeMxn, 0, 10000),
        repairPickupReturnFreeThresholdMxn: numeric(config.repairPickupReturnFreeThresholdMxn, 0, 1000000),
      };
      if (safeConfig.express24hPriceMxn === null || safeConfig.express24hFreeThresholdMxn === null ||
          safeConfig.tapachulaMaxAutoKm === null || safeConfig.repairPickupReturnFeeMxn === null ||
          safeConfig.repairPickupReturnFreeThresholdMxn === null || !distanceTiers.length) {
        fail(res, 400, 'La configuración de tarifas contiene valores inválidos.'); return;
      }
      await pool.query(
        `INSERT INTO store_shipping_settings(id,config,updated_by,updated_at)
         VALUES('default',$1::jsonb,$2,now())
         ON CONFLICT(id) DO UPDATE SET config=EXCLUDED.config,updated_by=EXCLUDED.updated_by,updated_at=now()`,
        [JSON.stringify(safeConfig), user.id]
      );
      send(res, 200, { saved: true });
      return;
    }

    if (pathname === '/api/admin/store-catalog/sync' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const products = Array.isArray(body.products) ? body.products.slice(0, 1000) : [];
      if (!products.length) { fail(res, 400, 'No se recibieron productos para sincronizar.'); return; }
      await withTransaction(async (client) => {
        for (const product of products) {
          const productId = cleanString(product.id, 120);
          const name = cleanString(product.name, 240);
          const category = cleanString(product.category, 80);
          const unitPrice = amount(product.price);
          const repairUnitPrice = amount(product.repairUnitPrice) ?? 0;
          const stock = Number.isInteger(product.stock) && product.stock >= 0 ? Math.min(product.stock, 100000) : null;
          if (!productId || !name || !category || unitPrice === null || stock === null) continue;
          const inventoryId = cleanString(product.screenInventoryId, 64);
          const screenProductId = cleanString(product.screenProductId, 64);
          let supplierUserId: string | null = null;
          let supplierCost = 0;
          let canonicalScreenProductId: string | null = null;
          if (screenProductId) {
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(screenProductId)) continue;
            const screenProduct = await client.query(`SELECT id FROM store_screen_products WHERE id=$1`, [screenProductId]);
            if (!screenProduct.rowCount) continue;
            canonicalScreenProductId = screenProduct.rows[0].id;
          }
          if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(inventoryId)) {
            const inventory = await client.query(
              `SELECT supplier_user_id,supplier_cost FROM supplier_screen_inventory WHERE id=$1 AND is_active=true`,
              [inventoryId]
            );
            if (inventory.rowCount) {
              supplierUserId = inventory.rows[0].supplier_user_id;
              supplierCost = Number(inventory.rows[0].supplier_cost);
            }
          }
          await client.query(
            `INSERT INTO store_catalog_products(product_id,name,category,unit_price,repair_unit_price,stock,published,supplier_inventory_id,supplier_user_id,supplier_unit_cost,screen_product_id,updated_at)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
             ON CONFLICT(product_id) DO UPDATE SET name=EXCLUDED.name,category=EXCLUDED.category,unit_price=EXCLUDED.unit_price,
              repair_unit_price=EXCLUDED.repair_unit_price,stock=EXCLUDED.stock,published=EXCLUDED.published,
              supplier_inventory_id=EXCLUDED.supplier_inventory_id,supplier_user_id=EXCLUDED.supplier_user_id,
              supplier_unit_cost=EXCLUDED.supplier_unit_cost,screen_product_id=EXCLUDED.screen_product_id,updated_at=now()`,
            [productId,name,category,unitPrice,repairUnitPrice,stock,product.published===true, supplierUserId ? inventoryId : null,supplierUserId,supplierCost,canonicalScreenProductId]
          );
        }
      });
      send(res, 200, { synced: products.length });
      return;
    }

    if (pathname === '/api/store/orders' && req.method === 'POST') {
      let customer: SessionUser | null = null;
      try { customer = await authenticate(req); } catch { fail(res, 503, 'No se pudo validar la sesión.'); return; }
      if (!customer) { fail(res, 401, 'Inicia sesión o crea tu cuenta para asociar esta compra a tu historial.'); return; }
      if (customer.role !== 'customer') { fail(res, 403, 'Solo los clientes pueden crear pedidos.'); return; }

      const paymentMethod = body.paymentMethod === 'stp' ? 'stp'
        : body.paymentMethod === 'conekta_bnpl' ? 'conekta_bnpl' : '';
      if (!paymentMethod) { fail(res, 400, 'Selecciona un método de pago habilitado.'); return; }
      const conektaSettings = paymentMethod === 'conekta_bnpl' ? getConektaSettings() : null;
      const conektaProvider = paymentMethod === 'conekta_bnpl'
        ? cleanString(body.conektaProvider, 40) as ConektaBnplProvider : null;
      const customerEmailForPayment = customer.email || cleanString(body.customerEmail, 200);
      if (paymentMethod === 'conekta_bnpl' && (!conektaSettings?.enabled || !conektaProvider ||
          !conektaSettings.providers.includes(conektaProvider) ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmailForPayment))) {
        fail(res, 503, 'El financiamiento de Conekta todavía no está habilitado para esta cuenta.'); return;
      }

      const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      if (!items.length) { fail(res, 400, 'El pedido no contiene productos.'); return; }
      const submittedIds = items.map((item: any) => cleanString(item?.productId, 160));
      if (submittedIds.some((id: string) => !id) || new Set(submittedIds).size !== submittedIds.length) {
        fail(res, 400, 'El pedido contiene productos repetidos o identificadores inválidos. Actualiza tu bolsa e inténtalo nuevamente.');
        return;
      }

      const customerName = cleanString(body.customerName, 160);
      const customerPhone = cleanString(body.customerPhone, 40);
      const shippingAddress = cleanString(body.shippingAddress, 300);
      const shippingCity = cleanString(body.shippingCity, 100);
      const postalCode = cleanString(body.postalCode, 12);
      const deliveryMethod = cleanString(body.deliveryMethod, 30);
      const distanceKm = amount(body.distanceKm);
      const repairPickupReturnSelected = body.repairPickupReturnSelected === true;
      if (!customerName || !customerPhone || !shippingAddress || !shippingCity || !postalCode ||
          !['express_24h','tapachula_1h'].includes(deliveryMethod)) {
        fail(res, 400, 'Faltan datos válidos de entrega.'); return;
      }

      const order = await withTransaction(async (client) => {
        const settingsResult = await client.query(
          `SELECT config FROM store_shipping_settings WHERE id='default' FOR SHARE`
        );
        if (!settingsResult.rowCount) throw new Error('SHIPPING_CONFIG_MISSING');
        const shippingConfig = settingsResult.rows[0].config as Record<string, any>;
        const legacyIds = items
          .filter((item: any) => !isPlainObject(item?.catalogPart))
          .map((item: any) => cleanString(item.productId, 160));
        const legacyCatalog = legacyIds.length ? await client.query(
          `SELECT * FROM store_catalog_products
           WHERE product_id=ANY($1::text[]) AND published=true
           FOR UPDATE`, [legacyIds]
        ) : { rows: [] as any[] };
        const legacyById = new Map<string, any>();
        for (const row of legacyCatalog.rows) legacyById.set(row.product_id, row);

        const prepared: any[] = [];
        let subtotal = 0;
        let repairTotal = 0;
        for (const item of items) {
          const quantity = Number(item.quantity);
          if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
            throw new Error('PRODUCT_UNAVAILABLE');
          }

          let product: any;
          let inventoryKind: 'screen' | 'battery' | 'backglass' | 'legacy';
          if (isPlainObject(item.catalogPart)) {
            const catalogPart = item.catalogPart;
            const kind = cleanString(catalogPart.kind, 20);
            const catalogProductId = cleanString(catalogPart.catalogProductId, 64);
            const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidPattern.test(catalogProductId) ||
                !['screen','battery','backglass'].includes(kind) ||
                cleanString(item.productId, 160) !== 'catalog-part:' + kind + ':' + catalogProductId) {
              throw new Error('PRODUCT_UNAVAILABLE');
            }

            if (kind === 'screen') {
              const result = await client.query(
                `SELECT p.id AS screen_product_id,p.device_model,p.screen_type,
                        COALESCE(NULLIF(l.store_title,''),'Pantalla ' ||
                          CASE p.screen_type WHEN 'soft_oled' THEN 'Soft OLED'
                            WHEN 'remanufactured' THEN 'Remanufacturada'
                            WHEN 'incell' THEN 'Incell' ELSE 'OLED' END || ' para ' || p.device_model) AS product_name,
                        'Pantalla OLED'::text AS category,l.sale_price AS unit_price,
                        i.id AS supplier_inventory_id,i.supplier_user_id,i.supplier_cost AS supplier_unit_cost,
                        i.quantity AS available_quantity
                 FROM store_screen_products p
                 JOIN store_screen_product_listings l ON l.product_id=p.id
                 JOIN supplier_screen_inventory i ON i.store_product_id=p.id
                 JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true AND su.role='supplier'
                 WHERE p.id=$1 AND p.status<>'archived' AND l.published=true AND l.sale_price>0
                   AND i.is_active=true AND i.quantity >= $2
                 ORDER BY i.supplier_cost ASC,i.updated_at ASC
                 LIMIT 1
                 FOR UPDATE OF i SKIP LOCKED`,
                [catalogProductId,quantity]
              );
              if (!result.rowCount) throw new Error('PRODUCT_UNAVAILABLE');
              product = result.rows[0];
              inventoryKind = 'screen';
            } else if (kind === 'battery') {
              const result = await client.query(
                `SELECT p.id AS battery_product_id,p.device_model,p.battery_type,
                        COALESCE(NULLIF(l.store_title,''),'Batería ' ||
                          CASE p.battery_type WHEN 'original_new' THEN 'Original nueva'
                            WHEN 'remanufactured' THEN 'Remanufacturada' ELSE 'Genérica' END || ' para ' || p.device_model) AS product_name,
                        'Batería'::text AS category,l.sale_price AS unit_price,
                        i.id AS battery_supplier_inventory_id,i.supplier_user_id,i.supplier_cost AS supplier_unit_cost,
                        i.quantity AS available_quantity
                 FROM store_battery_products p
                 JOIN store_battery_product_listings l ON l.product_id=p.id
                 JOIN supplier_battery_inventory i ON i.battery_product_id=p.id
                 JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true AND su.role='supplier'
                 WHERE p.id=$1 AND p.status<>'archived' AND l.published=true AND l.sale_price>0
                   AND i.is_active=true AND i.quantity >= $2
                 ORDER BY i.supplier_cost ASC,i.updated_at ASC
                 LIMIT 1
                 FOR UPDATE OF i SKIP LOCKED`,
                [catalogProductId,quantity]
              );
              if (!result.rowCount) throw new Error('PRODUCT_UNAVAILABLE');
              product = result.rows[0];
              inventoryKind = 'battery';
            } else {
              const result = await client.query(
                `SELECT p.id AS backglass_product_id,p.device_model,p.color_name,
                        COALESCE(NULLIF(l.store_title,''),'Tapa trasera ' || p.color_name || ' para ' || p.device_model) AS product_name,
                        'Tapa trasera'::text AS category,l.sale_price AS unit_price,
                        i.id AS backglass_supplier_inventory_id,i.supplier_user_id,i.supplier_cost AS supplier_unit_cost,
                        i.quantity AS available_quantity
                 FROM store_backglass_products p
                 JOIN store_backglass_product_listings l ON l.product_id=p.id
                 JOIN supplier_backglass_inventory i ON i.backglass_product_id=p.id
                 JOIN app_users su ON su.id=i.supplier_user_id AND su.is_active=true AND su.role='supplier'
                 WHERE p.id=$1 AND p.status<>'archived' AND l.published=true AND l.sale_price>0
                   AND i.is_active=true AND i.quantity >= $2
                 ORDER BY i.supplier_cost ASC,i.updated_at ASC
                 LIMIT 1
                 FOR UPDATE OF i SKIP LOCKED`,
                [catalogProductId,quantity]
              );
              if (!result.rowCount) throw new Error('PRODUCT_UNAVAILABLE');
              product = result.rows[0];
              inventoryKind = 'backglass';
            }
            product.product_id = 'catalog-' + kind + '-' + catalogProductId;
            product.stock = Number(product.available_quantity);
            product.repair_unit_price = 0;
          } else {
            product = legacyById.get(cleanString(item.productId,160));
            if (!product || Number(product.stock) < quantity) {
              throw new Error('PRODUCT_UNAVAILABLE');
            }
            if (product.screen_product_id && (!product.supplier_inventory_id || !product.supplier_user_id)) {
              throw new Error('SCREEN_SUPPLIER_SELECTION_REQUIRED');
            }
            inventoryKind = 'legacy';
          }

          const unitPrice = Number(product.unit_price);
          if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new Error('PRODUCT_UNAVAILABLE');
          let repairUnitPrice = 0;
          if (item.withRepair === true) {
            if (inventoryKind === 'legacy') {
              repairUnitPrice = Number(product.repair_unit_price || 0);
            } else {
              const serviceCategory = inventoryKind === 'screen' ? 'screen_installation'
                : inventoryKind === 'battery' ? 'battery_installation' : 'backglass_installation';
              const variant = inventoryKind === 'screen' ? product.screen_type
                : inventoryKind === 'battery' ? product.battery_type : product.color_name;
              const service = await client.query(
                `SELECT price FROM store_service_prices
                 WHERE category=$1 AND is_active=true
                   AND (device_model=$2 OR device_model='')
                   AND (variant=$3 OR variant='')
                 ORDER BY (device_model=$2) DESC,(variant=$3) DESC,updated_at DESC
                 LIMIT 1`,
                [serviceCategory,product.device_model,variant]
              );
              if (!service.rowCount || Number(service.rows[0].price) <= 0) {
                throw new Error('REPAIR_PRICE_UNAVAILABLE');
              }
              repairUnitPrice = Number(service.rows[0].price);
            }
          }
          const lineTotal = Number(((unitPrice + repairUnitPrice) * quantity).toFixed(2));
          subtotal += unitPrice * quantity;
          repairTotal += repairUnitPrice * quantity;
          prepared.push({ product, quantity, repairUnitPrice, lineTotal, inventoryKind });
        }

        const merchandiseSubtotal = Number((subtotal + repairTotal).toFixed(2));
        const hasStandardMerchandise = prepared.some((line: any) => line.repairUnitPrice <= 0);
        const hasRepairService = prepared.some((line: any) => line.repairUnitPrice > 0);
        const cityKey = shippingCity.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const isTapachulaCity = cityKey.startsWith('tapachula');
        let productShippingCost = 0;
        let serverDeliveryLabel = 'Reparación · entrega personal del equipo';
        if (hasStandardMerchandise) {
          if (deliveryMethod === 'express_24h') {
            if (shippingConfig.express24hEnabled !== true) throw new Error('DELIVERY_UNAVAILABLE');
            const free = Number(shippingConfig.express24hFreeThresholdMxn) > 0 &&
              merchandiseSubtotal >= Number(shippingConfig.express24hFreeThresholdMxn);
            productShippingCost = free ? 0 : Number(shippingConfig.express24hPriceMxn);
            serverDeliveryLabel = cleanString(shippingConfig.express24hLabel,100) || 'Envío en 24 horas';
          } else {
            if (shippingConfig.tapachula1hEnabled !== true || !isTapachulaCity || distanceKm === null ||
                distanceKm <= 0 || distanceKm > Number(shippingConfig.tapachulaMaxAutoKm)) {
              throw new Error('DELIVERY_REQUIRES_QUOTE');
            }
            const tiers = Array.isArray(shippingConfig.distanceTiers) ? shippingConfig.distanceTiers : [];
            const tier = [...tiers].sort((a: any,b: any) => Number(a.maxKm)-Number(b.maxKm))
              .find((candidate: any) => distanceKm <= Number(candidate.maxKm));
            if (!tier) throw new Error('DELIVERY_REQUIRES_QUOTE');
            const free = Number(shippingConfig.express24hFreeThresholdMxn) > 0 &&
              merchandiseSubtotal >= Number(shippingConfig.express24hFreeThresholdMxn);
            productShippingCost = free ? 0 : Number(tier.priceMxn);
            serverDeliveryLabel = (cleanString(shippingConfig.tapachula1hLabel,100) || 'Entrega local en Tapachula') + ' (' + distanceKm + ' km)';
          }
        }
        let repairPickupReturnFee = 0;
        if (repairPickupReturnSelected) {
          if (!hasRepairService || !isTapachulaCity) throw new Error('REPAIR_PICKUP_UNAVAILABLE');
          repairPickupReturnFee = merchandiseSubtotal > Number(shippingConfig.repairPickupReturnFreeThresholdMxn)
            ? 0 : Number(shippingConfig.repairPickupReturnFeeMxn);
          serverDeliveryLabel = [hasStandardMerchandise ? serverDeliveryLabel : '',
            'Recolección y devolución a domicilio en Tapachula'].filter(Boolean).join(' · ');
        }
        const shippingCost = Number((productShippingCost + repairPickupReturnFee).toFixed(2));
        const total = Number((subtotal + repairTotal + shippingCost).toFixed(2));
        const orderNumber = 'TS-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const inserted = await client.query(
          `INSERT INTO store_orders(order_number,customer_user_id,customer_name,customer_phone,customer_email,shipping_address,shipping_city,shipping_postal_code,delivery_label,shipping_cost,subtotal,repair_total,total_amount,payment_method)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id,order_number,created_at,total_amount,payment_status`,
          [orderNumber,customer.id,customerName,customerPhone,customer.email,shippingAddress,shippingCity,postalCode,serverDeliveryLabel,shippingCost,subtotal,repairTotal,total,paymentMethod]
        );
        const row = inserted.rows[0];
        for (const line of prepared) {
          const p = line.product;
          await client.query(
            `INSERT INTO store_order_lines(
               order_id,product_id,product_name,category,quantity,unit_price,repair_unit_price,
               supplier_user_id,supplier_inventory_id,supplier_unit_cost,line_total,
               screen_product_id,battery_product_id,backglass_product_id,
               battery_supplier_inventory_id,backglass_supplier_inventory_id
             ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
            [row.id,p.product_id,p.product_name || p.name,p.category,line.quantity,p.unit_price,line.repairUnitPrice,
              p.supplier_user_id || null,p.supplier_inventory_id || null,Number(p.supplier_unit_cost || 0),line.lineTotal,
              p.screen_product_id || null,
              p.battery_product_id || null,p.backglass_product_id || null,
              p.battery_supplier_inventory_id || null,p.backglass_supplier_inventory_id || null]
          );

          let stockUpdate;
          if (line.inventoryKind === 'screen') {
            stockUpdate = await client.query(
              `UPDATE supplier_screen_inventory SET quantity=quantity-$2,updated_at=now()
               WHERE id=$1 AND quantity >= $2`,[p.supplier_inventory_id,line.quantity]);
          } else if (line.inventoryKind === 'battery') {
            stockUpdate = await client.query(
              `UPDATE supplier_battery_inventory SET quantity=quantity-$2,updated_at=now()
               WHERE id=$1 AND quantity >= $2`,[p.battery_supplier_inventory_id,line.quantity]);
          } else if (line.inventoryKind === 'backglass') {
            stockUpdate = await client.query(
              `UPDATE supplier_backglass_inventory SET quantity=quantity-$2,updated_at=now()
               WHERE id=$1 AND quantity >= $2`,[p.backglass_supplier_inventory_id,line.quantity]);
          } else {
            stockUpdate = await client.query(
              `UPDATE store_catalog_products SET stock=stock-$2,updated_at=now()
               WHERE product_id=$1 AND stock >= $2`,[p.product_id,line.quantity]);
          }
          if (!stockUpdate.rowCount) throw new Error('PRODUCT_UNAVAILABLE');
        }
        return {
          id:row.order_number,recordId:row.id,
          summary:prepared.map((line:any)=>line.product.product_name || line.product.name || line.product.product_id).join(' + '),
          status:'Pendiente de pago',dateLabel:'Pedido registrado · Transferencia pendiente de verificación',
          createdAt:new Date(row.created_at).getTime(),total:Number(row.total_amount),
          shippingCity,deliveryLabel:serverDeliveryLabel,shippingCost,repairTotal:Number(repairTotal),
          repairPickupReturn:repairPickupReturnSelected ? {
            fullName:customerName,phone:customerPhone,address:shippingAddress,city:shippingCity,
            postalCode,feeMxn:repairPickupReturnFee,status:'requested'
          } : undefined,
          paymentMethod,items:prepared.map((line:any)=>({
            productId:line.product.product_id,
            name:line.product.product_name || line.product.name || 'Refacción',
            quantity:line.quantity,unitPrice:Number(line.product.unit_price),
            withRepair:line.repairUnitPrice>0,repairUnitPrice:line.repairUnitPrice,
            screenProductId:line.product.screen_product_id || undefined,
            screenInventoryId:line.product.supplier_inventory_id || undefined,
          }))
        };
      });

      let redirectUrl: string | undefined;
      if (paymentMethod === 'conekta_bnpl' && conektaProvider && conektaSettings) {
        try {
          const external = await createConektaBnplOrder({
            order,provider:conektaProvider,customerEmail:customerEmailForPayment,
            customerPhone,shippingAddress,shippingCity,postalCode,
          });
          await pool.query(
            `UPDATE store_orders
             SET conekta_order_id=$2,conekta_provider=$3,conekta_livemode=$4,
                 conekta_checkout_created_at=now(),payment_reference=$2,updated_at=now()
             WHERE id=$1 AND payment_status='pending'`,
            [order.recordId,external.externalOrderId,conektaProvider,external.livemode]
          );
          redirectUrl = external.redirectUrl;
        } catch (error) {
          const status = error && typeof error === 'object' && 'conektaHttpStatus' in error
            ? Number((error as { conektaHttpStatus?: unknown }).conektaHttpStatus) : 0;
          if (status >= 400 && status < 500) {
            await withTransaction(async (client) => {
              const locked = await client.query(
                `SELECT id FROM store_orders WHERE id=$1 AND payment_status='pending' FOR UPDATE`,
                [order.recordId]
              );
              if (!locked.rowCount) return;
              await client.query(
                `UPDATE store_catalog_products p
                 SET stock=p.stock+l.quantity,updated_at=now()
                 FROM store_order_lines l WHERE l.order_id=$1 AND l.product_id=p.product_id
                   AND l.product_id NOT LIKE 'catalog-screen-%' AND l.product_id NOT LIKE 'catalog-battery-%' AND l.product_id NOT LIKE 'catalog-backglass-%'`,
                [order.recordId]
              );
              await client.query(
                `UPDATE supplier_screen_inventory i SET quantity=i.quantity+l.quantity,updated_at=now()
                 FROM store_order_lines l WHERE l.order_id=$1 AND l.supplier_inventory_id=i.id AND l.product_id LIKE 'catalog-screen-%'`,
                [order.recordId]
              );
              await client.query(
                `UPDATE supplier_battery_inventory i SET quantity=i.quantity+l.quantity,updated_at=now()
                 FROM store_order_lines l WHERE l.order_id=$1 AND l.battery_supplier_inventory_id=i.id`,
                [order.recordId]
              );
              await client.query(
                `UPDATE supplier_backglass_inventory i SET quantity=i.quantity+l.quantity,updated_at=now()
                 FROM store_order_lines l WHERE l.order_id=$1 AND l.backglass_supplier_inventory_id=i.id`,
                [order.recordId]
              );
              await client.query(
                `UPDATE store_orders SET payment_status='cancelled',order_status='cancelled',updated_at=now()
                 WHERE id=$1 AND payment_status='pending'`,
                [order.recordId]
              );
            });
            fail(res,502,'Conekta no pudo iniciar la solicitud de financiamiento. No se confirmó ningún cobro; el inventario reservado se liberó.');
            return;
          }
          fail(res,502,'No pudimos confirmar la respuesta de Conekta. Tu pedido quedó pendiente de conciliación; no intentes pagar de nuevo todavía.');
          return;
        }
      }
      send(res,201,{order,...(redirectUrl?{redirectUrl}:{})});
      return;
    }

    if (pathname === '/api/admin/store/orders' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await pool.query(
        `SELECT o.id,o.order_number,o.customer_name,o.customer_phone,o.customer_email,o.shipping_city,o.shipping_address,
          o.total_amount,o.subtotal,o.repair_total,o.shipping_cost,o.payment_status,o.created_at,
          COALESCE(sum(l.supplier_unit_cost*l.quantity),0) AS supplier_cost,
          COALESCE(bool_and(l.supplier_user_id IS NOT NULL AND
            (l.supplier_inventory_id IS NOT NULL OR l.battery_supplier_inventory_id IS NOT NULL OR l.backglass_supplier_inventory_id IS NOT NULL)),false) AS supplier_cost_recorded,
          CASE WHEN bool_and(l.supplier_user_id IS NOT NULL AND
            (l.supplier_inventory_id IS NOT NULL OR l.battery_supplier_inventory_id IS NOT NULL OR l.backglass_supplier_inventory_id IS NOT NULL))
            THEN sum((l.unit_price+l.repair_unit_price-l.supplier_unit_cost)*l.quantity) END AS gross_margin,
          COALESCE(json_agg(json_build_object('name',l.product_name,'quantity',l.quantity,'lineTotal',l.line_total,
            'supplierCost',l.supplier_unit_cost,'screenProductId',l.screen_product_id)) FILTER (WHERE l.id IS NOT NULL),'[]') AS items
         FROM store_orders o LEFT JOIN store_order_lines l ON l.order_id=o.id
         WHERE o.payment_status='pending' GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100`
      );
      send(res, 200, { orders: result.rows });
      return;
    }

    const confirmStorePaymentMatch = pathname.match(/^\/api\/admin\/store\/orders\/([0-9a-f-]{36})\/confirm-payment$/i);
    if (confirmStorePaymentMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const reference = cleanString(body.reference, 120);
      const receivedAmount = amount(body.receivedAmount);
      if (!reference || receivedAmount === null) { fail(res, 400, 'Indica la referencia bancaria y el importe recibido.'); return; }
      const result = await withTransaction(async (client) => {
        const orderResult = await client.query('SELECT * FROM store_orders WHERE id=$1 FOR UPDATE',[confirmStorePaymentMatch[1]]);
        if (!orderResult.rowCount) return { error:'Pedido no encontrado.' };
        const order = orderResult.rows[0];
        if (order.payment_status !== 'pending') return { error:'Este pedido ya fue procesado.' };
        if (Math.abs(Number(order.total_amount)-receivedAmount) > 0.01) return { error:'El importe recibido no coincide con el total del pedido.' };
        const duplicateReference = await client.query('SELECT id FROM store_order_payment_confirmations WHERE payment_reference=$1 LIMIT 1',[reference]);
        if (duplicateReference.rowCount) return { error:'Esta referencia bancaria ya fue utilizada en otra confirmación.' };
        await client.query("SET LOCAL app.payment_verified = 'true'");
        await client.query(
          `INSERT INTO store_order_payment_confirmations(order_id,payment_reference,received_amount,verified_by)
           VALUES($1,$2,$3,$4)`,
          [order.id,reference,receivedAmount,user.id]
        );
        await client.query(`UPDATE store_orders SET payment_status='paid',order_status='preparing',payment_reference=$2,paid_at=now(),verified_by=$3,updated_at=now() WHERE id=$1`,
          [order.id,reference,user.id]);
        await client.query("SET LOCAL app.history_verified = 'true'");
        if (order.customer_user_id) {
          const purchasedItems = await client.query(
            `SELECT string_agg(product_name || ' ×' || quantity, ', ' ORDER BY product_name) AS label
             FROM store_order_lines WHERE order_id=$1`,
            [order.id]
          );
          await recordAccountHistory(client,{
            subjectUserId:order.customer_user_id,subjectRole:'customer',historyType:'purchase',sourceType:'store_order',sourceId:order.id,
            itemLabel:'Pedido '+order.order_number+' · '+(purchasedItems.rows[0]?.label || 'Compra de tienda'),quantity:1,amount:Number(order.total_amount),
            verificationType:'owner_verified_bank_payment',verifiedBy:user.id
          });
        }
        await client.query(
          `INSERT INTO account_history_entries(subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by)
           SELECT supplier_user_id,'supplier','part_sale','store_order',id,
             product_name,quantity,supplier_unit_cost*quantity,'owner_verified_customer_payment',$2
           FROM store_order_lines WHERE order_id=$1 AND supplier_user_id IS NOT NULL
           ON CONFLICT(subject_user_id,history_type,source_type,source_id) DO NOTHING`,
          [order.id,user.id]
        );
        return { paid:true,orderNumber:order.order_number };
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,result);
      return;
    }


    if (pathname === '/api/customer/store/orders' && req.method === 'GET') {
      const user = await requireRole(req,res,['customer']);
      if (!user) return;
      const orders = await pool.query(
        `SELECT o.id,o.order_number,o.total_amount,o.subtotal,o.repair_total,o.shipping_cost,
                o.payment_status,o.order_status,o.delivery_label,o.shipping_city,o.created_at,
                COALESCE(json_agg(json_build_object(
                  'name',l.product_name,'quantity',l.quantity,'unitPrice',l.unit_price,
                  'repairUnitPrice',l.repair_unit_price,'lineTotal',l.line_total
                ) ORDER BY l.product_name) FILTER (WHERE l.id IS NOT NULL),'[]') AS items
         FROM store_orders o
         LEFT JOIN store_order_lines l ON l.order_id=o.id
         WHERE o.customer_user_id=$1
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT 50`,
        [user.id]
      );
      send(res,200,{orders:orders.rows});
      return;
    }

    const cancelStoreOrderMatch = pathname.match(/^\/api\/admin\/store\/orders\/([0-9a-f-]{36})\/cancel$/i);
    if (cancelStoreOrderMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const result = await withTransaction(async(client)=>{
        const locked = await client.query(
          `SELECT id,order_number,payment_status FROM store_orders WHERE id=$1 FOR UPDATE`,
          [cancelStoreOrderMatch[1]]
        );
        if (!locked.rowCount) return {error:'Pedido no encontrado.'};
        if (locked.rows[0].payment_status !== 'pending') return {error:'Solo se pueden cancelar pedidos pendientes de pago desde esta acción.'};

        await client.query(
          `UPDATE supplier_screen_inventory i
           SET quantity=i.quantity+l.quantity,updated_at=now()
           FROM store_order_lines l
           WHERE l.order_id=$1 AND l.supplier_inventory_id=i.id AND l.screen_product_id IS NOT NULL`,
          [cancelStoreOrderMatch[1]]
        );
        await client.query(
          `UPDATE supplier_battery_inventory i
           SET quantity=i.quantity+l.quantity,updated_at=now()
           FROM store_order_lines l
           WHERE l.order_id=$1 AND l.battery_supplier_inventory_id=i.id`,
          [cancelStoreOrderMatch[1]]
        );
        await client.query(
          `UPDATE supplier_backglass_inventory i
           SET quantity=i.quantity+l.quantity,updated_at=now()
           FROM store_order_lines l
           WHERE l.order_id=$1 AND l.backglass_supplier_inventory_id=i.id`,
          [cancelStoreOrderMatch[1]]
        );
        await client.query(
          `UPDATE store_catalog_products p
           SET stock=p.stock+l.quantity,updated_at=now()
           FROM store_order_lines l
           WHERE l.order_id=$1 AND l.product_id=p.product_id
             AND l.product_id NOT LIKE 'catalog-screen-%'
             AND l.product_id NOT LIKE 'catalog-battery-%'
             AND l.product_id NOT LIKE 'catalog-backglass-%'`,
          [cancelStoreOrderMatch[1]]
        );
        await client.query(
          `UPDATE store_orders SET payment_status='cancelled',order_status='cancelled',updated_at=now()
           WHERE id=$1 AND payment_status='pending'`,
          [cancelStoreOrderMatch[1]]
        );
        return {cancelled:true,orderNumber:locked.rows[0].order_number};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,result);
      return;
    }

    if ((pathname === '/api/account/history' || pathname === '/api/admin/account-history') && req.method === 'GET') {
      const isAdminRoute = pathname === '/api/admin/account-history';
      const user = await requireRole(req, res, isAdminRoute ? ['admin'] : ['customer','technician','supplier']);
      if (!user) return;
      const parsed = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const subjectUserId = isAdminRoute ? cleanString(parsed.searchParams.get('userId'), 64) : user.id;
      const subjectRole = isAdminRoute ? cleanString(parsed.searchParams.get('role'), 20) : user.role;
      if (subjectUserId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subjectUserId)) { fail(res, 400, 'Identificador de cuenta no válido.'); return; }
      if (subjectRole && !['customer','technician','supplier'].includes(subjectRole)) { fail(res, 400, 'Tipo de historial no válido.'); return; }
      const values: any[] = [];
      const filters: string[] = [];
      if (subjectUserId) { values.push(subjectUserId); filters.push('h.subject_user_id=$' + values.length + '::uuid'); }
      if (subjectRole) { values.push(subjectRole); filters.push('h.subject_role=$' + values.length); }
      const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
      const [summary, entries] = await Promise.all([
        pool.query(`SELECT count(*)::int AS total_records,COALESCE(sum(amount),0)::numeric(12,2) AS total_amount,
          COALESCE(sum(quantity) FILTER (WHERE occurred_at>=now()-interval '7 days'),0)::int AS weekly_records,
          COALESCE(sum(amount) FILTER (WHERE occurred_at>=now()-interval '7 days'),0)::numeric(12,2) AS weekly_amount,
          COALESCE(sum(quantity) FILTER (WHERE occurred_at>=date_trunc('month',now())),0)::int AS monthly_records,
          COALESCE(sum(amount) FILTER (WHERE occurred_at>=date_trunc('month',now())),0)::numeric(12,2) AS monthly_amount,
          count(*) FILTER (WHERE history_type='purchase')::int AS purchases,
          count(*) FILTER (WHERE history_type='repair')::int AS repairs,
          COALESCE(sum(quantity) FILTER (WHERE history_type='part_sale'),0)::int AS parts_sold
          FROM account_history_entries h ${where}`, values),
        pool.query(`SELECT h.id,h.subject_user_id,h.subject_role,h.history_type,h.source_type,h.source_id,
          h.item_label,h.quantity,h.amount,h.currency,h.verification_type,h.occurred_at,
          CASE WHEN $${values.length + 1}::boolean THEN u.full_name ELSE NULL END AS subject_name
          FROM account_history_entries h LEFT JOIN app_users u ON u.id=h.subject_user_id
          ${where} ORDER BY h.occurred_at DESC LIMIT 200`, [...values,isAdminRoute])
      ]);
      const byModel = await pool.query(
        `SELECT h.item_label AS model,COALESCE(sum(h.quantity),0)::int AS total_units,
          COALESCE(sum(h.quantity) FILTER (WHERE h.occurred_at>=now()-interval '7 days'),0)::int AS weekly_units,
          COALESCE(sum(h.quantity) FILTER (WHERE h.occurred_at>=date_trunc('month',now())),0)::int AS monthly_units
         FROM account_history_entries h ${where ? where + " AND h.history_type='part_sale'" : "WHERE h.history_type='part_sale'"}
         GROUP BY h.item_label ORDER BY total_units DESC LIMIT 100`,
        values
      );
      const accounts = isAdminRoute ? await pool.query(
        `SELECT id,full_name,email,role FROM app_users WHERE role IN ('customer','technician','supplier') ORDER BY role,full_name LIMIT 1000`
      ) : { rows: [] };
      send(res, 200, { summary: summary.rows[0], entries: entries.rows, byModel: byModel.rows, accounts: accounts.rows, scope: isAdminRoute ? 'admin' : 'self' });
      return;
    }

    if (pathname === '/api/operations/workspace' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin','customer','technician','supplier']);
      if (!user) return;

      if (user.role === 'admin') {
        const [staff, orders, obligations, screenInventory, screenCatalog, appleModels, batteryCatalog, backglassCatalog, storeOrders] = await Promise.all([
          pool.query(
            `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.is_active,COALESCE(tp.specialties,'{}') AS specialties,COALESCE(sp.business_name,'') AS business_name,COALESCE(rating.rating_count,0)::int AS rating_count,rating.average_rating,rating.workmanship_rating,rating.cleanliness_rating,rating.presentation_rating,rating.communication_rating FROM app_users u LEFT JOIN technician_profiles tp ON tp.user_id=u.id LEFT JOIN supplier_profiles sp ON sp.user_id=u.id LEFT JOIN LATERAL (SELECT count(*)::int AS rating_count,round(avg(overall_score)::numeric,2) AS average_rating,round(avg(workmanship_score)::numeric,2) AS workmanship_rating,round(avg(cleanliness_score)::numeric,2) AS cleanliness_rating,round(avg(presentation_score)::numeric,2) AS presentation_rating,round(avg(communication_score)::numeric,2) AS communication_rating FROM technician_service_ratings WHERE technician_user_id=u.id) rating ON true WHERE u.role IN ('technician','supplier') ORDER BY CASE WHEN u.role='technician' THEN 0 ELSE 1 END, rating.average_rating DESC NULLS LAST, rating.rating_count DESC, u.created_at DESC`
          ),
          pool.query(
            `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,r.parts_amount,r.labor_amount,r.technician_amount,r.delivery_driver_amount,r.total_amount,r.status,r.payment_status,r.payment_mode,r.customer_approved_at,r.created_at,c.full_name AS customer_name,c.email AS customer_email,c.phone AS customer_phone,t.full_name AS technician_name,
                    pr.supplier_name,COALESCE(pr.part_status,'not_requested') AS part_status,COALESCE(pr.supplier_cost,0) AS supplier_amount,
                    (r.parts_amount=0 OR COALESCE(pr.request_count,0)>0) AS supplier_cost_recorded,
                    CASE WHEN r.parts_amount=0 OR COALESCE(pr.request_count,0)>0 THEN r.total_amount-COALESCE(pr.supplier_cost,0) END AS gross_margin,
                    CASE WHEN r.parts_amount=0 OR COALESCE(pr.request_count,0)>0 THEN r.total_amount-COALESCE(pr.supplier_cost,0)-r.technician_amount-r.delivery_driver_amount END AS net_margin,
                    da.id AS delivery_assignment_id,da.status AS delivery_status,da.advance_amount_mxn,da.advance_submitted_amount_mxn,da.advance_reference,da.advance_payment_method,da.advance_notes,da.advance_verified_at,da.whatsapp_posted_at,da.courier_accepted_at,COALESCE(da.courier_name,dp.full_name) AS courier_name,da.courier_phone,da.pickup_zone,CASE WHEN da.advance_verified_at IS NOT NULL THEN da.pickup_address END AS pickup_address,CASE WHEN da.advance_verified_at IS NOT NULL THEN da.customer_phone END AS delivery_customer_phone,da.pickup_city,da.collected_amount_mxn,da.collection_method,da.collection_reference,da.store_settlement_amount_mxn,da.settlement_method,da.settlement_reference,COALESCE(cp.total_paid,0) AS courier_paid_total,COALESCE(cp.payments,'[]'::jsonb) AS courier_payments
             FROM repair_orders r JOIN app_users c ON c.id=r.customer_user_id
             LEFT JOIN app_users t ON t.id=r.assigned_technician_id
             LEFT JOIN repair_delivery_assignments da ON da.repair_order_id=r.id
             LEFT JOIN app_users dp ON dp.id=da.delivery_partner_user_id
              LEFT JOIN LATERAL (
                SELECT sum(p.amount_mxn) AS total_paid,
                       jsonb_agg(jsonb_build_object('id',p.id,'courierName',p.courier_name_snapshot,'amount',p.amount_mxn,
                         'method',p.payment_method,'reference',p.payment_reference,'paidAt',p.paid_at,'notes',p.notes)
                         ORDER BY p.paid_at DESC) AS payments
                FROM delivery_courier_payments p WHERE p.assignment_id=da.id
              ) cp ON true
             LEFT JOIN LATERAL (SELECT COALESCE(sum(p.assigned_amount),0) AS supplier_cost,count(*)::int AS request_count,
                      string_agg(DISTINCT sp.business_name,', ') AS supplier_name,string_agg(DISTINCT p.status,', ') AS part_status
               FROM part_requests p LEFT JOIN supplier_profiles sp ON sp.user_id=p.supplier_user_id WHERE p.repair_order_id=r.id) pr ON true
             ORDER BY r.created_at DESC LIMIT 100`,
          ),
          pool.query(
            `SELECT o.id,o.repair_order_id,r.order_number,o.payee_role,o.amount,o.status,o.created_at,u.full_name AS payee_name,sp.business_name,COALESCE(pr.status,'') AS part_status FROM payment_obligations o JOIN repair_orders r ON r.id=o.repair_order_id JOIN app_users u ON u.id=o.payee_user_id LEFT JOIN supplier_profiles sp ON sp.user_id=u.id LEFT JOIN part_requests pr ON pr.id=o.part_request_id ORDER BY o.created_at DESC LIMIT 100`
          ),
          pool.query(
            `SELECT i.id,i.store_product_id,i.supplier_user_id,i.device_model,i.screen_type,i.supplier_sku,i.supplier_cost,i.quantity,i.is_active,
                    COALESCE(sp.business_name,u.full_name) AS supplier_name,
                    COALESCE(l.store_title,'') AS store_title,COALESCE(l.sales_description,'') AS sales_description,
                    COALESCE(l.image_url,'') AS image_url,COALESCE(l.sale_price,0) AS sale_price,
                    COALESCE(l.published,false) AS published
             FROM supplier_screen_inventory i
             JOIN app_users u ON u.id=i.supplier_user_id
             LEFT JOIN supplier_profiles sp ON sp.user_id=i.supplier_user_id
             LEFT JOIN store_screen_product_listings l ON l.product_id=i.store_product_id
             ORDER BY i.updated_at DESC LIMIT 300`
          ),
          pool.query(`SELECT p.id,p.id AS store_product_id,p.device_model,p.screen_type,
                    COALESCE(l.store_title,'') AS store_title,COALESCE(l.sales_description,'') AS sales_description,
                    COALESCE(l.image_url,'') AS image_url,COALESCE(l.sale_price,0) AS sale_price,
                    COALESCE(l.published,false) AS published,
                    COALESCE(json_agg(json_build_object('id',i.id,'supplier_name',COALESCE(sp.business_name,u.full_name),
                      'supplier_sku',i.supplier_sku,'supplier_cost',i.supplier_cost,'quantity',i.quantity,
                      'is_active',i.is_active,'supplier_account_active',u.is_active)
                      ORDER BY i.supplier_cost ASC) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS offers
             FROM store_screen_products p
             JOIN apple_device_models m ON m.id=p.device_model_id
             LEFT JOIN store_screen_product_listings l ON l.product_id=p.id
             LEFT JOIN supplier_screen_inventory i ON i.store_product_id=p.id
             LEFT JOIN app_users u ON u.id=i.supplier_user_id
             LEFT JOIN supplier_profiles sp ON sp.user_id=u.id
             WHERE p.status<>'archived'
             GROUP BY p.id,l.id,m.sort_order
             ORDER BY m.sort_order,CASE p.screen_type WHEN 'incell' THEN 1 WHEN 'oled' THEN 2 WHEN 'soft_oled' THEN 3 ELSE 4 END`),
          pool.query(`SELECT id,display_name,sort_order FROM apple_device_models WHERE is_active=true ORDER BY sort_order`),
          pool.query(
            `SELECT p.id,p.device_model,p.battery_type,p.status,
                    COALESCE(l.store_title,'') AS store_title,COALESCE(l.sales_description,'') AS sales_description,
                    COALESCE(l.image_url,'') AS image_url,l.sale_price,COALESCE(l.published,false) AS published,
                    COALESCE(json_agg(json_build_object('id',i.id,'supplierUserId',i.supplier_user_id,
                      'supplierName',COALESCE(sp.business_name,u.full_name),'supplierSku',i.supplier_sku,
                      'supplierCost',i.supplier_cost,'quantity',i.quantity,'isActive',i.is_active,'supplierAccountActive',u.is_active)
                      ORDER BY i.supplier_cost ASC) FILTER (WHERE i.id IS NOT NULL),'[]') AS offers
             FROM store_battery_products p
             JOIN apple_device_models m ON m.id=p.device_model_id
             LEFT JOIN store_battery_product_listings l ON l.product_id=p.id
             LEFT JOIN supplier_battery_inventory i ON i.battery_product_id=p.id
             LEFT JOIN app_users u ON u.id=i.supplier_user_id
             LEFT JOIN supplier_profiles sp ON sp.user_id=i.supplier_user_id
             WHERE p.status<>'archived'
             GROUP BY p.id,l.id,m.sort_order
             ORDER BY m.sort_order,CASE p.battery_type WHEN 'generic' THEN 1 WHEN 'original_new' THEN 2 ELSE 3 END`
          ),

          pool.query(
            `SELECT p.id,p.device_model,p.color_name,p.status,
                    COALESCE(l.store_title,'') AS store_title,COALESCE(l.sales_description,'') AS sales_description,
                    COALESCE(l.image_url,'') AS image_url,l.sale_price,COALESCE(l.published,false) AS published,
                    COALESCE(json_agg(json_build_object('id',i.id,'supplierName',COALESCE(sp.business_name,u.full_name),
                      'supplierSku',i.supplier_sku,'supplierCost',i.supplier_cost,'quantity',i.quantity,
                      'isActive',i.is_active,'supplierAccountActive',u.is_active) ORDER BY i.supplier_cost ASC)
                      FILTER (WHERE i.id IS NOT NULL),'[]') AS offers
             FROM store_backglass_products p
             LEFT JOIN store_backglass_product_listings l ON l.product_id=p.id
             LEFT JOIN supplier_backglass_inventory i ON i.backglass_product_id=p.id
             LEFT JOIN app_users u ON u.id=i.supplier_user_id
             LEFT JOIN supplier_profiles sp ON sp.user_id=i.supplier_user_id
             WHERE p.status<>'archived'
             GROUP BY p.id,l.product_id
             ORDER BY p.device_model,p.color_name`
          ),
          pool.query(
            `SELECT o.id,o.order_number,o.customer_name,o.total_amount,o.subtotal,o.repair_total,o.shipping_cost,o.payment_status,o.order_status,o.created_at,
                    COALESCE(sum(l.supplier_unit_cost*l.quantity),0) AS supplier_cost,
                    COALESCE(bool_and(l.supplier_user_id IS NOT NULL AND
                      (l.supplier_inventory_id IS NOT NULL OR l.battery_supplier_inventory_id IS NOT NULL OR l.backglass_supplier_inventory_id IS NOT NULL)),false) AS supplier_cost_recorded,
                    CASE WHEN bool_and(l.supplier_user_id IS NOT NULL AND
                      (l.supplier_inventory_id IS NOT NULL OR l.battery_supplier_inventory_id IS NOT NULL OR l.backglass_supplier_inventory_id IS NOT NULL))
                      THEN sum((l.unit_price+l.repair_unit_price-l.supplier_unit_cost)*l.quantity) END AS gross_margin,
                    COALESCE(json_agg(json_build_object('name',l.product_name,'quantity',l.quantity,'lineTotal',l.line_total,'screenProductId',l.screen_product_id)) FILTER (WHERE l.id IS NOT NULL),'[]') AS items
             FROM store_orders o LEFT JOIN store_order_lines l ON l.order_id=o.id
             GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100`
          ),
        ]);
        send(res, 200, { role: user.role, staff: staff.rows, orders: orders.rows, obligations: obligations.rows, screenInventory: screenInventory.rows, screenCatalog: screenCatalog.rows, appleModels: appleModels.rows, batteryCatalog: batteryCatalog.rows, backglassCatalog: backglassCatalog.rows, storeOrders: storeOrders.rows });
        return;
      }

      if (user.role === 'technician') {
        const result = await pool.query(
          `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.status,r.technician_amount,r.created_at,r.payment_mode,da.status AS delivery_status,da.id AS delivery_assignment_id FROM repair_orders r LEFT JOIN repair_delivery_assignments da ON da.repair_order_id=r.id WHERE r.assigned_technician_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
          [user.id]
        );
        send(res, 200, { role: user.role, orders: result.rows });
        return;
      }

      if (user.role === 'supplier') {
        const [requests, screenInventory, appleModels, batteryInventory, backglassInventory] = await Promise.all([
          pool.query(
            `SELECT id,part_description,requested_quality,quantity,assigned_amount,status,created_at,delivery_confirmed_at FROM part_requests WHERE supplier_user_id=$1 ORDER BY created_at DESC LIMIT 100`,
            [user.id]
          ),
          pool.query(
            `SELECT i.id,i.device_model,i.screen_type,i.supplier_sku,i.supplier_cost,i.quantity,i.is_active,
                    COALESCE(l.published,false) AS published
             FROM supplier_screen_inventory i
             LEFT JOIN store_screen_product_listings l ON l.product_id=i.store_product_id
             WHERE i.supplier_user_id=$1
             ORDER BY i.updated_at DESC LIMIT 300`,
            [user.id]
          ),
          pool.query(`SELECT id,display_name,sort_order FROM apple_device_models WHERE is_active=true ORDER BY sort_order`),

          pool.query(
            `SELECT i.id,p.device_model,p.color_name,i.supplier_sku,i.supplier_cost,i.quantity,i.is_active,
                    COALESCE(l.published,false) AS published
             FROM supplier_backglass_inventory i
             JOIN store_backglass_products p ON p.id=i.backglass_product_id
             LEFT JOIN store_backglass_product_listings l ON l.product_id=p.id
             WHERE i.supplier_user_id=$1 ORDER BY p.device_model,p.color_name`,[user.id]
          ),
          pool.query(
            `SELECT i.id,p.device_model,p.battery_type,i.supplier_sku,i.supplier_cost,i.quantity,i.is_active,
                    COALESCE(l.published,false) AS published
             FROM supplier_battery_inventory i
             JOIN store_battery_products p ON p.id=i.battery_product_id
             LEFT JOIN store_battery_product_listings l ON l.product_id=p.id
             WHERE i.supplier_user_id=$1
             ORDER BY i.updated_at DESC LIMIT 300`, [user.id]
          ),
        ]);
        send(res, 200, { role: user.role, requests: requests.rows, screenInventory: screenInventory.rows, appleModels: appleModels.rows, batteryInventory: batteryInventory.rows, backglassInventory: backglassInventory.rows });
        return;
      }

      const result = await pool.query(
        `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.status,r.payment_status,r.payment_mode,r.customer_approved_at,r.total_amount,r.created_at,r.delivered_at,(r.assigned_technician_id IS NOT NULL) AS has_technician,rt.id AS rating_id,rt.overall_score,rt.workmanship_score,rt.cleanliness_score,rt.presentation_score,rt.communication_score,rt.comment AS rating_comment,da.status AS delivery_status FROM repair_orders r LEFT JOIN technician_service_ratings rt ON rt.repair_order_id=r.id LEFT JOIN repair_delivery_assignments da ON da.repair_order_id=r.id WHERE r.customer_user_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
        [user.id]
      );
      send(res, 200, { role: user.role, orders: result.rows });
      return;
    }

    const deliveryEvidenceMatch = pathname.match(/^\/api\/delivery\/assignments\/([a-f0-9-]{36})\/evidence$/i);
    if (deliveryEvidenceMatch && (req.method === 'POST' || req.method === 'GET')) {
      const user = await requireRole(req,res,['admin','technician']);
      if (!user) return;
      const assignment = await pool.query(
        "SELECT da.id,r.assigned_technician_id,r.id AS repair_order_id FROM repair_delivery_assignments da JOIN repair_orders r ON r.id=da.repair_order_id WHERE da.id=$1 LIMIT 1",
        [deliveryEvidenceMatch[1]]
      );
      if (!assignment.rowCount) { fail(res,404,'Asignación no encontrada.'); return; }
      const target = assignment.rows[0];
      const allowed = user.role === 'admin' || (user.role === 'technician' && target.assigned_technician_id === user.id);
      if (!allowed) { fail(res,403,'No tienes acceso a las evidencias de esta asignación.'); return; }
      if (req.method === 'GET') {
        const rows = await pool.query(
          "SELECT id,evidence_type,actor_role,file_name,mime_type,byte_size,note,created_at FROM delivery_evidence WHERE assignment_id=$1 ORDER BY created_at DESC LIMIT 100",
          [target.id]
        );
        send(res,200,{evidence:rows.rows}); return;
      }
      const evidenceType = cleanString(body.evidenceType,40);
      const note = cleanString(body.note,500) || null;
      const dataUrl = typeof body.imageData === 'string' ? body.imageData : '';
      const parsed = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      const allowedEvidence = ['advance_transfer','device_pickup','technician_handover','technician_receipt','ready_device_pickup','customer_delivery','customer_payment','store_settlement'];
      if (!parsed || !allowedEvidence.includes(evidenceType)) { fail(res,400,'Adjunta una fotografía JPG, PNG o WEBP y selecciona el tipo de evidencia.'); return; }
      if (user.role === 'technician' && !['technician_receipt','ready_device_pickup'].includes(evidenceType)) { fail(res,403,'El técnico solo puede adjuntar evidencia de recepción o devolución.'); return; }
      const imageData = Buffer.from(parsed[2],'base64'), mime = parsed[1];
      if (!imageData.length || imageData.length > 1258291 ||
          (mime === 'image/jpeg' && !(imageData[0]===0xff && imageData[1]===0xd8 && imageData[2]===0xff)) ||
          (mime === 'image/png' && !(imageData[0]===0x89 && imageData[1]===0x50 && imageData[2]===0x4e && imageData[3]===0x47)) ||
          (mime === 'image/webp' && !(imageData.toString('ascii',0,4)==='RIFF' && imageData.toString('ascii',8,12)==='WEBP'))) {
        fail(res,400,'La imagen no es válida o supera 1.2 MB después de comprimirla.'); return;
      }
      const saved = await withTransaction(async(client) => {
        const row = await client.query(
          "INSERT INTO delivery_evidence(assignment_id,evidence_type,actor_user_id,actor_role,file_name,mime_type,byte_size,image_data,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,evidence_type,created_at",
          [target.id,evidenceType,user.id,user.role,cleanString(body.fileName,120)||'evidencia.jpg',mime,imageData,imageData.length,note]
        );
        await event(client,target.repair_order_id,user,'delivery_evidence_added',{evidenceType,mimeType:mime,byteSize:imageData.length});
        return row.rows[0];
      });
      send(res,201,{evidence:saved,message:'Evidencia guardada de forma privada.'}); return;
    }

    const deliveryEvidenceImageMatch = pathname.match(/^\/api\/delivery\/assignments\/([a-f0-9-]{36})\/evidence\/([a-f0-9-]{36})$/i);
    if (deliveryEvidenceImageMatch && req.method === 'GET') {
      const user = await requireRole(req,res,['admin','technician']);
      if (!user) return;
      const image = await pool.query(
        "SELECT e.mime_type,e.image_data,r.assigned_technician_id FROM delivery_evidence e JOIN repair_delivery_assignments da ON da.id=e.assignment_id JOIN repair_orders r ON r.id=da.repair_order_id WHERE e.id=$1 AND da.id=$2 LIMIT 1",
        [deliveryEvidenceImageMatch[2],deliveryEvidenceImageMatch[1]]
      );
      if (!image.rowCount) { fail(res,404,'No encontramos la evidencia.'); return; }
      const row = image.rows[0];
      const allowed = user.role === 'admin' || (user.role === 'technician' && row.assigned_technician_id === user.id);
      if (!allowed) { fail(res,403,'No tienes acceso a esta evidencia.'); return; }
      res.status(200); res.setHeader('Content-Type',row.mime_type);
      res.setHeader('Content-Length',row.image_data.length);
      res.setHeader('Content-Disposition','inline; filename="delivery-evidence"');
      res.setHeader('X-Content-Type-Options','nosniff'); res.end(row.image_data); return;
    }

    const whatsappPostedMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/whatsapp-posted$/i);
    if (whatsappPostedMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT id,repair_order_id,status FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[whatsappPostedMatch[1]]);
        if (!row.rowCount) return null;
        if (row.rows[0].status !== 'awaiting_advance') return {error:'La solicitud ya no está esperando un mandadito.'};
        await client.query("UPDATE repair_delivery_assignments SET whatsapp_posted_at=COALESCE(whatsapp_posted_at,now()),updated_at=now() WHERE id=$1",[row.rows[0].id]);
        await event(client,row.rows[0].repair_order_id,user,'external_courier_request_posted_to_whatsapp',{});
        return {posted:true};
      });
      if (!result) { fail(res,404,'No encontramos la orden de recolección.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{posted:true,message:'Publicación registrada. Espera a que alguien del grupo acepte.'}); return;
    }

    const externalCourierMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/external-courier$/i);
    if (externalCourierMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const courierName = cleanString(body.courierName,120);
      const courierPhone = cleanString(body.courierPhone,30);
      if (courierName.length < 2 || courierPhone.replace(/\D/g,'').length < 7) {
        fail(res,400,'Registra el nombre y un teléfono válido del mandadito que aceptó.'); return;
      }
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT id,repair_order_id,status,whatsapp_posted_at,advance_submitted_at FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[externalCourierMatch[1]]);
        if (!row.rowCount) return null;
        const assignment = row.rows[0];
        if (assignment.status !== 'awaiting_advance' || assignment.advance_submitted_at) return {error:'La asignación ya avanzó y no se puede cambiar el mandadito.'};
        if (!assignment.whatsapp_posted_at) return {error:'Primero registra que publicaste la solicitud en el grupo de WhatsApp.'};
        await client.query("UPDATE repair_delivery_assignments SET courier_name=$2,courier_phone=$3,courier_accepted_at=COALESCE(courier_accepted_at,now()),updated_at=now() WHERE id=$1",[assignment.id,courierName,courierPhone]);
        await event(client,assignment.repair_order_id,user,'external_courier_selected',{courierName});
        return {assigned:true};
      });
      if (!result) { fail(res,404,'No encontramos la asignación.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{assigned:true,message:'Mandadito registrado. La dirección todavía está protegida hasta confirmar el adelanto.'}); return;
    }

    const recordAdvanceMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/record-advance$/i);
    if (recordAdvanceMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const advanceAmount = amount(body.amountMxn);
      const method = body.paymentMethod === 'transfer' ? 'transfer' : body.paymentMethod === 'cash' ? 'cash' : '';
      const reference = cleanString(body.paymentReference,120) || null;
      const notes = cleanString(body.notes,500) || null;
      if (advanceAmount === null || advanceAmount <= 0 || !method || (method === 'transfer' && !reference)) {
        fail(res,400,'Registra el importe y método del adelanto; la transferencia requiere referencia.'); return;
      }
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT id,repair_order_id,status,advance_amount_mxn,courier_name FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[recordAdvanceMatch[1]]);
        if (!row.rowCount) return null;
        const assignment = row.rows[0];
        if (assignment.status !== 'awaiting_advance' || !assignment.courier_name) return {error:'Primero registra qué mandadito aceptó la solicitud.'};
        if (Number(assignment.advance_amount_mxn) !== advanceAmount) return {error:'El adelanto recibido debe coincidir exactamente con el importe solicitado.'};
        await client.query(
          "UPDATE repair_delivery_assignments SET status='advance_submitted',advance_submitted_amount_mxn=$2,advance_reference=$3,advance_payment_method=$4,advance_notes=$5,advance_submitted_at=now(),updated_at=now() WHERE id=$1",
          [assignment.id,advanceAmount,reference,method,notes]
        );
        await event(client,assignment.repair_order_id,user,'external_courier_advance_recorded',{amount:advanceAmount,method,courierName:assignment.courier_name});
        return {recorded:true};
      });
      if (!result) { fail(res,404,'No encontramos la asignación.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{recorded:true,message:'Adelanto recibido y registrado. Confirma su importe para liberar la dirección exacta.'}); return;
    }

    const externalStageMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/stage$/i);
    if (externalStageMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const stage = cleanString(body.stage,30);
      const stages: Record<string,{from:string;to:string;event:string;message:string}> = {
        pickup:{from:'pickup_pending',to:'picked_up',event:'external_courier_device_picked_up',message:'Recolección del equipo registrada.'},
        handover:{from:'picked_up',to:'awaiting_technician_receipt',event:'external_courier_handed_to_technician',message:'Entrega al técnico registrada.'},
        'collect-ready':{from:'ready_for_return',to:'returning',event:'external_courier_collected_repaired_device',message:'El mandadito recibió el equipo reparado para devolverlo.'}
      };
      const transition = stages[stage];
      if (!transition) { fail(res,400,'Etapa de logística no válida.'); return; }
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT id,repair_order_id,status,advance_verified_at,courier_name FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[externalStageMatch[1]]);
        if (!row.rowCount) return null;
        const assignment = row.rows[0];
        if (assignment.status !== transition.from) return {error:'La etapa actual de la orden no permite este movimiento.'};
        if (!assignment.courier_name || !assignment.advance_verified_at) return {error:'La asignación externa y el adelanto deben estar confirmados.'};
        await client.query("UPDATE repair_delivery_assignments SET status=$2,updated_at=now() WHERE id=$1",[assignment.id,transition.to]);
        await event(client,assignment.repair_order_id,user,transition.event,{courierName:assignment.courier_name});
        return {updated:true};
      });
      if (!result) { fail(res,404,'No encontramos la asignación.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{updated:true,message:transition.message}); return;
    }

    const recordCollectionMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/record-collection$/i);
    if (recordCollectionMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const collectedAmount = amount(body.collectedAmountMxn);
      const method = body.collectionMethod === 'transfer' ? 'transfer' : body.collectionMethod === 'cash' ? 'cash' : '';
      const reference = cleanString(body.collectionReference,120) || null;
      if (collectedAmount === null || !method || (method === 'transfer' && !reference)) {
        fail(res,400,'Registra el importe cobrado y el método; la transferencia requiere referencia.'); return;
      }
      const result = await withTransaction(async(client) => {
        const locked = await client.query(
          "SELECT da.*,r.id AS order_id,r.total_amount,r.delivery_driver_amount FROM repair_delivery_assignments da JOIN repair_orders r ON r.id=da.repair_order_id WHERE da.id=$1 FOR UPDATE OF da,r",
          [recordCollectionMatch[1]]
        );
        if (!locked.rowCount) return null;
        const assignment = locked.rows[0];
        if (assignment.status !== 'returning') return {error:'El mandadito todavía no ha recibido el equipo reparado para entregarlo.'};
        if (Number(assignment.total_amount) !== collectedAmount) return {error:'El importe debe coincidir exactamente con el total autorizado por el cliente.'};
        const settlement = Number((collectedAmount - Number(assignment.advance_amount_mxn) - Number(assignment.delivery_driver_amount || 0)).toFixed(2));
        if (settlement < 0) return {error:'El cobro no cubre el adelanto y la ganancia del mandadito. Revisa la orden.'};
        await client.query(
          "UPDATE repair_delivery_assignments SET status='delivered_pending_customer',collected_amount_mxn=$2,collection_method=$3,collection_reference=$4,collected_at=now(),store_settlement_amount_mxn=$5,updated_at=now() WHERE id=$1",
          [assignment.id,collectedAmount,method,reference,settlement]
        );
        await event(client,assignment.order_id,user,'external_courier_customer_collection_recorded',{amount:collectedAmount,method,settlementDue:settlement,courierName:assignment.courier_name});
        return {recorded:true,settlementDue:settlement};
      });
      if (!result) { fail(res,404,'No encontramos la asignación.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{recorded:true,settlementDue:result.settlementDue,message:'Cobro registrado. El cliente debe confirmar la recepción desde su cuenta.'}); return;
    }

    const recordSettlementMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/record-settlement$/i);
    if (recordSettlementMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const settledAmount = amount(body.amountMxn);
      const method = body.paymentMethod === 'transfer' ? 'transfer' : body.paymentMethod === 'cash' ? 'cash' : '';
      const reference = cleanString(body.paymentReference,120) || null;
      if (settledAmount === null || settledAmount < 0 || (settledAmount > 0 && !method) || (settledAmount > 0 && method === 'transfer' && !reference)) {
        fail(res,400,'Registra un importe válido y el método de liquidación; la transferencia requiere referencia.'); return;
      }
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT id,repair_order_id,status,store_settlement_amount_mxn,courier_name FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[recordSettlementMatch[1]]);
        if (!row.rowCount) return null;
        const assignment = row.rows[0];
        if (assignment.status !== 'awaiting_settlement') return {error:'El cliente todavía no confirmó la recepción del equipo.'};
        if (Number(assignment.store_settlement_amount_mxn || 0) !== settledAmount) return {error:'La liquidación debe coincidir exactamente con el saldo pendiente para Tapachula Store.'};
        await client.query(
          "UPDATE repair_delivery_assignments SET status='settlement_submitted',settlement_reference=$2,settlement_method=$3,settlement_submitted_at=now(),updated_at=now() WHERE id=$1",
          [assignment.id,reference || (settledAmount === 0 ? 'NO_SETTLEMENT_DUE' : null),method || null]
        );
        await event(client,assignment.repair_order_id,user,'external_courier_store_settlement_recorded',{amount:settledAmount,method:method || 'not_required',courierName:assignment.courier_name});
        return {recorded:true};
      });
      if (!result) { fail(res,404,'No encontramos la asignación.'); return; }
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{recorded:true,message:'Liquidación registrada para validación final.'}); return;
    }

    const courierPaymentMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/courier-payments$/i);
    if (courierPaymentMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const courierName = cleanString(body.courierName,120);
      const courierPhone = cleanString(body.courierPhone,30) || null;
      const paidAmount = amount(body.amountMxn);
      const method = body.paymentMethod === 'transfer' ? 'transfer' : body.paymentMethod === 'cash' ? 'cash' : '';
      const reference = cleanString(body.paymentReference,120) || null;
      const notes = cleanString(body.notes,500) || null;
      if (courierName.length < 2 || paidAmount === null || paidAmount <= 0 || !method || (method === 'transfer' && !reference)) {
        fail(res,400,'Registra nombre del mandadito, importe y método; la transferencia requiere referencia.'); return;
      }
      const result = await withTransaction(async(client) => {
        const assignment = await client.query(`SELECT id,repair_order_id FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE`,[courierPaymentMatch[1]]);
        if (!assignment.rowCount) return null;
        const row = await client.query(
          `INSERT INTO delivery_courier_payments
            (assignment_id,repair_order_id,courier_name_snapshot,courier_phone_snapshot,amount_mxn,payment_method,payment_reference,notes,recorded_by)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
           RETURNING id,courier_name_snapshot,courier_phone_snapshot,amount_mxn,payment_method,payment_reference,paid_at,notes`,
          [assignment.rows[0].id,assignment.rows[0].repair_order_id,courierName,courierPhone,paidAmount,method,reference,notes,user.id]
        );
        await event(client,assignment.rows[0].repair_order_id,user,'external_courier_payment_recorded',{paymentId:row.rows[0].id,amount:paidAmount,method,courierName});
        return row.rows[0];
      });
      if (!result) { fail(res,404,'No encontramos la asignación de entrega.'); return; }
      send(res,201,{payment:result,message:'Pago al mandadito registrado en el historial financiero de la orden.'});
      return;
    }

    const verifySettlementMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/verify-settlement$/i);
    if (verifySettlementMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const result = await withTransaction(async(client) => {
        const row = await client.query("SELECT * FROM repair_delivery_assignments WHERE id=$1 FOR UPDATE",[verifySettlementMatch[1]]);
        if (!row.rowCount) return {error:'Asignación no encontrada.'};
        const assignment = row.rows[0];
        if (assignment.status !== 'settlement_submitted') return {error:'No hay liquidación pendiente de validar.'};
        await client.query("UPDATE repair_delivery_assignments SET status='settled',settlement_verified_by=$2,settlement_verified_at=now(),updated_at=now() WHERE id=$1",[assignment.id,user.id]);
        await event(client,assignment.repair_order_id,user,'external_courier_store_settlement_verified',{amount:assignment.store_settlement_amount_mxn,courierName:assignment.courier_name});
        return {verified:true};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{verified:true,message:'Liquidación confirmada. La operación quedó cerrada.'}); return;
    }

    if (pathname === '/api/supplier/screen-inventory' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const requestedModel = cleanString(body.deviceModel, 120);
      const deviceModelKey = normalizeDeviceModel(requestedModel);
      const screenType = body.screenType;
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (requestedModel.length < 3 || !isScreenType(screenType) || supplierCost === null ||
          !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Completa un modelo válido, tipo de pantalla, costo de compra y existencias.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const model = await client.query(
          `SELECT id,display_name,model_key FROM apple_device_models WHERE model_key=$1 AND is_active=true LIMIT 1`,
          [deviceModelKey]
        );
        if (!model.rowCount) return null;
        const canonicalModel = model.rows[0];
        const product = await client.query(
          `SELECT id FROM store_screen_products WHERE device_model_id=$1 AND screen_type=$2 LIMIT 1`,
          [canonicalModel.id, screenType]
        );
        if (!product.rowCount) return null;
        const result = await client.query(
          `INSERT INTO supplier_screen_inventory(supplier_user_id,device_model,device_model_key,device_model_id,screen_type,supplier_sku,supplier_cost,quantity,store_product_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (supplier_user_id,device_model_key,screen_type)
           DO UPDATE SET device_model=EXCLUDED.device_model,device_model_id=EXCLUDED.device_model_id,
                         supplier_sku=EXCLUDED.supplier_sku,supplier_cost=EXCLUDED.supplier_cost,
                         quantity=EXCLUDED.quantity,store_product_id=EXCLUDED.store_product_id,
                         is_active=true,updated_at=now()
           RETURNING id,device_model,screen_type,supplier_cost,quantity,store_product_id`,
          [user.id, canonicalModel.display_name, canonicalModel.model_key, canonicalModel.id, screenType, supplierSku, supplierCost, quantity, product.rows[0].id]
        );
        const row = result.rows[0];
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_offer_upserted',$3::jsonb)`,
          [row.id, user.id, JSON.stringify({ deviceModel: canonicalModel.display_name, screenType, supplierCost, quantity, supplierSku })]
        );
        return row;
      });
      if (!saved) { fail(res, 400, 'El modelo o la variante no existen en el catálogo maestro. Actualiza el catálogo e inténtalo nuevamente.'); return; }
      send(res, 201, { item: saved, message: 'Inventario enviado. El propietario revisará y preparará su publicación en la tienda.' });
      return;
    }


    if (pathname === '/api/supplier/backglass-inventory' && req.method === 'POST') {
      const user = await requireRole(req,res,['supplier']);
      if (!user) return;
      const requestedModel = cleanString(body.deviceModel,120);
      const colorName = cleanString(body.colorName,80);
      const supplierSku = cleanString(body.supplierSku,100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (!requestedModel || !colorName || supplierCost === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res,400,'Completa modelo, color, costo y existencias válidos.'); return;
      }
      const saved = await withTransaction(async client => {
        const product = await client.query(
          `SELECT p.id,p.device_model,p.color_name FROM store_backglass_products p
           JOIN apple_device_models m ON m.id=p.device_model_id AND m.is_active=true
           WHERE m.model_key=$1 AND p.color_name=$2 AND p.status<>'archived' LIMIT 1`,
          [normalizeDeviceModel(requestedModel),colorName]
        );
        if (!product.rowCount) return null;
        const row = (await client.query(
          `INSERT INTO supplier_backglass_inventory(supplier_user_id,backglass_product_id,supplier_sku,supplier_cost,quantity)
           VALUES($1,$2,$3,$4,$5)
           ON CONFLICT(supplier_user_id,backglass_product_id) DO UPDATE SET supplier_sku=EXCLUDED.supplier_sku,
             supplier_cost=EXCLUDED.supplier_cost,quantity=EXCLUDED.quantity,is_active=true,updated_at=now()
           RETURNING id,supplier_sku,supplier_cost,quantity`,
          [user.id,product.rows[0].id,supplierSku,supplierCost,quantity]
        )).rows[0];
        await client.query(
          `INSERT INTO backglass_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_backglass_offer_upserted',$3::jsonb)`,
          [row.id,user.id,JSON.stringify({deviceModel:product.rows[0].device_model,colorName,supplierCost,quantity,supplierSku})]
        );
        return {...row,deviceModel:product.rows[0].device_model,colorName};
      });
      if (!saved) { fail(res,400,'El modelo o color no existe en el catálogo maestro.'); return; }
      send(res,201,{item:saved,message:'Inventario de tapas registrado o actualizado.'});
      return;
    }

    const supplierBackglassMatch = pathname.match(/^\/api\/supplier\/backglass-inventory\/([a-f0-9-]+)$/i);
    if (supplierBackglassMatch && req.method === 'PATCH') {
      const user = await requireRole(req,res,['supplier']);
      if (!user) return;
      const supplierCost = amount(body.supplierCost), quantity = Number(body.quantity);
      const supplierSku = cleanString(body.supplierSku,100) || null;
      if (supplierCost === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res,400,'Indica costo y existencias válidos.'); return;
      }
      const saved = await withTransaction(async client => {
        const result = await client.query(
          `UPDATE supplier_backglass_inventory SET supplier_cost=$3,quantity=$4,supplier_sku=$5,updated_at=now()
           WHERE id=$1 AND supplier_user_id=$2 RETURNING id,supplier_cost,quantity,supplier_sku`,
          [supplierBackglassMatch[1],user.id,supplierCost,quantity,supplierSku]
        );
        if (!result.rowCount) return null;
        const row=result.rows[0];
        await client.query(
          `INSERT INTO backglass_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_backglass_stock_or_cost_updated',$3::jsonb)`,
          [row.id,user.id,JSON.stringify({supplierCost,quantity,supplierSku})]
        );
        return row;
      });
      if (!saved) { fail(res,404,'No encontramos ese registro dentro de tu inventario.'); return; }
      send(res,200,{item:saved,message:'Costo y existencias de la tapa actualizados.'});
      return;
    }

    if (pathname === '/api/supplier/battery-inventory' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const requestedModel = cleanString(body.deviceModel, 120);
      const batteryType = body.batteryType;
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (requestedModel.length < 3 || !['generic','original_new','remanufactured'].includes(batteryType) ||
          supplierCost === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Completa modelo, tipo de batería, costo y existencias válidos.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const product = await client.query(
          `SELECT p.id,p.device_model,p.battery_type FROM store_battery_products p
           JOIN apple_device_models m ON m.id=p.device_model_id AND m.is_active=true
           WHERE m.model_key=$1 AND p.battery_type=$2 AND p.status<>'archived' LIMIT 1`,
          [normalizeDeviceModel(requestedModel), batteryType]
        );
        if (!product.rowCount) return null;
        const row = (await client.query(
          `INSERT INTO supplier_battery_inventory(supplier_user_id,battery_product_id,supplier_sku,supplier_cost,quantity)
           VALUES($1,$2,$3,$4,$5)
           ON CONFLICT(supplier_user_id,battery_product_id) DO UPDATE SET
             supplier_sku=EXCLUDED.supplier_sku,supplier_cost=EXCLUDED.supplier_cost,
             quantity=EXCLUDED.quantity,is_active=true,updated_at=now()
           RETURNING id,supplier_sku,supplier_cost,quantity`,
          [user.id,product.rows[0].id,supplierSku,supplierCost,quantity]
        )).rows[0];
        await client.query(
          `INSERT INTO battery_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_battery_offer_upserted',$3::jsonb)`,
          [row.id,user.id,JSON.stringify({deviceModel:product.rows[0].device_model,batteryType,supplierCost,quantity,supplierSku})]
        );
        return { ...row, deviceModel: product.rows[0].device_model, batteryType };
      });
      if (!saved) { fail(res, 400, 'El modelo o tipo de batería no existe en el catálogo maestro.'); return; }
      send(res, 201, { item: saved, message: 'Oferta de batería registrada o actualizada.' });
      return;
    }

    const supplierBatteryMatch = pathname.match(/^\/api\/supplier\/battery-inventory\/([a-f0-9-]+)$/i);
    if (supplierBatteryMatch && req.method === 'PATCH') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      if (supplierCost === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Indica costo y existencias válidos.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE supplier_battery_inventory SET supplier_cost=$3,quantity=$4,supplier_sku=$5,updated_at=now()
           WHERE id=$1 AND supplier_user_id=$2 RETURNING id,supplier_cost,quantity,supplier_sku`,
          [supplierBatteryMatch[1],user.id,supplierCost,quantity,supplierSku]
        );
        if (!result.rowCount) return null;
        const row = result.rows[0];
        await client.query(
          `INSERT INTO battery_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_battery_stock_or_cost_updated',$3::jsonb)`,
          [row.id,user.id,JSON.stringify({supplierCost,quantity,supplierSku})]
        );
        return row;
      });
      if (!saved) { fail(res,404,'No encontramos ese registro dentro de tu inventario.'); return; }
      send(res,200,{item:saved,message:'Costo y existencias de batería actualizados.'});
      return;
    }


    const adminBackglassListingMatch = pathname.match(/^\/api\/admin\/backglass-products\/([a-f0-9-]+)\/listing$/i);
    if (adminBackglassListingMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const storeTitle=cleanString(body.storeTitle,180), salesDescription=cleanString(body.salesDescription,1200);
      const imageUrl=cleanString(body.imageUrl,1200);
      const rawPrice=body.salePrice===''||body.salePrice===null||body.salePrice===undefined?null:amount(body.salePrice);
      const published=body.published===true;
      if ((rawPrice===null && body.salePrice!=='' && body.salePrice!==null && body.salePrice!==undefined) ||
          (imageUrl && !isSafeImageUrl(imageUrl)) ||
          (published && (!storeTitle||!salesDescription||!imageUrl||rawPrice===null||rawPrice<=0))) {
        fail(res,400,'Para publicar completa nombre, descripción, imagen y precio de venta.'); return;
      }
      const saved=await withTransaction(async client=>{
        const result=await client.query(
          `INSERT INTO store_backglass_product_listings(product_id,store_title,sales_description,image_url,sale_price,published,published_by)
           SELECT id,$2,$3,NULLIF($4,''),$5,$6,$7 FROM store_backglass_products WHERE id=$1
           ON CONFLICT(product_id) DO UPDATE SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
             image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,published=EXCLUDED.published,
             published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminBackglassListingMatch[1],storeTitle,salesDescription,imageUrl,rawPrice,published,user.id]
        );
        if (!result.rowCount) return null;
        const item=result.rows[0];
        await client.query(`UPDATE store_backglass_products SET status=$2,updated_at=now() WHERE id=$1`,[item.product_id,published?'active':'pending']);
        await client.query(
          `INSERT INTO backglass_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','backglass_storefront_listing_updated',$3::jsonb FROM supplier_backglass_inventory WHERE backglass_product_id=$1`,
          [item.product_id,user.id,JSON.stringify({storeTitle,salesDescription,imageUrl,salePrice:rawPrice,published})]
        );
        return item;
      });
      if (!saved) { fail(res,404,'La tapa no existe en el catálogo maestro.'); return; }
      send(res,200,{item:saved,message:published?'La tapa quedó publicada.':'La ficha comercial quedó guardada como borrador.'});
      return;
    }

    const adminBatteryListingMatch = pathname.match(/^\/api\/admin\/battery-products\/([a-f0-9-]+)\/listing$/i);
    if (adminBatteryListingMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const storeTitle = cleanString(body.storeTitle,180);
      const salesDescription = cleanString(body.salesDescription,1200);
      const imageUrl = cleanString(body.imageUrl,1200);
      const rawPrice = body.salePrice === '' || body.salePrice === null || body.salePrice === undefined ? null : amount(body.salePrice);
      const published = body.published === true;
      if ((rawPrice === null && body.salePrice !== '' && body.salePrice !== null && body.salePrice !== undefined) ||
          (imageUrl && !isSafeImageUrl(imageUrl)) ||
          (published && (!storeTitle || !salesDescription || !imageUrl || rawPrice === null || rawPrice <= 0))) {
        fail(res,400,'Para publicar completa nombre, descripción, imagen y precio de venta.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO store_battery_product_listings(product_id,store_title,sales_description,image_url,sale_price,published,published_by)
           SELECT id,$2,$3,NULLIF($4,''),$5,$6,$7 FROM store_battery_products WHERE id=$1
           ON CONFLICT(product_id) DO UPDATE SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
             image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,published=EXCLUDED.published,
             published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminBatteryListingMatch[1],storeTitle,salesDescription,imageUrl,rawPrice,published,user.id]
        );
        if (!result.rowCount) return null;
        const item=result.rows[0];
        await client.query(`UPDATE store_battery_products SET status=$2,updated_at=now() WHERE id=$1`,[item.product_id,published?'active':'pending']);
        await client.query(
          `INSERT INTO battery_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','battery_storefront_listing_updated',$3::jsonb FROM supplier_battery_inventory WHERE battery_product_id=$1`,
          [item.product_id,user.id,JSON.stringify({storeTitle,salesDescription,imageUrl,salePrice:rawPrice,published})]
        );
        return item;
      });
      if (!saved) { fail(res,404,'La batería no existe en el catálogo maestro.'); return; }
      send(res,200,{item:saved,message:published?'La batería quedó publicada.':'La ficha comercial quedó guardada como borrador.'});
      return;
    }

    const supplierInventoryMatch = pathname.match(/^\/api\/supplier\/screen-inventory\/([a-f0-9-]+)$/i);
    if (supplierInventoryMatch && req.method === 'PATCH') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      if (supplierCost === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Indica un costo y existencias válidos.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE supplier_screen_inventory
           SET supplier_cost=$3,quantity=$4,supplier_sku=$5,updated_at=now()
           WHERE id=$1 AND supplier_user_id=$2
           RETURNING id,device_model,screen_type,supplier_cost,quantity`,
          [supplierInventoryMatch[1], user.id, supplierCost, quantity, supplierSku]
        );
        if (!result.rowCount) return null;
        const row = result.rows[0];
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_stock_or_cost_updated',$3::jsonb)`,
          [row.id, user.id, JSON.stringify({ supplierCost, quantity, supplierSku })]
        );
        return row;
      });
      if (!saved) { fail(res, 404, 'No encontramos ese registro dentro de tu inventario.'); return; }
      send(res, 200, { item: saved, message: 'Costo de compra y existencias actualizados.' });
      return;
    }

    const adminListingMatch = pathname.match(/^\/api\/admin\/screen-products\/([a-f0-9-]+)\/listing$/i);
    if (adminListingMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const storeTitle = cleanString(body.storeTitle, 180);
      const salesDescription = cleanString(body.salesDescription, 1200);
      const imageUrl = cleanString(body.imageUrl, 1200);
      const salePrice = amount(body.salePrice);
      const published = body.published === true;
      if (salePrice === null || (imageUrl && !isSafeImageUrl(imageUrl)) ||
          (published && (!storeTitle || !salesDescription || !imageUrl || salePrice <= 0))) {
        fail(res, 400, 'Para publicar completa el nombre comercial, descripción, imagen y precio de venta.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO store_screen_product_listings(product_id,store_title,sales_description,image_url,sale_price,published,published_by)
           SELECT id,$2,$3,NULLIF($4,''),$5,$6,$7 FROM store_screen_products WHERE id=$1
           ON CONFLICT (product_id) DO UPDATE
             SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
                 image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,
                 published=EXCLUDED.published,published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminListingMatch[1], storeTitle, salesDescription, imageUrl, salePrice, published, user.id]
        );
        if (!result.rowCount) return null;
        const item = result.rows[0];
        await client.query(`UPDATE store_screen_products SET status=$2,updated_at=now() WHERE id=$1`, [item.product_id, published ? 'active' : 'pending']);
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','storefront_listing_updated',$3::jsonb FROM supplier_screen_inventory WHERE store_product_id=$1`,
          [item.product_id, user.id, JSON.stringify({ storeTitle, salesDescription, imageUrl, salePrice, published })]
        );
        return item;
      });
      if (!saved) { fail(res, 404, 'La variante no existe en el catálogo maestro.'); return; }
      send(res, 200, { item: saved, message: published ? 'La variante quedó publicada en la tienda.' : 'La ficha comercial quedó guardada como borrador.' });
      return;
    }

    if (pathname === '/api/admin/store-pricing' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const [screens,batteries,backglasses,services,bundleOffer] = await Promise.all([
        pool.query(`SELECT p.id,'screen' AS product_type,p.device_model,p.screen_type AS variant,
          COALESCE(l.store_title,'') AS title,l.sale_price,COALESCE(l.published,false) AS published,
          COALESCE((SELECT json_agg(json_build_object('supplierName',COALESCE(sp.business_name,su.full_name),
            'supplierCost',i.supplier_cost,'quantity',i.quantity,'active',i.is_active AND su.is_active))
            FROM supplier_screen_inventory i JOIN app_users su ON su.id=i.supplier_user_id
            LEFT JOIN supplier_profiles sp ON sp.user_id=su.id WHERE i.store_product_id=p.id),'[]'::json) AS offers
          FROM store_screen_products p LEFT JOIN store_screen_product_listings l ON l.product_id=p.id
          ORDER BY p.device_model,p.screen_type`),
        pool.query(`SELECT p.id,'battery' AS product_type,p.device_model,p.battery_type AS variant,
          COALESCE(l.store_title,'') AS title,l.sale_price,COALESCE(l.published,false) AS published,
          COALESCE((SELECT json_agg(json_build_object('supplierName',COALESCE(sp.business_name,su.full_name),
            'supplierCost',i.supplier_cost,'quantity',i.quantity,'active',i.is_active AND su.is_active))
            FROM supplier_battery_inventory i JOIN app_users su ON su.id=i.supplier_user_id
            LEFT JOIN supplier_profiles sp ON sp.user_id=su.id WHERE i.battery_product_id=p.id),'[]'::json) AS offers
          FROM store_battery_products p LEFT JOIN store_battery_product_listings l ON l.product_id=p.id
          WHERE p.status<>'archived' ORDER BY p.device_model,p.battery_type`),
        pool.query(`SELECT p.id,'backglass' AS product_type,p.device_model,p.color_name AS variant,
          COALESCE(l.store_title,'') AS title,l.sale_price,COALESCE(l.published,false) AS published,
          COALESCE((SELECT json_agg(json_build_object('supplierName',COALESCE(sp.business_name,su.full_name),
            'supplierCost',i.supplier_cost,'quantity',i.quantity,'active',i.is_active AND su.is_active))
            FROM supplier_backglass_inventory i JOIN app_users su ON su.id=i.supplier_user_id
            LEFT JOIN supplier_profiles sp ON sp.user_id=su.id WHERE i.backglass_product_id=p.id),'[]'::json) AS offers
          FROM store_backglass_products p LEFT JOIN store_backglass_product_listings l ON l.product_id=p.id
          WHERE p.status<>'archived' ORDER BY p.device_model,p.color_name`),
        pool.query(`SELECT id,category,device_model,variant,service_name,price,is_active
          FROM store_service_prices ORDER BY category,device_model,variant,service_name`),
        pool.query(`SELECT active,screen_backglass_discount_mxn
          FROM store_repair_bundle_settings WHERE id='default' LIMIT 1`)
      ]);
      const products=[...screens.rows,...batteries.rows,...backglasses.rows].map((p:any)=>({
        id:p.id,productType:p.product_type,deviceModel:p.device_model,variant:p.variant,title:p.title,
        salePrice:p.sale_price===null?null:Number(p.sale_price),published:Boolean(p.published),
        offers:Array.isArray(p.offers)?p.offers.map((o:any)=>({...o,supplierCost:Number(o.supplierCost),quantity:Number(o.quantity)})):[]
      }));
      send(res,200,{products,services:services.rows.map((x:any)=>({
        id:x.id,category:x.category,deviceModel:x.device_model,variant:x.variant,
        serviceName:x.service_name,price:Number(x.price),isActive:Boolean(x.is_active)
      })),bundleOffer:{
        active:Boolean(bundleOffer.rows[0]?.active),
        discountMxn:Number(bundleOffer.rows[0]?.screen_backglass_discount_mxn||0)
      }});
      return;
    }

    if (pathname === '/api/admin/store-pricing/bundle-offer' && req.method === 'PATCH') {
      const user=await requireRole(req,res,['admin']);
      if(!user)return;
      const discountMxn=amount(body.discountMxn);
      const active=body.active===true;
      if(discountMxn===null||discountMxn<0||discountMxn>10000||(active&&discountMxn<=0)){
        fail(res,400,'Indica un ahorro real entre $0 y $10,000 MXN. Para activarlo debe ser mayor que cero.');return;
      }
      const saved=await pool.query(
        `INSERT INTO store_repair_bundle_settings(id,screen_backglass_discount_mxn,active,updated_by,updated_at)
         VALUES('default',$1,$2,$3,now())
         ON CONFLICT(id) DO UPDATE SET screen_backglass_discount_mxn=EXCLUDED.screen_backglass_discount_mxn,
           active=EXCLUDED.active,updated_by=EXCLUDED.updated_by,updated_at=now()
         RETURNING active,screen_backglass_discount_mxn`,
        [discountMxn,active,user.id]
      );
      send(res,200,{bundleOffer:{
        active:Boolean(saved.rows[0].active),
        discountMxn:Number(saved.rows[0].screen_backglass_discount_mxn)
      }});
      return;
    }

    if (pathname === '/api/admin/store-pricing/product' && req.method === 'PATCH') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const productType=body.productType;
      const productId=cleanString(body.productId,64);
      const salePrice=body.salePrice===null||body.salePrice===''?null:amount(body.salePrice);
      const targets:Record<string,{product:string;listing:string;history:string}> = {
        screen:{product:'store_screen_products',listing:'store_screen_product_listings',history:'screen'},
        battery:{product:'store_battery_products',listing:'store_battery_product_listings',history:'battery'},
        backglass:{product:'store_backglass_products',listing:'store_backglass_product_listings',history:'backglass'}
      };
      const target=targets[productType];
      if(!target||!/^([a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(productId)||
        (body.salePrice!==null&&body.salePrice!==''&&(salePrice===null||salePrice<=0))){
        fail(res,400,'Indica una variante y un precio mayor que cero, o deja el precio sin configurar.');return;
      }
      const saved=await withTransaction(async client=>{
        const old=await client.query(`SELECT sale_price FROM ${target.listing} WHERE product_id=$1 FOR UPDATE`,[productId]);
        const oldPrice=old.rowCount?Number(old.rows[0].sale_price):null;
        const result=await client.query(
          `INSERT INTO ${target.listing}(product_id,sale_price,published,published_by)
           SELECT id,$2,false,$3 FROM ${target.product} WHERE id=$1
           ON CONFLICT(product_id) DO UPDATE SET sale_price=EXCLUDED.sale_price,
             published=CASE WHEN EXCLUDED.sale_price<=0 THEN false ELSE ${target.listing}.published END,
             published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,sale_price,published`,
          [productId,salePrice||0,user.id]
        );
        if(!result.rowCount)return null;
        if(oldPrice!== (salePrice===null?0:salePrice)){
          await client.query(`INSERT INTO store_price_history(target_type,target_id,old_price,new_price,changed_by)
            VALUES($1,$2,$3,$4,$5)`,[target.history,productId,oldPrice,salePrice,user.id]);
        }
        return result.rows[0];
      });
      if(!saved){fail(res,404,'La variante no existe en el catálogo.');return;}
      send(res,200,{saved:true,salePrice:Number(saved.sale_price),published:Boolean(saved.published)});
      return;
    }

    if (pathname === '/api/admin/store-pricing/services' && req.method === 'POST') {
      const user=await requireRole(req,res,['admin']);
      if(!user)return;
      const allowed=['screen_installation','battery_installation','backglass_installation','port_maintenance','technical_service','local_delivery','other'];
      const category=body.category;
      const deviceModel=cleanString(body.deviceModel,120);
      const variant=cleanString(body.variant,120);
      const serviceName=cleanString(body.serviceName,160);
      const price=amount(body.price);
      const isActive=body.isActive!==false;
      if(!allowed.includes(category)||serviceName.length<2||price===null){fail(res,400,'Revisa el tipo, nombre y precio de la tarifa.');return;}
      const saved=await withTransaction(async client=>{
        const result=await client.query(
          `INSERT INTO store_service_prices(category,device_model,variant,service_name,price,is_active,updated_by)
           VALUES($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT(category,device_model,variant,service_name) DO UPDATE SET price=EXCLUDED.price,
             is_active=EXCLUDED.is_active,updated_by=EXCLUDED.updated_by,updated_at=now()
           RETURNING id,category,device_model,variant,service_name,price,is_active`,
          [category,deviceModel,variant,serviceName,price,isActive,user.id]);
        const item=result.rows[0];
        await client.query(`INSERT INTO store_price_history(target_type,target_id,old_price,new_price,changed_by)
          VALUES('service',$1,NULL,$2,$3)`,[item.id,price,user.id]);
        return item;
      });
      send(res,201,{service:{...saved,price:Number(saved.price),isActive:Boolean(saved.is_active)}});
      return;
    }

    const servicePriceMatch=pathname.match(/^\/api\/admin\/store-pricing\/services\/([a-f0-9-]+)$/i);
    if(servicePriceMatch&&req.method==='PATCH'){
      const user=await requireRole(req,res,['admin']);
      if(!user)return;
      const allowed=['screen_installation','battery_installation','backglass_installation','port_maintenance','technical_service','local_delivery','other'];
      const price=amount(body.price);
      const serviceName=cleanString(body.serviceName,160);
      const category=body.category;
      if(price===null||!allowed.includes(category)||serviceName.length<2){fail(res,400,'Revisa los datos de la tarifa.');return;}
      const saved=await withTransaction(async client=>{
        const old=await client.query(`SELECT price FROM store_service_prices WHERE id=$1 FOR UPDATE`,[servicePriceMatch[1]]);
        if(!old.rowCount)return null;
        const result=await client.query(
          `UPDATE store_service_prices SET category=$2,device_model=$3,variant=$4,service_name=$5,
             price=$6,is_active=$7,updated_by=$8,updated_at=now() WHERE id=$1
           RETURNING id,category,device_model,variant,service_name,price,is_active`,
          [servicePriceMatch[1],category,cleanString(body.deviceModel,120),cleanString(body.variant,120),
           serviceName,price,body.isActive===true,user.id]);
        await client.query(`INSERT INTO store_price_history(target_type,target_id,old_price,new_price,changed_by)
          VALUES('service',$1,$2,$3,$4)`,[servicePriceMatch[1],Number(old.rows[0].price),price,user.id]);
        return result.rows[0];
      });
      if(!saved){fail(res,404,'No encontramos esa tarifa.');return;}
      send(res,200,{service:{...saved,price:Number(saved.price),isActive:Boolean(saved.is_active)}});
      return;
    }

    if(pathname==='/api/storefront/service-prices'&&req.method==='GET'){
      res.setHeader('Cache-Control','public, max-age=15, stale-while-revalidate=60');
      const result=await pool.query(`SELECT category,device_model,variant,service_name,price
        FROM store_service_prices WHERE is_active=true ORDER BY category,device_model,variant`);
      send(res,200,{services:result.rows.map((x:any)=>({...x,price:Number(x.price)}))});
      return;
    }

    if (pathname === '/api/admin/staff' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const role = body.role;
      if (role !== 'technician') { fail(res, 400, 'Durante el MVP solo puedes crear cuentas de técnico.'); return; }
      const name = cleanString(body.name, 100);
      const email = cleanString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const phone = cleanString(body.phone, 30);
      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
        fail(res, 400, 'Revisa nombre, correo y contraseña temporal de al menos 12 caracteres.');
        return;
      }
      const specialties = Array.isArray(body.specialties) ? body.specialties.map((v: unknown) => cleanString(v, 50)).filter(Boolean).slice(0, 20) : [];
      const businessName = cleanString(body.businessName, 120);
      try {
        const created = await withTransaction(async (client) => {
          const inserted = await client.query(
            `INSERT INTO app_users(email,full_name,phone,password_hash,role) VALUES($1,$2,$3,$4,$5) RETURNING id,email,full_name,phone,role`,
            [email, name, phone || null, hashPassword(password), role]
          );
          const row = inserted.rows[0];
          if (role === 'technician') {
            await client.query(`INSERT INTO technician_profiles(user_id,specialties) VALUES($1,$2)`, [row.id, specialties]);
          }
          return row;
        });
        send(res, 201, { staff: created });
      } catch (error: any) {
        if (error?.code === '23505') { fail(res, 409, 'Ya existe una cuenta con ese correo.'); return; }
        throw error;
      }
      return;
    }

    const staffStatusMatch = pathname.match(/^\/api\/admin\/staff\/([a-f0-9-]{36})\/status$/i);
    if (staffStatusMatch && req.method === 'PATCH') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      if (staffStatusMatch[1] === user.id) { fail(res, 400, 'No puedes suspender tu propia cuenta de administrador.'); return; }
      if (typeof body.isActive !== 'boolean') { fail(res, 400, 'Indica si la cuenta debe permanecer activa.'); return; }
      const updated = await withTransaction(async (client) => {
        const row = await client.query(
          `UPDATE app_users SET is_active=$2 WHERE id=$1 AND role='technician' RETURNING id,email,full_name,role,is_active`,
          [staffStatusMatch[1], body.isActive]
        );
        return row;
      });
      if (!updated.rowCount) { fail(res, 404, 'No encontramos esa cuenta de personal.'); return; }
      send(res, 200, {
        staff: updated.rows[0],
        message: body.isActive
          ? 'Acceso reactivado. La cuenta conserva su inventario e historial.'
          : 'Acceso suspendido. Se conservan el inventario, las órdenes y el historial.'
      });
      return;
    }

    if (pathname === '/api/admin/repair-orders' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const customerEmail = cleanString(body.customerEmail, 160).toLowerCase();
      const deviceModel = cleanString(body.deviceModel, 100);
      const issue = cleanString(body.issue, 1000);
      const serviceDescription = cleanString(body.serviceDescription, 1000);
      const quality = cleanString(body.partQuality || 'Por definir', 80);
      const paymentMode = body.paymentMode === 'cash_on_delivery' ? 'cash_on_delivery' : 'prepaid';
      const partAmount = amount(body.partsAmount);
      const laborAmount = amount(body.laborAmount);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || !deviceModel || !issue || !serviceDescription ||
          partAmount === null || laborAmount === null) {
        fail(res, 400, 'Completa el cliente, dispositivo, falla, servicio e importes válidos.');
        return;
      }
      try {
        const created = await withTransaction(async (client) => {
          const customer = await client.query(`SELECT id FROM app_users WHERE lower(email)=lower($1) AND role='customer' AND is_active=true LIMIT 1`, [customerEmail]);
          if (!customer.rowCount) throw Object.assign(new Error('No existe una cuenta de cliente con ese correo.'), { publicStatus: 404 });
          const orderNumber = makeOrderNumber();
          const inserted = await client.query(
            `INSERT INTO repair_orders(order_number,customer_user_id,device_model,reported_issue,service_description,part_quality,parts_amount,labor_amount,total_amount,status,payment_status,payment_mode,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'awaiting_payment','unpaid',$10,$11) RETURNING id,order_number,status,payment_status,payment_mode,total_amount`,
            [orderNumber, customer.rows[0].id, deviceModel, issue, serviceDescription, quality, partAmount, laborAmount, Number((partAmount + laborAmount).toFixed(2)), paymentMode, user.id]
          );
          const order = inserted.rows[0];
          await event(client, order.id, user, 'repair_order_created', { orderNumber, totalAmount: order.total_amount, technicianAssigned: false, supplierAssigned: false });
          return order;
        });
        send(res, 201, { order: created, message: paymentMode === 'cash_on_delivery' ? 'Cotización creada. El cliente podrá autorizarla para pagar al recibir.' : 'Cotización guardada. El técnico se asignará después de confirmar el pago.' });
      } catch (error: any) {
        if (error?.publicStatus) { fail(res, error.publicStatus, error.message); return; }
        if (error?.code === '23503') { fail(res, 400, 'Una de las cuentas seleccionadas ya no está disponible.'); return; }
        throw error;
      }
      return;
    }

    const confirmPayMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/confirm-payment$/i);
    if (confirmPayMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const reference = cleanString(body.paymentReference, 120);
      if (!reference) { fail(res, 400, 'Registra la referencia del cobro del cliente.'); return; }
      const result = await withTransaction(async (client) => {
        const locked = await client.query('SELECT * FROM repair_orders WHERE id=$1 FOR UPDATE', [confirmPayMatch[1]]);
        if (!locked.rowCount) return { error: 'Orden no encontrada.' };
        const order = locked.rows[0];
        if (order.payment_mode !== 'prepaid' || order.payment_status !== 'unpaid' || order.status !== 'customer_approved') return { error: 'La orden STP debe estar aceptada por el cliente y pendiente de verificación.' };
        if (order.requested_appointment_at && (order.appointment_status !== 'confirmed' || order.reservation_fee_status !== 'paid')) {
          return {error:'La visita debe estar confirmada y el anticipo de reserva verificado antes de liquidar el saldo.'};
        }
        const reservationCredit = order.reservation_fee_status === 'paid'
          ? Number(order.reservation_fee_amount || 0) : 0;
        const balanceDue = Math.max(0,Number(order.total_amount || 0)-reservationCredit);
        const receivedAmount = amount(body.paymentAmount);
        if (balanceDue <= 0 || receivedAmount === null || Math.abs(receivedAmount-balanceDue) > 0.01) {
          return {error:'El importe recibido debe coincidir con el saldo pendiente después de aplicar el anticipo.'};
        }
        await client.query(
          `UPDATE repair_orders SET payment_status='paid',status='paid',payment_reference=$2,paid_at=now(),updated_at=now() WHERE id=$1`,
          [order.id, reference]
        );
        await event(client, order.id, user, 'customer_payment_confirmed_by_owner', {
          paymentReference: reference,receivedAmount,reservationCredit,balanceDue
        });
        return { paid: true, orderNumber: order.order_number, balanceDue };
      });
      if ('error' in result && result.error) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Depósito STP confirmado. Ahora asigna al técnico para generar el código A.' });
      return;
    }


    const assignOrderMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]{36})\/assign$/i);
    if (assignOrderMatch && req.method === 'POST') {
      const admin = await requireRole(req,res,['admin']);
      if (!admin) return;
      const technicianId = cleanString(body.technicianId,80);
      const technicianAmount = amount(body.technicianAmount);
      if (!technicianId || technicianAmount === null || technicianAmount <= 0) {
        fail(res,400,'Selecciona un técnico activo y define su pago.');
        return;
      }
      const result = await withTransaction(async(client) => {
        const locked = await client.query('SELECT * FROM repair_orders WHERE id=$1 FOR UPDATE',[assignOrderMatch[1]]);
        if (!locked.rowCount) return {error:'Orden no encontrada.'};
        const order = locked.rows[0];
        if (order.requested_appointment_at && (order.appointment_status !== 'confirmed' || order.reservation_fee_status !== 'paid')) {
          return {error:'Confirma la visita y verifica el anticipo de reserva antes de asignar al técnico.'};
        }
        const paymentReady = order.payment_mode === 'prepaid'
          ? order.payment_status === 'paid' && order.status === 'paid'
          : order.payment_mode === 'cash_on_delivery' && order.payment_status === 'unpaid' &&
            order.status === 'customer_approved' && Boolean(order.customer_approved_at);
        if (!paymentReady) return {error:'La cotización debe estar aceptada y el pago debe cumplir el método elegido antes de asignar.'};
        if (order.assigned_technician_id) return {error:'Esta orden ya tiene un técnico asignado.'};
        const technician = await client.query(
          "SELECT id FROM app_users WHERE id=$1 AND role='technician' AND is_active=true",
          [technicianId]
        );
        if (!technician.rowCount) return {error:'El técnico seleccionado no es válido o está suspendido.'};
        await client.query(
          "INSERT INTO payment_obligations(repair_order_id,payee_user_id,payee_role,amount) VALUES($1,$2,'technician',$3)",
          [order.id,technicianId,technicianAmount]
        );
        const customerCode = await makeUniqueCode(client,technicianId,'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,code_ciphertext,intended_user_id,created_by,expires_at)
           VALUES($1,'customer_authorization',$2,$3,$4,$5,now()+interval '24 hours')`,
          [order.id,hashCode(customerCode),encryptCode(customerCode),technicianId,admin.id]
        );
        await client.query(
          "UPDATE repair_orders SET assigned_technician_id=$2,assigned_supplier_id=NULL,technician_amount=$3,delivery_driver_amount=0,status='assigned',updated_at=now() WHERE id=$1",
          [order.id,technicianId,technicianAmount]
        );
        await event(client,order.id,admin,'repair_order_assigned',{technicianAssigned:true,supplierAssigned:false,technicianAmount});
        await event(client,order.id,admin,'customer_authorization_issued',{expiresInHours:24});
        return {customerCode,orderNumber:order.order_number};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{customerCodeA:result.customerCode,orderNumber:result.orderNumber,
        message:'Técnico asignado. Comparte el código A con el cliente para que pueda entregarle el equipo.'});
      return;
    }

    const verifyDeliveryAdvanceMatch = pathname.match(/^\/api\/admin\/delivery\/assignments\/([a-f0-9-]{36})\/verify-advance$/i);
    if (verifyDeliveryAdvanceMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const locked = await client.query(
          `SELECT da.*,r.id AS order_id,r.order_number,r.assigned_technician_id
           FROM repair_delivery_assignments da JOIN repair_orders r ON r.id=da.repair_order_id
           WHERE da.id=$1 FOR UPDATE OF da,r`, [verifyDeliveryAdvanceMatch[1]]
        );
        if (!locked.rowCount) return { error:'Asignación no encontrada.' };
        const row = locked.rows[0];
        if (row.status !== 'advance_submitted' || !row.courier_name || !row.advance_payment_method ||
            (row.advance_payment_method === 'transfer' && !row.advance_reference) ||
            Number(row.advance_submitted_amount_mxn) !== Number(row.advance_amount_mxn)) {
          return { error:'El mandadito y el adelanto deben estar registrados con importe exacto antes de liberar la dirección.' };
        }
        const customerCode = await makeUniqueCode(client, row.assigned_technician_id, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at)
           VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [row.order_id,hashCode(customerCode),row.assigned_technician_id,user.id]
        );
        await client.query(
          `UPDATE repair_delivery_assignments SET status='pickup_pending',advance_verified_by=$2,advance_verified_at=now(),updated_at=now() WHERE id=$1`,
          [row.id,user.id]
        );
        await client.query(`UPDATE repair_orders SET status='assigned',updated_at=now() WHERE id=$1`,[row.order_id]);
        await event(client,row.order_id,user,'external_courier_advance_verified',{advanceAmount:row.advance_amount_mxn,courierName:row.courier_name,pickupAddressReleased:true});
        return {customerCode,orderNumber:row.order_number};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{customerCodeA:result.customerCode,orderNumber:result.orderNumber,
        message:'Adelanto verificado. La recolección ya puede comenzar. Comparte el código A con el cliente.'});
      return;
    }

    const rotateCustomerCodeMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/rotate-code-a$/i);
    if (rotateCustomerCodeMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const order = await client.query(`SELECT r.status,r.payment_status,r.payment_mode,r.assigned_technician_id,r.order_number,r.customer_approved_at,
          EXISTS(SELECT 1 FROM repair_delivery_assignments da WHERE da.repair_order_id=r.id AND da.advance_verified_at IS NOT NULL AND da.status NOT IN ('cancelled','settled')) AS cod_advance_verified
          FROM repair_orders r WHERE r.id=$1 FOR UPDATE`, [rotateCustomerCodeMatch[1]]);
        if (!order.rowCount) return { error: 'Orden no encontrada.' };
        const row = order.rows[0];
        const paidOrderReady = row.payment_status === 'paid';
        const cashOnDeliveryReady = row.payment_mode === 'cash_on_delivery' && Boolean(row.customer_approved_at);
        if (row.status !== 'assigned' || !row.assigned_technician_id || (!paidOrderReady && !cashOnDeliveryReady)) {
          return { error: 'La orden debe estar pagada por STP o aceptada para pago contra entrega, y permanecer asignada para emitir el código A.' };
        }
        await client.query(
          `UPDATE authorization_codes SET revoked_at=now() WHERE repair_order_id=$1 AND code_type='customer_authorization' AND used_at IS NULL AND revoked_at IS NULL`,
          [rotateCustomerCodeMatch[1]]
        );
        const code = await makeUniqueCode(client, row.assigned_technician_id, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,code_ciphertext,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,$5,now()+interval '24 hours')`,
          [rotateCustomerCodeMatch[1], hashCode(code), encryptCode(code), row.assigned_technician_id, user.id]
        );
        await event(client, rotateCustomerCodeMatch[1], user, 'customer_authorization_reissued', { expiresInHours: 24 });
        return { code, orderNumber: row.order_number };
      });
      if ('error' in result && result.error) { fail(res, 409, result.error); return; }
      send(res, 200, { customerCodeA: result.code, orderNumber: result.orderNumber, message: 'Se generó un nuevo código A. El código anterior quedó invalidado.' });
      return;
    }

    const verifyACodeMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]+)\/verify-customer-code$/i);
    if (verifyACodeMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['technician']);
      if (!user) return;
      const suppliedCode = cleanString(body.code, 20);
      if (!/^\d{6}$/.test(suppliedCode)) { fail(res, 400, 'Ingresa el código de autorización de 6 dígitos.'); return; }
      const result = await withTransaction(async (client) => {
        if (!(await checkCodeRateLimit(client, user.id, 'customer_authorization'))) return { error: 'Demasiados intentos. Intenta más tarde.' };
        const verified = await client.query(
          `SELECT ac.id,ac.repair_order_id FROM authorization_codes ac JOIN repair_orders r ON r.id=ac.repair_order_id WHERE ac.repair_order_id=$1 AND ac.code_type='customer_authorization' AND ac.code_hash=$2 AND ac.intended_user_id=$3 AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now() AND r.assigned_technician_id=$3 AND r.status='assigned'
             AND (r.payment_status='paid' OR (r.payment_mode='cash_on_delivery' AND r.customer_approved_at IS NOT NULL)) FOR UPDATE`,
          [verifyACodeMatch[1], hashCode(suppliedCode), user.id]
        );
        if (!verified.rowCount) return { error: 'Código incorrecto, vencido o no asignado a tu orden.' };
        await client.query(`UPDATE authorization_codes SET used_at=now() WHERE id=$1`, [verified.rows[0].id]);
        const part = await client.query(
          `SELECT id,supplier_user_id FROM part_requests WHERE repair_order_id=$1 AND status='requested' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [verifyACodeMatch[1]]
        );
        let supplierCode: string | null = null;
        if (part.rowCount) {
          supplierCode = await makeUniqueCode(client, part.rows[0].supplier_user_id, 'supplier_delivery');
          await client.query(`UPDATE authorization_codes SET revoked_at=now() WHERE part_request_id=$1 AND code_type='supplier_delivery' AND used_at IS NULL AND revoked_at IS NULL`, [part.rows[0].id]);
          await client.query(
            `INSERT INTO authorization_codes(repair_order_id,part_request_id,code_type,code_hash,code_ciphertext,intended_user_id,created_by,expires_at) VALUES($1,$2,'supplier_delivery',$3,$4,$5,$6,now()+interval '48 hours')`,
            [verifyACodeMatch[1], part.rows[0].id, hashCode(supplierCode), encryptCode(supplierCode), part.rows[0].supplier_user_id, user.id]
          );
          await client.query(`UPDATE part_requests SET status='code_issued',updated_at=now() WHERE id=$1`, [part.rows[0].id]);
        }
        await client.query(`UPDATE repair_orders SET status='repairing',updated_at=now() WHERE id=$1 AND status IN ('assigned','paid')`, [verifyACodeMatch[1]]);
        await client.query(`UPDATE repair_delivery_assignments SET status='repairing',updated_at=now() WHERE repair_order_id=$1 AND status='at_technician'`,[verifyACodeMatch[1]]);
        await event(client, verifyACodeMatch[1], user, 'customer_code_verified', { supplierCodeIssued: Boolean(supplierCode) });
        return { supplierCode };
      });
      if ('error' in result && result.error) { fail(res, 429, result.error); return; }
      send(res, 200, {
        verified: true,
        supplierCodeB: result.supplierCode,
        message: result.supplierCode ? 'Código A validado. Entrega el código B al área de suministro.' : 'Código A validado. Puedes iniciar el trabajo.',
      });
      return;
    }

    if (pathname === '/api/supplier/confirm-delivery' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const code = cleanString(body.code, 20);
      const reference = cleanString(body.deliveryReference, 100);
      if (!/^\d{6}$/.test(code)) { fail(res, 400, 'Ingresa el código B de 6 dígitos.'); return; }
      const result = await withTransaction(async (client) => {
        if (!(await checkCodeRateLimit(client, user.id, 'supplier_delivery'))) return { error: 'Demasiados intentos. Intenta más tarde.' };
        const verified = await client.query(
          `SELECT ac.id,ac.part_request_id,ac.repair_order_id FROM authorization_codes ac JOIN part_requests pr ON pr.id=ac.part_request_id WHERE ac.code_type='supplier_delivery' AND ac.code_hash=$1 AND ac.intended_user_id=$2 AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now() AND pr.supplier_user_id=$2 AND pr.status='code_issued' LIMIT 1 FOR UPDATE`,
          [hash(code), user.id]
        );
        if (!verified.rowCount) return { error: 'Código B incorrecto, vencido o no asignado a tu cuenta.' };
        const row = verified.rows[0];
        await client.query(`UPDATE authorization_codes SET used_at=now() WHERE id=$1`, [row.id]);
        await client.query(
          `UPDATE part_requests SET status='payment_pending',delivery_confirmed_at=now(),delivery_reference=$2,updated_at=now() WHERE id=$1`,
          [row.part_request_id, reference || null]
        );
        await event(client, row.repair_order_id, user, 'supplier_delivery_confirmed', { partRequestId: row.part_request_id, paymentRemainsManual: true });
        return { confirmed: true };
      });
      if ('error' in result && result.error) { fail(res, 429, result.error); return; }
      send(res, 200, { confirmed: true, paymentStatus: 'pending', message: 'Entrega registrada. El pago queda pendiente de autorización manual del propietario.' });
      return;
    }

    const technicianReceiptMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]{36})\/confirm-receipt$/i);
    if (technicianReceiptMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['technician']);
      if (!user) return;
      const result = await withTransaction(async(client) => {
        const assignment = await client.query(
          "SELECT da.id,da.status,r.id AS order_id FROM repair_delivery_assignments da JOIN repair_orders r ON r.id=da.repair_order_id WHERE r.id=$1 AND r.assigned_technician_id=$2 FOR UPDATE OF da,r",
          [technicianReceiptMatch[1],user.id]
        );
        if (!assignment.rowCount) return {error:'No encontramos una entrega asignada a tu cuenta.'};
        if (assignment.rows[0].status !== 'awaiting_technician_receipt') return {error:'El repartidor todavía no registró la entrega del equipo.'};
        const proof = await client.query("SELECT id FROM delivery_evidence WHERE assignment_id=$1 AND evidence_type='technician_receipt' AND actor_user_id=$2 LIMIT 1",[assignment.rows[0].id,user.id]);
        if (!proof.rowCount) return {error:'Documenta con una fotografía que recibiste el equipo.'};
        await client.query("UPDATE repair_delivery_assignments SET status='at_technician',updated_at=now() WHERE id=$1",[assignment.rows[0].id]);
        await event(client,assignment.rows[0].order_id,user,'technician_confirmed_device_receipt');
        return {received:true};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,{received:true,message:'Recepción del equipo documentada. Ahora valida el código A del cliente.'});
      return;
    }

    const techStatusMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]+)\/status$/i);
    if (techStatusMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['technician']);
      if (!user) return;
      const nextStatus = body.status;
      if (nextStatus !== 'ready') { fail(res, 400, 'El técnico solo puede marcar el equipo como listo después de validar el código A.'); return; }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT status,payment_mode FROM repair_orders WHERE id=$1 AND assigned_technician_id=$2 FOR UPDATE`, [techStatusMatch[1], user.id]);
        if (!locked.rowCount) return { error: 'Orden no asignada a tu cuenta.' };
        if (nextStatus === 'ready') {
          if (locked.rows[0].status !== 'repairing') return { error: 'Primero valida el código A del cliente para iniciar la reparación.' };
          const pending = await client.query(`SELECT id FROM part_requests WHERE repair_order_id=$1 AND status NOT IN ('delivered','payment_pending','paid') LIMIT 1`, [techStatusMatch[1]]);
          if (pending.rowCount) return { error: 'La pieza aún no está confirmada como entregada.' };
        }
        await client.query(`UPDATE repair_orders SET status=$2,updated_at=now() WHERE id=$1`, [techStatusMatch[1], nextStatus]);
        await client.query(`UPDATE repair_delivery_assignments SET status='ready_for_return',updated_at=now() WHERE repair_order_id=$1 AND status='repairing'`,[techStatusMatch[1]]);
        await event(client, techStatusMatch[1], user, 'technician_status_updated', { status: nextStatus });
        return { updated: true };
      });
      if ('error' in result && result.error) { fail(res, 409, result.error); return; }
      send(res, 200, result);
      return;
    }

    const approveRepairQuoteMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]{36})\/approve-cash-on-delivery$/i);
    if (approveRepairQuoteMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const order = await client.query(
          `SELECT id,order_number,status,payment_status,payment_mode FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`,
          [approveRepairQuoteMatch[1],user.id]
        );
        if (!order.rowCount) return {error:'No encontramos esa cotización.',status:404};
        const row=order.rows[0];
        if(row.payment_mode!=='cash_on_delivery'||row.status!=='awaiting_payment'||row.payment_status!=='unpaid') {
          return {error:'Esta cotización no está disponible para autorización de pago al recibir.',status:409};
        }
        await client.query(`UPDATE repair_orders SET status='customer_approved',customer_approved_at=now(),updated_at=now() WHERE id=$1`,[row.id]);
        await event(client,row.id,user,'customer_approved_cash_on_delivery',{orderNumber:row.order_number});
        return {approved:true,orderNumber:row.order_number};
      });
      if ('error' in result && result.error) { fail(res,result.status||409,result.error); return; }
      send(res,200,{...result,message:'Cotización autorizada. Tapachula Store coordinará la recolección y el cobro al recibir el equipo reparado.'});
      return;
    }


    const customerDeliveryMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]{36})\/confirm-delivery$/i);
    if (customerDeliveryMatch && req.method === 'POST') {
      const customer = await requireRole(req,res,['customer']);
      if (!customer) return;
      const result = await withTransaction(async(client) => {
        const row = await client.query(
          `SELECT id,order_number,status,payment_status,payment_mode,total_amount,customer_user_id,
             assigned_technician_id,device_model,service_description,technician_amount
           FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`,
          [customerDeliveryMatch[1],customer.id]
        );
        if (!row.rowCount) return {error:'Orden no encontrada.'};
        const order = row.rows[0];
        if (order.status !== 'ready') return {error:'El técnico todavía no ha marcado tu equipo como listo.'};
        if (order.payment_mode === 'prepaid' && order.payment_status !== 'paid') {
          return {error:'El pago STP debe estar confirmado antes de cerrar la entrega.'};
        }
        await client.query(
          `UPDATE repair_orders SET status='delivered',delivered_at=now(),
             payment_status=CASE WHEN payment_mode='cash_on_delivery' THEN 'paid' ELSE payment_status END,
             paid_at=CASE WHEN payment_mode='cash_on_delivery' THEN now() ELSE paid_at END,
             payment_reference=CASE WHEN payment_mode='cash_on_delivery' THEN COALESCE(payment_reference,'CASH-ON-DELIVERY') ELSE payment_reference END,
             updated_at=now() WHERE id=$1`,
          [order.id]
        );
        await event(client,order.id,customer,'customer_confirmed_delivery',{
          paymentMethod:order.payment_mode,paidOnDelivery:order.payment_mode==='cash_on_delivery'
        });
        await recordAccountHistory(client,{
          subjectUserId:order.customer_user_id,subjectRole:'customer',historyType:'repair',
          sourceType:'repair_order',sourceId:order.id,
          itemLabel:order.device_model+' · '+order.service_description,amount:Number(order.total_amount),
          verificationType:order.payment_mode==='cash_on_delivery'?'cash_on_delivery_customer_confirmed':'customer_delivery_confirmed',
          verifiedBy:customer.id
        });
        if (order.assigned_technician_id) await recordAccountHistory(client,{
          subjectUserId:order.assigned_technician_id,subjectRole:'technician',historyType:'repair',
          sourceType:'repair_order',sourceId:order.id,
          itemLabel:order.device_model+' · '+order.service_description,amount:Number(order.technician_amount),
          verificationType:'customer_delivery_confirmed',verifiedBy:customer.id
        });
        return {delivered:true,paidOnDelivery:order.payment_mode==='cash_on_delivery',orderNumber:order.order_number};
      });
      if ('error' in result && result.error) { fail(res,409,result.error); return; }
      send(res,200,result);
      return;
    }

    const technicianRatingMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]+)\/rating$/i);
    if (technicianRatingMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const scores = {
        overall: Number(body.overallScore),
        workmanship: Number(body.workmanshipScore),
        cleanliness: Number(body.cleanlinessScore),
        presentation: Number(body.presentationScore),
        communication: Number(body.communicationScore),
      };
      const comment = cleanString(body.comment, 1200) || null;
      if (Object.values(scores).some(score => !Number.isInteger(score) || score < 1 || score > 5)) {
        fail(res, 400, 'Califica cada aspecto del 1 al 5.'); return;
      }
      const result = await withTransaction(async (client) => {
        const order = await client.query(
          `SELECT id,order_number,assigned_technician_id,status FROM repair_orders
           WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`, [technicianRatingMatch[1],user.id]);
        if (!order.rowCount) return { error:'No encontramos esa orden en tu cuenta.', status:404 };
        const row = order.rows[0];
        if (row.status !== 'delivered' || !row.assigned_technician_id) return { error:'Podrás evaluar al técnico cuando hayas recibido tu equipo.', status:409 };
        const existing = await client.query('SELECT id FROM technician_service_ratings WHERE repair_order_id=$1',[row.id]);
        if (existing.rowCount) return { error:'Esta orden ya tiene una evaluación registrada.', status:409 };
        await client.query(
          `INSERT INTO technician_service_ratings(repair_order_id,customer_user_id,technician_user_id,overall_score,workmanship_score,cleanliness_score,presentation_score,communication_score,comment)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [row.id,user.id,row.assigned_technician_id,scores.overall,scores.workmanship,scores.cleanliness,scores.presentation,scores.communication,comment]);
        await event(client,row.id,user,'technician_service_rated',{
          overallScore:scores.overall,workmanshipScore:scores.workmanship,cleanlinessScore:scores.cleanliness,
          presentationScore:scores.presentation,communicationScore:scores.communication
        });
        return { saved:true,orderNumber:row.order_number };
      });
      if ('error' in result && result.error) { fail(res,(result as any).status || 409,result.error); return; }
      send(res,201,result);
      return;
    }

    const supplierCodeForOwnerMatch = pathname.match(/^\/api\/admin\/payment-obligations\/([a-f0-9-]+)\/supplier-code$/i);
    if (supplierCodeForOwnerMatch && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await pool.query(
        `SELECT ac.code_ciphertext,r.order_number,o.amount,pr.status AS part_status
         FROM payment_obligations o
         JOIN repair_orders r ON r.id=o.repair_order_id
         JOIN part_requests pr ON pr.id=o.part_request_id
         JOIN authorization_codes ac ON ac.part_request_id=pr.id AND ac.code_type='supplier_delivery'
         WHERE o.id=$1 AND o.payee_role='supplier' AND ac.revoked_at IS NULL
         ORDER BY ac.created_at DESC LIMIT 1`,
        [supplierCodeForOwnerMatch[1]]
      );
      if (!result.rowCount || !result.rows[0].code_ciphertext) {
        fail(res, 404, 'Todavía no se ha generado un código B para esta solicitud.');
        return;
      }
      const row = result.rows[0];
      send(res, 200, {
        supplierCodeB: decryptCode(row.code_ciphertext),
        orderNumber: row.order_number,
        amount: row.amount,
        partStatus: row.part_status,
      });
      return;
    }

    const payObligationMatch = pathname.match(/^\/api\/admin\/payment-obligations\/([a-f0-9-]+)\/mark-paid$/i);
    if (payObligationMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const reference = cleanString(body.paymentReference, 120);
      const paidAmount = amount(body.amount);
      const receiptKey = cleanString(body.receiptObjectKey, 300);
      const notes = cleanString(body.notes, 500);
      const supplierCodeB = cleanString(body.supplierCodeB, 20);
      if (!reference || paidAmount === null) { fail(res, 400, 'Registra el importe y la referencia del pago.'); return; }
      const result = await withTransaction(async (client) => {
        const item = await client.query(`SELECT * FROM payment_obligations WHERE id=$1 FOR UPDATE`, [payObligationMatch[1]]);
        if (!item.rowCount) return { error: 'Obligación no encontrada.' };
        const obligation = item.rows[0];
        if (obligation.status !== 'pending') return { error: 'Esta obligación ya fue liquidada o cancelada.' };
        if (Number(obligation.amount) !== paidAmount) return { error: 'El importe debe coincidir exactamente con la obligación registrada.' };
        let supplierCodeId: string | null = null;
        if (obligation.payee_role === 'supplier') {
          if (!obligation.part_request_id) return { error: 'La obligación del proveedor no tiene una solicitud de pieza vinculada.' };
          if (!/^\d{6}$/.test(supplierCodeB)) return { error: 'Consulta e ingresa el código B de esta solicitud antes de liquidar al proveedor.' };
          const delivery = await client.query(
            `SELECT status FROM part_requests WHERE id=$1 AND supplier_user_id=$2 FOR UPDATE`,
            [obligation.part_request_id, obligation.payee_user_id]
          );
          if (!delivery.rowCount || delivery.rows[0].status !== 'payment_pending') {
            return { error: 'El proveedor todavía no ha confirmado la entrega de la pieza.' };
          }
          const supplierCode = await client.query(
            `SELECT id FROM authorization_codes WHERE part_request_id=$1 AND code_type='supplier_delivery' AND code_hash=$2 AND used_at IS NOT NULL AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
            [obligation.part_request_id, hashCode(supplierCodeB)]
          );
          if (!supplierCode.rowCount) return { error: 'El código B no corresponde a la entrega confirmada de este proveedor.' };
          supplierCodeId = supplierCode.rows[0].id;
        }
        const entry = await client.query(
          `INSERT INTO payment_entries(obligation_id,amount,paid_at,payment_reference,receipt_object_key,recorded_by,notes) VALUES($1,$2,COALESCE($3::timestamptz,now()),$4,$5,$6,$7) RETURNING id`,
          [obligation.id, paidAmount, body.paidAt || null, reference, receiptKey || null, user.id, notes || null]
        );
        await client.query(`UPDATE payment_obligations SET status='paid',paid_at=now() WHERE id=$1`, [obligation.id]);
        if (obligation.part_request_id) {
          await client.query(`UPDATE part_requests SET status='paid',updated_at=now() WHERE id=$1 AND status='payment_pending'`, [obligation.part_request_id]);
        }
        await event(client, obligation.repair_order_id, user, 'internal_payment_marked_paid', { obligationId: obligation.id, amount: paidAmount, reference, supplierCodeId });
        if (obligation.payee_role === 'supplier' && obligation.part_request_id) {
          const part = await client.query(`SELECT part_description,quantity FROM part_requests WHERE id=$1`, [obligation.part_request_id]);
          await recordAccountHistory(client, { subjectUserId: obligation.payee_user_id, subjectRole: 'supplier', historyType: 'part_sale',
            sourceType: 'supplier_payment', sourceId: entry.rows[0].id, itemLabel: part.rows[0].part_description,
            quantity: Number(part.rows[0].quantity), amount: paidAmount,
            verificationType: 'owner_payment_confirmed_after_delivery_code', verifiedBy: user.id });
        }
        return { paid: true, paymentEntryId: entry.rows[0].id };
      });
      if ('error' in result && result.error) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Pago registrado manualmente. No se ejecutó ninguna transferencia.' });
      return;
    }

    if ((pathname === '/api/analytics/visit' || pathname === '/api/analytics/event') && req.method === 'POST') {
      const visitorId = cleanString(body.visitorId, 80);
      const eventType = pathname === '/api/analytics/visit' ? 'page_view' : cleanString(body.eventType, 40);
      const allowedEvents = ['page_view','product_view','search','add_to_cart','begin_checkout','contact_whatsapp','repair_lead'];
      if (!/^[a-zA-Z0-9_-]{10,80}$/.test(visitorId) || !allowedEvents.includes(eventType)) {
        fail(res, 400, 'Evento analítico o identificador anónimo inválido.');
        return;
      }
      const rawPath = cleanString(body.path, 500) || '/';
      const pagePath = rawPath.startsWith('/') && !rawPath.startsWith('//')
        ? rawPath.split('?')[0].split('#')[0].slice(0, 500) || '/'
        : '/';
      let referrerHost: string | null = null;
      try {
        const referrer = cleanString(body.referrer, 1000);
        if (referrer) referrerHost = new URL(referrer).hostname.slice(0, 200) || null;
      } catch { referrerHost = null; }
      const attribution = (key: string) => cleanString(body[key], 200) || null;
      const timezone = cleanString(body.timezone, 80) || null;
      const locale = cleanString(body.locale, 40) || null;
      const productId = cleanString(body.productId, 120) || null;
      const productName = cleanString(body.productName, 240) || null;
      await pool.query(
        `INSERT INTO site_analytics_events
          (visitor_id,event_type,page_path,referrer_host,timezone,locale,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,wbraid,gbraid,fbclid,ttclid,product_id,product_name)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [visitorId,eventType,pagePath,referrerHost,timezone,locale,
         attribution('utm_source'),attribution('utm_medium'),attribution('utm_campaign'),
         attribution('utm_content'),attribution('utm_term'),attribution('gclid'),
         attribution('wbraid'),attribution('gbraid'),attribution('fbclid'),
         attribution('ttclid'),productId,productName]
      );
      send(res, 202, { recorded: true });
      return;
    }

    if (pathname === '/api/admin/analytics' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const [totals, routes, monthly, campaigns, events, registered] = await Promise.all([
        pool.query(`SELECT count(*) FILTER (WHERE event_type='page_view')::int AS total_visits,
          count(DISTINCT visitor_id) FILTER (WHERE event_type='page_view')::int AS unique_visitors
          FROM site_analytics_events`),
        pool.query(`SELECT page_path AS path,count(*)::int AS visits FROM site_analytics_events
          WHERE event_type='page_view' GROUP BY page_path ORDER BY visits DESC LIMIT 20`),
        pool.query(`WITH registrations AS (
            SELECT date_trunc('month',created_at) AS month,count(*)::int AS registered
            FROM app_users WHERE role='customer' GROUP BY 1
          ), visitors AS (
            SELECT date_trunc('month',created_at) AS month,count(DISTINCT visitor_id)::int AS unique_visitors
            FROM site_analytics_events WHERE event_type='page_view' GROUP BY 1
          )
          SELECT to_char(COALESCE(r.month,v.month),'YYYY-MM') AS month_key,
            COALESCE(r.registered,0)::int AS registered_users,
            COALESCE(v.unique_visitors,0)::int AS unique_visitors
          FROM registrations r FULL OUTER JOIN visitors v ON v.month=r.month
          ORDER BY COALESCE(r.month,v.month) DESC LIMIT 18`),
        pool.query(`SELECT COALESCE(NULLIF(utm_source,''),NULLIF(referrer_host,''),'Directo') AS source,
            COALESCE(NULLIF(utm_medium,''),'—') AS medium,
            COALESCE(NULLIF(utm_campaign,''),'—') AS campaign,
            count(*)::int AS visits,count(DISTINCT visitor_id)::int AS unique_visitors
          FROM site_analytics_events WHERE event_type='page_view'
          GROUP BY 1,2,3 ORDER BY visits DESC LIMIT 30`),
        pool.query(`SELECT event_type,count(*)::int AS total FROM site_analytics_events
          GROUP BY event_type ORDER BY total DESC`),
        pool.query(`SELECT count(*)::int AS total FROM app_users WHERE role='customer'`)
      ]);
      const totalVisits = Number(totals.rows[0]?.total_visits || 0);
      const uniqueVisitors = Number(totals.rows[0]?.unique_visitors || 0);
      const labelForPath = (path: string) => ({
        '/':'Inicio','/catalogo':'Catálogo','/reparaciones':'Reparaciones',
        '/bolsa':'Bolsa','/checkout':'Checkout','/cuenta':'Cuenta'
      } as Record<string,string>)[path] || path;
      send(res, 200, {
        totalVisits, uniqueVisitors,
        totalRegisteredUsers: Number(registered.rows[0]?.total || 0),
        monthlyUsers: monthly.rows.map((row:any) => ({
          monthKey: row.month_key, label: row.month_key,
          registeredUsers: Number(row.registered_users),
          uniqueVisitors: Number(row.unique_visitors),
          totalUsers: Number(row.registered_users) + Number(row.unique_visitors)
        })),
        countries: [], cities: [],
        routes: routes.rows.map((row:any) => ({path:row.path,label:labelForPath(row.path),visits:Number(row.visits)})),
        campaigns: campaigns.rows.map((row:any) => ({
          source:row.source,medium:row.medium,campaign:row.campaign,
          visits:Number(row.visits),uniqueVisitors:Number(row.unique_visitors)
        })),
        eventCounts: events.rows.map((row:any) => ({eventType:row.event_type,total:Number(row.total)})),
        lastUpdatedAt: Date.now(),
      });
      return;
    }

    if (pathname === '/api/support/tickets' && req.method === 'GET') {
      const user = await requireRole(req, res, ['customer','admin']);
      if (!user) return;
      const result = user.role === 'admin'
        ? await pool.query(
            `SELECT t.*,o.order_number,o.total_amount,o.shipping_cost,o.order_status,o.delivery_label,o.shipping_city
             FROM support_tickets t LEFT JOIN store_orders o ON o.id=t.store_order_id
             ORDER BY CASE WHEN t.status IN ('open','in_review','waiting_customer') THEN 0 ELSE 1 END,t.updated_at DESC LIMIT 200`)
        : await pool.query(
            `SELECT t.*,o.order_number,o.total_amount,o.shipping_cost,o.order_status,o.delivery_label,o.shipping_city
             FROM support_tickets t LEFT JOIN store_orders o ON o.id=t.store_order_id
             WHERE t.customer_user_id=$1 ORDER BY t.updated_at DESC LIMIT 50`, [user.id]);
      const ids = result.rows.map((row:any) => row.id);
      const messages = ids.length ? await pool.query(
        `SELECT id,ticket_id,author_role,message,created_at FROM support_ticket_messages
         WHERE ticket_id=ANY($1::uuid[]) ORDER BY created_at ASC`, [ids]) : { rows: [] as any[] };
      const byTicket = new Map<string, any[]>();
      for (const message of messages.rows) {
        const list = byTicket.get(message.ticket_id) || [];
        list.push(message);
        byTicket.set(message.ticket_id,list);
      }
      const repairOrders = user.role === 'customer' ? await pool.query(
        `SELECT id,order_number,device_model,service_description,total_amount,status,created_at
         FROM repair_orders WHERE customer_user_id=$1 ORDER BY created_at DESC LIMIT 50`, [user.id]) : { rows: [] as any[] };
      send(res,200,{
        tickets:result.rows.map((row:any)=>({
          ...row,
          order_snapshot: row.order_number ? {
            orderNumber:row.order_number,total:row.total_amount,shippingCost:row.shipping_cost,
            status:row.order_status,deliveryLabel:row.delivery_label,shippingCity:row.shipping_city
          } : row.order_snapshot,
          messages:byTicket.get(row.id)||[]
        })),
        repairOrders:repairOrders.rows
      });
      return;
    }

    if (pathname === '/api/support/tickets' && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const categories = ['technical_service','order_issue','wrong_model','cancellation','delivery','other'];
      const category = cleanString(body.category,40);
      const subject = cleanString(body.subject,160);
      const message = cleanString(body.message,5000);
      const orderReference = cleanString(body.orderId,120);
      const repairOrderReference = cleanString(body.repairOrderId,120);
      const contactPhone = cleanString(body.contactPhone,40);
      if ((orderReference && repairOrderReference) || !categories.includes(category) || subject.length < 4 || message.length < 10) {
        fail(res,400,'Selecciona el tipo de solicitud e indica un asunto y una explicación de al menos 10 caracteres.'); return;
      }
      const result = await withTransaction(async(client)=>{
        let order: any = null;
        let storeOrderId: string | null = null;
        let repairOrderId: string | null = null;
        if (orderReference) {
          const orderResult = await client.query(
            `SELECT o.id,o.order_number,o.total_amount,o.shipping_cost,o.order_status,o.delivery_label,o.shipping_city,o.customer_phone
             FROM store_orders o
             WHERE (o.id::text=$1 OR o.order_number=$1) AND o.customer_user_id=$2
             FOR SHARE`, [orderReference,user.id]);
          if (!orderResult.rowCount) return { error:'El pedido seleccionado no pertenece a esta cuenta.' };
          order = orderResult.rows[0];
          storeOrderId = order.id;
          const orderLines = await client.query(
            `SELECT product_name AS name,quantity,unit_price AS "unitPrice"
             FROM store_order_lines WHERE order_id=$1 ORDER BY product_name`, [order.id]);
          order.items = orderLines.rows;
        } else if (repairOrderReference) {
          const repairResult = await client.query(
            `SELECT id,order_number,device_model,service_description,total_amount,status,created_at
             FROM repair_orders WHERE (id::text=$1 OR order_number=$1) AND customer_user_id=$2 FOR SHARE`,
            [repairOrderReference,user.id]);
          if (!repairResult.rowCount) return { error:'La orden de servicio seleccionada no pertenece a esta cuenta.' };
          order = { ...repairResult.rows[0], type:'technical_service' };
          repairOrderId = order.id;
        }
        const ticketNumber = 'SUP-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
        const inserted = await client.query(
          `INSERT INTO support_tickets(ticket_number,customer_user_id,store_order_id,repair_order_id,category,subject,customer_message,
             customer_name_snapshot,customer_email_snapshot,customer_phone_snapshot,order_snapshot)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) RETURNING id,ticket_number,created_at,status`,
          [ticketNumber,user.id,storeOrderId,repairOrderId,category,subject,message,user.name,user.email,contactPhone || order?.customer_phone || null,
           order ? JSON.stringify({type:order.type || 'store_order',orderNumber:order.order_number,total:order.total_amount,
             shippingCost:order.shipping_cost ?? null,status:order.order_status || order.status,deliveryLabel:order.delivery_label ?? null,
             shippingCity:order.shipping_city ?? null,deviceModel:order.device_model ?? null,serviceDescription:order.service_description ?? null,items:order.items ?? []}) : null]);
        return {ticket:inserted.rows[0]};
      });
      if ('error' in result && result.error) { fail(res,400,result.error); return; }
      send(res,201,result);
      return;
    }

    const supportMessageMatch = pathname.match(/^\/api\/support\/tickets\/([0-9a-f-]{36})\/messages$/i);
    if (supportMessageMatch && req.method === 'POST') {
      const user = await requireRole(req,res,['customer','admin']);
      if (!user) return;
      const message = cleanString(body.message,5000);
      if (!message) { fail(res,400,'Escribe el mensaje antes de enviarlo.'); return; }
      const result = await withTransaction(async(client)=>{
        const ticketResult = await client.query(
          `SELECT id,customer_user_id,status FROM support_tickets WHERE id=$1 FOR UPDATE`,[supportMessageMatch[1]]);
        if (!ticketResult.rowCount) return {error:'Expediente no encontrado.'};
        const ticket = ticketResult.rows[0];
        if (user.role === 'customer' && ticket.customer_user_id !== user.id) return {error:'No tienes acceso a este expediente.'};
        if (ticket.status === 'closed') return {error:'Este expediente está cerrado. Si necesitas ayuda adicional, abre una nueva solicitud.'};
        await client.query(
          `INSERT INTO support_ticket_messages(ticket_id,author_user_id,author_role,message) VALUES($1,$2,$3,$4)`,
          [ticket.id,user.id,user.role,message]);
        const nextStatus = user.role === 'admin' ? 'waiting_customer' : 'in_review';
        await client.query(`UPDATE support_tickets SET status=$2,updated_at=now() WHERE id=$1`,[ticket.id,nextStatus]);
        return {sent:true};
      });
      if ('error' in result && result.error) { fail(res,403,result.error); return; }
      send(res,201,result);
      return;
    }

    const supportAdminMatch = pathname.match(/^\/api\/admin\/support\/tickets\/([0-9a-f-]{36})$/i);
    if (supportAdminMatch && req.method === 'PATCH') {
      const user = await requireRole(req,res,['admin']);
      if (!user) return;
      const allowedStatuses = ['open','in_review','waiting_customer','resolved','closed'];
      const status = cleanString(body.status,30);
      const resolution = cleanString(body.resolutionSummary,2000);
      if (!allowedStatuses.includes(status)) { fail(res,400,'Estado de expediente no válido.'); return; }
      const updated = await pool.query(
        `UPDATE support_tickets SET status=$2,resolution_summary=$3,assigned_admin_id=$4,
          resolved_at=CASE WHEN $2='resolved' THEN COALESCE(resolved_at,now()) WHEN $2 IN ('open','in_review','waiting_customer') THEN NULL ELSE resolved_at END,
          updated_at=now() WHERE id=$1 RETURNING id,status,resolution_summary,updated_at`,
        [supportAdminMatch[1],status,resolution||null,user.id]);
      if (!updated.rowCount) { fail(res,404,'Expediente no encontrado.'); return; }
      send(res,200,{ticket:updated.rows[0]});
      return;
    }

    fail(res, 404, 'Ruta de API no encontrada.');
  } catch (error: any) {
    const code = String(error?.message || '');
    console.error('Tapachula Store API error:', code);
    if (code === 'SHIPPING_CONFIG_MISSING') {
      fail(res, 503, 'Las tarifas de entrega aún no están configuradas. Intenta más tarde.');
    } else if (code === 'DELIVERY_REQUIRES_QUOTE') {
      fail(res, 409, 'Esta dirección requiere cotización de entrega. Selecciona otra modalidad o contacta a Tapachula Store.');
    } else if (code === 'DELIVERY_UNAVAILABLE') {
      fail(res, 409, 'La modalidad de entrega seleccionada no está disponible.');
    } else if (code === 'REPAIR_PICKUP_UNAVAILABLE') {
      fail(res, 400, 'La recolección y devolución solo está disponible para reparaciones dentro de Tapachula.');
    } else if (code === 'REPAIR_PRICE_UNAVAILABLE') {
      fail(res, 409, 'La mano de obra de esta reparación todavía no tiene precio autorizado. Quita la instalación o solicita una cotización.');
    } else if (code.startsWith('INSUFFICIENT_STOCK:')) {
      fail(res, 409, 'No hay inventario suficiente para ' + code.slice('INSUFFICIENT_STOCK:'.length) + '. Actualiza tu carrito.');
    } else if (code === 'PRODUCT_UNAVAILABLE') {
      fail(res, 409, 'Uno de los productos ya no está disponible. Actualiza tu carrito.');
    } else if (code === 'SCREEN_SUPPLIER_SELECTION_REQUIRED') {
      fail(res, 409, 'Estamos preparando la asignación del proveedor para esta pantalla. Por ahora no podemos confirmar esta compra.');
    } else {
      fail(res, 500, 'Ocurrió un error interno. Intenta nuevamente.');
    }
  }
}

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } };
