import { CartItem, OrderRecord, Product } from '../types';

export const EXPRESS_PRIORITY_THRESHOLD = 1000;

export interface ExpressIncentiveStatus {
  threshold: number;
  subtotal: number;
  remaining: number;
  progressPct: number;
  unlocked: boolean;
}

export function computeExpressIncentive(
  subtotal: number,
  threshold = EXPRESS_PRIORITY_THRESHOLD
): ExpressIncentiveStatus {
  const safeThreshold = Math.max(1, threshold);
  const safeSubtotal = Math.max(0, subtotal);
  const remaining = Math.max(0, safeThreshold - safeSubtotal);
  const progressPct = Math.min(
    100,
    Math.round((safeSubtotal / safeThreshold) * 100)
  );
  return {
    threshold: safeThreshold,
    subtotal: Number(safeSubtotal.toFixed(2)),
    remaining: Number(remaining.toFixed(2)),
    progressPct,
    unlocked: remaining <= 0 && safeSubtotal > 0,
  };
}

export interface ProductRecommendation {
  product: Product;
  reason: string;
  score: number;
  unlocksExpress: boolean;
}

interface RecommendationInput {
  products: Product[];
  cartItems: CartItem[];
  orders?: OrderRecord[];
  recentProductIds?: string[];
  currentProductId?: string;
  searchTerm?: string;
  expressThresholdMxn?: number;
  limit?: number;
}

export function getSmartRecommendations({
  products,
  cartItems,
  orders = [],
  recentProductIds = [],
  currentProductId,
  searchTerm = '',
  expressThresholdMxn = EXPRESS_PRIORITY_THRESHOLD,
  limit = 2,
}: RecommendationInput): ProductRecommendation[] {
  const cartIds = new Set(cartItems.map((i) => i.productId));
  const cartProducts = cartItems
    .map((item) => products.find((p) => p.id === item.productId))
    .filter((p): p is Product => Boolean(p));

  const currentProduct = currentProductId
    ? products.find((p) => p.id === currentProductId)
    : undefined;

  const cartSubtotal = cartItems.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod || !prod.published || prod.stock <= 0) return sum;
    return sum + prod.price * Math.min(item.quantity, prod.stock);
  }, 0);

  const missingForExpress = Math.max(
    0,
    expressThresholdMxn - cartSubtotal
  );

  // Build iPhone series & category affinity sets from current product, cart, and past orders
  const preferredSeries = new Set<string>();
  const activeCategories = new Set<string>();

  if (currentProduct) {
    if (currentProduct.series) preferredSeries.add(currentProduct.series);
    activeCategories.add(currentProduct.category);
  }
  for (const p of cartProducts) {
    if (p.series) preferredSeries.add(p.series);
    activeCategories.add(p.category);
  }
  for (const ord of orders.slice(0, 4)) {
    for (const line of ord.items ?? []) {
      const matched = products.find((p) => p.id === line.productId);
      if (matched?.series) preferredSeries.add(matched.series);
    }
  }

  const normalizedQuery = searchTerm.trim().toLowerCase();

  // Candidates: published, in stock, not currently viewed, and not maxed out in cart
  const candidates = products.filter((product) => {
    if (!product.published || product.stock <= 0) return false;
    if (currentProductId && product.id === currentProductId) return false;
    const inCartQty =
      cartItems.find((c) => c.productId === product.id)?.quantity ?? 0;
    return product.stock - inCartQty > 0;
  });

  // Prefer products not yet in cart first; only fall back to in-cart restock if needed
  const nonCartCandidates = candidates.filter((p) => !cartIds.has(p.id));
  const pool = nonCartCandidates.length > 0 ? nonCartCandidates : candidates;

  const hasScreenContext = activeCategories.has('Pantalla OLED');
  const hasBackCoverContext = activeCategories.has('Tapa trasera');
  const hasBatteryContext = activeCategories.has('Batería');

  const scored: ProductRecommendation[] = pool.map((product) => {
    let score = 10;
    let reason = 'Repuesto Apple verificado en stock';

    const unlocksExpress =
      missingForExpress > 0 && product.price >= missingForExpress;

    // 1. Complementary iPhone repair pairing
    if (
      hasScreenContext &&
      (product.category === 'Tapa trasera' || product.category === 'Batería')
    ) {
      score += 46;
      reason =
        product.category === 'Batería'
          ? 'Renueva batería al cambiar display'
          : 'Completa la reparación trasera';
    } else if (hasBackCoverContext && product.category === 'Pantalla OLED') {
      score += 46;
      reason = 'Combina con pantalla OLED nueva';
    } else if (
      hasBatteryContext &&
      (product.category === 'Flex de carga' ||
        product.category === 'Tapa trasera')
    ) {
      score += 42;
      reason = 'Complemento ideal de energía y sellado';
    }

    // 2. Same iPhone series synergy
    if (product.series && preferredSeries.has(product.series)) {
      score += 36;
      if (currentProduct && currentProduct.series === product.series) {
        reason = `Compatible con línea ${product.series}`;
      } else if (cartProducts.some((c) => c.series === product.series)) {
        reason = `Ideal junto a tu pieza ${product.series}`;
      }
    }

    // 3. Express threshold nudger (high-conversion lever)
    if (unlocksExpress) {
      score += 28;
      reason = 'Desbloquea envío Express 24 h';
    }

    // 4. Search intent match
    if (
      normalizedQuery &&
      (product.name.toLowerCase().includes(normalizedQuery) ||
        (product.series ?? '').toLowerCase().includes(normalizedQuery) ||
        product.category.toLowerCase().includes(normalizedQuery))
    ) {
      score += 25;
      reason = 'Coincide con tu búsqueda';
    }

    // 5. Session recently viewed continuity
    const recencyIdx = recentProductIds.indexOf(product.id);
    if (recencyIdx !== -1) {
      score += Math.max(8, 22 - recencyIdx * 4);
      if (reason === 'Repuesto Apple verificado en stock') {
        reason = 'Lo viste recientemente';
      }
    }

    // 6. Subtle urgency if stock is below 11 units
    if (product.stock <= 10) {
      score += 8;
      if (reason === 'Repuesto Apple verificado en stock') {
        reason = `Últimas ${product.stock} piezas en stock`;
      }
    }

    // 7. Accessible add-on pricing boost when cart already has items
    if (cartProducts.length > 0 && product.price <= 900) {
      score += 12;
    }

    return {
      product,
      reason,
      score,
      unlocksExpress,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.product.price - b.product.price);
  return scored.slice(0, limit);
}
