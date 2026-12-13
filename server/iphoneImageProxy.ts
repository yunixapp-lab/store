import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

const MACSTORE_IMAGE_BASE =
  'https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/all-products/iPhone/iPhone_';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const SPECIAL_MODEL_IMAGES: Record<string, { url: string; contentType: string }> = {
  '16e': {
    url: 'https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/all-products/iPhone/iPhone_16e.png',
    contentType: 'image/png',
  },
  '17e': {
    url: 'https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/all-products/iPhone/iPhone_17e.png',
    contentType: 'image/png',
  },
  air: {
    url: 'https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/all-products/iPhone/iPhone_air.png',
    contentType: 'image/png',
  },
  // The SE (2nd and 3rd generation) share the same exterior design.
  se: {
    url: 'https://azure-cdn.macstoreonline.com.mx/macstorecontent/sku/iphone550_FZ.jpg',
    contentType: 'image/jpeg',
  },
};

export class MacStoreImageError extends Error {
  constructor(
    message: string,
    public readonly status: 404 | 502
  ) {
    super(message);
    this.name = 'MacStoreImageError';
  }
}

export interface MacStoreImage {
  body: Buffer;
  etag: string;
  contentType: string;
}

export async function fetchMacStoreIphoneImage(model: string): Promise<MacStoreImage> {
  const special = SPECIAL_MODEL_IMAGES[model];
  const isNumberedModel = /^1[1-8]$/.test(model);
  if (!special && !isNumberedModel) {
    throw new MacStoreImageError('Modelo no disponible.', 404);
  }

  const sourceUrl = special?.url ?? `${MACSTORE_IMAGE_BASE}${model}.webp`;
  const expectedContentType = special?.contentType ?? 'image/webp';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(sourceUrl, {
      method: 'GET',
      headers: { Accept: expectedContentType },
      signal: controller.signal,
      redirect: 'follow',
    });

    if (upstream.status === 404) {
      throw new MacStoreImageError('La imagen del modelo no está disponible.', 404);
    }
    if (!upstream.ok) {
      throw new MacStoreImageError('El proveedor de imágenes no respondió correctamente.', 502);
    }

    const contentType = (upstream.headers.get('content-type') || '')
      .split(';', 1)[0]
      .trim()
      .toLowerCase();
    if (contentType !== expectedContentType) {
      throw new MacStoreImageError('El proveedor devolvió un formato de imagen no esperado.', 502);
    }

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > MAX_IMAGE_BYTES) {
      throw new MacStoreImageError('La imagen supera el tamaño permitido.', 502);
    }

    if (!upstream.body) {
      throw new MacStoreImageError('La imagen llegó vacía.', 502);
    }

    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new MacStoreImageError('La imagen supera el tamaño permitido.', 502);
      }
      chunks.push(value);
    }

    if (totalBytes === 0) {
      throw new MacStoreImageError('La imagen llegó vacía.', 502);
    }

    const body = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), totalBytes);
    const etag = `"${createHash('sha256').update(body).digest('hex')}"`;
    return { body, etag, contentType: expectedContentType };
  } catch (error) {
    if (error instanceof MacStoreImageError) throw error;
    throw new MacStoreImageError('No fue posible obtener la imagen del proveedor.', 502);
  } finally {
    clearTimeout(timeout);
  }
}

export function setMacStoreImageCacheHeaders(
  response: { setHeader(name: string, value: string): unknown },
  etag: string,
  contentType = 'image/webp'
): void {
  response.setHeader('Content-Type', contentType);
  response.setHeader('Content-Disposition', 'inline');
  response.setHeader('Cache-Control', 'public, max-age=86400');
  response.setHeader(
    'Vercel-CDN-Cache-Control',
    'public, max-age=604800, stale-while-revalidate=2592000'
  );
  response.setHeader('ETag', etag);
  response.setHeader('X-Content-Type-Options', 'nosniff');
}
