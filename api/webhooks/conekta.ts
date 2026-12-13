import crypto from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

const globalPool = globalThis as typeof globalThis & { __tapachulaConektaPool?: Pool };
const pool = globalPool.__tapachulaConektaPool || new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: true },
});
globalPool.__tapachulaConektaPool = pool;

export const config = { api: { bodyParser: false, maxDuration: 10 } };

async function readRawBody(req: any): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += value.length;
    if (total > 256 * 1024) throw new Error('WEBHOOK_TOO_LARGE');
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function verifyDigest(rawBody: Buffer, digest: string, publicKey: string): boolean {
  try {
    const normalizedKey = publicKey.replace(/\\n/g, '\n').trim();
    return crypto.verify(
      'RSA-SHA256',
      rawBody,
      normalizedKey,
      Buffer.from(digest.trim(), 'base64')
    );
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  if (!process.env.DATABASE_URL) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }

  const mode = (process.env.CONEKTA_MODE || '').trim().toLowerCase();
  const publicKey = (process.env.CONEKTA_WEBHOOK_PUBLIC_KEY || '').replace(/\\n/g, '\n').trim();
  const digest = typeof req.headers?.digest === 'string' ? req.headers.digest : '';
  if ((mode !== 'live' && mode !== 'test') || !publicKey || !digest) {
    res.status(503).json({ error: 'Conekta webhook verification is not configured.' });
    return;
  }

  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch {
    res.status(413).json({ error: 'Webhook payload is too large.' });
    return;
  }
  if (!verifyDigest(rawBody, digest, publicKey)) {
    res.status(401).json({ error: 'Invalid Conekta signature.' });
    return;
  }

  let event: any;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Invalid webhook JSON.' });
    return;
  }

  const eventId = typeof event?.id === 'string' ? event.id : '';
  const eventType = typeof event?.type === 'string' ? event.type : '';
  const object = event?.data?.object;
  const conektaOrderId = typeof object?.id === 'string' ? object.id : '';
  const supportedEvents = new Set([
    'order.paid',
    'order.pending_payment',
    'order.canceled',
    'order.expired',
  ]);

  if (!eventId || !eventType || !conektaOrderId) {
    res.status(400).json({ error: 'Webhook event is missing required identifiers.' });
    return;
  }
  if (!supportedEvents.has(eventType)) {
    res.status(200).json({ received: true, ignored: true });
    return;
  }

  const expectedLivemode = mode === 'live';
  if (typeof event.livemode === 'boolean' && event.livemode !== expectedLivemode) {
    res.status(401).json({ error: 'Webhook environment does not match the configured Conekta mode.' });
    return;
  }
  if (typeof object.livemode === 'boolean' && object.livemode !== expectedLivemode) {
    res.status(401).json({ error: 'Order environment does not match the configured Conekta mode.' });
    return;
  }

  const metadataOrderId = typeof object?.metadata?.tapachula_store_order_id === 'string'
    ? object.metadata.tapachula_store_order_id : '';
  const metadataProvider = typeof object?.metadata?.tapachula_store_payment_provider === 'string'
    ? object.metadata.tapachula_store_payment_provider : null;

  try {
    await withTransaction(async (client) => {
      const locked = await client.query(
        \`SELECT id,order_number,customer_user_id,total_amount,payment_status
         FROM store_orders
         WHERE conekta_order_id=$1 OR ($2<>'' AND id::text=$2)
         ORDER BY CASE WHEN conekta_order_id=$1 THEN 0 ELSE 1 END
         LIMIT 1 FOR UPDATE\`,
        [conektaOrderId, metadataOrderId]
      );
      const order = locked.rows[0] || null;

      const eventInsert = await client.query(
        \`INSERT INTO conekta_webhook_events
          (conekta_event_id,event_type,conekta_order_id,store_order_id,amount_cents,currency,livemode)
         VALUES($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (conekta_event_id) DO NOTHING
         RETURNING id\`,
        [
          eventId,
          eventType,
          conektaOrderId,
          order?.id ?? null,
          Number.isFinite(Number(object.amount)) ? Math.round(Number(object.amount)) : null,
          typeof object.currency === 'string' ? object.currency : null,
          expectedLivemode,
        ]
      );
      if (!eventInsert.rowCount || !order) return;

      await client.query(
        \`UPDATE store_orders
         SET conekta_order_id=COALESCE(conekta_order_id,$2),
             conekta_provider=COALESCE(conekta_provider,$3),
             conekta_livemode=$4,
             updated_at=now()
         WHERE id=$1 AND payment_status='pending'\`,
        [order.id, conektaOrderId, metadataProvider, expectedLivemode]
      );

      if (eventType === 'order.paid') {
        const paidAmount = Number(object.amount);
        const expectedAmount = Math.round(Number(order.total_amount) * 100);
        if (object.payment_status !== 'paid' || object.currency !== 'MXN' ||
            !Number.isFinite(paidAmount) || paidAmount !== expectedAmount) {
          throw new Error('CONEKTA_PAID_AMOUNT_MISMATCH');
        }
        if (order.payment_status !== 'pending') return;

        await client.query(
          \`UPDATE store_orders
           SET payment_status='paid',order_status='preparing',payment_reference=$2,
               paid_at=now(),updated_at=now()
           WHERE id=$1 AND payment_status='pending'\`,
          [order.id, conektaOrderId]
        );

        if (order.customer_user_id) {
          await client.query("SET LOCAL app.history_verified = 'true'");
          const items = await client.query(
            \`SELECT string_agg(product_name || ' ×' || quantity, ', ' ORDER BY product_name) AS label
             FROM store_order_lines WHERE order_id=$1\`,
            [order.id]
          );
          await client.query(
            \`INSERT INTO account_history_entries
              (subject_user_id,subject_role,history_type,source_type,source_id,item_label,quantity,amount,verification_type,verified_by)
             VALUES($1,'customer','purchase','store_order',$2,$3,1,$4,'conekta_webhook',NULL)
             ON CONFLICT (subject_user_id,history_type,source_type,source_id) DO NOTHING\`,
            [
              order.customer_user_id,
              order.id,
              'Pedido ' + order.order_number + ' · ' + (items.rows[0]?.label || 'Compra de tienda'),
              Number(order.total_amount),
            ]
          );
        }
      } else if (eventType === 'order.canceled' || eventType === 'order.expired') {
        if (order.payment_status !== 'pending') return;
        await client.query(
          \`UPDATE store_catalog_products p
           SET stock=p.stock+l.quantity,updated_at=now()
           FROM store_order_lines l
           WHERE l.order_id=$1 AND l.product_id=p.product_id\`,
          [order.id]
        );
        await client.query(
          \`UPDATE store_orders
           SET payment_status='cancelled',order_status='cancelled',updated_at=now()
           WHERE id=$1 AND payment_status='pending'\`,
          [order.id]
        );
      }
    });

    res.status(200).json({ received: true });
  } catch {
    res.status(500).json({ error: 'Webhook could not be reconciled.' });
  }
}
