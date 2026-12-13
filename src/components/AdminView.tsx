import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Eye,
  Globe,
  Landmark,
  Loader2,
  LogOut,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  PlusSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { IMAGE_URLS, INITIAL_STORE_CONFIG } from '../data/initialStore';
import {
  AppleSeries,
  AuthSession,
  CartItem,
  Category,
  DistanceShippingTier,
  OrderRecord,
  OrderStatus,
  Product,
  RepairPickupReturnStatus,
  SiteAnalyticsSnapshot,
  StoreConfig,
  SCREEN_TECHNOLOGY_LABELS,
} from '../types';
import { formatMxn } from '../utils/currency';
import { buildSitemapXml } from '../utils/seo';
import {
  getCurrentUserCoordinates,
} from '../utils/shipping';
import { generateUniqueProductSlug, getProductSlug } from '../utils/slug';
import { ProductImage } from './ProductImage';
import { StoreOrderReviewPanel } from './StoreOrderReviewPanel';

interface AdminViewProps {
  session: AuthSession;
  products: Product[];
  orders: OrderRecord[];
  cartItems: CartItem[];
  storeConfig: StoreConfig;
  onUpdateStoreConfig: (nextConfig: StoreConfig) => void;
  onPublishProduct: (product: Product) => void;
  onTogglePublish: (productId: string) => void;
  onUpdateProduct: (
    productId: string,
    updates: { stock?: number; price?: number }
  ) => void;
  onDeleteProduct: (productId: string) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onUpdateRepairPickupStatus: (orderId: string, status: RepairPickupReturnStatus) => void;
  onVerifyStpPayment: (orderId: string) => void;
  onViewProduct: (productId: string) => void;
  onResetDemoData: () => void;
  onSignOut: () => void;
}

const SHORT_MONTHS_ES = [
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

const SPANISH_MONTH_INDEX: Record<string, number> = {
  ene: 0,
  feb: 1,
  mar: 2,
  abr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  ago: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dic: 11,
};

function resolveOrderTimestamp(order: OrderRecord): number {
  if (typeof order.createdAt === 'number' && Number.isFinite(order.createdAt)) {
    return order.createdAt;
  }
  if (order.cardDetails?.paidAt) return order.cardDetails.paidAt;
  if (order.stpDetails?.accreditedAt) return order.stpDetails.accreditedAt;

  const match = /(\d{1,2})\s+([a-záéíóú]{3})\s+(\d{4})/i.exec(
    order.dateLabel
  );
  if (match) {
    const day = Number(match[1]);
    const monthIdx = SPANISH_MONTH_INDEX[match[2].toLowerCase()];
    const year = Number(match[3]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      return Date.UTC(year, monthIdx, day, 12, 0, 0);
    }
  }
  return Date.now();
}

function getMonthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [year, monthStr] = monthKey.split('-');
  const idx = Number(monthStr) - 1;
  return `${SHORT_MONTHS_ES[idx] ?? monthStr} ${year}`;
}

function getWeekBucket(ts: number): {
  weekKey: string;
  label: string;
  startTs: number;
} {
  const date = new Date(ts);
  const utcDate = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = utcDate.getUTCDay() || 7;
  const monday = new Date(utcDate);
  monday.setUTCDate(utcDate.getUTCDate() - dayNum + 1);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );

  const startDay = monday.getUTCDate();
  const endDay = sunday.getUTCDate();
  const startMonth = SHORT_MONTHS_ES[monday.getUTCMonth()].toLowerCase();
  const endMonth = SHORT_MONTHS_ES[sunday.getUTCMonth()].toLowerCase();
  const rangeLabel =
    monday.getUTCMonth() === sunday.getUTCMonth()
      ? `${startDay}–${endDay} ${endMonth} ${sunday.getUTCFullYear()}`
      : `${startDay} ${startMonth}–${endDay} ${endMonth} ${sunday.getUTCFullYear()}`;

  return {
    weekKey: `${isoYear}-W${String(weekNo).padStart(2, '0')}`,
    label: `Sem ${weekNo} · ${rangeLabel}`,
    startTs: monday.getTime(),
  };
}

function getOrderUnits(order: OrderRecord): number {
  if (order.items && order.items.length > 0) {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }
  return 1;
}

export function AdminView({
  session,
  products,
  orders,
  cartItems,
  storeConfig,
  onUpdateStoreConfig,
  onPublishProduct,
  onTogglePublish,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onUpdateRepairPickupStatus,
  onVerifyStpPayment,
  onViewProduct,
  onResetDemoData,
  onSignOut,
}: AdminViewProps) {
  const [adminTab, setAdminTab] = useState<'metrics' | 'catalog' | 'orders' | 'config'>('metrics');
  const [historyPeriod, setHistoryPeriod] = useState<'weekly' | 'monthly' | 'ledger'>('weekly');
  const [analytics, setAnalytics] = useState<SiteAnalyticsSnapshot | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [series, setSeries] = useState<AppleSeries>('iPhone 15');
  const [category, setCategory] = useState<Category>('Pantalla OLED');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [formError, setFormError] = useState<string | null>(null);
  const [showPublishFeedback, setShowPublishFeedback] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedSitemap, setCopiedSitemap] = useState(false);

  const [configDraft, setConfigDraft] = useState<StoreConfig>(storeConfig);
  const [configFeedback, setConfigFeedback] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [isDetectingStoreOrigin, setIsDetectingStoreOrigin] = useState(false);
  const [storeOriginFeedback, setStoreOriginFeedback] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const sitemapTimerRef = useRef<number | null>(null);
  const configTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setConfigDraft(storeConfig);
  }, [storeConfig]);

  const handleDetectStoreOrigin = async () => {
    setIsDetectingStoreOrigin(true);
    setStoreOriginFeedback(null);
    try {
      const coords = await getCurrentUserCoordinates();
      setConfigDraft((prev) => ({
        ...prev,
        storeOriginLatitude: Number(coords.latitude.toFixed(6)),
        storeOriginLongitude: Number(coords.longitude.toFixed(6)),
      }));
      setStoreOriginFeedback(
        `Coordenadas capturadas con éxito: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`
      );
    } catch (err) {
      setStoreOriginFeedback(
        err instanceof Error
          ? err.message
          : 'No se pudo obtener la ubicación GPS del dispositivo.'
      );
    } finally {
      setIsDetectingStoreOrigin(false);
    }
  };

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const response = await fetch('/api/admin/analytics', {
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          data?.error || 'No se pudieron cargar las métricas del sitio.'
        );
      }
      const snapshot = (await response.json()) as SiteAnalyticsSnapshot;
      setAnalytics(snapshot);
    } catch (err) {
      setAnalyticsError(
        err instanceof Error
          ? err.message
          : 'Error al consultar métricas de visitas.'
      );
    } finally {
      setAnalyticsLoading(false);
    }
  }, [session.token]);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (sitemapTimerRef.current !== null) {
        window.clearTimeout(sitemapTimerRef.current);
      }
      if (configTimerRef.current !== null) {
        window.clearTimeout(configTimerRef.current);
      }
    };
  }, []);

  const activeProductsCount = products.filter((p) => p.published).length;
  const totalStockUnits = products.reduce((sum, p) => sum + p.stock, 0);

  const metricsSummary = useMemo(() => {
    const accreditedOrders = orders.filter(
      (o) => o.status !== 'Cancelado' && o.status !== 'Pendiente de pago'
    );
    const pendingStpOrders = orders.filter(
      (o) => o.status === 'Pendiente de pago'
    );
    const cancelledOrders = orders.filter((o) => o.status === 'Cancelado');

    const accreditedRevenue = accreditedOrders.reduce(
      (sum, o) => sum + o.total,
      0
    );
    const pendingRevenue = pendingStpOrders.reduce(
      (sum, o) => sum + o.total,
      0
    );
    const avgTicket =
      accreditedOrders.length > 0
        ? accreditedRevenue / accreditedOrders.length
        : 0;

    let stpRevenue = 0;
    let stpCount = 0;
    let cardRevenue = 0;
    let cardCount = 0;
    let otherRevenue = 0;
    let otherCount = 0;

    const citySalesMap = new Map<
      string,
      { city: string; ordersCount: number; revenue: number }
    >();

    for (const order of accreditedOrders) {
      if (order.paymentMethod === 'stp') {
        stpRevenue += order.total;
        stpCount += 1;
      } else if (order.paymentMethod === 'card') {
        cardRevenue += order.total;
        cardCount += 1;
      } else {
        otherRevenue += order.total;
        otherCount += 1;
      }

      const cleanCity = order.shippingCity.trim() || 'No especificada';
      const current = citySalesMap.get(cleanCity);
      if (current) {
        current.ordersCount += 1;
        current.revenue += order.total;
      } else {
        citySalesMap.set(cleanCity, {
          city: cleanCity,
          ordersCount: 1,
          revenue: order.total,
        });
      }
    }

    const salesByCity = Array.from(citySalesMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    );

    const activeCartLines = cartItems
      .map((item) => {
        const product = products.find(
          (p) => p.id === item.productId && p.published && p.stock > 0
        );
        if (!product) return null;
        const safeQty = Math.min(item.quantity, product.stock);
        if (safeQty <= 0) return null;
        const repairUnitPrice =
          storeConfig.repairServiceEnabled && item.withRepair
            ? storeConfig.repairPricesByCategory[product.category] ?? 0
            : 0;
        return {
          productId: product.id,
          name: product.name,
          quantity: safeQty,
          unitPrice: product.price,
          withRepair: repairUnitPrice > 0,
          repairUnitPrice,
          subtotal: safeQty * (product.price + repairUnitPrice),
        };
      })
      .filter((line): line is NonNullable<typeof line> => line !== null);

    const activeCartValue = activeCartLines.reduce(
      (sum, line) => sum + line.subtotal,
      0
    );
    const activeCartUnits = activeCartLines.reduce(
      (sum, line) => sum + line.quantity,
      0
    );

    return {
      accreditedOrders,
      pendingStpOrders,
      cancelledOrders,
      accreditedRevenue,
      pendingRevenue,
      avgTicket,
      paymentChannels: [
        {
          id: 'stp',
          label: 'Transferencia SPEI (STP)',
          ordersCount: stpCount,
          revenue: stpRevenue,
        },
        {
          id: 'card',
          label: 'Tarjeta en línea',
          ordersCount: cardCount,
          revenue: cardRevenue,
        },
        {
          id: 'cash',
          label: 'Otros / Contra entrega',
          ordersCount: otherCount,
          revenue: otherRevenue,
        },
      ],
      salesByCity,
      activeCartLines,
      activeCartValue,
      activeCartUnits,
    };
  }, [orders, cartItems, products, storeConfig]);

  const historicalSummary = useMemo(() => {
    const nowTs = Date.now();
    const currentWeek = getWeekBucket(nowTs);
    const currentMonthKey = getMonthKey(nowTs);

    const weeklyMap = new Map<
      string,
      {
        weekKey: string;
        label: string;
        startTs: number;
        accreditedCount: number;
        pendingCount: number;
        cancelledCount: number;
        unitsSold: number;
        revenue: number;
        stpCount: number;
        cardCount: number;
        otherCount: number;
      }
    >();

    weeklyMap.set(currentWeek.weekKey, {
      weekKey: currentWeek.weekKey,
      label: currentWeek.label,
      startTs: currentWeek.startTs,
      accreditedCount: 0,
      pendingCount: 0,
      cancelledCount: 0,
      unitsSold: 0,
      revenue: 0,
      stpCount: 0,
      cardCount: 0,
      otherCount: 0,
    });

    const monthlyMap = new Map<
      string,
      {
        monthKey: string;
        label: string;
        registeredUsers: number;
        uniqueVisitors: number;
        totalUsers: number;
        accreditedCount: number;
        pendingCount: number;
        cancelledCount: number;
        unitsSold: number;
        revenue: number;
      }
    >();

    const ensureMonthBucket = (monthKey: string) => {
      let existing = monthlyMap.get(monthKey);
      if (!existing) {
        existing = {
          monthKey,
          label: formatMonthLabel(monthKey),
          registeredUsers: 0,
          uniqueVisitors: 0,
          totalUsers: 0,
          accreditedCount: 0,
          pendingCount: 0,
          cancelledCount: 0,
          unitsSold: 0,
          revenue: 0,
        };
        monthlyMap.set(monthKey, existing);
      }
      return existing;
    };

    ensureMonthBucket(currentMonthKey);

    if (analytics?.monthlyUsers) {
      for (const entry of analytics.monthlyUsers) {
        const bucket = ensureMonthBucket(entry.monthKey);
        bucket.registeredUsers = entry.registeredUsers;
        bucket.uniqueVisitors = entry.uniqueVisitors;
        bucket.totalUsers = entry.totalUsers;
      }
    }

    const chronologicalOrders = orders
      .map((order) => {
        const ts = resolveOrderTimestamp(order);
        const week = getWeekBucket(ts);
        const monthKey = getMonthKey(ts);
        const units = getOrderUnits(order);
        const isPending = order.status === 'Pendiente de pago';
        const isCancelled = order.status === 'Cancelado';
        const isAccredited = !isPending && !isCancelled;

        let weekBucket = weeklyMap.get(week.weekKey);
        if (!weekBucket) {
          weekBucket = {
            weekKey: week.weekKey,
            label: week.label,
            startTs: week.startTs,
            accreditedCount: 0,
            pendingCount: 0,
            cancelledCount: 0,
            unitsSold: 0,
            revenue: 0,
            stpCount: 0,
            cardCount: 0,
            otherCount: 0,
          };
          weeklyMap.set(week.weekKey, weekBucket);
        }

        const monthBucket = ensureMonthBucket(monthKey);

        if (isAccredited) {
          weekBucket.accreditedCount += 1;
          weekBucket.unitsSold += units;
          weekBucket.revenue += order.total;
          if (order.paymentMethod === 'stp') weekBucket.stpCount += 1;
          else if (order.paymentMethod === 'card') weekBucket.cardCount += 1;
          else weekBucket.otherCount += 1;

          monthBucket.accreditedCount += 1;
          monthBucket.unitsSold += units;
          monthBucket.revenue += order.total;
        } else if (isPending) {
          weekBucket.pendingCount += 1;
          monthBucket.pendingCount += 1;
        } else {
          weekBucket.cancelledCount += 1;
          monthBucket.cancelledCount += 1;
        }

        const formattedDate = new Date(ts).toLocaleDateString('es-MX', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });

        return {
          order,
          ts,
          formattedDate,
          weekLabel: week.label,
          monthLabel: formatMonthLabel(monthKey),
          units,
          isAccredited,
        };
      })
      .sort((a, b) => b.ts - a.ts);

    const weeklyHistory = Array.from(weeklyMap.values())
      .sort((a, b) => b.startTs - a.startTs)
      .map((w) => ({
        ...w,
        avgTicket: w.accreditedCount > 0 ? w.revenue / w.accreditedCount : 0,
      }));

    const monthlyHistory = Array.from(monthlyMap.values())
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map((m) => ({
        ...m,
        avgTicket: m.accreditedCount > 0 ? m.revenue / m.accreditedCount : 0,
      }));

    const maxWeeklyRevenue = Math.max(
      1,
      ...weeklyHistory.map((w) => w.revenue)
    );
    const maxMonthlyRevenue = Math.max(
      1,
      ...monthlyHistory.map((m) => m.revenue)
    );
    const maxMonthlyUsers = Math.max(
      1,
      ...monthlyHistory.map((m) => m.totalUsers)
    );

    const totalHistoricalUnits = chronologicalOrders
      .filter((entry) => entry.isAccredited)
      .reduce((sum, entry) => sum + entry.units, 0);

    return {
      weeklyHistory,
      monthlyHistory,
      chronologicalOrders,
      maxWeeklyRevenue,
      maxMonthlyRevenue,
      maxMonthlyUsers,
      totalHistoricalUnits,
    };
  }, [orders, analytics]);

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const parsedPrice = parseFloat(price);
    const parsedStock = parseInt(stock, 10);

    if (!trimmedName) {
      setFormError('Ingresa el nombre del repuesto.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 1) {
      setFormError('El precio debe ser de al menos $1.00.');
      return;
    }
    if (Number.isNaN(parsedStock) || parsedStock < 1) {
      setFormError('El stock inicial debe ser al menos 1 unidad.');
      return;
    }

    let imageSrc = IMAGE_URLS.iphoneNotchOled;
    if (category === 'Tapa trasera') {
      imageSrc = IMAGE_URLS.backCoverIphone14;
    } else if (category === 'Batería') {
      imageSrc = IMAGE_URLS.iphoneBattery;
    } else if (category === 'Flex de carga') {
      imageSrc = IMAGE_URLS.iphoneChargingFlex;
    } else if (series === 'iPhone 15') {
      imageSrc = IMAGE_URLS.iphoneProOled;
    }

    const seoSlug = generateUniqueProductSlug(trimmedName, products);

    const newProduct: Product = {
      id: `prod-${Date.now()}`,
      slug: seoSlug,
      name: trimmedName,
      brand: 'Apple',
      series,
      category,
      price: Number(parsedPrice.toFixed(2)),
      stock: parsedStock,
      published: true,
      shortNote:
        category === 'Tapa trasera'
          ? 'Cristal trasero MagSafe con adhesivo'
          : category === 'Batería'
            ? 'Cero ciclos con tiras adhesivas'
            : category === 'Flex de carga'
              ? 'Módulo OEM con sellado de puerto'
              : 'Kit con sello perimetral incluido',
      gallery: [
        {
          src: imageSrc,
          alt: `${trimmedName} (Vista principal)`,
        },
        {
          src: IMAGE_URLS.iphoneBattery,
          alt: `${trimmedName} (Vista de componentes)`,
        },
        {
          src: IMAGE_URLS.iphoneChargingFlex,
          alt: `${trimmedName} (Kit e instalación)`,
        },
      ],
      specs: [
        {
          label: 'Compatibilidad',
          value: `Apple ${series} — ${trimmedName}.`,
        },
        {
          label: 'Calidad',
          value: `Repuesto Apple ${category} verificado en laboratorio técnico.`,
        },
        {
          label: 'Incluye sellado',
          value: 'Sí, adhesivo de montaje incluido.',
        },
      ],
      installationTip:
        'Desconecta la batería antes del montaje y verifica imagen, carga y tacto antes de sellar el equipo.',
    };

    onPublishProduct(newProduct);
    setName('');
    setPrice('');
    setStock('10');
    setShowPublishFeedback(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setShowPublishFeedback(false);
    }, 3000);
  };

  const startEditing = (product: Product) => {
    setEditingId(product.id);
    setEditPrice(product.price.toFixed(2));
    setEditStock(String(product.stock));
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    const parsedPrice = parseFloat(editPrice);
    const parsedStock = parseInt(editStock, 10);
    if (Number.isNaN(parsedPrice) || parsedPrice < 1) return;
    if (Number.isNaN(parsedStock) || parsedStock < 0) return;

    onUpdateProduct(productId, {
      price: Number(parsedPrice.toFixed(2)),
      stock: parsedStock,
    });
    setEditingId(null);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigError(null);
    setConfigFeedback(null);

    if (!configDraft.express24hEnabled && !configDraft.tapachula1hEnabled) {
      setConfigError('Debes mantener al menos un método de entrega activo.');
      return;
    }

    if (
      !Number.isFinite(configDraft.express24hPriceMxn) ||
      configDraft.express24hPriceMxn < 0
    ) {
      setConfigError('El costo del envío en 24 horas debe ser mayor o igual a $0 MXN.');
      return;
    }

    if (
      !Number.isFinite(configDraft.tapachulaMaxAutoKm) ||
      configDraft.tapachulaMaxAutoKm <= 0
    ) {
      setConfigError('El límite máximo de kilómetros en Tapachula debe ser mayor a 0 km.');
      return;
    }

    if (configDraft.distanceTiers.length === 0) {
      setConfigError('Agrega al menos un rango de distancia para Tapachula.');
      return;
    }

    for (const tier of configDraft.distanceTiers) {
      if (!tier.label.trim()) {
        setConfigError('Cada rango de distancia debe tener una etiqueta descriptiva.');
        return;
      }
      if (!Number.isFinite(tier.maxKm) || tier.maxKm <= 0) {
        setConfigError(`El límite en km de "${tier.label}" debe ser mayor a 0.`);
        return;
      }
      if (!Number.isFinite(tier.priceMxn) || tier.priceMxn < 0) {
        setConfigError(`La tarifa MXN de "${tier.label}" debe ser válida.`);
        return;
      }
    }

    if (
      !Number.isFinite(configDraft.storeOriginLatitude) ||
      !Number.isFinite(configDraft.storeOriginLongitude)
    ) {
      setConfigError('Las coordenadas de referencia de la tienda deben ser números válidos.');
      return;
    }

    const categories: Category[] = [
      'Pantalla OLED',
      'Tapa trasera',
      'Batería',
      'Flex de carga',
    ];
    for (const cat of categories) {
      const val = configDraft.repairPricesByCategory[cat];
      if (!Number.isFinite(val) || val < 0) {
        setConfigError(`Ingresa un precio de instalación válido en MXN para ${cat}.`);
        return;
      }
    }

    const normalizedTiers: DistanceShippingTier[] = [...configDraft.distanceTiers]
      .map((tier) => ({
        ...tier,
        label: tier.label.trim(),
        maxKm: Number(tier.maxKm),
        priceMxn: Number(Number(tier.priceMxn).toFixed(2)),
      }))
      .sort((a, b) => a.maxKm - b.maxKm);

    const normalizedConfig: StoreConfig = {
      ...configDraft,
      currencyCode: 'MXN',
      express24hLabel: configDraft.express24hLabel.trim() || INITIAL_STORE_CONFIG.express24hLabel,
      express24hPriceMxn: Number(Number(configDraft.express24hPriceMxn).toFixed(2)),
      express24hFreeThresholdMxn: Number(
        Math.max(0, configDraft.express24hFreeThresholdMxn).toFixed(2)
      ),
      tapachula1hLabel: configDraft.tapachula1hLabel.trim() || INITIAL_STORE_CONFIG.tapachula1hLabel,
      tapachulaMaxAutoKm: Number(configDraft.tapachulaMaxAutoKm),
      tapachulaOverLimitMessage:
        configDraft.tapachulaOverLimitMessage.trim() ||
        INITIAL_STORE_CONFIG.tapachulaOverLimitMessage,
      storeOriginLatitude: Number(configDraft.storeOriginLatitude),
      storeOriginLongitude: Number(configDraft.storeOriginLongitude),
      storeOriginAddress:
        configDraft.storeOriginAddress.trim() ||
        INITIAL_STORE_CONFIG.storeOriginAddress,
      distanceTiers: normalizedTiers,
      repairServiceTitle:
        configDraft.repairServiceTitle.trim() || INITIAL_STORE_CONFIG.repairServiceTitle,
      repairWorkshopLocation:
        configDraft.repairWorkshopLocation.trim() ||
        INITIAL_STORE_CONFIG.repairWorkshopLocation,
      warrantyGeneralText:
        configDraft.warrantyGeneralText.trim() || INITIAL_STORE_CONFIG.warrantyGeneralText,
      installedScreenWarrantyNotice:
        configDraft.installedScreenWarrantyNotice.trim() ||
        INITIAL_STORE_CONFIG.installedScreenWarrantyNotice,
      sellerName: configDraft.sellerName.trim() || INITIAL_STORE_CONFIG.sellerName,
      sellerPhone: configDraft.sellerPhone.trim() || INITIAL_STORE_CONFIG.sellerPhone,
      sellerWhatsappNumber:
        configDraft.sellerWhatsappNumber.replace(/\D/g, '') ||
        INITIAL_STORE_CONFIG.sellerWhatsappNumber,
    };

    onUpdateStoreConfig(normalizedConfig);
    setConfigDraft(normalizedConfig);
    setConfigFeedback('Configuración guardada y aplicada en toda la tienda');
    if (configTimerRef.current !== null) {
      window.clearTimeout(configTimerRef.current);
    }
    configTimerRef.current = window.setTimeout(() => {
      setConfigFeedback(null);
    }, 3500);
  };

  if (session.role !== 'admin') {
    return null;
  }

  return (
    <div className="flex flex-col gap-8 pb-10">
      <StoreOrderReviewPanel session={session} />
      {/* Verified Admin Role & Permissions Header */}
      <section
        aria-label="Sesión y permisos de administrador"
        className="bg-white rounded-[18px] p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E5EA] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-[24px] md:text-[28px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
                  Panel de administrador
                </h1>
                <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] text-[12px] font-medium">
                  Rol: Administrador
                </span>
              </div>
              <p className="text-[14px] text-[#6E6E73]">
                Sesión autenticada: <span className="font-mono text-[#1D1D1F]">{session.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#FEF2F2] text-[#C81E1E] hover:bg-[#FEE2E2] text-[13px] font-medium transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
            Permisos activos de esta cuenta
          </span>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {session.permissions.map((perm) => (
              <li
                key={perm}
                className="flex items-start gap-2 text-[13px] text-[#6E6E73]"
              >
                <CheckCircle2
                  className="w-4 h-4 text-[#008009] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{perm}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 1. Core Business & Traffic Snapshot */}
      <section
        aria-label="Métricas principales del negocio"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="h-full bg-white rounded-[18px] p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#6E6E73]">
              Ingresos acreditados
            </span>
            <TrendingUp
              className="w-4 h-4 text-[#0071E3]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <span className="font-headline text-[26px] xl:text-[28px] font-bold text-[#1D1D1F] tabular-nums">
            {formatMxn(metricsSummary.accreditedRevenue)}
          </span>
          <span className="text-[12px] text-[#6E6E73] tabular-nums">
            {metricsSummary.accreditedOrders.length} ventas · Ticket prom.{' '}
            {formatMxn(metricsSummary.avgTicket)}
          </span>
        </article>

        <article className="h-full bg-white rounded-[18px] p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#6E6E73]">
              En carrito ahora
            </span>
            <ShoppingBag
              className="w-4 h-4 text-[#0071E3]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <span className="font-headline text-[26px] xl:text-[28px] font-bold text-[#1D1D1F] tabular-nums">
            {formatMxn(metricsSummary.activeCartValue)}
          </span>
          <span className="text-[12px] text-[#6E6E73] tabular-nums">
            {metricsSummary.activeCartUnits}{' '}
            {metricsSummary.activeCartUnits === 1 ? 'unidad' : 'unidades'} en{' '}
            {metricsSummary.activeCartLines.length}{' '}
            {metricsSummary.activeCartLines.length === 1
              ? 'refacción'
              : 'refacciones'}
          </span>
        </article>

        <article className="h-full bg-white rounded-[18px] p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#6E6E73]">
              Visitas al sitio
            </span>
            <Eye
              className="w-4 h-4 text-[#0071E3]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <span className="font-headline text-[30px] font-bold text-[#1D1D1F] tabular-nums">
            {analytics ? analytics.totalVisits : 0}
          </span>
          <span className="text-[12px] text-[#6E6E73] tabular-nums">
            {analytics ? analytics.uniqueVisitors : 0}{' '}
            {(analytics?.uniqueVisitors ?? 0) === 1
              ? 'visitante único'
              : 'visitantes únicos'}
          </span>
        </article>

        <article className="h-full bg-white rounded-[18px] p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#6E6E73]">
              Inventario activo
            </span>
            <Package
              className="w-4 h-4 text-[#0071E3]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <span className="font-headline text-[30px] font-bold text-[#1D1D1F] tabular-nums">
            {activeProductsCount}
          </span>
          <span className="text-[12px] text-[#6E6E73] tabular-nums">
            {totalStockUnits} unidades disponibles
          </span>
        </article>
      </section>

      {/* Admin View Tabs */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div
          role="tablist"
          aria-label="Secciones de administración"
          className="inline-flex items-center gap-1 p-1 bg-[#E8E8ED] rounded-full flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'metrics'}
            onClick={() => setAdminTab('metrics')}
            className={`inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'metrics'
                ? 'bg-white text-[#1D1D1F] shadow-xs'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            <BarChart3 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Métricas</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'catalog'}
            onClick={() => setAdminTab('catalog')}
            className={`min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'catalog'
                ? 'bg-white text-[#1D1D1F] shadow-xs'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            Catálogo ({products.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'orders'}
            onClick={() => setAdminTab('orders')}
            className={`min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'orders'
                ? 'bg-white text-[#1D1D1F] shadow-xs'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            Pedidos ({orders.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'config'}
            onClick={() => setAdminTab('config')}
            className={`inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'config'
                ? 'bg-white text-[#1D1D1F] shadow-xs'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            <Settings className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Configuración</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={async () => {
              const xml = buildSitemapXml(window.location.origin, products);
              try {
                await navigator.clipboard.writeText(xml);
              } catch {
                // Ignore clipboard errors
              }
              setCopiedSitemap(true);
              if (sitemapTimerRef.current !== null) {
                window.clearTimeout(sitemapTimerRef.current);
              }
              sitemapTimerRef.current = window.setTimeout(() => {
                setCopiedSitemap(false);
              }, 2000);
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
          >
            {copiedSitemap ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[#15803D]">Sitemap XML copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Copiar sitemap.xml</span>
              </>
            )}
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-2 text-[13px]">
              <span className="text-[#6E6E73] font-medium">
                ¿Restaurar datos iniciales?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#C81E1E] text-white font-medium cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-white text-[#1D1D1F] font-medium cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-white text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#E8E8ED] text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Restaurar demo</span>
            </button>
          )}
        </div>
      </div>

      {adminTab === 'metrics' ? (
        <section
          aria-label="Analítica de ventas, carrito, visitas y ubicación"
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                Rendimiento comercial y audiencia
              </h2>
              <p className="text-[13px] text-[#6E6E73]">
                {analytics
                  ? `Última actualización: ${new Date(
                      analytics.lastUpdatedAt
                    ).toLocaleTimeString('es-MX', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}`
                  : 'Consultando visitas registradas en tiempo real'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void fetchAnalytics()}
              disabled={analyticsLoading}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] disabled:opacity-60 text-[13px] font-medium transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${analyticsLoading ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>
                {analyticsLoading ? 'Actualizando...' : 'Actualizar métricas'}
              </span>
            </button>
          </div>

          {analyticsError && (
            <p
              role="alert"
              className="text-[13px] font-medium text-[#C81E1E] bg-[#FEF2F2] px-4 py-3 rounded-[14px]"
            >
              {analyticsError}
            </p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Column 1: Sales, Revenue & Active Cart */}
            <div className="flex flex-col gap-6">
              <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
                <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
                  <div className="flex items-center gap-2.5">
                    <CreditCard
                      className="w-5 h-5 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                      Ventas e ingresos por método
                    </h3>
                  </div>
                  <span className="text-[13px] font-medium text-[#15803D] bg-[#F0FDF4] px-3 py-1 rounded-full tabular-nums">
                    {metricsSummary.accreditedOrders.length} acreditadas
                  </span>
                </header>

                <div className="grid grid-cols-3 gap-3 bg-[#F5F5F7] rounded-[14px] p-3.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                      Acreditado
                    </span>
                    <span className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums">
                      {formatMxn(metricsSummary.accreditedRevenue)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                      Por acreditar SPEI
                    </span>
                    <span className="text-[15px] font-semibold text-[#B45309] tabular-nums">
                      {formatMxn(metricsSummary.pendingRevenue)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                      Conversión
                    </span>
                    <span className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums">
                      {analytics && analytics.uniqueVisitors > 0
                        ? `${(
                            (metricsSummary.accreditedOrders.length /
                              analytics.uniqueVisitors) *
                            100
                          ).toFixed(1)}%`
                        : '0.0%'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  {metricsSummary.paymentChannels.map((channel) => {
                    const share =
                      metricsSummary.accreditedRevenue > 0
                        ? Math.round(
                            (channel.revenue / metricsSummary.accreditedRevenue) *
                              100
                          )
                        : 0;
                    return (
                      <div key={channel.id} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[14px]">
                          <span className="font-medium text-[#1D1D1F]">
                            {channel.label}
                          </span>
                          <span className="text-[#1D1D1F] font-semibold tabular-nums">
                            {formatMxn(channel.revenue)}{' '}
                            <span className="text-[12px] font-normal text-[#6E6E73]">
                              ({channel.ordersCount}{' '}
                              {channel.ordersCount === 1 ? 'venta' : 'ventas'})
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {metricsSummary.salesByCity.length > 0 && (
                  <div className="pt-3 border-t border-[#E5E5EA] flex flex-col gap-3">
                    <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                      Ingresos por ciudad de entrega
                    </span>
                    <ul className="flex flex-col gap-2">
                      {metricsSummary.salesByCity.map((entry) => (
                        <li
                          key={entry.city}
                          className="flex items-center justify-between gap-2 text-[14px]"
                        >
                          <span className="text-[#1D1D1F] font-medium">
                            {entry.city}
                          </span>
                          <span className="text-[#6E6E73] tabular-nums">
                            {entry.ordersCount}{' '}
                            {entry.ordersCount === 1 ? 'pedido' : 'pedidos'} ·{' '}
                            <strong className="text-[#1D1D1F] font-semibold">
                              {formatMxn(entry.revenue)}
                            </strong>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>

              <article className="bg-white rounded-[18px] p-6 flex flex-col gap-4">
                <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
                  <div className="flex items-center gap-2.5">
                    <ShoppingBag
                      className="w-5 h-5 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                      Productos en carrito
                    </h3>
                  </div>
                  <span className="text-[14px] font-semibold text-[#1D1D1F] tabular-nums">
                    {formatMxn(metricsSummary.activeCartValue)}
                  </span>
                </header>

                {metricsSummary.activeCartLines.length === 0 ? (
                  <p className="text-[14px] text-[#6E6E73]">
                    No hay refacciones en el carrito en este momento.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {metricsSummary.activeCartLines.map((line) => (
                      <li
                        key={line.productId}
                        className="flex items-start justify-between gap-3 text-[14px] pb-3 border-b border-[#F5F5F7] last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-[#1D1D1F]">
                            {line.name}
                          </span>
                          <span className="text-[12px] text-[#6E6E73] tabular-nums">
                            {line.quantity}{' '}
                            {line.quantity === 1 ? 'unidad' : 'unidades'} ×{' '}
                            {formatMxn(line.unitPrice)}
                            {line.withRepair && line.repairUnitPrice > 0
                              ? ` + instalación ${formatMxn(line.repairUnitPrice)}`
                              : ''}
                          </span>
                        </div>
                        <span className="font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                          {formatMxn(line.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </div>

            {/* Column 2: Site Visits, Countries, Cities & Routes */}
            <div className="flex flex-col gap-6">
              <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
                <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
                  <div className="flex items-center gap-2.5">
                    <Globe
                      className="w-5 h-5 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                      Cobertura geográfica
                    </h3>
                  </div>
                  <span className="text-[13px] font-medium text-[#6E6E73] tabular-nums">
                    {analytics ? analytics.totalVisits : 0} visitas
                  </span>
                </header>

                {/* Países */}
                <div className="flex flex-col gap-3">
                  <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                    País de origen
                  </span>
                  {!analytics || analytics.countries.length === 0 ? (
                    <p className="text-[14px] text-[#6E6E73]">
                      La ubicación por país y ciudad no está activada. No recopilamos GPS ni ubicación precisa.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {analytics.countries.map((country) => {
                        const pct =
                          analytics.totalVisits > 0
                            ? Math.round(
                                (country.visits / analytics.totalVisits) * 100
                              )
                            : 0;
                        return (
                          <div
                            key={country.name}
                            className="flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[14px]">
                              <span className="font-medium text-[#1D1D1F]">
                                {country.name}
                              </span>
                              <span className="text-[#1D1D1F] font-semibold tabular-nums">
                                {country.visits}{' '}
                                <span className="text-[12px] font-normal text-[#6E6E73]">
                                  ({pct}%)
                                </span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Ciudades */}
                <div className="pt-3 border-t border-[#E5E5EA] flex flex-col gap-3">
                  <div className="flex items-center gap-1.5">
                    <MapPin
                      className="w-3.5 h-3.5 text-[#86868B]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                      Ciudades activas
                    </span>
                  </div>
                  {!analytics || analytics.cities.length === 0 ? (
                    <p className="text-[14px] text-[#6E6E73]">
                      No se recopilan ciudades en esta fase.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {analytics.cities.map((city) => {
                        const pct =
                          analytics.totalVisits > 0
                            ? Math.round(
                                (city.visits / analytics.totalVisits) * 100
                              )
                            : 0;
                        return (
                          <div
                            key={`${city.country ?? ''}-${city.name}`}
                            className="flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[14px]">
                              <span className="font-medium text-[#1D1D1F]">
                                {city.name}
                                {city.country ? (
                                  <span className="text-[#6E6E73] font-normal">
                                    {' '}
                                    · {city.country}
                                  </span>
                                ) : null}
                              </span>
                              <span className="text-[#1D1D1F] font-semibold tabular-nums">
                                {city.visits}{' '}
                                <span className="text-[12px] font-normal text-[#6E6E73]">
                                  ({pct}%)
                                </span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#15803D] transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>

              <article className="bg-white rounded-[18px] p-6 flex flex-col gap-4">
                <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
                  <div className="flex items-center gap-2.5">
                    <Eye
                      className="w-5 h-5 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                      Secciones visitadas
                    </h3>
                  </div>
                  <span className="text-[13px] font-medium text-[#6E6E73] tabular-nums">
                    {analytics ? analytics.uniqueVisitors : 0} únicos
                  </span>
                </header>

                {!analytics || analytics.routes.length === 0 ? (
                  <p className="text-[14px] text-[#6E6E73]">
                    Las rutas visitadas aparecerán conforme los compradores naveguen la tienda.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {analytics.routes.map((routeEntry) => {
                      const pct =
                        analytics.totalVisits > 0
                          ? Math.round(
                              (routeEntry.visits / analytics.totalVisits) * 100
                            )
                          : 0;
                      return (
                        <li
                          key={routeEntry.label}
                          className="flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[14px]">
                            <span className="font-medium text-[#1D1D1F]">
                              {routeEntry.label}
                            </span>
                            <span className="font-semibold text-[#1D1D1F] tabular-nums">
                              {routeEntry.visits}{' '}
                              <span className="text-[12px] font-normal text-[#6E6E73]">
                                ({pct}%)
                              </span>
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>

              <article className="bg-white rounded-[18px] p-6 flex flex-col gap-4">
                <header className="border-b border-[#E5E5EA] pb-4">
                  <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                    Origen de visitas y campañas
                  </h3>
                  <p className="text-[13px] text-[#6E6E73] mt-1">
                    Atribución por UTM y clics publicitarios. No representa ventas ni ingresos confirmados.
                  </p>
                </header>
                {!analytics?.campaigns?.length ? (
                  <p className="text-[14px] text-[#6E6E73]">
                    Las fuentes y campañas aparecerán cuando lleguen visitas con parámetros UTM o referencias identificables.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {analytics.campaigns.map((campaign, index) => (
                      <li key={`${campaign.source}-${campaign.medium}-${campaign.campaign}-${index}`} className="flex flex-col gap-1 border-b border-[#F5F5F7] pb-3 last:border-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[#1D1D1F] break-words">{campaign.source}</p>
                            <p className="text-[12px] text-[#6E6E73] break-words">{campaign.medium} · {campaign.campaign}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[14px] font-semibold tabular-nums text-[#1D1D1F]">{campaign.visits}</p>
                            <p className="text-[11px] text-[#6E6E73] tabular-nums">{campaign.uniqueVisitors} únicos</p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="border-t border-[#E5E5EA] pt-4">
                  <p className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B] mb-3">Actividad del embudo</p>
                  {!analytics?.eventCounts?.length ? (
                    <p className="text-[13px] text-[#6E6E73]">Todavía no hay eventos registrados.</p>
                  ) : (
                    <ul className="grid grid-cols-2 gap-3">
                      {analytics.eventCounts.filter((item) => item.eventType !== 'page_view').map((item) => (
                        <li key={item.eventType} className="rounded-xl bg-[#F5F5F7] p-3">
                          <p className="text-[11px] text-[#6E6E73]">
                            {({
                              product_view: 'Vistas de producto',
                              search: 'Búsquedas',
                              add_to_cart: 'Añadidos al carrito',
                              begin_checkout: 'Inicios de checkout',
                              contact_whatsapp: 'Contactos WhatsApp',
                              repair_lead: 'Clics de solicitud de reparación',
                            } as Record<string,string>)[item.eventType] || item.eventType}
                          </p>
                          <p className="text-[20px] font-semibold tabular-nums text-[#1D1D1F]">{item.total}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            </div>
          </div>

          {/* Complete Historical Metrics: Monthly Users, Weekly Purchases, Monthly Purchases & Full Ledger */}
          <article className="bg-white rounded-[18px] p-6 flex flex-col gap-6">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E5E5EA] pb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#F5F5F7] text-[#0071E3] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                    Historial completo de usuarios y compras
                  </h3>
                  <p className="text-[13px] text-[#6E6E73]">
                    Seguimiento mensual de usuarios, compras semanales, cierre mensual y libro histórico de operaciones.
                  </p>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Periodo del historial"
                className="inline-flex items-center gap-1 p-1 bg-[#E8E8ED] rounded-full self-start md:self-auto flex-wrap"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={historyPeriod === 'weekly'}
                  onClick={() => setHistoryPeriod('weekly')}
                  className={`min-h-[44px] px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    historyPeriod === 'weekly'
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  Compras semanales
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={historyPeriod === 'monthly'}
                  onClick={() => setHistoryPeriod('monthly')}
                  className={`min-h-[44px] px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    historyPeriod === 'monthly'
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  Mensual y usuarios
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={historyPeriod === 'ledger'}
                  onClick={() => setHistoryPeriod('ledger')}
                  className={`min-h-[44px] px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    historyPeriod === 'ledger'
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  Historial completo ({historicalSummary.chronologicalOrders.length})
                </button>
              </div>
            </header>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-[#F5F5F7] rounded-[14px] p-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                  Cuentas registradas
                </span>
                <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                  {analytics ? analytics.totalRegisteredUsers : 0}
                </span>
                <span className="text-[12px] text-[#6E6E73] tabular-nums">
                  +{analytics ? analytics.uniqueVisitors : 0} visitantes únicos
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                  Semanas con actividad
                </span>
                <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                  {historicalSummary.weeklyHistory.length}
                </span>
                <span className="text-[12px] text-[#6E6E73] tabular-nums">
                  {historicalSummary.totalHistoricalUnits} refacciones vendidas
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                  Meses registrados
                </span>
                <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                  {historicalSummary.monthlyHistory.length}
                </span>
                <span className="text-[12px] text-[#6E6E73] tabular-nums">
                  {metricsSummary.accreditedOrders.length} compras acreditadas
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                  Por acreditar / Cancelados
                </span>
                <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                  {metricsSummary.pendingStpOrders.length} /{' '}
                  {metricsSummary.cancelledOrders.length}
                </span>
                <span className="text-[12px] text-[#6E6E73] tabular-nums">
                  {formatMxn(metricsSummary.pendingRevenue)} SPEI pendiente
                </span>
              </div>
            </div>

            {historyPeriod === 'weekly' && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-[15px] font-semibold text-[#1D1D1F]">
                    Desglose de compras semanales
                  </h4>
                  <span className="text-[12px] text-[#6E6E73]">
                    Agrupado de lunes a domingo
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {historicalSummary.weeklyHistory.map((week) => {
                    const widthPct =
                      week.revenue > 0
                        ? Math.max(
                            6,
                            Math.round(
                              (week.revenue / historicalSummary.maxWeeklyRevenue) *
                                100
                            )
                          )
                        : 0;
                    return (
                      <div
                        key={week.weekKey}
                        className="rounded-[14px] border border-[#E5E5EA] p-4 flex flex-col gap-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[15px] font-semibold text-[#1D1D1F]">
                              {week.label}
                            </span>
                            <span className="text-[12px] text-[#6E6E73] tabular-nums">
                              {week.accreditedCount}{' '}
                              {week.accreditedCount === 1
                                ? 'compra acreditada'
                                : 'compras acreditadas'}{' '}
                              · {week.unitsSold}{' '}
                              {week.unitsSold === 1 ? 'unidad' : 'unidades'}
                              {week.pendingCount > 0
                                ? ` · ${week.pendingCount} SPEI pendiente`
                                : ''}
                              {week.cancelledCount > 0
                                ? ` · ${week.cancelledCount} cancelada`
                                : ''}
                            </span>
                          </div>

                          <div className="flex flex-col sm:items-end gap-0.5">
                            <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                              {formatMxn(week.revenue)}
                            </span>
                            <span className="text-[12px] text-[#6E6E73] tabular-nums">
                              Ticket prom. {formatMxn(week.avgTicket)}
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#6E6E73] tabular-nums">
                          <span>SPEI (STP): {week.stpCount}</span>
                          <span>Tarjeta en línea: {week.cardCount}</span>
                          <span>Otros: {week.otherCount}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {historyPeriod === 'monthly' && (
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Users
                      className="w-4 h-4 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h4 className="text-[15px] font-semibold text-[#1D1D1F]">
                      Usuarios totales por mes y compras mensuales
                    </h4>
                  </div>
                  <span className="text-[12px] text-[#6E6E73]">
                    Usuarios registrados + visitantes únicos por mes
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {historicalSummary.monthlyHistory.map((month) => {
                    const revenuePct =
                      month.revenue > 0
                        ? Math.max(
                            6,
                            Math.round(
                              (month.revenue /
                                historicalSummary.maxMonthlyRevenue) *
                                100
                            )
                          )
                        : 0;
                    const usersPct =
                      month.totalUsers > 0
                        ? Math.max(
                            6,
                            Math.round(
                              (month.totalUsers /
                                historicalSummary.maxMonthlyUsers) *
                                100
                            )
                          )
                        : 0;

                    return (
                      <div
                        key={month.monthKey}
                        className="rounded-[14px] border border-[#E5E5EA] p-4 flex flex-col gap-3.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[16px] font-semibold text-[#1D1D1F]">
                              {month.label}
                            </span>
                            <span className="text-[12px] text-[#6E6E73] tabular-nums">
                              {month.accreditedCount}{' '}
                              {month.accreditedCount === 1
                                ? 'compra mensual'
                                : 'compras mensuales'}{' '}
                              · {month.unitsSold}{' '}
                              {month.unitsSold === 1 ? 'unidad' : 'unidades'}
                              {month.pendingCount > 0
                                ? ` · ${month.pendingCount} SPEI pendiente`
                                : ''}
                            </span>
                          </div>

                          <div className="flex flex-col sm:items-end gap-0.5">
                            <span className="text-[18px] font-bold text-[#1D1D1F] tabular-nums">
                              {formatMxn(month.revenue)}
                            </span>
                            <span className="text-[12px] text-[#6E6E73] tabular-nums">
                              Ticket prom. {formatMxn(month.avgTicket)}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-medium text-[#1D1D1F]">
                                Usuarios totales del mes
                              </span>
                              <span className="font-semibold text-[#1D1D1F] tabular-nums">
                                {month.totalUsers}{' '}
                                <span className="text-[12px] font-normal text-[#6E6E73]">
                                  ({month.registeredUsers} reg. +{' '}
                                  {month.uniqueVisitors} únicos)
                                </span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#15803D] transition-all duration-300"
                                style={{ width: `${usersPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-medium text-[#1D1D1F]">
                                Ingresos mensuales
                              </span>
                              <span className="font-semibold text-[#1D1D1F] tabular-nums">
                                {formatMxn(month.revenue)}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                                style={{ width: `${revenuePct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {historyPeriod === 'ledger' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-[15px] font-semibold text-[#1D1D1F]">
                    Registro cronológico de compras
                  </h4>
                  <span className="text-[12px] text-[#6E6E73] tabular-nums">
                    {historicalSummary.chronologicalOrders.length} movimientos
                  </span>
                </div>

                {historicalSummary.chronologicalOrders.length === 0 ? (
                  <p className="text-[14px] text-[#6E6E73]">
                    No existen compras registradas todavía.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[#E5E5EA] rounded-[14px]">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="bg-[#F5F5F7] text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B] border-b border-[#E5E5EA]">
                          <th className="py-3 px-4">Fecha / Periodo</th>
                          <th className="py-3 px-4">Pedido</th>
                          <th className="py-3 px-4">Repuestos</th>
                          <th className="py-3 px-4">Ciudad</th>
                          <th className="py-3 px-4">Método</th>
                          <th className="py-3 px-4">Estado</th>
                          <th className="py-3 px-4 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5EA] text-[13px]">
                        {historicalSummary.chronologicalOrders.map((entry) => {
                          const { order } = entry;
                          const methodLabel =
                            order.paymentMethod === 'stp'
                              ? 'SPEI (STP)'
                              : order.paymentMethod === 'card'
                                ? 'Tarjeta en línea'
                                : 'Contra entrega';
                          const statusBadgeClass =
                            order.status === 'Pendiente de pago'
                              ? 'bg-[#FFFBEB] text-[#B45309]'
                              : order.status === 'Cancelado'
                                ? 'bg-[#FEF2F2] text-[#C81E1E]'
                                : 'bg-[#F0FDF4] text-[#15803D]';

                          return (
                            <tr key={order.id} className="align-top">
                              <td className="py-3 px-4 whitespace-nowrap text-[#1D1D1F] tabular-nums">
                                <div className="font-medium">
                                  {entry.formattedDate}
                                </div>
                                <div className="text-[11px] text-[#86868B]">
                                  {entry.weekLabel}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono font-semibold text-[#1D1D1F] whitespace-nowrap">
                                #{order.id}
                              </td>
                              <td className="py-3 px-4 text-[#1D1D1F]">
                                <div>{order.summary}</div>
                                <div className="text-[11px] text-[#6E6E73] tabular-nums">
                                  {entry.units}{' '}
                                  {entry.units === 1 ? 'unidad' : 'unidades'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-[#6E6E73]">
                                {order.shippingCity}
                              </td>
                              <td className="py-3 px-4 text-[#6E6E73] whitespace-nowrap">
                                {methodLabel}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium ${statusBadgeClass}`}
                                >
                                  {order.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-[#1D1D1F] tabular-nums whitespace-nowrap">
                                {formatMxn(order.total)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </article>
        </section>
      ) : adminTab === 'catalog' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 2. Publish New Product Form */}
          <section
            aria-label="Publicar nuevo producto"
            className="lg:col-span-5 lg:sticky lg:top-20"
          >
            <form
              onSubmit={handleCreateProduct}
              noValidate
              className="w-full bg-white rounded-[18px] p-6 flex flex-col gap-5"
            >
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                  Nuevo repuesto Apple
                </h2>
                <PlusSquare
                  className="w-5 h-5 text-[#0071E3]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </header>

              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#6E6E73]">
                    Nombre del repuesto Apple
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Pantalla OLED iPhone 15 Pro Max"
                    className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                  />
                  {name.trim() && (
                    <span className="font-mono text-[12px] text-[#6E6E73] break-all">
                      Slug SEO: /repuesto/
                      {generateUniqueProductSlug(name.trim(), products)}
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#6E6E73]">
                      Modelo Apple
                    </span>
                    <select
                      value={series}
                      onChange={(e) => setSeries(e.target.value as AppleSeries)}
                      className="w-full min-h-[48px] px-3 rounded-[12px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                    >
                      <option value="iPhone 15">iPhone 15</option>
                      <option value="iPhone 14">iPhone 14</option>
                      <option value="iPhone 13">iPhone 13</option>
                      <option value="iPhone 12">iPhone 12</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#6E6E73]">
                      Categoría
                    </span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as Category)}
                      className="w-full min-h-[48px] px-3 rounded-[12px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                    >
                      <option value="Pantalla OLED">Pantalla OLED</option>
                      <option value="Tapa trasera">Tapa trasera</option>
                      <option value="Batería">Batería</option>
                      <option value="Flex de carga">Flex de carga</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#6E6E73]">
                      Precio (MXN)
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="1880.00"
                      className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] tabular-nums placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#6E6E73]">
                      Stock inicial
                    </span>
                    <input
                      type="number"
                      min="1"
                      required
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                    />
                  </label>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-[13px] font-medium text-[#C81E1E] bg-[#FEF2F2] px-3.5 py-2.5 rounded-[12px]"
                >
                  {formError}
                </p>
              )}

              <footer className="flex flex-col gap-2.5 pt-1">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] text-white hover:bg-[#0077ED] active:scale-[0.99] transition-all text-[15px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Publicar en la tienda</span>
                </button>

                {showPublishFeedback && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-[14px] font-medium text-[#15803D] text-center"
                  >
                    Producto publicado y tienda actualizada
                  </p>
                )}
              </footer>
            </form>
          </section>

          {/* 3. Catalog Management List */}
          <section
            aria-label="Productos en tienda"
            className="lg:col-span-7 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                Actualizar catálogo
              </h2>
              <span className="text-[14px] font-medium text-[#6E6E73] tabular-nums">
                {products.length} productos
              </span>
            </div>

            <div className="flex flex-col gap-4">
              {products.map((product) => {
                const isEditing = editingId === product.id;
                const isConfirmingDelete = confirmDeleteId === product.id;

                return (
                  <article
                    key={product.id}
                    className="w-full bg-white rounded-[18px] p-5 flex flex-col gap-4"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-16 h-16 rounded-[12px] bg-[#F5F5F7] p-1.5 shrink-0 overflow-hidden flex items-center justify-center">
                        <ProductImage
                          src={product.gallery[0]?.src ?? ''}
                          alt={product.name}
                          fallbackLabel={product.brand}
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                            {product.series ? `APPLE · ${product.series}` : 'APPLE'} ·{' '}
                            {product.category}
                          </span>

                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium shrink-0 ${
                              product.published
                                ? 'bg-[#F0FDF4] text-[#15803D]'
                                : 'bg-[#F5F5F7] text-[#6E6E73]'
                            }`}
                          >
                            {product.published ? 'Publicado' : 'Pausado'}
                          </span>
                        </div>

                        <h3 className="text-[16px] font-semibold text-[#1D1D1F] text-balance">
                          {product.name}
                        </h3>

                        <span className="font-mono text-[12px] text-[#86868B] break-all">
                          /repuesto/{getProductSlug(product)}
                        </span>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[18px] font-semibold text-[#1D1D1F] tabular-nums">
                            {formatMxn(product.price)}
                          </span>

                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium text-[#6E6E73] tabular-nums">
                              Stock: {product.stock} uds.
                            </span>
                            <div className="inline-flex items-center border border-[#D2D2D7] rounded-[10px] overflow-hidden">
                              <button
                                type="button"
                                aria-label={`Reducir stock de ${product.name}`}
                                disabled={product.stock <= 0}
                                onClick={() =>
                                  onUpdateProduct(product.id, {
                                    stock: Math.max(0, product.stock - 1),
                                  })
                                }
                                className="w-11 h-11 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-35 cursor-pointer"
                              >
                                <Minus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Aumentar stock de ${product.name}`}
                                onClick={() =>
                                  onUpdateProduct(product.id, {
                                    stock: product.stock + 1,
                                  })
                                }
                                className="w-11 h-11 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-[#F5F5F7] border-l border-[#D2D2D7] cursor-pointer"
                              >
                                <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={(e) => handleSaveEdit(e, product.id)}
                        className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-[#E5E5EA]"
                      >
                        <label className="flex flex-col gap-1">
                          <span className="text-[12px] font-medium text-[#6E6E73]">
                            Precio (MXN)
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] tabular-nums focus:outline-none focus:border-[#0071E3]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[12px] font-medium text-[#6E6E73]">
                            Stock
                          </span>
                          <input
                            type="number"
                            min="0"
                            required
                            value={editStock}
                            onChange={(e) => setEditStock(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] tabular-nums focus:outline-none focus:border-[#0071E3]"
                          />
                        </label>
                        <div className="col-span-2 sm:col-span-1 flex items-end gap-2">
                          <button
                            type="submit"
                            className="flex-1 min-h-[44px] px-3 rounded-[10px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[44px] px-3 rounded-[10px] border border-[#D2D2D7] text-[#6E6E73] text-[13px] font-medium cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    )}

                    <footer className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onTogglePublish(product.id)}
                        className="flex-1 min-w-[96px] inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-[10px] border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                      >
                        {product.published ? 'Pausar' : 'Publicar'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingId(null) : startEditing(product)
                        }
                        className="flex-1 min-w-[96px] inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-[10px] border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                      >
                        {isEditing ? 'Cerrar' : 'Editar'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onViewProduct(product.id)}
                        className="flex-1 min-w-[96px] inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-[10px] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED] text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                      >
                        Ver ficha
                      </button>

                      {isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProduct(product.id);
                            setConfirmDeleteId(null);
                          }}
                          className="inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-[10px] bg-[#C81E1E] text-white text-[13px] font-medium cursor-pointer"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Eliminar ${product.name}`}
                          onClick={() => setConfirmDeleteId(product.id)}
                          className="inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-[#D2D2D7] text-[#6E6E73] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      ) : adminTab === 'orders' ? (
        <section
          aria-label="Gestión de pedidos"
          className="flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
              Pedidos recientes
            </h2>
            <span className="text-[14px] font-medium text-[#6E6E73] tabular-nums">
              {orders.length} en total
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orders.map((order) => {
              const isPendingStp = order.status === 'Pendiente de pago';
              const isCancelled = order.status === 'Cancelado';
              const isDelivered = order.status === 'Entregado';
              const paymentLabel =
                order.paymentMethod === 'stp'
                  ? 'SPEI (STP)'
                  : order.paymentMethod === 'card'
                    ? order.cardDetails
                      ? 'Tarjeta online'
                      : 'Tarjeta'
                    : 'Contra entrega';

              return (
                <article
                  key={order.id}
                  className="bg-white rounded-[18px] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[13px] font-semibold text-[#1D1D1F]">
                        Pedido #{order.id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium ${
                          isPendingStp
                            ? 'bg-[#FFFBEB] text-[#B45309]'
                            : isCancelled
                              ? 'bg-[#FEF2F2] text-[#C81E1E]'
                              : isDelivered
                                ? 'bg-[#F5F5F7] text-[#6E6E73]'
                                : 'bg-[#F0FDF4] text-[#15803D]'
                        }`}
                      >
                        {isPendingStp ? (
                          <Landmark className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Truck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{order.status}</span>
                      </span>
                    </div>

                    <p className="text-[15px] font-medium text-[#1D1D1F]">
                      {order.summary}
                    </p>
                    {order.items?.some((item) => item.repairAssessment) && (
                      <div className="rounded-[12px] border border-[#DCE3EA] bg-[#F7F9FB] px-3 py-2.5 text-[12px] leading-5 text-[#46515E]">
                        <p className="font-semibold text-[#17212B]">Respuestas de la encuesta de reparación</p>
                        {(order.items ?? []).filter((item) => item.repairAssessment).map((item) => (
                          <div key={item.productId} className="mt-2 border-t border-[#E0E5EA] pt-2">
                            <p className="font-semibold text-[#263747]">{item.name}</p>
                            <p>{item.repairAssessment?.outcome === 'preliminary_quote'
                              ? 'Resultado: cotización preliminar posible.'
                              : 'Resultado: requiere revisión previa.'}</p>
                            <p>{item.repairAssessment?.screenTechnology
                              ? 'Tipo elegido: ' + SCREEN_TECHNOLOGY_LABELS[item.repairAssessment.screenTechnology]
                              : item.repairAssessment?.preference === 'budget_daily_use'
                                ? 'Preferencia: opción económica para uso ligero.'
                                : item.repairAssessment?.preference === 'not_sure'
                                  ? 'Preferencia: solicita orientación antes de elegir.'
                                  : 'Preferencia: pantalla con calidad visual cercana a la original.'}</p>
                            {item.repairAssessment?.answers.map((answer, answerIndex) => (
                              <p key={answerIndex}><span className="font-medium">{answer.question}</span> {answer.answer}</p>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}

                    {order.deliveryLabel && (
                      <span className="text-[12px] font-medium text-[#0071E3]">
                        {order.deliveryLabel}
                      </span>
                    )}
                    {order.repairPickupReturn && (
                      <div className="rounded-[12px] border border-[#E5D7C1] bg-[#FFFCF6] px-3 py-2.5 text-[12px] leading-5 text-[#514333]">
                        <p className="font-semibold text-[#3F3020]">Recolección y devolución a domicilio</p>
                        <p>{order.repairPickupReturn.fullName} · {order.repairPickupReturn.phone}</p>
                        <p>{order.repairPickupReturn.address}, {order.repairPickupReturn.city} · C.P. {order.repairPickupReturn.postalCode}</p>
                        <p className="mt-1 font-semibold">
                          {order.repairPickupReturn.feeMxn === 0 ? 'Bono de cortesía aplicado · $0' : `Cargo logístico: ${formatMxn(order.repairPickupReturn.feeMxn)}`}
                        </p>
                        <label className="mt-2 flex flex-col gap-1 text-[11px] font-semibold text-[#6B5943]">
                          ESTADO DE RECOLECCIÓN Y DEVOLUCIÓN
                          <select
                            value={order.repairPickupReturn.status}
                            onChange={(event) => onUpdateRepairPickupStatus(order.id, event.target.value as RepairPickupReturnStatus)}
                            className="min-h-10 rounded-lg border border-[#D8C9B3] bg-white px-3 text-[12px] font-medium text-[#3F3020] outline-none focus:border-[#8A673A]"
                          >
                            <option value="requested">Solicitud recibida</option>
                            <option value="scheduled">Recolección programada</option>
                            <option value="picked_up">Equipo recogido</option>
                            <option value="received">Equipo recibido en tienda</option>
                            <option value="repairing">En reparación</option>
                            <option value="returning">En camino de regreso</option>
                            <option value="delivered">Entregado al cliente</option>
                          </select>
                        </label>
                      </div>
                    )}

                    {order.paymentMethod === 'stp' && order.stpDetails && (
                      <div className="text-[12px] font-mono text-[#6E6E73] bg-[#F5F5F7] rounded-[12px] px-3 py-2 flex flex-col gap-0.5">
                        <span>Ref STP: {order.stpDetails.reference}</span>
                        {order.stpDetails.trackingKey && (
                          <span>Rastreo: {order.stpDetails.trackingKey}</span>
                        )}
                      </div>
                    )}

                    {order.cardDetails && (
                      <div className="text-[12px] font-mono text-[#6E6E73] bg-[#F5F5F7] rounded-[12px] px-3 py-2 flex flex-col gap-0.5 tabular-nums">
                        <span>
                          {order.cardDetails.brand} ••••{' '}
                          {order.cardDetails.last4}
                        </span>
                        <span>Aut: {order.cardDetails.authorizationCode}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[13px] text-[#6E6E73]">
                      <span>
                        {order.shippingCity} · {paymentLabel}
                      </span>
                      <span className="text-[16px] font-semibold text-[#1D1D1F] tabular-nums">
                        {formatMxn(order.total)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-3 border-t border-[#E5E5EA]">
                    <label className="flex-1 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#6E6E73]">
                        Estado:
                      </span>
                      <select
                        value={order.status}
                        onChange={(e) =>
                          onUpdateOrderStatus(
                            order.id,
                            e.target.value as OrderStatus
                          )
                        }
                        className="min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] font-medium text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                      >
                        <option value="Pendiente de pago">
                          Pendiente de pago
                        </option>
                        <option value="Preparando envío">Preparando envío</option>
                        <option value="En camino">En camino</option>
                        <option value="Entregado">Entregado</option>
                        <option value="Cancelado">Cancelado</option>
                      </select>
                    </label>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleSaveConfig}
          noValidate
          aria-label="Configuración comercial de envíos, reparación y garantía"
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                Configuración de envíos, reparación y garantía (MXN)
              </h2>
              <p className="text-[13px] text-[#6E6E73]">
                Ajusta tarifas en MXN, rangos por kilómetro en Tapachula, precios de instalación y contacto directo sin tocar código.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Bloque 1: Envío 24h & Tapachula 1h */}
            <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
              <header className="flex items-center gap-2.5 border-b border-[#E5E5EA] pb-4">
                <Clock className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                    1. Modalidades de envío (24 h y Tapachula 1 h)
                  </h3>
                  <p className="text-[12px] text-[#6E6E73]">
                    Activa, renombra o modifica tarifas base y umbrales en MXN.
                  </p>
                </div>
              </header>

              <div className="flex flex-col gap-4 rounded-[14px] bg-[#F5F5F7] p-4">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-[14px] font-semibold text-[#1D1D1F]">
                    Habilitar Envío en 24 horas
                  </span>
                  <input
                    type="checkbox"
                    checked={configDraft.express24hEnabled}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        express24hEnabled: e.target.checked,
                      }))
                    }
                    className="w-5 h-5 accent-[#0071E3] cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Título visible de envío 24 horas
                  </span>
                  <input
                    type="text"
                    value={configDraft.express24hLabel}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        express24hLabel: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Tarifa estándar 24 h (MXN)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={configDraft.express24hPriceMxn}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          express24hPriceMxn: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Envío 24 h gratis desde (MXN)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={configDraft.express24hFreeThresholdMxn}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          express24hFreeThresholdMxn: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-col gap-4 rounded-[14px] bg-[#F5F5F7] p-4">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-[14px] font-semibold text-[#1D1D1F]">
                    Habilitar Recíbelo en 1 hora en Tapachula
                  </span>
                  <input
                    type="checkbox"
                    checked={configDraft.tapachula1hEnabled}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        tapachula1hEnabled: e.target.checked,
                      }))
                    }
                    className="w-5 h-5 accent-[#0071E3] cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Título visible entrega local 1 h
                    </span>
                    <input
                      type="text"
                      value={configDraft.tapachula1hLabel}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          tapachula1hLabel: e.target.value,
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Tope automático (km máximos)
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={configDraft.tapachulaMaxAutoKm}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          tapachulaMaxAutoKm: Math.max(
                            1,
                            Number(e.target.value) || 1
                          ),
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Mensaje cuando excede {configDraft.tapachulaMaxAutoKm} km (oculta precio y muestra botón)
                  </span>
                  <textarea
                    rows={2}
                    value={configDraft.tapachulaOverLimitMessage}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        tapachulaOverLimitMessage: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>
              </div>
            </article>

            {/* Bloque 2: Punto de referencia y Tarifas por distancia en Tapachula */}
            <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
              <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                      2. Punto de referencia de la tienda y tarifas de distancia
                    </h3>
                    <p className="text-[12px] text-[#6E6E73]">
                      Define las coordenadas de tu taller/tienda en Tapachula. La distancia se calcula automáticamente desde este punto hacia el cliente por GPS gratuito.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      distanceTiers: [
                        ...prev.distanceTiers,
                        {
                          id: `tier-${Date.now()}`,
                          label: 'Nuevo rango',
                          maxKm: Math.max(1, prev.tapachulaMaxAutoKm),
                          priceMxn: 100,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Agregar rango</span>
                </button>
              </header>

              {/* Punto de referencia definido por el Administrador */}
              <div className="rounded-[14px] bg-[#F5F5F7] p-4 flex flex-col gap-3.5 border border-[#E5E5EA]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[#1D1D1F]">
                      Punto de origen de la tienda (Base para el cálculo automático)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDetectStoreOrigin}
                    disabled={isDetectingStoreOrigin}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-[8px] bg-white border border-[#D2D2D7] hover:bg-[#E8E8ED] text-[12px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    {isDetectingStoreOrigin ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Compass className="w-3.5 h-3.5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>
                      {isDetectingStoreOrigin
                        ? 'Detectando GPS...'
                        : 'Fijar con mi ubicación actual'}
                    </span>
                  </button>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Dirección o descripción del punto de partida
                  </span>
                  <input
                    type="text"
                    value={configDraft.storeOriginAddress}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        storeOriginAddress: e.target.value,
                      }))
                    }
                    placeholder="Ej. Centro Histórico, Tapachula, Chiapas"
                    className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Latitud GPS
                    </span>
                    <input
                      type="number"
                      step="0.000001"
                      value={configDraft.storeOriginLatitude}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          storeOriginLatitude: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] font-mono tabular-nums text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Longitud GPS
                    </span>
                    <input
                      type="number"
                      step="0.000001"
                      value={configDraft.storeOriginLongitude}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          storeOriginLongitude: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] font-mono tabular-nums text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>
                </div>

                {storeOriginFeedback && (
                  <p className="text-[12px] text-[#0071E3] font-medium">
                    {storeOriginFeedback}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[#86868B] font-medium mr-1">
                    Puntos rápidos en Tapachula:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        storeOriginAddress: 'Centro Histórico, Tapachula, Chiapas',
                        storeOriginLatitude: 14.9042,
                        storeOriginLongitude: -92.2618,
                      }))
                    }
                    className="px-2.5 py-1 rounded-[6px] bg-white border border-[#D2D2D7] text-[11px] text-[#1D1D1F] hover:bg-[#E8E8ED] cursor-pointer"
                  >
                    Centro Histórico
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        storeOriginAddress: 'Plaza Cristal, Tapachula',
                        storeOriginLatitude: 14.8872,
                        storeOriginLongitude: -92.2745,
                      }))
                    }
                    className="px-2.5 py-1 rounded-[6px] bg-white border border-[#D2D2D7] text-[11px] text-[#1D1D1F] hover:bg-[#E8E8ED] cursor-pointer"
                  >
                    Plaza Cristal
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        storeOriginAddress: 'Zona Norte, Tapachula',
                        storeOriginLatitude: 14.9215,
                        storeOriginLongitude: -92.253,
                      }))
                    }
                    className="px-2.5 py-1 rounded-[6px] bg-white border border-[#D2D2D7] text-[11px] text-[#1D1D1F] hover:bg-[#E8E8ED] cursor-pointer"
                  >
                    Zona Norte
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {configDraft.distanceTiers.map((tier, index) => (
                  <div
                    key={tier.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-[14px] border border-[#E5E5EA] p-3.5"
                  >
                    <label className="sm:col-span-5 flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[#6E6E73]">
                        Etiqueta del rango
                      </span>
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) =>
                          setConfigDraft((prev) => ({
                            ...prev,
                            distanceTiers: prev.distanceTiers.map((item, i) =>
                              i === index
                                ? { ...item, label: e.target.value }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                      />
                    </label>

                    <label className="sm:col-span-3 flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[#6E6E73]">
                        Hasta km
                      </span>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={tier.maxKm}
                        onChange={(e) =>
                          setConfigDraft((prev) => ({
                            ...prev,
                            distanceTiers: prev.distanceTiers.map((item, i) =>
                              i === index
                                ? {
                                    ...item,
                                    maxKm: Math.max(
                                      0.5,
                                      Number(e.target.value) || 0.5
                                    ),
                                  }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                      />
                    </label>

                    <label className="sm:col-span-3 flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[#6E6E73]">
                        Tarifa (MXN)
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={tier.priceMxn}
                        onChange={(e) =>
                          setConfigDraft((prev) => ({
                            ...prev,
                            distanceTiers: prev.distanceTiers.map((item, i) =>
                              i === index
                                ? {
                                    ...item,
                                    priceMxn: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                      />
                    </label>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={configDraft.distanceTiers.length <= 1}
                        aria-label={`Eliminar rango ${tier.label}`}
                        onClick={() =>
                          setConfigDraft((prev) => ({
                            ...prev,
                            distanceTiers: prev.distanceTiers.filter(
                              (_, i) => i !== index
                            ),
                          }))
                        }
                        className="w-11 h-11 inline-flex items-center justify-center rounded-[10px] border border-[#D2D2D7] text-[#6E6E73] hover:text-[#C81E1E] hover:bg-[#FEF2F2] disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-[12px] bg-[#FFFBEB] px-4 py-3 text-[12px] text-[#92400E] leading-relaxed">
                Regla automática al superar {configDraft.tapachulaMaxAutoKm} km: el sistema oculta el costo de envío y el botón de pago automático, mostrando exclusivamente el botón <strong>Contactar al vendedor</strong>.
              </div>
            </article>

            {/* Bloque 3: Servicio de reparación */}
            <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
              <header className="flex items-center gap-2.5 border-b border-[#E5E5EA] pb-4">
                <Wrench className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                    3. Servicio de reparación Apple (MXN)
                  </h3>
                  <p className="text-[12px] text-[#6E6E73]">
                    Precios de mano de obra opcional por categoría de repuesto.
                  </p>
                </div>
              </header>

              <label className="flex items-center justify-between gap-3 rounded-[14px] bg-[#F5F5F7] p-4 cursor-pointer">
                <span className="text-[14px] font-semibold text-[#1D1D1F]">
                  Ofrecer servicio de instalación en ficha y bolsa
                </span>
                <input
                  type="checkbox"
                  checked={configDraft.repairServiceEnabled}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      repairServiceEnabled: e.target.checked,
                    }))
                  }
                  className="w-5 h-5 accent-[#0071E3] cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Nombre del servicio
                  </span>
                  <input
                    type="text"
                    value={configDraft.repairServiceTitle}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        repairServiceTitle: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Sede del taller
                  </span>
                  <input
                    type="text"
                    value={configDraft.repairWorkshopLocation}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        repairWorkshopLocation: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    'Pantalla OLED',
                    'Tapa trasera',
                    'Batería',
                    'Flex de carga',
                  ] as Category[]
                ).map((cat) => (
                  <label key={cat} className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-[#6E6E73]">
                      Instalación {cat} (MXN)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={configDraft.repairPricesByCategory[cat]}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          repairPricesByCategory: {
                            ...prev.repairPricesByCategory,
                            [cat]: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                    />
                  </label>
                ))}
              </div>
            </article>

            {/* Bloque 4: Garantía y contacto del vendedor */}
            <article className="bg-white rounded-[18px] p-6 flex flex-col gap-5">
              <header className="flex items-center gap-2.5 border-b border-[#E5E5EA] pb-4">
                <ShieldAlert className="w-5 h-5 text-[#B45309]" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                    4. Política de garantía y contacto directo
                  </h3>
                  <p className="text-[12px] text-[#6E6E73]">
                    Visible en catálogo, ficha de producto, bolsa, pago y guía de cuenta.
                  </p>
                </div>
              </header>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[#6E6E73]">
                  Aviso de pantallas instaladas sin garantía
                </span>
                <textarea
                  rows={3}
                  value={configDraft.installedScreenWarrantyNotice}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      installedScreenWarrantyNotice: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[#6E6E73]">
                  Texto de garantía en piezas sin instalar
                </span>
                <textarea
                  rows={2}
                  value={configDraft.warrantyGeneralText}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      warrantyGeneralText: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Nombre comercial
                  </span>
                  <input
                    type="text"
                    value={configDraft.sellerName}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        sellerName: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    Teléfono visible
                  </span>
                  <div className="relative">
                    <Phone
                      className="w-4 h-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={configDraft.sellerPhone}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          sellerPhone: e.target.value,
                        }))
                      }
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    WhatsApp (solo dígitos)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={configDraft.sellerWhatsappNumber}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        sellerWhatsappNumber: e.target.value.replace(/\D/g, ''),
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[13px] font-mono text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                  />
                </label>
              </div>
            </article>
          </div>

          {configError && (
            <p
              role="alert"
              className="text-[13px] font-medium text-[#C81E1E] bg-[#FEF2F2] px-4 py-3 rounded-[14px]"
            >
              {configError}
            </p>
          )}

          {configFeedback && (
            <p
              role="status"
              aria-live="polite"
              className="text-[13px] font-medium text-[#15803D] bg-[#F0FDF4] px-4 py-3 rounded-[14px]"
            >
              {configFeedback}
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white rounded-[18px] p-5">
            <button
              type="button"
              onClick={() => {
                setConfigDraft(INITIAL_STORE_CONFIG);
                onUpdateStoreConfig(INITIAL_STORE_CONFIG);
                setConfigError(null);
                setConfigFeedback('Valores predeterminados restaurados');
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-full border border-[#D2D2D7] bg-white hover:bg-[#F5F5F7] text-[14px] font-medium text-[#1D1D1F] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Restaurar valores base</span>
            </button>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-2.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Guardar configuración</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
