import type { CatalogCartPart, CartItem, Category, Product, ScreenTechnology } from '../types';

const SCREEN_TYPES: ScreenTechnology[] = ['incell', 'oled', 'soft_oled', 'remanufactured'];

export function catalogPartCartKey(part: Pick<CatalogCartPart, 'catalogProductId' | 'kind'>): string {
  return 'catalog-part:' + part.kind + ':' + part.catalogProductId;
}

export function isCatalogCartPart(value: unknown): value is CatalogCartPart {
  if (!value || typeof value !== 'object') return false;
  const part = value as Partial<CatalogCartPart>;
  return typeof part.catalogProductId === 'string' &&
    part.catalogProductId.length > 0 &&
    ['screen', 'battery', 'backglass'].includes(String(part.kind)) &&
    typeof part.deviceModel === 'string' &&
    typeof part.variant === 'string' &&
    typeof part.title === 'string' &&
    typeof part.description === 'string' &&
    typeof part.imageUrl === 'string' &&
    typeof part.unitPrice === 'number' &&
    Number.isFinite(part.unitPrice) &&
    part.unitPrice > 0 &&
    part.availableAtSelection === true;
}

export function isCatalogCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<CartItem>;
  return typeof item.productId === 'string' &&
    isCatalogCartPart(item.catalogPart) &&
    item.productId === catalogPartCartKey(item.catalogPart);
}

export function catalogCartPartToProduct(part: CatalogCartPart, productId = catalogPartCartKey(part)): Product {
  const category: Category = part.kind === 'screen'
    ? 'Pantalla OLED'
    : part.kind === 'battery'
      ? 'Batería'
      : 'Tapa trasera';
  const screenTechnology = part.kind === 'screen' && SCREEN_TYPES.includes(part.variant as ScreenTechnology)
    ? part.variant as ScreenTechnology
    : undefined;
  const gallery = part.imageUrl.trim()
    ? [{ src: part.imageUrl, alt: part.title + ' para ' + part.deviceModel }]
    : [];

  return {
    id: productId,
    name: part.title,
    brand: 'Apple',
    category,
    ...(screenTechnology ? { screenTechnology } : {}),
    deviceModel: part.deviceModel,
    price: part.unitPrice,
    stock: 1,
    published: true,
    shortNote: [part.variant, part.description].filter(Boolean).join(' · '),
    gallery,
    specs: [
      { label: 'Modelo compatible', value: part.deviceModel },
      { label: part.kind === 'screen' ? 'Tecnología' : part.kind === 'battery' ? 'Tipo de batería' : 'Acabado', value: part.variant },
    ],
    installationTip: 'La disponibilidad, compatibilidad y proveedor se confirman antes de registrar el pedido.',
  };
}
