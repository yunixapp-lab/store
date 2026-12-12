import { Product } from '../types';

export function slugifyText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function generateUniqueProductSlug(
  name: string,
  existingProducts: Product[],
  excludeProductId?: string
): string {
  const base = slugifyText(name) || 'repuesto-movil';
  const taken = new Set(
    existingProducts
      .filter((p) => p.id !== excludeProductId)
      .map((p) => p.slug || slugifyText(p.name) || p.id)
  );

  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function getProductSlug(product: Product): string {
  if (product.slug && product.slug.trim()) {
    return slugifyText(product.slug);
  }
  const derived = slugifyText(product.name);
  return derived || product.id;
}

export function getProductPath(product: Product): string {
  return `/repuesto/${encodeURIComponent(getProductSlug(product))}`;
}

export function findProductBySlugOrId(
  products: Product[],
  slugOrId: string
): Product | undefined {
  const normalized = slugifyText(slugOrId);
  return (
    products.find((p) => getProductSlug(p) === normalized) ??
    products.find((p) => p.id === slugOrId)
  );
}
