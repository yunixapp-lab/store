import { Pool, type PoolClient } from 'pg';
import crypto from 'node:crypto';

type Role = 'admin' | 'customer' | 'technician' | 'supplier';
type SessionUser = { id: string; email: string; name: string; role: Role };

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
  admin: ['Control total de órdenes, personal, proveedores, importes y pagos.'],
  customer: ['Consultar únicamente tus órdenes y confirmar la recepción.'],
  technician: ['Consultar órdenes asignadas, validar códigos y actualizar tu trabajo.'],
  supplier: ['Consultar solicitudes asignadas y confirmar la entrega de piezas.'],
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
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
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
async function createSession(user: SessionUser): Promise<Record<string, unknown>> {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')`,
    [hash(token), user.id]
  );
  return {
    token,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: permissions[user.role],
  };
}
async function authenticate(req: any): Promise<SessionUser | null> {
  const header = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (token.length < 32) return null;
  const result = await pool.query(
    `SELECT u.id,u.email,u.full_name,u.role FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.is_active=true LIMIT 1`,
    [hash(token)]
  );
  if (!result.rowCount) return null;
  const row = result.rows[0];
  return { id: row.id, email: row.email, name: row.full_name, role: row.role };
}
async function requireRole(req: any, res: any, allowed: Role[]): Promise<SessionUser | null> {
  let user: SessionUser | null;
  try { user = await authenticate(req); }
  catch { fail(res, 503, 'No se pudo validar la sesión.'); return null; }
  if (!user) { fail(res, 401, 'Sesión inválida o expirada.'); return null; }
  if (!allowed.includes(user.role)) { fail(res, 403, 'No tienes permiso para esta operación.'); return null; }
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

async function recordAccountHistory(
  client: PoolClient,
  entry: {
    subjectUserId: string; subjectRole: 'customer' | 'technician' | 'supplier';
    historyType: 'purchase' | 'repair' | 'part_sale'; sourceType: string; sourceId: string;
    itemLabel: string; quantity?: number; amount: number; verificationType: string; verifiedBy?: string | null;
    occurredAt?: string | null;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO account_history_entries
      (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by,occurred_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11::timestamptz,now()))
     ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING`,
    [entry.subjectUserId,entry.subjectRole,entry.historyType,entry.sourceType,entry.sourceId,
     entry.itemLabel,entry.quantity ?? 1,entry.amount,entry.verificationType,entry.verifiedBy ?? null,entry.occurredAt ?? null]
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

export default async function handler(req: any, res: any): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  const pathname = new URL(req.url || '/', 'https://tapachulastore.invalid').pathname.replace(/\/+$/, '') || '/';
  const body = bodyOf(req);

  try {
    if (!process.env.DATABASE_URL) {
      fail(res, 503, 'La conexión de base de datos no está configurada.');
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

    if (pathname === '/api/storefront/screen-models' && req.method === 'GET') {
      const result = await pool.query(
        `SELECT DISTINCT p.device_model
         FROM store_screen_products p
         JOIN store_screen_product_listings l ON l.product_id=p.id
         WHERE p.status='active' AND l.published=true
           AND EXISTS (SELECT 1 FROM supplier_screen_inventory i WHERE i.store_product_id=p.id AND i.is_active=true AND i.quantity>0)
         ORDER BY p.device_model ASC`
      );
      send(res, 200, { models: result.rows.map((row: any) => row.device_model) });
      return;
    }

    if (pathname === '/api/storefront/screen-options' && req.method === 'GET') {
      const parsedUrl = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const model = cleanString(parsedUrl.searchParams.get('model'), 120);
      if (!model) { fail(res, 400, 'Selecciona el modelo del dispositivo.'); return; }
      const modelKey = normalizeDeviceModel(model);
      const result = await pool.query(
        `SELECT p.id, p.device_model, p.screen_type,
                l.store_title, l.sales_description, l.image_url, l.sale_price,
                EXISTS (SELECT 1 FROM supplier_screen_inventory i WHERE i.store_product_id=p.id AND i.is_active=true AND i.quantity>0) AS available
         FROM store_screen_products p
         JOIN store_screen_product_listings l ON l.product_id=p.id
         WHERE p.device_model_key=$1 AND p.status='active' AND l.published=true
         ORDER BY l.sale_price ASC, p.screen_type ASC`,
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
          imageUrl: row.image_url,
          salePrice: Number(row.sale_price),
          available: Boolean(row.available),
        })),
      });
      return;
    }

    if (pathname === '/api/auth/register' && req.method === 'POST') {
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
      send(res, 201, await createSession({ id: row.id, email: row.email, name: row.full_name, role: row.role }));
      return;
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const email = cleanString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const result = await pool.query(
        `SELECT id,email,full_name,password_hash,role FROM app_users WHERE lower(email)=lower($1) AND is_active=true LIMIT 1`,
        [email]
      );
      if (!result.rowCount) {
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
      send(res, 200, await createSession({ id: row.id, email: row.email, name: row.full_name, role: row.role }));
      return;
    }

    if (pathname === '/api/auth/admin/claim' && req.method === 'POST') {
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
      send(res, 201, await createSession({ id: created.id, email: created.email, name: created.full_name, role: created.role }));
      return;
    }

    if (pathname === '/api/auth/customer-session' && req.method === 'POST') {
      if (process.env.NODE_ENV === 'production') { fail(res, 403, 'El acceso de demostración está desactivado.'); return; }
      fail(res, 410, 'Usa el registro de cliente para crear una cuenta persistente.');
      return;
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin','customer','technician','supplier']);
      if (!user) return;
      send(res, 200, { email: user.email, name: user.name, role: user.role, permissions: permissions[user.role] });
      return;
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const header = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
      if (header.startsWith('Bearer ')) {
        await pool.query(`UPDATE app_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL`, [hash(header.slice(7).trim())]);
      }
      send(res, 200, { loggedOut: true });
      return;
    }


    if ((pathname === '/api/account/history' || pathname === '/api/admin/account-history') && req.method === 'GET') {
      const isAdminRoute = pathname === '/api/admin/account-history';
      const user = await requireRole(req, res, isAdminRoute ? ['admin'] : ['customer','technician','supplier']);
      if (!user) return;
      const parsed = new URL(req.url || '/', 'https://tapachulastore.invalid');
      const subjectUserId = isAdminRoute ? cleanString(parsed.searchParams.get('userId'), 64) : user.id;
      const subjectRole = isAdminRoute ? cleanString(parsed.searchParams.get('role'), 20) : user.role;
      if (subjectUserId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subjectUserId)) {
        fail(res, 400, 'Identificador de cuenta no válido.'); return;
      }
      if (subjectRole && !['customer','technician','supplier'].includes(subjectRole)) {
        fail(res, 400, 'Tipo de historial no válido.'); return;
      }
      const values: any[] = [];
      const filters: string[] = [];
      if (subjectUserId) { values.push(subjectUserId); filters.push('h.subject_user_id=
      const user = await requireRole(req, res, ['admin','customer','technician','supplier']);
      if (!user) return;

      if (user.role === 'admin') {
        const [staff, orders, obligations, screenInventory] = await Promise.all([
          pool.query(
            `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.is_active,COALESCE(tp.specialties,'{}') AS specialties,COALESCE(sp.business_name,'') AS business_name FROM app_users u LEFT JOIN technician_profiles tp ON tp.user_id=u.id LEFT JOIN supplier_profiles sp ON sp.user_id=u.id WHERE u.role IN ('technician','supplier') ORDER BY u.created_at DESC`
          ),
          pool.query(
            `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,r.parts_amount,r.labor_amount,r.technician_amount,r.total_amount,r.status,r.payment_status,r.created_at,c.full_name AS customer_name,c.email AS customer_email,t.full_name AS technician_name,sp.business_name AS supplier_name,COALESCE(pr.status,'not_requested') AS part_status,COALESCE(pr.assigned_amount,0) AS supplier_amount,(r.total_amount-r.technician_amount-COALESCE(pr.assigned_amount,0)) AS gross_margin FROM repair_orders r JOIN app_users c ON c.id=r.customer_user_id LEFT JOIN app_users t ON t.id=r.assigned_technician_id LEFT JOIN part_requests pr ON pr.repair_order_id=r.id LEFT JOIN supplier_profiles sp ON sp.user_id=pr.supplier_user_id ORDER BY r.created_at DESC LIMIT 100`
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
             LEFT JOIN supplier_profiles sp ON sp.user_id=u.id
             LEFT JOIN store_screen_product_listings l ON l.product_id=i.store_product_id
             ORDER BY i.updated_at DESC LIMIT 300`
          ),
        ]);
        send(res, 200, { role: user.role, staff: staff.rows, orders: orders.rows, obligations: obligations.rows, screenInventory: screenInventory.rows });
        return;
      }

      if (user.role === 'technician') {
        const result = await pool.query(
          `SELECT id,order_number,device_model,reported_issue,service_description,status,technician_amount,created_at FROM repair_orders WHERE assigned_technician_id=$1 ORDER BY created_at DESC LIMIT 100`,
          [user.id]
        );
        send(res, 200, { role: user.role, orders: result.rows });
        return;
      }

      if (user.role === 'supplier') {
        const [requests, screenInventory] = await Promise.all([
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
        ]);
        send(res, 200, { role: user.role, requests: requests.rows, screenInventory: screenInventory.rows });
        return;
      }

      const result = await pool.query(
        `SELECT id,order_number,device_model,reported_issue,service_description,status,payment_status,total_amount,created_at,delivered_at FROM repair_orders WHERE customer_user_id=$1 ORDER BY created_at DESC LIMIT 100`,
        [user.id]
      );
      send(res, 200, { role: user.role, orders: result.rows });
      return;
    }

    if (pathname === '/api/supplier/screen-inventory' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const deviceModel = cleanString(body.deviceModel, 120);
      const deviceModelKey = normalizeDeviceModel(deviceModel);
      const screenType = body.screenType;
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (deviceModel.length < 3 || !isScreenType(screenType) || supplierCost === null ||
          !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Completa un modelo válido, tipo de pantalla, costo de compra y existencias.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const product = await client.query(
          `INSERT INTO store_screen_products(device_model,device_model_key,screen_type,status)
           VALUES($1,$2,$3,'pending')
           ON CONFLICT (device_model_key,screen_type) DO UPDATE SET updated_at=now()
           RETURNING id`,
          [deviceModel, deviceModelKey, screenType]
        );
        const result = await client.query(
          `INSERT INTO supplier_screen_inventory(supplier_user_id,device_model,device_model_key,screen_type,supplier_sku,supplier_cost,quantity,store_product_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,
             (SELECT id FROM store_screen_products WHERE device_model_key=$3 AND screen_type=$4))
           ON CONFLICT (supplier_user_id,device_model_key,screen_type)
           DO UPDATE SET device_model=EXCLUDED.device_model,supplier_sku=EXCLUDED.supplier_sku,
                         supplier_cost=EXCLUDED.supplier_cost,quantity=EXCLUDED.quantity,
                         store_product_id=EXCLUDED.store_product_id,is_active=true,updated_at=now()
           RETURNING id,device_model,screen_type,supplier_cost,quantity,store_product_id`,
          [user.id, deviceModel, deviceModelKey, screenType, supplierSku, supplierCost, quantity]
        );
        const row = result.rows[0];
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_offer_upserted',$3::jsonb)`,
          [row.id, user.id, JSON.stringify({ deviceModel, screenType, supplierCost, quantity, supplierSku })]
        );
        return row;
      });
      send(res, 201, { item: saved, message: 'Inventario enviado. El propietario revisará y preparará su publicación en la tienda.' });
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

    const adminListingMatch = pathname.match(/^\/api\/admin\/screen-inventory\/([a-f0-9-]+)\/listing$/i);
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
           SELECT i.store_product_id,$2,$3,NULLIF($4,''),$5,$6,$7
           FROM supplier_screen_inventory i WHERE i.id=$1 AND i.is_active=true
           ON CONFLICT (product_id) DO UPDATE
             SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
                 image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,
                 published=EXCLUDED.published,published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminListingMatch[1], storeTitle, salesDescription, imageUrl, salePrice, published, user.id]
        );
        if (!result.rowCount) return null;
        const item = result.rows[0];
        await client.query(
          `UPDATE store_screen_products SET status=$2,updated_at=now() WHERE id=$1`,
          [item.product_id, published ? 'active' : 'pending']
        );
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','storefront_listing_updated',$3::jsonb FROM supplier_screen_inventory WHERE store_product_id=$1`,
          [item.product_id, user.id, JSON.stringify({ storeTitle, salesDescription, imageUrl, salePrice, published })]
        );
        return item;
      });
      if (!saved) { fail(res, 404, 'La oferta del proveedor ya no está disponible.'); return; }
      send(res, 200, { item: saved, message: published ? 'La variante quedó publicada en la tienda.' : 'La ficha comercial quedó guardada como borrador.' });
      return;
    }

    if (pathname === '/api/admin/staff' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const role = body.role;
      if (role !== 'technician' && role !== 'supplier') { fail(res, 400, 'Selecciona un rol de personal válido.'); return; }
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
          } else {
            await client.query(`INSERT INTO supplier_profiles(user_id,business_name,supplied_categories) VALUES($1,$2,$3)`, [row.id, businessName || name, specialties]);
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

    if (pathname === '/api/admin/repair-orders' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const customerEmail = cleanString(body.customerEmail, 160).toLowerCase();
      const deviceModel = cleanString(body.deviceModel, 100);
      const issue = cleanString(body.issue, 1000);
      const serviceDescription = cleanString(body.serviceDescription, 1000);
      const quality = cleanString(body.partQuality || 'Por definir', 80);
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
            `INSERT INTO repair_orders(order_number,customer_user_id,device_model,reported_issue,service_description,part_quality,parts_amount,labor_amount,total_amount,status,payment_status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'awaiting_payment','unpaid',$10) RETURNING id,order_number,status,payment_status,total_amount`,
            [orderNumber, customer.rows[0].id, deviceModel, issue, serviceDescription, quality, partAmount, laborAmount, Number((partAmount + laborAmount).toFixed(2)), user.id]
          );
          const order = inserted.rows[0];
          await event(client, order.id, user, 'repair_order_created', { orderNumber, totalAmount: order.total_amount, technicianAssigned: false, supplierAssigned: false });
          return order;
        });
        send(res, 201, { order: created, message: 'Cotización guardada. El técnico y el proveedor se asignarán después de confirmar el pago.' });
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
        if (order.payment_status !== 'unpaid' || order.status !== 'awaiting_payment') return { error: 'La orden no está pendiente de pago.' };
        await client.query(
          `UPDATE repair_orders SET payment_status='paid',status='paid',payment_reference=$2,paid_at=now(),updated_at=now() WHERE id=$1`,
          [order.id, reference]
        );
        await event(client, order.id, user, 'customer_payment_confirmed_by_owner', { paymentReference: reference });
        return { paid: true, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Cobro confirmado. Ahora asigna el técnico y el proveedor para emitir el código A.' });
      return;
    }

    const assignOrderMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/assign$/i);
    if (assignOrderMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const technicianId = cleanString(body.technicianId, 80);
      const technicianAmount = amount(body.technicianAmount);
      const supplierId = cleanString(body.supplierId, 80) || null;
      const supplierAmount = amount(body.supplierAmount ?? 0);
      const partDescription = cleanString(body.partDescription, 300);
      if (!technicianId || technicianAmount === null || technicianAmount <= 0 ||
          supplierAmount === null || (supplierId && (supplierAmount <= 0 || !partDescription))) {
        fail(res, 400, 'Selecciona técnico, define un pago mayor que cero y completa el importe y la descripción de la pieza cuando asignes proveedor.');
        return;
      }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT * FROM repair_orders WHERE id=$1 FOR UPDATE`, [assignOrderMatch[1]]);
        if (!locked.rowCount) return { error: 'Orden no encontrada.' };
        const order = locked.rows[0];
        if (order.payment_status !== 'paid' || order.status !== 'paid') return { error: 'Primero confirma el pago del cliente.' };
        if (order.assigned_technician_id) return { error: 'Esta orden ya tiene un técnico asignado.' };
        const tech = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='technician' AND is_active=true`, [technicianId]);
        if (!tech.rowCount) return { error: 'El técnico seleccionado no es válido.' };
        if (supplierId) {
          const supplier = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='supplier' AND is_active=true`, [supplierId]);
          if (!supplier.rowCount) return { error: 'El proveedor seleccionado no es válido.' };
        }
        await client.query(
          `INSERT INTO payment_obligations(repair_order_id,payee_user_id,payee_role,amount) VALUES($1,$2,'technician',$3)`,
          [order.id, technicianId, technicianAmount]
        );
        let partRequestId: string | null = null;
        if (supplierId) {
          const part = await client.query(
            `INSERT INTO part_requests(repair_order_id,supplier_user_id,part_description,requested_quality,assigned_amount,status) VALUES($1,$2,$3,$4,$5,'requested') RETURNING id`,
            [order.id, supplierId, partDescription, order.part_quality, supplierAmount]
          );
          partRequestId = part.rows[0].id;
          await client.query(
            `INSERT INTO payment_obligations(repair_order_id,part_request_id,payee_user_id,payee_role,amount) VALUES($1,$2,$3,'supplier',$4)`,
            [order.id, partRequestId, supplierId, supplierAmount]
          );
        }
        const customerCode = await makeUniqueCode(client, technicianId, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [order.id, hashCode(customerCode), technicianId, user.id]
        );
        await client.query(
          `UPDATE repair_orders SET assigned_technician_id=$2,assigned_supplier_id=$3,technician_amount=$4,status='assigned',updated_at=now() WHERE id=$1`,
          [order.id, technicianId, supplierId, technicianAmount]
        );
        await event(client, order.id, user, 'repair_order_assigned', { technicianAssigned: true, supplierAssigned: Boolean(supplierId), partRequestId });
        await event(client, order.id, user, 'customer_authorization_issued', { expiresInHours: 24 });
        return { customerCode, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { customerCodeA: result.customerCode, orderNumber: result.orderNumber, message: 'Orden asignada. Entrega el código A al cliente; caduca en 24 horas.' });
      return;
    }

    const rotateCustomerCodeMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/rotate-code-a$/i);
    if (rotateCustomerCodeMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const order = await client.query(`SELECT status,payment_status,assigned_technician_id,order_number FROM repair_orders WHERE id=$1 FOR UPDATE`, [rotateCustomerCodeMatch[1]]);
        if (!order.rowCount) return { error: 'Orden no encontrada.' };
        const row = order.rows[0];
        if (row.payment_status !== 'paid' || row.status !== 'assigned' || !row.assigned_technician_id) {
          return { error: 'La orden debe estar pagada y asignada para emitir el código A.' };
        }
        await client.query(
          `UPDATE authorization_codes SET revoked_at=now() WHERE repair_order_id=$1 AND code_type='customer_authorization' AND used_at IS NULL AND revoked_at IS NULL`,
          [rotateCustomerCodeMatch[1]]
        );
        const code = await makeUniqueCode(client, row.assigned_technician_id, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [rotateCustomerCodeMatch[1], hashCode(code), row.assigned_technician_id, user.id]
        );
        await event(client, rotateCustomerCodeMatch[1], user, 'customer_authorization_reissued', { expiresInHours: 24 });
        return { code, orderNumber: row.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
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
          `SELECT ac.id,ac.repair_order_id FROM authorization_codes ac JOIN repair_orders r ON r.id=ac.repair_order_id WHERE ac.repair_order_id=$1 AND ac.code_type='customer_authorization' AND ac.code_hash=$2 AND ac.intended_user_id=$3 AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now() AND r.assigned_technician_id=$3 AND r.payment_status='paid' AND r.status='assigned' FOR UPDATE`,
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
        await event(client, verifyACodeMatch[1], user, 'customer_code_verified', { supplierCodeIssued: Boolean(supplierCode) });
        return { supplierCode };
      });
      if ('error' in result) { fail(res, 429, result.error); return; }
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
      if ('error' in result) { fail(res, 429, result.error); return; }
      send(res, 200, { confirmed: true, paymentStatus: 'pending', message: 'Entrega registrada. El pago queda pendiente de autorización manual del propietario.' });
      return;
    }

    const techStatusMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]+)\/status$/i);
    if (techStatusMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['technician']);
      if (!user) return;
      const nextStatus = body.status;
      if (nextStatus !== 'ready') { fail(res, 400, 'El técnico solo puede marcar el equipo como listo después de validar el código A.'); return; }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND assigned_technician_id=$2 FOR UPDATE`, [techStatusMatch[1], user.id]);
        if (!locked.rowCount) return { error: 'Orden no asignada a tu cuenta.' };
        if (nextStatus === 'ready') {
          if (locked.rows[0].status !== 'repairing') return { error: 'Primero valida el código A del cliente para iniciar la reparación.' };
          const pending = await client.query(`SELECT id FROM part_requests WHERE repair_order_id=$1 AND status NOT IN ('delivered','payment_pending','paid') LIMIT 1`, [techStatusMatch[1]]);
          if (pending.rowCount) return { error: 'La pieza aún no está confirmada como entregada.' };
        }
        await client.query(`UPDATE repair_orders SET status=$2,updated_at=now() WHERE id=$1`, [techStatusMatch[1], nextStatus]);
        await event(client, techStatusMatch[1], user, 'technician_status_updated', { status: nextStatus });
        return { updated: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
      return;
    }

    const customerDeliveryMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]+)\/confirm-delivery$/i);
    if (customerDeliveryMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const row = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`, [customerDeliveryMatch[1], user.id]);
        if (!row.rowCount) return { error: 'Orden no encontrada.' };
        if (row.rows[0].status !== 'ready') return { error: 'La orden todavía no está marcada como lista para entrega.' };
        await client.query(`UPDATE repair_orders SET status='delivered',delivered_at=now(),updated_at=now() WHERE id=$1`, [customerDeliveryMatch[1]]);
        await event(client, customerDeliveryMatch[1], user, 'customer_confirmed_delivery');
        const historyOrder = await client.query(
          `SELECT id,customer_user_id,assigned_technician_id,device_model,service_description,total_amount,technician_amount
           FROM repair_orders WHERE id=$1`,
          [customerDeliveryMatch[1]]
        );
        const completed = historyOrder.rows[0];
        await recordAccountHistory(client, {
          subjectUserId: completed.customer_user_id, subjectRole: 'customer', historyType: 'repair',
          sourceType: 'repair_order', sourceId: completed.id,
          itemLabel: completed.device_model + ' · ' + completed.service_description,
          amount: Number(completed.total_amount), verificationType: 'customer_delivery_confirmed', verifiedBy: user.id,
        });
        if (completed.assigned_technician_id) {
          await recordAccountHistory(client, {
            subjectUserId: completed.assigned_technician_id, subjectRole: 'technician', historyType: 'repair',
            sourceType: 'repair_order', sourceId: completed.id,
            itemLabel: completed.device_model + ' · ' + completed.service_description,
            amount: Number(completed.technician_amount), verificationType: 'customer_delivery_confirmed', verifiedBy: user.id,
          });
        }
        return { delivered: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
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
        if (obligation.payee_role === 'technician') {
          const repair = await client.query(`SELECT device_model,service_description FROM repair_orders WHERE id=$1`, [obligation.repair_order_id]);
          await recordAccountHistory(client, {
            subjectUserId: obligation.payee_user_id, subjectRole: 'technician', historyType: 'repair',
            sourceType: 'technician_payment', sourceId: entry.rows[0].id,
            itemLabel: repair.rows[0].device_model + ' · ' + repair.rows[0].service_description,
            amount: paidAmount, verificationType: 'owner_payment_confirmed', verifiedBy: user.id,
          });
        }
        if (obligation.payee_role === 'supplier' && obligation.part_request_id) {
          const part = await client.query(`SELECT part_description,quantity FROM part_requests WHERE id=$1`, [obligation.part_request_id]);
          await recordAccountHistory(client, {
            subjectUserId: obligation.payee_user_id, subjectRole: 'supplier', historyType: 'part_sale',
            sourceType: 'supplier_payment', sourceId: entry.rows[0].id,
            itemLabel: part.rows[0].part_description, quantity: Number(part.rows[0].quantity),
            amount: paidAmount, verificationType: 'owner_payment_confirmed_after_delivery_code', verifiedBy: user.id,
          });
        }
        return { paid: true, paymentEntryId: entry.rows[0].id };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Pago registrado manualmente. No se ejecutó ninguna transferencia.' });
      return;
    }

    if (pathname === '/api/admin/analytics' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      send(res, 200, {
        totalVisits: 0, uniqueVisitors: 0, totalRegisteredUsers: 0,
        monthlyUsers: [], countries: [], cities: [], routes: [],
        lastUpdatedAt: Date.now(),
      });
      return;
    }

    if (pathname === '/api/analytics/visit' && req.method === 'POST') {
      send(res, 202, { recorded: false, message: 'El registro persistente de analítica se habilitará en la siguiente fase.' });
      return;
    }

    fail(res, 404, 'Ruta de API no encontrada.');
  } catch (error: any) {
    console.error('Tapachula Store API error:', error?.message || error);
    fail(res, 500, 'Ocurrió un error interno. Intenta nuevamente.');
  }
}
 + values.length + '::uuid'); }
      if (subjectRole) { values.push(subjectRole); filters.push('h.subject_role=
      const user = await requireRole(req, res, ['admin','customer','technician','supplier']);
      if (!user) return;

      if (user.role === 'admin') {
        const [staff, orders, obligations, screenInventory] = await Promise.all([
          pool.query(
            `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.is_active,COALESCE(tp.specialties,'{}') AS specialties,COALESCE(sp.business_name,'') AS business_name FROM app_users u LEFT JOIN technician_profiles tp ON tp.user_id=u.id LEFT JOIN supplier_profiles sp ON sp.user_id=u.id WHERE u.role IN ('technician','supplier') ORDER BY u.created_at DESC`
          ),
          pool.query(
            `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,r.parts_amount,r.labor_amount,r.technician_amount,r.total_amount,r.status,r.payment_status,r.created_at,c.full_name AS customer_name,c.email AS customer_email,t.full_name AS technician_name,sp.business_name AS supplier_name,COALESCE(pr.status,'not_requested') AS part_status,COALESCE(pr.assigned_amount,0) AS supplier_amount,(r.total_amount-r.technician_amount-COALESCE(pr.assigned_amount,0)) AS gross_margin FROM repair_orders r JOIN app_users c ON c.id=r.customer_user_id LEFT JOIN app_users t ON t.id=r.assigned_technician_id LEFT JOIN part_requests pr ON pr.repair_order_id=r.id LEFT JOIN supplier_profiles sp ON sp.user_id=pr.supplier_user_id ORDER BY r.created_at DESC LIMIT 100`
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
             LEFT JOIN supplier_profiles sp ON sp.user_id=u.id
             LEFT JOIN store_screen_product_listings l ON l.product_id=i.store_product_id
             ORDER BY i.updated_at DESC LIMIT 300`
          ),
        ]);
        send(res, 200, { role: user.role, staff: staff.rows, orders: orders.rows, obligations: obligations.rows, screenInventory: screenInventory.rows });
        return;
      }

      if (user.role === 'technician') {
        const result = await pool.query(
          `SELECT id,order_number,device_model,reported_issue,service_description,status,technician_amount,created_at FROM repair_orders WHERE assigned_technician_id=$1 ORDER BY created_at DESC LIMIT 100`,
          [user.id]
        );
        send(res, 200, { role: user.role, orders: result.rows });
        return;
      }

      if (user.role === 'supplier') {
        const [requests, screenInventory] = await Promise.all([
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
        ]);
        send(res, 200, { role: user.role, requests: requests.rows, screenInventory: screenInventory.rows });
        return;
      }

      const result = await pool.query(
        `SELECT id,order_number,device_model,reported_issue,service_description,status,payment_status,total_amount,created_at,delivered_at FROM repair_orders WHERE customer_user_id=$1 ORDER BY created_at DESC LIMIT 100`,
        [user.id]
      );
      send(res, 200, { role: user.role, orders: result.rows });
      return;
    }

    if (pathname === '/api/supplier/screen-inventory' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const deviceModel = cleanString(body.deviceModel, 120);
      const deviceModelKey = normalizeDeviceModel(deviceModel);
      const screenType = body.screenType;
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (deviceModel.length < 3 || !isScreenType(screenType) || supplierCost === null ||
          !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Completa un modelo válido, tipo de pantalla, costo de compra y existencias.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const product = await client.query(
          `INSERT INTO store_screen_products(device_model,device_model_key,screen_type,status)
           VALUES($1,$2,$3,'pending')
           ON CONFLICT (device_model_key,screen_type) DO UPDATE SET updated_at=now()
           RETURNING id`,
          [deviceModel, deviceModelKey, screenType]
        );
        const result = await client.query(
          `INSERT INTO supplier_screen_inventory(supplier_user_id,device_model,device_model_key,screen_type,supplier_sku,supplier_cost,quantity,store_product_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,
             (SELECT id FROM store_screen_products WHERE device_model_key=$3 AND screen_type=$4))
           ON CONFLICT (supplier_user_id,device_model_key,screen_type)
           DO UPDATE SET device_model=EXCLUDED.device_model,supplier_sku=EXCLUDED.supplier_sku,
                         supplier_cost=EXCLUDED.supplier_cost,quantity=EXCLUDED.quantity,
                         store_product_id=EXCLUDED.store_product_id,is_active=true,updated_at=now()
           RETURNING id,device_model,screen_type,supplier_cost,quantity,store_product_id`,
          [user.id, deviceModel, deviceModelKey, screenType, supplierSku, supplierCost, quantity]
        );
        const row = result.rows[0];
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_offer_upserted',$3::jsonb)`,
          [row.id, user.id, JSON.stringify({ deviceModel, screenType, supplierCost, quantity, supplierSku })]
        );
        return row;
      });
      send(res, 201, { item: saved, message: 'Inventario enviado. El propietario revisará y preparará su publicación en la tienda.' });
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

    const adminListingMatch = pathname.match(/^\/api\/admin\/screen-inventory\/([a-f0-9-]+)\/listing$/i);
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
           SELECT i.store_product_id,$2,$3,NULLIF($4,''),$5,$6,$7
           FROM supplier_screen_inventory i WHERE i.id=$1 AND i.is_active=true
           ON CONFLICT (product_id) DO UPDATE
             SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
                 image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,
                 published=EXCLUDED.published,published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminListingMatch[1], storeTitle, salesDescription, imageUrl, salePrice, published, user.id]
        );
        if (!result.rowCount) return null;
        const item = result.rows[0];
        await client.query(
          `UPDATE store_screen_products SET status=$2,updated_at=now() WHERE id=$1`,
          [item.product_id, published ? 'active' : 'pending']
        );
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','storefront_listing_updated',$3::jsonb FROM supplier_screen_inventory WHERE store_product_id=$1`,
          [item.product_id, user.id, JSON.stringify({ storeTitle, salesDescription, imageUrl, salePrice, published })]
        );
        return item;
      });
      if (!saved) { fail(res, 404, 'La oferta del proveedor ya no está disponible.'); return; }
      send(res, 200, { item: saved, message: published ? 'La variante quedó publicada en la tienda.' : 'La ficha comercial quedó guardada como borrador.' });
      return;
    }

    if (pathname === '/api/admin/staff' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const role = body.role;
      if (role !== 'technician' && role !== 'supplier') { fail(res, 400, 'Selecciona un rol de personal válido.'); return; }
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
          } else {
            await client.query(`INSERT INTO supplier_profiles(user_id,business_name,supplied_categories) VALUES($1,$2,$3)`, [row.id, businessName || name, specialties]);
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

    if (pathname === '/api/admin/repair-orders' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const customerEmail = cleanString(body.customerEmail, 160).toLowerCase();
      const deviceModel = cleanString(body.deviceModel, 100);
      const issue = cleanString(body.issue, 1000);
      const serviceDescription = cleanString(body.serviceDescription, 1000);
      const quality = cleanString(body.partQuality || 'Por definir', 80);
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
            `INSERT INTO repair_orders(order_number,customer_user_id,device_model,reported_issue,service_description,part_quality,parts_amount,labor_amount,total_amount,status,payment_status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'awaiting_payment','unpaid',$10) RETURNING id,order_number,status,payment_status,total_amount`,
            [orderNumber, customer.rows[0].id, deviceModel, issue, serviceDescription, quality, partAmount, laborAmount, Number((partAmount + laborAmount).toFixed(2)), user.id]
          );
          const order = inserted.rows[0];
          await event(client, order.id, user, 'repair_order_created', { orderNumber, totalAmount: order.total_amount, technicianAssigned: false, supplierAssigned: false });
          return order;
        });
        send(res, 201, { order: created, message: 'Cotización guardada. El técnico y el proveedor se asignarán después de confirmar el pago.' });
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
        if (order.payment_status !== 'unpaid' || order.status !== 'awaiting_payment') return { error: 'La orden no está pendiente de pago.' };
        await client.query(
          `UPDATE repair_orders SET payment_status='paid',status='paid',payment_reference=$2,paid_at=now(),updated_at=now() WHERE id=$1`,
          [order.id, reference]
        );
        await event(client, order.id, user, 'customer_payment_confirmed_by_owner', { paymentReference: reference });
        return { paid: true, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Cobro confirmado. Ahora asigna el técnico y el proveedor para emitir el código A.' });
      return;
    }

    const assignOrderMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/assign$/i);
    if (assignOrderMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const technicianId = cleanString(body.technicianId, 80);
      const technicianAmount = amount(body.technicianAmount);
      const supplierId = cleanString(body.supplierId, 80) || null;
      const supplierAmount = amount(body.supplierAmount ?? 0);
      const partDescription = cleanString(body.partDescription, 300);
      if (!technicianId || technicianAmount === null || technicianAmount <= 0 ||
          supplierAmount === null || (supplierId && (supplierAmount <= 0 || !partDescription))) {
        fail(res, 400, 'Selecciona técnico, define un pago mayor que cero y completa el importe y la descripción de la pieza cuando asignes proveedor.');
        return;
      }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT * FROM repair_orders WHERE id=$1 FOR UPDATE`, [assignOrderMatch[1]]);
        if (!locked.rowCount) return { error: 'Orden no encontrada.' };
        const order = locked.rows[0];
        if (order.payment_status !== 'paid' || order.status !== 'paid') return { error: 'Primero confirma el pago del cliente.' };
        if (order.assigned_technician_id) return { error: 'Esta orden ya tiene un técnico asignado.' };
        const tech = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='technician' AND is_active=true`, [technicianId]);
        if (!tech.rowCount) return { error: 'El técnico seleccionado no es válido.' };
        if (supplierId) {
          const supplier = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='supplier' AND is_active=true`, [supplierId]);
          if (!supplier.rowCount) return { error: 'El proveedor seleccionado no es válido.' };
        }
        await client.query(
          `INSERT INTO payment_obligations(repair_order_id,payee_user_id,payee_role,amount) VALUES($1,$2,'technician',$3)`,
          [order.id, technicianId, technicianAmount]
        );
        let partRequestId: string | null = null;
        if (supplierId) {
          const part = await client.query(
            `INSERT INTO part_requests(repair_order_id,supplier_user_id,part_description,requested_quality,assigned_amount,status) VALUES($1,$2,$3,$4,$5,'requested') RETURNING id`,
            [order.id, supplierId, partDescription, order.part_quality, supplierAmount]
          );
          partRequestId = part.rows[0].id;
          await client.query(
            `INSERT INTO payment_obligations(repair_order_id,part_request_id,payee_user_id,payee_role,amount) VALUES($1,$2,$3,'supplier',$4)`,
            [order.id, partRequestId, supplierId, supplierAmount]
          );
        }
        const customerCode = await makeUniqueCode(client, technicianId, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [order.id, hashCode(customerCode), technicianId, user.id]
        );
        await client.query(
          `UPDATE repair_orders SET assigned_technician_id=$2,assigned_supplier_id=$3,technician_amount=$4,status='assigned',updated_at=now() WHERE id=$1`,
          [order.id, technicianId, supplierId, technicianAmount]
        );
        await event(client, order.id, user, 'repair_order_assigned', { technicianAssigned: true, supplierAssigned: Boolean(supplierId), partRequestId });
        await event(client, order.id, user, 'customer_authorization_issued', { expiresInHours: 24 });
        return { customerCode, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { customerCodeA: result.customerCode, orderNumber: result.orderNumber, message: 'Orden asignada. Entrega el código A al cliente; caduca en 24 horas.' });
      return;
    }

    const rotateCustomerCodeMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/rotate-code-a$/i);
    if (rotateCustomerCodeMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const order = await client.query(`SELECT status,payment_status,assigned_technician_id,order_number FROM repair_orders WHERE id=$1 FOR UPDATE`, [rotateCustomerCodeMatch[1]]);
        if (!order.rowCount) return { error: 'Orden no encontrada.' };
        const row = order.rows[0];
        if (row.payment_status !== 'paid' || row.status !== 'assigned' || !row.assigned_technician_id) {
          return { error: 'La orden debe estar pagada y asignada para emitir el código A.' };
        }
        await client.query(
          `UPDATE authorization_codes SET revoked_at=now() WHERE repair_order_id=$1 AND code_type='customer_authorization' AND used_at IS NULL AND revoked_at IS NULL`,
          [rotateCustomerCodeMatch[1]]
        );
        const code = await makeUniqueCode(client, row.assigned_technician_id, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [rotateCustomerCodeMatch[1], hashCode(code), row.assigned_technician_id, user.id]
        );
        await event(client, rotateCustomerCodeMatch[1], user, 'customer_authorization_reissued', { expiresInHours: 24 });
        return { code, orderNumber: row.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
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
          `SELECT ac.id,ac.repair_order_id FROM authorization_codes ac JOIN repair_orders r ON r.id=ac.repair_order_id WHERE ac.repair_order_id=$1 AND ac.code_type='customer_authorization' AND ac.code_hash=$2 AND ac.intended_user_id=$3 AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now() AND r.assigned_technician_id=$3 AND r.payment_status='paid' AND r.status='assigned' FOR UPDATE`,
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
        await event(client, verifyACodeMatch[1], user, 'customer_code_verified', { supplierCodeIssued: Boolean(supplierCode) });
        return { supplierCode };
      });
      if ('error' in result) { fail(res, 429, result.error); return; }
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
      if ('error' in result) { fail(res, 429, result.error); return; }
      send(res, 200, { confirmed: true, paymentStatus: 'pending', message: 'Entrega registrada. El pago queda pendiente de autorización manual del propietario.' });
      return;
    }

    const techStatusMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]+)\/status$/i);
    if (techStatusMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['technician']);
      if (!user) return;
      const nextStatus = body.status;
      if (nextStatus !== 'ready') { fail(res, 400, 'El técnico solo puede marcar el equipo como listo después de validar el código A.'); return; }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND assigned_technician_id=$2 FOR UPDATE`, [techStatusMatch[1], user.id]);
        if (!locked.rowCount) return { error: 'Orden no asignada a tu cuenta.' };
        if (nextStatus === 'ready') {
          if (locked.rows[0].status !== 'repairing') return { error: 'Primero valida el código A del cliente para iniciar la reparación.' };
          const pending = await client.query(`SELECT id FROM part_requests WHERE repair_order_id=$1 AND status NOT IN ('delivered','payment_pending','paid') LIMIT 1`, [techStatusMatch[1]]);
          if (pending.rowCount) return { error: 'La pieza aún no está confirmada como entregada.' };
        }
        await client.query(`UPDATE repair_orders SET status=$2,updated_at=now() WHERE id=$1`, [techStatusMatch[1], nextStatus]);
        await event(client, techStatusMatch[1], user, 'technician_status_updated', { status: nextStatus });
        return { updated: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
      return;
    }

    const customerDeliveryMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]+)\/confirm-delivery$/i);
    if (customerDeliveryMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const row = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`, [customerDeliveryMatch[1], user.id]);
        if (!row.rowCount) return { error: 'Orden no encontrada.' };
        if (row.rows[0].status !== 'ready') return { error: 'La orden todavía no está marcada como lista para entrega.' };
        await client.query(`UPDATE repair_orders SET status='delivered',delivered_at=now(),updated_at=now() WHERE id=$1`, [customerDeliveryMatch[1]]);
        await event(client, customerDeliveryMatch[1], user, 'customer_confirmed_delivery');
        return { delivered: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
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
        return { paid: true, paymentEntryId: entry.rows[0].id };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Pago registrado manualmente. No se ejecutó ninguna transferencia.' });
      return;
    }

    if (pathname === '/api/admin/analytics' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      send(res, 200, {
        totalVisits: 0, uniqueVisitors: 0, totalRegisteredUsers: 0,
        monthlyUsers: [], countries: [], cities: [], routes: [],
        lastUpdatedAt: Date.now(),
      });
      return;
    }

    if (pathname === '/api/analytics/visit' && req.method === 'POST') {
      send(res, 202, { recorded: false, message: 'El registro persistente de analítica se habilitará en la siguiente fase.' });
      return;
    }

    fail(res, 404, 'Ruta de API no encontrada.');
  } catch (error: any) {
    console.error('Tapachula Store API error:', error?.message || error);
    fail(res, 500, 'Ocurrió un error interno. Intenta nuevamente.');
  }
}
 + values.length); }
      const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
      const [summary, entries] = await Promise.all([
        pool.query(
          `SELECT count(*)::int AS total_records,
             COALESCE(sum(amount),0)::numeric(12,2) AS total_amount,
             count(*) FILTER (WHERE occurred_at >= now()-interval '7 days')::int AS weekly_records,
             COALESCE(sum(amount) FILTER (WHERE occurred_at >= now()-interval '7 days'),0)::numeric(12,2) AS weekly_amount,
             count(*) FILTER (WHERE occurred_at >= date_trunc('month',now()))::int AS monthly_records,
             COALESCE(sum(amount) FILTER (WHERE occurred_at >= date_trunc('month',now())),0)::numeric(12,2) AS monthly_amount,
             count(*) FILTER (WHERE history_type='purchase')::int AS purchases,
             count(*) FILTER (WHERE history_type='repair')::int AS repairs,
             count(*) FILTER (WHERE history_type='part_sale')::int AS parts_sold
           FROM account_history_entries h ${where}`,
          values
        ),
        pool.query(
          `SELECT h.id,h.subject_user_id,h.subject_role,h.history_type,h.source_type,h.source_id,
                  h.item_label,h.quantity,h.amount,h.currency,h.verification_type,h.occurred_at,
                  CASE WHEN ${values.length + 1}::boolean THEN u.full_name ELSE NULL END AS subject_name
           FROM account_history_entries h
           LEFT JOIN app_users u ON u.id=h.subject_user_id
           ${where}
           ORDER BY h.occurred_at DESC LIMIT 200`,
          [...values, isAdminRoute]
        )
      ]);
      send(res, 200, { summary: summary.rows[0], entries: entries.rows, scope: isAdminRoute ? 'admin' : 'self' });
      return;
    }

    if (pathname === '/api/operations/workspace' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin','customer','technician','supplier']);
      if (!user) return;

      if (user.role === 'admin') {
        const [staff, orders, obligations, screenInventory] = await Promise.all([
          pool.query(
            `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.is_active,COALESCE(tp.specialties,'{}') AS specialties,COALESCE(sp.business_name,'') AS business_name FROM app_users u LEFT JOIN technician_profiles tp ON tp.user_id=u.id LEFT JOIN supplier_profiles sp ON sp.user_id=u.id WHERE u.role IN ('technician','supplier') ORDER BY u.created_at DESC`
          ),
          pool.query(
            `SELECT r.id,r.order_number,r.device_model,r.reported_issue,r.service_description,r.part_quality,r.parts_amount,r.labor_amount,r.technician_amount,r.total_amount,r.status,r.payment_status,r.created_at,c.full_name AS customer_name,c.email AS customer_email,t.full_name AS technician_name,sp.business_name AS supplier_name,COALESCE(pr.status,'not_requested') AS part_status,COALESCE(pr.assigned_amount,0) AS supplier_amount,(r.total_amount-r.technician_amount-COALESCE(pr.assigned_amount,0)) AS gross_margin FROM repair_orders r JOIN app_users c ON c.id=r.customer_user_id LEFT JOIN app_users t ON t.id=r.assigned_technician_id LEFT JOIN part_requests pr ON pr.repair_order_id=r.id LEFT JOIN supplier_profiles sp ON sp.user_id=pr.supplier_user_id ORDER BY r.created_at DESC LIMIT 100`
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
             LEFT JOIN supplier_profiles sp ON sp.user_id=u.id
             LEFT JOIN store_screen_product_listings l ON l.product_id=i.store_product_id
             ORDER BY i.updated_at DESC LIMIT 300`
          ),
        ]);
        send(res, 200, { role: user.role, staff: staff.rows, orders: orders.rows, obligations: obligations.rows, screenInventory: screenInventory.rows });
        return;
      }

      if (user.role === 'technician') {
        const result = await pool.query(
          `SELECT id,order_number,device_model,reported_issue,service_description,status,technician_amount,created_at FROM repair_orders WHERE assigned_technician_id=$1 ORDER BY created_at DESC LIMIT 100`,
          [user.id]
        );
        send(res, 200, { role: user.role, orders: result.rows });
        return;
      }

      if (user.role === 'supplier') {
        const [requests, screenInventory] = await Promise.all([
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
        ]);
        send(res, 200, { role: user.role, requests: requests.rows, screenInventory: screenInventory.rows });
        return;
      }

      const result = await pool.query(
        `SELECT id,order_number,device_model,reported_issue,service_description,status,payment_status,total_amount,created_at,delivered_at FROM repair_orders WHERE customer_user_id=$1 ORDER BY created_at DESC LIMIT 100`,
        [user.id]
      );
      send(res, 200, { role: user.role, orders: result.rows });
      return;
    }

    if (pathname === '/api/supplier/screen-inventory' && req.method === 'POST') {
      const user = await requireRole(req, res, ['supplier']);
      if (!user) return;
      const deviceModel = cleanString(body.deviceModel, 120);
      const deviceModelKey = normalizeDeviceModel(deviceModel);
      const screenType = body.screenType;
      const supplierSku = cleanString(body.supplierSku, 100) || null;
      const supplierCost = amount(body.supplierCost);
      const quantity = Number(body.quantity);
      if (deviceModel.length < 3 || !isScreenType(screenType) || supplierCost === null ||
          !Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
        fail(res, 400, 'Completa un modelo válido, tipo de pantalla, costo de compra y existencias.'); return;
      }
      const saved = await withTransaction(async (client) => {
        const product = await client.query(
          `INSERT INTO store_screen_products(device_model,device_model_key,screen_type,status)
           VALUES($1,$2,$3,'pending')
           ON CONFLICT (device_model_key,screen_type) DO UPDATE SET updated_at=now()
           RETURNING id`,
          [deviceModel, deviceModelKey, screenType]
        );
        const result = await client.query(
          `INSERT INTO supplier_screen_inventory(supplier_user_id,device_model,device_model_key,screen_type,supplier_sku,supplier_cost,quantity,store_product_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,
             (SELECT id FROM store_screen_products WHERE device_model_key=$3 AND screen_type=$4))
           ON CONFLICT (supplier_user_id,device_model_key,screen_type)
           DO UPDATE SET device_model=EXCLUDED.device_model,supplier_sku=EXCLUDED.supplier_sku,
                         supplier_cost=EXCLUDED.supplier_cost,quantity=EXCLUDED.quantity,
                         store_product_id=EXCLUDED.store_product_id,is_active=true,updated_at=now()
           RETURNING id,device_model,screen_type,supplier_cost,quantity,store_product_id`,
          [user.id, deviceModel, deviceModelKey, screenType, supplierSku, supplierCost, quantity]
        );
        const row = result.rows[0];
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           VALUES($1,$2,'supplier','supplier_offer_upserted',$3::jsonb)`,
          [row.id, user.id, JSON.stringify({ deviceModel, screenType, supplierCost, quantity, supplierSku })]
        );
        return row;
      });
      send(res, 201, { item: saved, message: 'Inventario enviado. El propietario revisará y preparará su publicación en la tienda.' });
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

    const adminListingMatch = pathname.match(/^\/api\/admin\/screen-inventory\/([a-f0-9-]+)\/listing$/i);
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
           SELECT i.store_product_id,$2,$3,NULLIF($4,''),$5,$6,$7
           FROM supplier_screen_inventory i WHERE i.id=$1 AND i.is_active=true
           ON CONFLICT (product_id) DO UPDATE
             SET store_title=EXCLUDED.store_title,sales_description=EXCLUDED.sales_description,
                 image_url=EXCLUDED.image_url,sale_price=EXCLUDED.sale_price,
                 published=EXCLUDED.published,published_by=EXCLUDED.published_by,updated_at=now()
           RETURNING product_id,store_title,sales_description,image_url,sale_price,published`,
          [adminListingMatch[1], storeTitle, salesDescription, imageUrl, salePrice, published, user.id]
        );
        if (!result.rowCount) return null;
        const item = result.rows[0];
        await client.query(
          `UPDATE store_screen_products SET status=$2,updated_at=now() WHERE id=$1`,
          [item.product_id, published ? 'active' : 'pending']
        );
        await client.query(
          `INSERT INTO screen_inventory_events(inventory_id,actor_user_id,actor_role,event_type,event_data)
           SELECT id,$2,'admin','storefront_listing_updated',$3::jsonb FROM supplier_screen_inventory WHERE store_product_id=$1`,
          [item.product_id, user.id, JSON.stringify({ storeTitle, salesDescription, imageUrl, salePrice, published })]
        );
        return item;
      });
      if (!saved) { fail(res, 404, 'La oferta del proveedor ya no está disponible.'); return; }
      send(res, 200, { item: saved, message: published ? 'La variante quedó publicada en la tienda.' : 'La ficha comercial quedó guardada como borrador.' });
      return;
    }

    if (pathname === '/api/admin/staff' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const role = body.role;
      if (role !== 'technician' && role !== 'supplier') { fail(res, 400, 'Selecciona un rol de personal válido.'); return; }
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
          } else {
            await client.query(`INSERT INTO supplier_profiles(user_id,business_name,supplied_categories) VALUES($1,$2,$3)`, [row.id, businessName || name, specialties]);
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

    if (pathname === '/api/admin/repair-orders' && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const customerEmail = cleanString(body.customerEmail, 160).toLowerCase();
      const deviceModel = cleanString(body.deviceModel, 100);
      const issue = cleanString(body.issue, 1000);
      const serviceDescription = cleanString(body.serviceDescription, 1000);
      const quality = cleanString(body.partQuality || 'Por definir', 80);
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
            `INSERT INTO repair_orders(order_number,customer_user_id,device_model,reported_issue,service_description,part_quality,parts_amount,labor_amount,total_amount,status,payment_status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'awaiting_payment','unpaid',$10) RETURNING id,order_number,status,payment_status,total_amount`,
            [orderNumber, customer.rows[0].id, deviceModel, issue, serviceDescription, quality, partAmount, laborAmount, Number((partAmount + laborAmount).toFixed(2)), user.id]
          );
          const order = inserted.rows[0];
          await event(client, order.id, user, 'repair_order_created', { orderNumber, totalAmount: order.total_amount, technicianAssigned: false, supplierAssigned: false });
          return order;
        });
        send(res, 201, { order: created, message: 'Cotización guardada. El técnico y el proveedor se asignarán después de confirmar el pago.' });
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
        if (order.payment_status !== 'unpaid' || order.status !== 'awaiting_payment') return { error: 'La orden no está pendiente de pago.' };
        await client.query(
          `UPDATE repair_orders SET payment_status='paid',status='paid',payment_reference=$2,paid_at=now(),updated_at=now() WHERE id=$1`,
          [order.id, reference]
        );
        await event(client, order.id, user, 'customer_payment_confirmed_by_owner', { paymentReference: reference });
        return { paid: true, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Cobro confirmado. Ahora asigna el técnico y el proveedor para emitir el código A.' });
      return;
    }

    const assignOrderMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/assign$/i);
    if (assignOrderMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const technicianId = cleanString(body.technicianId, 80);
      const technicianAmount = amount(body.technicianAmount);
      const supplierId = cleanString(body.supplierId, 80) || null;
      const supplierAmount = amount(body.supplierAmount ?? 0);
      const partDescription = cleanString(body.partDescription, 300);
      if (!technicianId || technicianAmount === null || technicianAmount <= 0 ||
          supplierAmount === null || (supplierId && (supplierAmount <= 0 || !partDescription))) {
        fail(res, 400, 'Selecciona técnico, define un pago mayor que cero y completa el importe y la descripción de la pieza cuando asignes proveedor.');
        return;
      }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT * FROM repair_orders WHERE id=$1 FOR UPDATE`, [assignOrderMatch[1]]);
        if (!locked.rowCount) return { error: 'Orden no encontrada.' };
        const order = locked.rows[0];
        if (order.payment_status !== 'paid' || order.status !== 'paid') return { error: 'Primero confirma el pago del cliente.' };
        if (order.assigned_technician_id) return { error: 'Esta orden ya tiene un técnico asignado.' };
        const tech = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='technician' AND is_active=true`, [technicianId]);
        if (!tech.rowCount) return { error: 'El técnico seleccionado no es válido.' };
        if (supplierId) {
          const supplier = await client.query(`SELECT id FROM app_users WHERE id=$1 AND role='supplier' AND is_active=true`, [supplierId]);
          if (!supplier.rowCount) return { error: 'El proveedor seleccionado no es válido.' };
        }
        await client.query(
          `INSERT INTO payment_obligations(repair_order_id,payee_user_id,payee_role,amount) VALUES($1,$2,'technician',$3)`,
          [order.id, technicianId, technicianAmount]
        );
        let partRequestId: string | null = null;
        if (supplierId) {
          const part = await client.query(
            `INSERT INTO part_requests(repair_order_id,supplier_user_id,part_description,requested_quality,assigned_amount,status) VALUES($1,$2,$3,$4,$5,'requested') RETURNING id`,
            [order.id, supplierId, partDescription, order.part_quality, supplierAmount]
          );
          partRequestId = part.rows[0].id;
          await client.query(
            `INSERT INTO payment_obligations(repair_order_id,part_request_id,payee_user_id,payee_role,amount) VALUES($1,$2,$3,'supplier',$4)`,
            [order.id, partRequestId, supplierId, supplierAmount]
          );
        }
        const customerCode = await makeUniqueCode(client, technicianId, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [order.id, hashCode(customerCode), technicianId, user.id]
        );
        await client.query(
          `UPDATE repair_orders SET assigned_technician_id=$2,assigned_supplier_id=$3,technician_amount=$4,status='assigned',updated_at=now() WHERE id=$1`,
          [order.id, technicianId, supplierId, technicianAmount]
        );
        await event(client, order.id, user, 'repair_order_assigned', { technicianAssigned: true, supplierAssigned: Boolean(supplierId), partRequestId });
        await event(client, order.id, user, 'customer_authorization_issued', { expiresInHours: 24 });
        return { customerCode, orderNumber: order.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { customerCodeA: result.customerCode, orderNumber: result.orderNumber, message: 'Orden asignada. Entrega el código A al cliente; caduca en 24 horas.' });
      return;
    }

    const rotateCustomerCodeMatch = pathname.match(/^\/api\/admin\/repair-orders\/([a-f0-9-]+)\/rotate-code-a$/i);
    if (rotateCustomerCodeMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const order = await client.query(`SELECT status,payment_status,assigned_technician_id,order_number FROM repair_orders WHERE id=$1 FOR UPDATE`, [rotateCustomerCodeMatch[1]]);
        if (!order.rowCount) return { error: 'Orden no encontrada.' };
        const row = order.rows[0];
        if (row.payment_status !== 'paid' || row.status !== 'assigned' || !row.assigned_technician_id) {
          return { error: 'La orden debe estar pagada y asignada para emitir el código A.' };
        }
        await client.query(
          `UPDATE authorization_codes SET revoked_at=now() WHERE repair_order_id=$1 AND code_type='customer_authorization' AND used_at IS NULL AND revoked_at IS NULL`,
          [rotateCustomerCodeMatch[1]]
        );
        const code = await makeUniqueCode(client, row.assigned_technician_id, 'customer_authorization');
        await client.query(
          `INSERT INTO authorization_codes(repair_order_id,code_type,code_hash,intended_user_id,created_by,expires_at) VALUES($1,'customer_authorization',$2,$3,$4,now()+interval '24 hours')`,
          [rotateCustomerCodeMatch[1], hashCode(code), row.assigned_technician_id, user.id]
        );
        await event(client, rotateCustomerCodeMatch[1], user, 'customer_authorization_reissued', { expiresInHours: 24 });
        return { code, orderNumber: row.order_number };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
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
          `SELECT ac.id,ac.repair_order_id FROM authorization_codes ac JOIN repair_orders r ON r.id=ac.repair_order_id WHERE ac.repair_order_id=$1 AND ac.code_type='customer_authorization' AND ac.code_hash=$2 AND ac.intended_user_id=$3 AND ac.used_at IS NULL AND ac.revoked_at IS NULL AND ac.expires_at>now() AND r.assigned_technician_id=$3 AND r.payment_status='paid' AND r.status='assigned' FOR UPDATE`,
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
        await event(client, verifyACodeMatch[1], user, 'customer_code_verified', { supplierCodeIssued: Boolean(supplierCode) });
        return { supplierCode };
      });
      if ('error' in result) { fail(res, 429, result.error); return; }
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
      if ('error' in result) { fail(res, 429, result.error); return; }
      send(res, 200, { confirmed: true, paymentStatus: 'pending', message: 'Entrega registrada. El pago queda pendiente de autorización manual del propietario.' });
      return;
    }

    const techStatusMatch = pathname.match(/^\/api\/technician\/orders\/([a-f0-9-]+)\/status$/i);
    if (techStatusMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['technician']);
      if (!user) return;
      const nextStatus = body.status;
      if (nextStatus !== 'ready') { fail(res, 400, 'El técnico solo puede marcar el equipo como listo después de validar el código A.'); return; }
      const result = await withTransaction(async (client) => {
        const locked = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND assigned_technician_id=$2 FOR UPDATE`, [techStatusMatch[1], user.id]);
        if (!locked.rowCount) return { error: 'Orden no asignada a tu cuenta.' };
        if (nextStatus === 'ready') {
          if (locked.rows[0].status !== 'repairing') return { error: 'Primero valida el código A del cliente para iniciar la reparación.' };
          const pending = await client.query(`SELECT id FROM part_requests WHERE repair_order_id=$1 AND status NOT IN ('delivered','payment_pending','paid') LIMIT 1`, [techStatusMatch[1]]);
          if (pending.rowCount) return { error: 'La pieza aún no está confirmada como entregada.' };
        }
        await client.query(`UPDATE repair_orders SET status=$2,updated_at=now() WHERE id=$1`, [techStatusMatch[1], nextStatus]);
        await event(client, techStatusMatch[1], user, 'technician_status_updated', { status: nextStatus });
        return { updated: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
      return;
    }

    const customerDeliveryMatch = pathname.match(/^\/api\/customer\/repair-orders\/([a-f0-9-]+)\/confirm-delivery$/i);
    if (customerDeliveryMatch && req.method === 'POST') {
      const user = await requireRole(req, res, ['customer']);
      if (!user) return;
      const result = await withTransaction(async (client) => {
        const row = await client.query(`SELECT status FROM repair_orders WHERE id=$1 AND customer_user_id=$2 FOR UPDATE`, [customerDeliveryMatch[1], user.id]);
        if (!row.rowCount) return { error: 'Orden no encontrada.' };
        if (row.rows[0].status !== 'ready') return { error: 'La orden todavía no está marcada como lista para entrega.' };
        await client.query(`UPDATE repair_orders SET status='delivered',delivered_at=now(),updated_at=now() WHERE id=$1`, [customerDeliveryMatch[1]]);
        await event(client, customerDeliveryMatch[1], user, 'customer_confirmed_delivery');
        return { delivered: true };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, result);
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
        return { paid: true, paymentEntryId: entry.rows[0].id };
      });
      if ('error' in result) { fail(res, 409, result.error); return; }
      send(res, 200, { ...result, message: 'Pago registrado manualmente. No se ejecutó ninguna transferencia.' });
      return;
    }

    if (pathname === '/api/admin/analytics' && req.method === 'GET') {
      const user = await requireRole(req, res, ['admin']);
      if (!user) return;
      send(res, 200, {
        totalVisits: 0, uniqueVisitors: 0, totalRegisteredUsers: 0,
        monthlyUsers: [], countries: [], cities: [], routes: [],
        lastUpdatedAt: Date.now(),
      });
      return;
    }

    if (pathname === '/api/analytics/visit' && req.method === 'POST') {
      send(res, 202, { recorded: false, message: 'El registro persistente de analítica se habilitará en la siguiente fase.' });
      return;
    }

    fail(res, 404, 'Ruta de API no encontrada.');
  } catch (error: any) {
    console.error('Tapachula Store API error:', error?.message || error);
    fail(res, 500, 'Ocurrió un error interno. Intenta nuevamente.');
  }
}
