import {
  fetchMacStoreIphoneImage,
  MacStoreImageError,
  setMacStoreImageCacheHeaders,
} from '../../server/iphoneImageProxy';

export default async function handler(req: any, res: any): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).end();
    return;
  }

  const model = typeof req.query?.model === 'string' ? req.query.model : '';
  try {
    const image = await fetchMacStoreIphoneImage(model);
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
}
