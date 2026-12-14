import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AccountView } from './components/AccountView';
import { AppShell } from './components/AppShell';
import { CartView } from './components/CartView'; // Legacy store UI retained but disabled during repair-only MVP.
import { StorefrontView } from './components/StorefrontView';
import { CheckoutView } from './components/CheckoutView'; // Legacy checkout retained but disabled during repair-only MVP.
import { ProductDetailView } from './components/ProductDetailView';
import { StpGatewayView } from './components/StpGatewayView';
import { ConektaPaymentReturnView } from './components/ConektaPaymentReturnView';
import { LegalPageView, getLegalPageFromPath } from './components/LegalPageView';
import { MvpLandingView } from './components/MvpLandingView';
import { MvpRepairBookingView, type RepairServiceId } from './components/MvpRepairBookingView';
import { MvpOperationsPortalView } from './components/MvpOperationsPortalView';
import {
  INITIAL_CART,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_STORE_CONFIG,
  INITIAL_USER,
} from './data/initialStore';
import {
  AppRoute,
  AuthSession,
  CardPaymentDetails,
  ConektaBnplProvider,
  CartItem,
  CatalogCartPart,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  Product,
  RepairPickupReturnStatus,
  RepairAssessment,
  ShippingDeliveryMethod,
  ShippingInfo,
  StoreConfig,
  UserProfile,
} from './types';
import {
  generateStpTrackingKey,
} from './utils/stp';
import {
  getRepairPickupReturnFeeMxn,
  isTapachulaServiceCity,
} from './utils/repairPickupReturn';
import { applyRouteSeo } from './utils/seo';
import { catalogCartPartToProduct, catalogPartCartKey, isCatalogCartPart } from './utils/catalogCart';
import {
  findProductBySlugOrId,
  generateUniqueProductSlug,
  getProductPath,
  getProductSlug,
} from './utils/slug';

const LEGACY_STORE_UI_ENABLED = false; // Keep historical commerce components and flows available for a future reactivation.
const REPAIR_SERVICE_CART_KEY = 'tapachula_repair_service_cart_v1';
const VALID_REPAIR_SERVICE_IDS: RepairServiceId[] = ['screen','backglass','battery','diagnosis'];

const STORAGE_KEYS = {
  products: 'applerepuesto_products_v3',
  cart: 'applerepuesto_cart_v3',
  orders: 'applerepuesto_orders_v3',
  user: 'applerepuesto_user_v3',
  config: 'applerepuesto_store_config_v1',
};

function loadStoredArray<T>(key: string, fallback: T[], allowEmpty = true): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    if (!allowEmpty && parsed.length === 0) return fallback;
    return parsed as T[];
  } catch {
    return fallback;
  }
}

function loadStoredObject<T extends object>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return { ...fallback, ...(parsed as Partial<T>) };
  } catch {
    return fallback;
  }
}

function parseLocation(
  products: Product[],
  orders: OrderRecord[]
): {
  route: AppRoute;
  productId: string;
  orderId: string;
  initialQuery: string;
} {
  const fallbackProductId = products[0]?.id ?? INITIAL_PRODUCTS[0].id;
  const fallbackOrderId = orders[0]?.id ?? '';
  const searchParams = new URLSearchParams(window.location.search);
  const initialQuery = searchParams.get('q') ?? '';

  // Support legacy hash URLs smoothly if bookmarked
  const rawHash = window.location.hash.replace(/^#\/?/, '');
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
  const segment = rawPath || rawHash;

  if (!segment || segment === 'catalogo') {
    return {
      route: 'repairs',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery,
    };
  }
  if (segment === 'reparaciones') {
    return {
      route: 'repairs',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (segment === 'pago-conekta' || segment.startsWith('pago-stp/') ||
      segment.startsWith('repuesto/') || segment.startsWith('producto/')) {
    return { route: 'repairs', productId: fallbackProductId, orderId: fallbackOrderId, initialQuery: '' };
  }
  if (segment === 'carrito') {
    return {
      route: 'cart',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (segment === 'envio') {
    return {
      route: 'checkout',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (segment === 'pago-conekta') {
    return {
      route: 'conekta-return',
      productId: fallbackProductId,
      orderId: searchParams.get('order') ?? '',
      initialQuery: '',
    };
  }
  if (segment === 'cuenta' || segment === 'admin') {
    return {
      route: 'account',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (segment.startsWith('repuesto/') || segment.startsWith('producto/')) {
    const rawSlug = decodeURIComponent(
      segment.startsWith('repuesto/')
        ? segment.slice('repuesto/'.length)
        : segment.slice('producto/'.length)
    );
    const matched = findProductBySlugOrId(products, rawSlug);
    return {
      route: matched ? 'detail' : 'catalog',
      productId: matched ? matched.id : fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (getLegalPageFromPath('/' + segment)) {
    return {
      route: 'legal',
      productId: fallbackProductId,
      orderId: fallbackOrderId,
      initialQuery: '',
    };
  }
  if (segment.startsWith('pago-stp/')) {
    const orderId = decodeURIComponent(segment.slice('pago-stp/'.length));
    const exists = orders.some((o) => o.id === orderId && o.stpDetails);
    return {
      route: exists ? 'stp-gateway' : 'account',
      productId: fallbackProductId,
      orderId: exists ? orderId : fallbackOrderId,
      initialQuery: '',
    };
  }
  return {
    route: 'repairs',
    productId: fallbackProductId,
    orderId: fallbackOrderId,
    initialQuery: '',
  };
}

function buildPath(
  route: AppRoute,
  products: Product[],
  productId?: string,
  orderId?: string
): string {
  switch (route) {
    case 'catalog':
      return '/';
    case 'repairs':
      return '/reparaciones';
    case 'detail': {
      const target = products.find((p) => p.id === productId);
      if (target) return getProductPath(target);
      return `/repuesto/${encodeURIComponent(productId ?? '')}`;
    }
    case 'cart':
      return '/carrito';
    case 'checkout':
      return '/envio';
    case 'stp-gateway':
      return `/pago-stp/${encodeURIComponent(orderId ?? '')}`;
    case 'conekta-return':
      return `/pago-conekta?order=${encodeURIComponent(orderId ?? '')}`;
    case 'account':
      return '/cuenta';
    case 'legal':
      return window.location.pathname;
  }
}

export default function App() {
  const [products, setProducts] = useState<Product[]>(() => {
    // Demo merchandise is never published or treated as inventory in production.
    if (import.meta.env.PROD) return [];
    const appleOnly = loadStoredArray(
      STORAGE_KEYS.products,
      INITIAL_PRODUCTS,
      false
    ).filter((product) => product.brand === 'Apple');
    const safeProducts = appleOnly.length > 0 ? appleOnly : INITIAL_PRODUCTS;
    return safeProducts.map((product) => ({
      ...product,
      brand: 'Apple' as const,
      slug: getProductSlug(product),
    }));
  });
  const [cart, setCart] = useState<CartItem[]>(() => {
    if (import.meta.env.PROD) return [];
    const initialProducts = loadStoredArray(
      STORAGE_KEYS.products,
      INITIAL_PRODUCTS,
      false
    );
    const storedCart = loadStoredArray(STORAGE_KEYS.cart, INITIAL_CART, true);
    return storedCart.filter((item) => {
      if (typeof item?.productId !== 'string' || typeof item?.quantity !== 'number' || item.quantity < 1) return false;
      if (isCatalogCartPart(item.catalogPart)) {
        return item.productId === catalogPartCartKey(item.catalogPart);
      }
      return initialProducts.some((product) => product.id === item.productId);
    });
  });
  // The new bag stores only selected repair-service identifiers, never personal data.
  const [repairServiceCart, setRepairServiceCart] = useState<RepairServiceId[]>(() => {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(REPAIR_SERVICE_CART_KEY) || '[]');
      return Array.isArray(parsed)
        ? [...new Set(parsed.filter((id): id is RepairServiceId =>
            typeof id === 'string' && VALID_REPAIR_SERVICE_IDS.includes(id as RepairServiceId)
          ))]
        : [];
    } catch {
      return [];
    }
  });
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    import.meta.env.PROD ? [] : loadStoredArray(STORAGE_KEYS.orders, INITIAL_ORDERS, true)
  );
  const [user, setUser] = useState<UserProfile>(() =>
    import.meta.env.PROD
      ? { initials: '', name: '', email: '', phone: '', address: '', city: '', postalCode: '' }
      : loadStoredObject(STORAGE_KEYS.user, INITIAL_USER)
  );
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(() => {
    const loaded = import.meta.env.PROD
      ? INITIAL_STORE_CONFIG
      : loadStoredObject(STORAGE_KEYS.config, INITIAL_STORE_CONFIG);
    return {
      ...INITIAL_STORE_CONFIG,
      ...loaded,
      sellerName: 'Tapachula Store',
      distanceTiers:
        Array.isArray(loaded.distanceTiers) && loaded.distanceTiers.length > 0
          ? loaded.distanceTiers
          : INITIAL_STORE_CONFIG.distanceTiers,
      storeOriginLatitude:
        typeof loaded.storeOriginLatitude === 'number' &&
        Number.isFinite(loaded.storeOriginLatitude)
          ? loaded.storeOriginLatitude
          : INITIAL_STORE_CONFIG.storeOriginLatitude,
      storeOriginLongitude:
        typeof loaded.storeOriginLongitude === 'number' &&
        Number.isFinite(loaded.storeOriginLongitude)
          ? loaded.storeOriginLongitude
          : INITIAL_STORE_CONFIG.storeOriginLongitude,
      storeOriginAddress:
        typeof loaded.storeOriginAddress === 'string' &&
        loaded.storeOriginAddress.trim()
          ? loaded.storeOriginAddress
          : INITIAL_STORE_CONFIG.storeOriginAddress,
      express24hFreeThresholdMxn:
        typeof loaded.express24hFreeThresholdMxn === 'number' &&
        loaded.express24hFreeThresholdMxn !== 2500
          ? loaded.express24hFreeThresholdMxn
          : 1000,
      defaultDiscountPercent:
        typeof loaded.defaultDiscountPercent === 'number' &&
        Number.isFinite(loaded.defaultDiscountPercent)
          ? loaded.defaultDiscountPercent
          : INITIAL_STORE_CONFIG.defaultDiscountPercent,
      repairPricesByCategory: {
        ...INITIAL_STORE_CONFIG.repairPricesByCategory,
        ...(loaded.repairPricesByCategory ?? {}),
      },
    };
  });
  const [deliveryMethod, setDeliveryMethod] =
    useState<ShippingDeliveryMethod>('express_24h');
  const [distanceKm, setDistanceKm] = useState<number>(3);
  // The opaque HttpOnly session cookie stays inaccessible to JavaScript.
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const authBootstrapAttempted = useRef(false);
  const isSignedIn = authSession !== null;

  const initialLocation = useMemo(
    () => parseLocation(products, orders),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [route, setRoute] = useState<AppRoute>(initialLocation.route);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialLocation.productId
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialLocation.orderId
  );
  const [recentProductIds, setRecentProductIds] = useState<string[]>(() =>
    initialLocation.route === 'detail' ? [initialLocation.productId] : []
  );
  const [searchTerm, setSearchTerm] = useState(initialLocation.initialQuery);
  const visitorIdRef = useRef<string>((() => {
    try {
      const existing = window.localStorage.getItem('tapachula_analytics_visitor_v1');
      if (existing && /^[a-zA-Z0-9_-]{10,80}$/.test(existing)) return existing;
      const created = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
      window.localStorage.setItem('tapachula_analytics_visitor_v1', created);
      return created;
    } catch {
      return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    }
  })());

  const trackAnalyticsEvent = useCallback((
    eventType: string,
    extra: Record<string, string | number | boolean> = {}
  ) => {
    if (typeof window === 'undefined' || (authSession && authSession.role !== 'customer')) return;
    const params = new URLSearchParams(window.location.search);
    let timezone = '';
    try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { timezone = ''; }
    const attributionKeys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','wbraid','gbraid','fbclid','ttclid'];
    const attribution: Record<string, string> = {};
    try {
      const stored = JSON.parse(window.localStorage.getItem('tapachula_analytics_attribution_v1') || '{}');
      if (stored && typeof stored === 'object') {
        for (const key of attributionKeys) {
          if (typeof stored[key] === 'string') attribution[key] = stored[key];
        }
      }
      for (const key of attributionKeys) {
        const value = params.get(key);
        if (value) attribution[key] = value.slice(0, 200);
      }
      window.localStorage.setItem('tapachula_analytics_attribution_v1', JSON.stringify(attribution));
    } catch { /* Analytics remains available without persistent attribution storage. */ }
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: visitorIdRef.current,
        eventType,
        path: window.location.pathname || '/',
        referrer: document.referrer || '',
        timezone,
        locale: navigator.language || '',
        ...attribution,
        ...extra,
      }),
    }).catch(() => undefined);
  }, [authSession?.role]);

  // First-party analytics: anonymous visits and funnel actions; no payment is inferred here.
  useEffect(() => {
    if (authSession && authSession.role !== 'customer') return;
    if (route === 'account' || route === 'stp-gateway') return;
    trackAnalyticsEvent('page_view');
    if (route === 'detail') trackAnalyticsEvent('product_view', { productId: selectedProductId });
  }, [route, selectedProductId, authSession?.role, trackAnalyticsEvent]);

  useEffect(() => {
    if (authSession && authSession.role !== 'customer') return;
    if (route === 'checkout' && cart.length > 0) trackAnalyticsEvent('begin_checkout');
  }, [route, cart.length, authSession?.role, trackAnalyticsEvent]);

  useEffect(() => {
    if (authSession && authSession.role !== 'customer') return;
    const handleContactClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const control = event.target.closest('a[href],button');
      if (!control) return;
      const href = control.getAttribute('href') || '';
      const label = (control.textContent || '').toLowerCase();
      if (label.includes('solicitar esta reparación')) trackAnalyticsEvent('repair_lead');
      if (/wa\.me|api\.whatsapp\.com/i.test(href)) {
        trackAnalyticsEvent('contact_whatsapp');
        if (window.location.pathname.includes('repar')) trackAnalyticsEvent('repair_lead');
      }
    };
    document.addEventListener('click', handleContactClick);
    return () => document.removeEventListener('click', handleContactClick);
  }, [authSession?.role, trackAnalyticsEvent]);

  // Upgrade legacy hash URLs or hidden /admin path to /cuenta & handle browser back/forward
  useEffect(() => {
    if (window.location.hash || window.location.pathname === '/admin') {
      const upgradedPath = buildPath(
        initialLocation.route,
        products,
        initialLocation.productId,
        initialLocation.orderId
      );
      window.history.replaceState(null, '', upgradedPath);
    }

    const onPopState = () => {
      const next = parseLocation(products, orders);
      setRoute(next.route);
      if (next.route === 'detail') {
        setSelectedProductId(next.productId);
      }
      if (next.route === 'stp-gateway' || next.route === 'conekta-return') {
        setSelectedOrderId(next.orderId);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products, orders, initialLocation]);

  // Rehydrate UI state from the server; JavaScript never reads the session cookie.
  useEffect(() => {
    if (route !== 'account' || authBootstrapAttempted.current) return;
    authBootstrapAttempted.current = true;
    let cancelled = false;
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.role && data?.email) {
          setAuthSession({
            email: data.email,
            name: data.name || data.email,
            role: data.role,
            permissions: Array.isArray(data.permissions) ? data.permissions : [],
          });
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [route]);

  // Public checkout configuration is read-only from Neon; never overwrite server
  // prices or inventory from localStorage or a demo catalogue.
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/storefront/config', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    }).then(async (response) => {
      if (!response.ok) return null;
      const data = await response.json();
      return data?.config && typeof data.config === 'object' ? data.config : null;
    }).then((config) => {
      if (!controller.signal.aborted && config) {
        setStoreConfig((current) => ({ ...current, ...config, sellerName: 'Tapachula Store' }));
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (import.meta.env.PROD) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.products,
        JSON.stringify(products)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [products]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REPAIR_SERVICE_CART_KEY, JSON.stringify(repairServiceCart));
    } catch {
      // Ignore storage quota errors.
    }
  }, [repairServiceCart]);

  useEffect(() => {
    if (import.meta.env.PROD) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    if (import.meta.env.PROD) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    } catch {
      // Ignore storage quota errors
    }
  }, [user]);

  useEffect(() => {
    if (import.meta.env.PROD) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.config,
        JSON.stringify(storeConfig)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [storeConfig]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: { productId?: string; orderId?: string }
    ) => {
      const targetProductId = options?.productId ?? selectedProductId;
      const targetOrderId = options?.orderId ?? selectedOrderId;

      if (options?.productId) {
        setSelectedProductId(options.productId);
      }
      if (options?.orderId) {
        setSelectedOrderId(options.orderId);
      }
      setRoute(nextRoute);
      const nextPath = buildPath(
        nextRoute,
        products,
        targetProductId,
        targetOrderId
      );
      if (window.location.pathname !== nextPath || window.location.hash) {
        window.history.pushState(null, '', nextPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [products, selectedProductId, selectedOrderId]
  );

  const handleSelectProduct = (productId: string) => {
    setRecentProductIds((prev) => [
      productId,
      ...prev.filter((id) => id !== productId),
    ].slice(0, 6));
    navigate('detail', { productId });
  };

  const handleAddRepairService = (serviceId: RepairServiceId) => {
    setRepairServiceCart(current => current.includes(serviceId) ? current : [...current,serviceId]);
    navigate('cart');
  };

  const handleRemoveRepairService = (serviceId: RepairServiceId) => {
    setRepairServiceCart(current => current.filter(id => id !== serviceId));
  };

  const handleRepairBookingCreated = () => {
    setRepairServiceCart([]);
    navigate('account');
  };

  const handleOpenStpGateway = (orderId: string) => {
    navigate('stp-gateway', { orderId });
  };

  const handleAddToCart = (
    productId: string,
    quantity = 1,
    withRepair = false,
    repairAssessment?: RepairAssessment,
    productOverride?: Product
  ): boolean => {
    const product = products.find((p) => p.id === productId) ??
      (productOverride?.id === productId ? productOverride : undefined);
    if (!product || !product.published || product.stock <= 0 || quantity <= 0) {
      return false;
    }

    if (!products.some((item) => item.id === productId)) {
      setProducts((previous) => previous.some((item) => item.id === productId)
        ? previous
        : [...previous, product]);
    }

    const existing = cart.find((item) => item.productId === productId);
    const currentQty = existing?.quantity ?? 0;
    const remaining = product.stock - currentQty;
    if (remaining <= 0) {
      return false;
    }

    const qtyToAdd = Math.min(remaining, quantity);
    trackAnalyticsEvent('add_to_cart', { productId: product.id, productName: product.name, quantity: qtyToAdd });
    setCart((prev) => {
      const itemExists = prev.find((item) => item.productId === productId);
      if (itemExists) {
        return prev.map((item) =>
          item.productId === productId
            ? {
                ...item,
                quantity: Math.min(product.stock, item.quantity + qtyToAdd),
                withRepair: Boolean(item.withRepair || withRepair),
                repairAssessment: repairAssessment ?? item.repairAssessment,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          productId,
          quantity: qtyToAdd,
          withRepair: Boolean(withRepair),
          repairAssessment,
        },
      ];
    });
    return true;
  };

  const handleAddCatalogPart = (part: CatalogCartPart): boolean => {
    if (!isCatalogCartPart(part)) return false;
    const productId = catalogPartCartKey(part);
    const partProduct = catalogCartPartToProduct(part, productId);
    trackAnalyticsEvent('add_to_cart', {
      productId: part.catalogProductId,
      productName: part.title,
      productType: part.kind,
      deviceModel: part.deviceModel,
      quantity: 1,
    });
    setCart((previous) => {
      if (previous.some((item) => item.productId === productId)) return previous;
      return [...previous, { productId, quantity: 1, catalogPart: part }];
    });
    return partProduct.published;
  };

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const clamped = Math.max(1, Math.min(product.stock, quantity));
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: clamped } : item
      )
    );
  };

  const handleToggleCartRepair = (productId: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? {
              ...item,
              withRepair: !item.withRepair,
              repairAssessment: item.withRepair ? undefined : item.repairAssessment,
            }
          : item
      )
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const restoreStockForOrder = useCallback((order: OrderRecord) => {
    if (!order.items || order.items.length === 0) return;
    setProducts((prev) =>
      prev.map((product) => {
        const line = order.items?.find((i) => i.productId === product.id);
        if (!line) return product;
        return {
          ...product,
          stock: product.stock + line.quantity,
        };
      })
    );
  }, []);

  const handleConfirmOrder = async (
    shipping: ShippingInfo
  ): Promise<{ order: OrderRecord | null; redirectUrl?: string; error?: string }> => {
    if (cart.length === 0) return { order: null, error: 'Tu carrito está vacío.' };
    // All first-release orders use manual bank transfer. Prices, stock and supplier
    // assignment for live catalogue parts are revalidated by the server against Neon.
    if (shipping.paymentMethod !== 'stp') {
      return { order: null, error: 'El método de pago seleccionado no está habilitado.' };
    }
    const items = cart.map(item => ({
      productId: item.productId,
      quantity: item.quantity,
      withRepair: Boolean(item.withRepair && storeConfig.repairServiceEnabled),
      ...(item.catalogPart ? {
        catalogPart: {
          catalogProductId: item.catalogPart.catalogProductId,
          kind: item.catalogPart.kind,
        },
      } : {}),
    }));
    const response = await fetch('/api/store/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items,
        paymentMethod: 'stp',
        customerName: shipping.fullName,
        customerPhone: shipping.phone,
        customerEmail: authSession?.email ?? '',
        shippingAddress: shipping.address,
        shippingCity: shipping.city,
        postalCode: shipping.postalCode,
        deliveryMethod: shipping.deliveryMethod,
        distanceKm: shipping.distanceKm,
        repairPickupReturnSelected: Boolean(shipping.repairPickupReturn),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.order) {
      return { order: null, error: payload.error || 'No se pudo guardar el pedido en el servidor. Intenta nuevamente.' };
    }
    const newOrder = payload.order as OrderRecord;
    setOrders(prev => [newOrder, ...prev.filter(order => order.id !== newOrder.id)]);
    setProducts(prev => prev.map(product => {
      const purchased = cart.find(item => item.productId === product.id);
      return purchased ? { ...product, stock: Math.max(0, product.stock - purchased.quantity) } : product;
    }));
    if (isSignedIn) {
      setUser(prev => ({
        ...prev, name: shipping.fullName, phone: shipping.phone, address: shipping.address,
        city: shipping.city, postalCode: shipping.postalCode,
      }));
    }
    setCart([]);
    return { order: newOrder, redirectUrl: typeof payload.redirectUrl === 'string' ? payload.redirectUrl : undefined };
  };

  const handleVerifyStpPayment = useCallback(
    (_orderId: string, _customTrackingKey?: string) => {
      // Customer-side transfer claims never accredit a payment.
      return;
    },
    []
  );

  const handlePayPendingOrderWithCard = useCallback(
    (_orderId: string, _cardDetails: CardPaymentDetails) => {
      // Card payments remain disabled until a real gateway webhook is configured.
      return;
    },
    []
  );

  const handleCancelStpOrder = useCallback(
    (orderId: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (
        !targetOrder ||
        targetOrder.status === 'Cancelado' ||
        targetOrder.stpDetails?.paymentStatus !== 'pending'
      ) {
        return;
      }

      restoreStockForOrder(targetOrder);
      setOrders((prev) =>
        prev.map((order) => {
          if (order.id !== orderId || !order.stpDetails) return order;
          return {
            ...order,
            status: 'Cancelado',
            dateLabel: 'Orden cancelada',
            stpDetails: {
              ...order.stpDetails,
              paymentStatus: 'cancelled',
            },
          };
        })
      );
    },
    [orders, restoreStockForOrder]
  );

  const handleExpireStpOrder = useCallback(
    (orderId: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (
        !targetOrder ||
        targetOrder.status === 'Cancelado' ||
        targetOrder.stpDetails?.paymentStatus !== 'pending'
      ) {
        return;
      }

      restoreStockForOrder(targetOrder);
      setOrders((prev) =>
        prev.map((order) => {
          if (order.id !== orderId || !order.stpDetails) return order;
          return {
            ...order,
            status: 'Cancelado',
            dateLabel: 'Referencia SPEI expirada',
            stpDetails: {
              ...order.stpDetails,
              paymentStatus: 'expired',
            },
          };
        })
      );
    },
    [orders, restoreStockForOrder]
  );

  const handlePublishProduct = (newProduct: Product) => {
    setProducts((prev) => {
      const slug = generateUniqueProductSlug(
        newProduct.slug || newProduct.name,
        prev,
        newProduct.id
      );
      return [{ ...newProduct, slug }, ...prev];
    });
  };

  const handleTogglePublish = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, published: !p.published } : p
      )
    );
  };

  const handleUpdateProduct = (
    productId: string,
    updates: { stock?: number; price?: number }
  ) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, ...updates } : p))
    );
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== productId);
      if (selectedProductId === productId && next[0]) {
        setSelectedProductId(next[0].id);
      }
      return next;
    });
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    if (status === 'Cancelado' && targetOrder.status !== 'Cancelado') {
      restoreStockForOrder(targetOrder);
    }

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const dateLabel =
          status === 'Entregado'
            ? 'Entregado'
            : status === 'En camino'
              ? o.deliveryLabel
                ? `En tránsito · ${o.deliveryLabel}`
                : 'En tránsito · Envío en 24 horas'
              : status === 'Cancelado'
                ? 'Cancelado'
                : status === 'Pendiente de pago'
                  ? 'Pendiente de transferencia SPEI'
                  : o.deliveryLabel
                    ? `Preparando · ${o.deliveryLabel}`
                    : 'Entrega estimada: 24 horas';

        const updatedStp =
          o.stpDetails && status !== 'Pendiente de pago'
            ? {
                ...o.stpDetails,
                paymentStatus:
                  status === 'Cancelado'
                    ? ('cancelled' as const)
                    : ('accredited' as const),
                trackingKey:
                  status === 'Cancelado'
                    ? o.stpDetails.trackingKey
                    : o.stpDetails.trackingKey || generateStpTrackingKey(o.id),
                accreditedAt:
                  status === 'Cancelado'
                    ? o.stpDetails.accreditedAt
                    : o.stpDetails.accreditedAt ?? Date.now(),
              }
            : o.stpDetails;

        return { ...o, status, dateLabel, stpDetails: updatedStp };
      })
    );
  };

  const handleUpdateRepairPickupStatus = (
    orderId: string,
    status: RepairPickupReturnStatus
  ) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId && order.repairPickupReturn
          ? {
              ...order,
              repairPickupReturn: {
                ...order.repairPickupReturn,
                status,
              },
            }
          : order
      )
    );
  };

  const handleResetDemoData = () => {
    setProducts(INITIAL_PRODUCTS);
    setCart(INITIAL_CART);
    setRepairServiceCart([]);
    setOrders(INITIAL_ORDERS);
    setUser(INITIAL_USER);
    setStoreConfig(INITIAL_STORE_CONFIG);
    setDeliveryMethod('express_24h');
    setDistanceKm(3);
    setSelectedProductId(INITIAL_PRODUCTS[0].id);
    setSearchTerm('');
  };

  const handleSignOut = () => {
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => undefined).finally(() => setAuthSession(null));
  };

  const handleAuthenticated = (nextSession: AuthSession) => {
    setAuthSession(nextSession);
    if (nextSession.role === 'customer') {
      if (route === 'account' && repairServiceCart.length > 0) {
        navigate('checkout');
      }
      const initials =
        nextSession.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? '')
          .join('') || 'CL';
      setUser((prev) => ({
        ...prev,
        name: nextSession.name,
        email: nextSession.email,
        initials,
      }));
    }
  };

  const handleUpdateAddress = (
    address: string,
    city: string,
    postalCode: string
  ) => {
    setUser((prev) => ({ ...prev, address, city, postalCode }));
  };

  const handleQuickSearchFromAccount = (term: string) => {
    if (term.trim()) trackAnalyticsEvent('search');
    setSearchTerm(term);
    navigate('catalog');
  };

  const cartSummary = useMemo(() => {
    return cart.reduce(
      (acc, item) => {
        if (isCatalogCartPart(item.catalogPart)) {
          const part = item.catalogPart;
          const product = catalogCartPartToProduct(part, item.productId);
          const repairUnitPrice =
            storeConfig.repairServiceEnabled && item.withRepair
              ? storeConfig.repairPricesByCategory[product.category] ?? 0
              : 0;
          return {
            count: acc.count + item.quantity,
            total: acc.total + (part.unitPrice + repairUnitPrice) * item.quantity,
          };
        }
        const product = products.find((p) => p.id === item.productId);
        if (!product || !product.published || product.stock <= 0) return acc;
        const effectiveQty = Math.min(item.quantity, product.stock);
        const repairUnitPrice =
          storeConfig.repairServiceEnabled && item.withRepair
            ? storeConfig.repairPricesByCategory[product.category] ?? 0
            : 0;
        return {
          count: acc.count + effectiveQty,
          total: acc.total + (product.price + repairUnitPrice) * effectiveQty,
        };
      },
      { count: 0, total: 0 }
    );
  }, [cart, products, storeConfig]);

  const activeProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0];

  const publishedProducts = useMemo(
    () => products.filter((p) => p.published),
    [products]
  );

  // Sync dynamic page title, meta description, canonical URL, OpenGraph & Schema.org JSON-LD
  useEffect(() => {
    applyRouteSeo({
      route,
      activeProduct: route === 'detail' ? activeProduct : undefined,
      publishedProducts,
      searchTerm,
    });
  }, [route, activeProduct, publishedProducts, searchTerm]);

  const activeProductCartQty = activeProduct
    ? (cart.find((item) => item.productId === activeProduct.id)?.quantity ?? 0)
    : 0;

  const activeStpOrder = orders.find((o) => o.id === selectedOrderId);

  const headerTitle =
    route === 'cart'
      ? 'Tu bolsa'
      : route === 'checkout'
        ? 'Envío y pago'
        : route === 'stp-gateway'
          ? 'Pago SPEI (STP)'
          : route === 'conekta-return'
            ? 'Estado del pago'
            : undefined;

  const headerSubtitle =
    route === 'cart'
      ? repairServiceCart.length === 1
        ? '1 servicio seleccionado'
        : `${repairServiceCart.length} servicios seleccionados`
      : route === 'checkout'
        ? 'Fecha, anticipo y confirmación de visita'
        : route === 'stp-gateway'
          ? activeStpOrder
            ? `Orden #${activeStpOrder.id} · Transferencia SPEI`
            : 'Transferencia SPEI'
          : route === 'conekta-return'
            ? selectedOrderId ? `Orden #${selectedOrderId}` : 'Confirmación de financiamiento'
            : undefined;

  const routeKey =
    route === 'detail'
      ? `detail-${selectedProductId}`
      : route === 'stp-gateway'
        ? `stp-${selectedOrderId}`
        : route;

  return (
    <MotionConfig reducedMotion="user">
      <AppShell
        route={route}
        onNavigate={(r) => navigate(r)}
        cartCount={repairServiceCart.length + (LEGACY_STORE_UI_ENABLED ? cartSummary.count : 0)}
        storePhone={storeConfig.sellerPhone}
        headerTitle={headerTitle}
        headerSubtitle={headerSubtitle}
        backRoute={
          route === 'checkout'
            ? 'cart'
            : route === 'cart'
              ? 'repairs'
              : route === 'stp-gateway' || route === 'conekta-return'
                ? 'account'
                : 'repairs'
        }
        backLabel={
          route === 'checkout'
            ? 'Volver a tu bolsa'
            : route === 'cart'
              ? 'Volver a servicios'
              : route === 'stp-gateway' || route === 'conekta-return'
                ? 'Ver mis pedidos'
                : 'Volver a servicios'
        }
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={routeKey}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
          >
            {route === 'legal' && <LegalPageView storeConfig={storeConfig} />}

            {route === 'repairs' && <MvpLandingView
              onOpenAccount={() => navigate('account')}
              serviceCartCount={repairServiceCart.length}
              onAddService={handleAddRepairService}
              onOpenCart={() => navigate('cart')}
            />}

            {LEGACY_STORE_UI_ENABLED && route === 'catalog' && (
              <StorefrontView
                products={products}
                cartItems={cart}
                orders={orders}
                recentProductIds={recentProductIds}
                storeConfig={storeConfig}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                onSelectProduct={handleSelectProduct}
                onAddToCart={handleAddToCart}
                onAddCatalogPart={handleAddCatalogPart}
                onGoToCart={() => navigate('cart')}
              />
            )}

            {LEGACY_STORE_UI_ENABLED && route === 'detail' && activeProduct && (
              <ProductDetailView
                product={activeProduct}
                products={products}
                cartItems={cart}
                orders={orders}
                recentProductIds={recentProductIds}
                cartQuantity={activeProductCartQty}
                storeConfig={storeConfig}
                onBack={() => navigate('catalog')}
                onSelectProduct={handleSelectProduct}
                onAddToCart={handleAddToCart}
                onGoToCart={() => navigate('cart')}
              />
            )}

            {LEGACY_STORE_UI_ENABLED && route === 'cart' && (
              <CartView
                items={cart}
                products={products}
                orders={orders}
                recentProductIds={recentProductIds}
                storeConfig={storeConfig}
                deliveryMethod={deliveryMethod}
                distanceKm={distanceKm}
                onChangeDeliveryMethod={setDeliveryMethod}
                onChangeDistanceKm={setDistanceKm}
                onUpdateQty={handleUpdateCartQty}
                onToggleRepair={handleToggleCartRepair}
                onRemoveItem={handleRemoveCartItem}
                onAddToCart={handleAddToCart}
                onSelectProduct={handleSelectProduct}
                onProceedToCheckout={() => navigate('checkout')}
                onGoToCatalog={() => navigate('catalog')}
              />
            )}

            {LEGACY_STORE_UI_ENABLED && route === 'checkout' && (
              <CheckoutView
                user={user}
                isSignedIn={authSession?.role === 'customer'}
                items={cart}
                products={products}
                orders={orders}
                recentProductIds={recentProductIds}
                storeConfig={storeConfig}
                deliveryMethod={deliveryMethod}
                distanceKm={distanceKm}
                onChangeDeliveryMethod={setDeliveryMethod}
                onChangeDistanceKm={setDistanceKm}
                onBackToCart={() => navigate('cart')}
                onAddToCart={handleAddToCart}
                onSelectProduct={handleSelectProduct}
                onConfirmOrder={handleConfirmOrder}
                onOpenStpGateway={handleOpenStpGateway}
                onGoToCatalog={() => navigate('catalog')}
                onGoToAccount={() => navigate('account')}
              />
            )}

            {route === 'cart' && <MvpRepairBookingView
              mode="cart"
              services={repairServiceCart}
              isSignedIn={authSession?.role === 'customer'}
              onRemove={handleRemoveRepairService}
              onAddMore={() => navigate('repairs')}
              onOpenAccount={() => navigate('account')}
              onCreated={handleRepairBookingCreated}
              onGoToCheckout={() => navigate('checkout')}
              onBackToCart={() => navigate('cart')}
            />}

            {route === 'checkout' && <MvpRepairBookingView
              mode="checkout"
              services={repairServiceCart}
              isSignedIn={authSession?.role === 'customer'}
              onRemove={handleRemoveRepairService}
              onAddMore={() => navigate('repairs')}
              onOpenAccount={() => navigate('account')}
              onCreated={handleRepairBookingCreated}
              onGoToCheckout={() => navigate('checkout')}
              onBackToCart={() => navigate('cart')}
            />}

            {route === 'conekta-return' && (
              <ConektaPaymentReturnView
                orderNumber={selectedOrderId}
                onGoToAccount={() => navigate('account')}
                onGoToCatalog={() => navigate('catalog')}
              />
            )}

            {route === 'stp-gateway' && activeStpOrder && (
              <StpGatewayView
                order={activeStpOrder}
                defaultHolderName={isSignedIn ? user.name : undefined}
                onVerifyStpPayment={handleVerifyStpPayment}
                onPayWithCard={handlePayPendingOrderWithCard}
                onCancelStpOrder={handleCancelStpOrder}
                onExpireStpOrder={handleExpireStpOrder}
                onGoToAccount={() => navigate('account')}
                onGoToCatalog={() => navigate('catalog')}
              />
            )}

            {route === 'stp-gateway' && !activeStpOrder && (
              <AccountView
                session={authSession}
                user={user}
                orders={orders}
                storeConfig={storeConfig}
                onAuthenticated={handleAuthenticated}
                onSignOut={handleSignOut}
                onUpdateAddress={handleUpdateAddress}
                onQuickSearch={handleQuickSearchFromAccount}
                onOpenStpGateway={handleOpenStpGateway}
                onOpenRepairs={() => navigate('repairs')}
              />
            )}

            {route === 'account' && authSession?.role === 'admin' && (
              <MvpOperationsPortalView session={authSession} onSignOut={handleSignOut} />
            )}

            {route === 'account' && authSession?.role === 'technician' && (
              <MvpOperationsPortalView session={authSession} onSignOut={handleSignOut} />
            )}

            {route === 'account' && (authSession?.role === 'customer' || !authSession) && (
              <AccountView
                session={authSession}
                user={user}
                orders={orders}
                storeConfig={storeConfig}
                onAuthenticated={handleAuthenticated}
                onSignOut={handleSignOut}
                onUpdateAddress={handleUpdateAddress}
                onQuickSearch={handleQuickSearchFromAccount}
                onOpenStpGateway={handleOpenStpGateway}
                onOpenRepairs={() => navigate('repairs')}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </AppShell>
    </MotionConfig>
  );
}
