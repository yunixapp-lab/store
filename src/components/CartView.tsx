import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  CartItem,
  CatalogCartPart,
  OrderRecord,
  Product,
  RepairAssessment,
  ShippingDeliveryMethod,
  StoreConfig,
  SCREEN_TECHNOLOGY_LABELS,
} from '../types';
import { formatMxn } from '../utils/currency';
import { getSmartRecommendations } from '../utils/recommendations';
import {
  buildSellerContactHref,
  calculateDistanceShipping,
  calculateExpress24hCost,
  calculateUserDeliveryDistance,
} from '../utils/shipping';
import { ProductImage } from './ProductImage';
import { catalogCartPartToProduct } from '../utils/catalogCart';
import { RecommendationStrip } from './RecommendationStrip';

interface CartViewProps {
  items: CartItem[];
  products: Product[];
  orders: OrderRecord[];
  recentProductIds: string[];
  storeConfig: StoreConfig;
  deliveryMethod: ShippingDeliveryMethod;
  distanceKm: number;
  onChangeDeliveryMethod: (method: ShippingDeliveryMethod) => void;
  onChangeDistanceKm: (km: number) => void;
  onUpdateQty: (productId: string, quantity: number) => void;
  onToggleRepair: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
  onAddToCart: (
    productId: string,
    quantity?: number,
    withRepair?: boolean
  ) => boolean;
  onSelectProduct: (productId: string) => void;
  onProceedToCheckout: () => void;
  onGoToCatalog: () => void;
}

export function CartView({
  items,
  products,
  orders,
  recentProductIds,
  storeConfig,
  deliveryMethod,
  distanceKm,
  onChangeDeliveryMethod,
  onChangeDistanceKm,
  onUpdateQty,
  onToggleRepair,
  onRemoveItem,
  onAddToCart,
  onSelectProduct,
  onProceedToCheckout,
  onGoToCatalog,
}: CartViewProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [geoFeedback, setGeoFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDetectLocation = async () => {
    setIsLocating(true);
    setGeoFeedback(null);
    try {
      const result = await calculateUserDeliveryDistance(storeConfig);
      onChangeDistanceKm(result.distanceKm);
      const roadNote =
        result.source === 'navigation' ? 'por ruta vial' : 'por distancia lineal';
      setGeoFeedback({
        type: 'success',
        message: `Ubicación detectada a ${result.distanceKm} km (${roadNote}) desde ${storeConfig.storeOriginAddress}.`,
      });
    } catch (err) {
      setGeoFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo obtener la ubicación satelital.',
      });
    } finally {
      setIsLocating(false);
    }
  };

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId) ??
        (item.catalogPart ? catalogCartPartToProduct(item.catalogPart, item.productId) : null);
      if (!product) return null;
      const isUnavailable = item.catalogPart
        ? !item.catalogPart.availableAtSelection
        : !product.published || product.stock <= 0;
      const exceedsStock = !isUnavailable && item.quantity > product.stock;
      const repairUnitPrice =
        storeConfig.repairServiceEnabled && item.withRepair
          ? storeConfig.repairPricesByCategory[product.category] ?? 0
          : 0;
      return {
        ...item,
        product,
        isUnavailable,
        exceedsStock,
        repairUnitPrice,
      };
    })
    .filter(
      (
        entry
      ): entry is {
        productId: string;
        quantity: number;
        withRepair?: boolean;
        repairAssessment?: RepairAssessment;
        catalogPart?: CatalogCartPart;
        product: Product;
        isUnavailable: boolean;
        exceedsStock: boolean;
        repairUnitPrice: number;
      } => entry !== null
    );

  const hasIssues = resolvedItems.some(
    (item) => item.isUnavailable || item.exceedsStock
  );

  const validItems = resolvedItems.filter((item) => !item.isUnavailable);
  const totalCount = validItems.reduce(
    (acc, item) => acc + Math.min(item.quantity, item.product.stock),
    0
  );
  const partsSubtotal = validItems.reduce(
    (acc, item) =>
      acc + item.product.price * Math.min(item.quantity, item.product.stock),
    0
  );
  const repairSubtotal = validItems.reduce(
    (acc, item) =>
      acc + item.repairUnitPrice * Math.min(item.quantity, item.product.stock),
    0
  );
  const merchandiseSubtotal = partsSubtotal + repairSubtotal;
  const hasScreenItem = validItems.some(
    (item) => item.product.category === 'Pantalla OLED'
  );

  const activeDeliveryMethod: ShippingDeliveryMethod =
    deliveryMethod === 'tapachula_1h' && storeConfig.tapachula1hEnabled
      ? 'tapachula_1h'
      : 'express_24h';

  const express24hQuote = useMemo(
    () => calculateExpress24hCost(merchandiseSubtotal, storeConfig),
    [merchandiseSubtotal, storeConfig]
  );

  const distanceQuote = useMemo(
    () =>
      calculateDistanceShipping(
        distanceKm,
        storeConfig,
        merchandiseSubtotal
      ),
    [distanceKm, storeConfig, merchandiseSubtotal]
  );

  const requiresSellerContact =
    activeDeliveryMethod === 'tapachula_1h' &&
    distanceQuote.requiresSellerContact;

  const shippingCost =
    activeDeliveryMethod === 'express_24h'
      ? express24hQuote.costMxn
      : distanceQuote.priceMxn ?? 0;

  const estimatedTotal = merchandiseSubtotal + shippingCost;

  const sellerContactMessage = useMemo(() => {
    const summaryLines = validItems
      .map(
        (item) =>
          `${item.quantity}x ${item.product.name}${
            item.withRepair ? ' (+ reparación)' : ''
          }`
      )
      .join(', ');
    return `Hola ${storeConfig.sellerName}, requiero cotizar envío en Tapachula a ${distanceKm} km para: ${summaryLines}.`;
  }, [validItems, distanceKm, storeConfig.sellerName]);

  const sellerContactHref = useMemo(
    () => buildSellerContactHref(storeConfig, sellerContactMessage),
    [storeConfig, sellerContactMessage]
  );

  const cartRecommendations = useMemo(
    () =>
      getSmartRecommendations({
        products,
        cartItems: items,
        orders,
        recentProductIds,
        expressThresholdMxn: storeConfig.express24hFreeThresholdMxn,
        limit: 2,
      }),
    [
      products,
      items,
      orders,
      recentProductIds,
      storeConfig.express24hFreeThresholdMxn,
    ]
  );

  return (
    <div className="flex flex-col gap-8 pb-10">
      {/* Bag Heading */}
      <div className="flex flex-col gap-3 border-b border-[#E5E5EA] pb-5">
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToCatalog}
            aria-label="Volver a la tienda"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-headline text-[32px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
              Revisa tu bolsa.
            </h1>
            <p className="text-[15px] text-[#6E6E73] tabular-nums">
              {totalCount === 1
                ? '1 artículo · Envío 24 h o en 1 hora en Tapachula'
                : `${totalCount} artículos · Envío 24 h o en 1 hora en Tapachula`}
            </p>
          </div>
        </div>

        <div className="md:hidden flex flex-col gap-1">
          <h1 className="font-headline text-[28px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
            Revisa tu bolsa.
          </h1>
          <p className="text-[14px] text-[#6E6E73] tabular-nums">
            Envío 24 h gratis desde {formatMxn(storeConfig.express24hFreeThresholdMxn)} o entrega en 1 h en Tapachula.
          </p>
        </div>

        {/* Thin 4px Express Free Shipping Progress Bar */}
        {resolvedItems.length > 0 &&
          storeConfig.express24hEnabled &&
          activeDeliveryMethod === 'express_24h' && (
            <div className="flex flex-col gap-2 pt-1 max-w-2xl">
              <div className="flex items-center gap-2 text-[13px] font-medium">
                {express24hQuote.isFree ? (
                  <>
                    <BadgeCheck
                      className="w-4 h-4 shrink-0 text-[#008009]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="text-[#15803D]">
                      Envío en 24 horas sin costo desbloqueado
                    </span>
                  </>
                ) : (
                  <>
                    <Truck
                      className="w-4 h-4 shrink-0 text-[#0071E3]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="text-[#1D1D1F] tabular-nums">
                      Te faltan {formatMxn(express24hQuote.remainingForFree)} para
                      Envío en 24 horas gratis
                    </span>
                  </>
                )}
              </div>

              <div className="w-full h-1 rounded-full bg-[#E5E5EA] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${express24hQuote.progressPct}%` }}
                  transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
                  className={`h-full rounded-full ${
                    express24hQuote.isFree ? 'bg-[#008009]' : 'bg-[#0071E3]'
                  }`}
                />
              </div>
            </div>
          )}
      </div>

      {resolvedItems.length === 0 ? (
        <div className="w-full max-w-lg mx-auto bg-white rounded-[18px] p-10 text-center flex flex-col items-center gap-4">
          <ShoppingBag className="w-10 h-10 text-[#66666D]" strokeWidth={1.5} aria-hidden="true" />
          <div className="flex flex-col gap-1.5">
            <p className="text-[20px] font-semibold text-[#1D1D1F]">
              Tu bolsa está vacía
            </p>
            <p className="text-[15px] text-[#6E6E73]">
              Explora la tienda para agregar pantallas OLED, baterías o tapas para iPhone.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="inline-flex items-center justify-center min-h-[48px] px-7 py-3 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer"
          >
            Explorar tienda
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Bag Items + Smart Cross-Sell */}
          <section
            aria-label="Artículos en tu bolsa"
            className="lg:col-span-7 flex flex-col gap-4"
          >
            {hasScreenItem && (
              <div
                role="note"
                className="flex items-start gap-3 px-4 py-3.5 rounded-[16px] bg-[#FFFBEB] text-[#92400E] text-[13px] leading-relaxed"
              >
                <AlertTriangle
                  className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[#B45309]">
                    Aviso sobre pantallas:
                  </strong>{' '}
                  {storeConfig.installedScreenWarrantyNotice}
                </span>
              </div>
            )}

            <AnimatePresence mode="popLayout" initial={false}>
              {resolvedItems.map(
                ({
                  product,
                  quantity,
                  withRepair,
                  repairAssessment,
                  catalogPart,
                  repairUnitPrice,
                  isUnavailable,
                  exceedsStock,
                }) => {
                  const effectiveQty = isUnavailable
                    ? 0
                    : Math.min(quantity, product.stock);
                  const categoryRepairFee =
                    storeConfig.repairPricesByCategory[product.category] ?? 0;
                  const lineTotal =
                    (product.price + repairUnitPrice) * effectiveQty;
                  const maxQty = Math.max(0, Math.min(20, product.stock));

                  return (
                    <motion.article
                      key={product.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                      className={`w-full bg-white rounded-[18px] p-5 flex flex-col gap-3.5 ${
                        isUnavailable || exceedsStock
                          ? 'ring-1 ring-[#C81E1E]/40'
                          : ''
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        {catalogPart ? (
                          <div aria-hidden="true" className="w-24 h-24 rounded-[12px] bg-[#F5F5F7] p-2 shrink-0 overflow-hidden flex items-center justify-center">
                            <ProductImage
                              src={product.gallery[0]?.src ?? ''}
                              alt={product.name}
                              fallbackLabel={product.brand}
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product.id)}
                            aria-label={`Ver ${product.name}`}
                            className="w-24 h-24 rounded-[12px] bg-[#F5F5F7] p-2 shrink-0 overflow-hidden flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                          >
                            <ProductImage
                              src={product.gallery[0]?.src ?? ''}
                              alt={product.name}
                              fallbackLabel={product.brand}
                            />
                          </button>
                        )}

                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-2">
                            {catalogPart ? (
                              <h2 className="text-[17px] leading-snug font-semibold text-[#1D1D1F]">{product.name}</h2>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectProduct(product.id)}
                                className="text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-md"
                              >
                                <h2 className="text-[17px] leading-snug font-semibold text-[#1D1D1F] hover:text-[#0066CC] transition-colors">
                                  {product.name}
                                </h2>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onRemoveItem(product.id)}
                              aria-label={`Eliminar ${product.name}`}
                              className="inline-flex items-center justify-center w-11 h-11 -mt-1.5 -mr-1.5 rounded-full text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#C81E1E] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </div>

                          <span className="text-[13px] text-[#6E6E73]">
                            {product.deviceModel ? product.deviceModel + ' · ' : product.series ? `${product.series} · ` : ''}
                            {product.screenTechnology ? SCREEN_TECHNOLOGY_LABELS[product.screenTechnology] + ' · ' : ''}
                            {product.shortNote}
                          </span>
                          {catalogPart && (
                            <span className="text-[11px] leading-4 text-[#777780]">
                              Pieza del catálogo · Existencias y compatibilidad se reconfirman antes de procesar el pedido.
                            </span>
                          )}
                          {withRepair && repairAssessment && (
                            <div className="mt-1 rounded-[10px] border border-[#E5E0D7] bg-[#FFFCF6] px-3 py-2 text-[12px] leading-5 text-[#514333]">
                              <p className="font-semibold text-[#3F3020]">
                                {repairAssessment.outcome === 'preliminary_quote'
                                  ? 'Encuesta completada · Cotización preliminar'
                                  : 'Encuesta completada · Revisión previa'}
                              </p>
                              <p>{repairAssessment.screenTechnology
                                ? 'Tipo elegido: ' + SCREEN_TECHNOLOGY_LABELS[repairAssessment.screenTechnology]
                                : repairAssessment.preference === 'budget_daily_use'
                                  ? 'Preferencia: opción económica para uso ligero.'
                                  : repairAssessment.preference === 'not_sure'
                                    ? 'Preferencia: solicita orientación antes de elegir.'
                                    : 'Preferencia: pantalla con calidad visual cercana a la original.'}</p>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-3 pt-2 flex-wrap">
                            <div className="flex flex-col">
                              <span className="text-[18px] font-semibold text-[#1D1D1F] tabular-nums">
                                {formatMxn(lineTotal)}
                              </span>
                              {withRepair && repairUnitPrice > 0 && (
                                <span className="text-[12px] text-[#0066CC] tabular-nums">
                                  Incluye reparación (+{formatMxn(repairUnitPrice * effectiveQty)})
                                </span>
                              )}
                            </div>

                            {!isUnavailable && (catalogPart ? (
                              <span className="inline-flex min-h-10 items-center rounded-[10px] bg-[#F5F5F7] px-3 text-[12px] font-semibold text-[#55555D]">1 pieza</span>
                            ) : (
                              <div className="inline-flex items-center border border-[#D2D2D7] rounded-[12px] bg-white overflow-hidden">
                                <button
                                  type="button"
                                  aria-label="Disminuir cantidad"
                                  disabled={quantity <= 1}
                                  onClick={() =>
                                    onUpdateQty(
                                      product.id,
                                      Math.max(1, quantity - 1)
                                    )
                                  }
                                  className="inline-flex items-center justify-center w-11 h-11 text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                                >
                                  <Minus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                                <span className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums min-w-9 text-center">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Aumentar cantidad"
                                  disabled={quantity >= maxQty}
                                  onClick={() =>
                                    onUpdateQty(
                                      product.id,
                                      Math.min(maxQty, quantity + 1)
                                    )
                                  }
                                  className="inline-flex items-center justify-center w-11 h-11 text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                                >
                                  <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Optional Repair Add-on Toggle in Bag */}
                      {!isUnavailable &&
                        storeConfig.repairServiceEnabled &&
                        categoryRepairFee > 0 && (
                          <label
                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[12px] border text-[13px] cursor-pointer transition-colors ${
                              withRepair
                                ? 'border-[#0071E3] bg-[#F0F7FF]'
                                : 'border-[#E5E5EA] bg-[#F5F5F7]/70 hover:bg-[#F5F5F7]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={Boolean(withRepair)}
                                onChange={() => onToggleRepair(product.id)}
                                className="w-4 h-4 accent-[#0071E3] shrink-0"
                              />
                              <Wrench
                                className="w-4 h-4 text-[#0071E3] shrink-0"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-[#1D1D1F]">
                                Incluir servicio de reparación ({storeConfig.repairWorkshopLocation})
                              </span>
                            </span>
                            <span className="font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                              +{formatMxn(categoryRepairFee)} c/u
                            </span>
                          </label>
                        )}

                      {isUnavailable && (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <AlertTriangle
                              className="w-4 h-4 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>
                              {!product.published
                                ? 'Producto pausado por la tienda'
                                : 'Sin stock disponible actualmente'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            className="underline font-semibold cursor-pointer"
                          >
                            Quitar de la bolsa
                          </button>
                        </div>
                      )}

                      {exceedsStock && (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FFFBEB] text-[#B45309] text-[13px] font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <AlertTriangle
                              className="w-4 h-4 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>
                              Solo quedan {product.stock} unidades disponibles.
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(product.id, product.stock)
                            }
                            className="underline font-semibold cursor-pointer"
                          >
                            Ajustar a {product.stock}
                          </button>
                        </div>
                      )}
                    </motion.article>
                  );
                }
              )}
            </AnimatePresence>

            <RecommendationStrip
              title="Completa tu reparación"
              subtitle={
                express24hQuote.isFree
                  ? 'Envío en 24 horas gratis activo · Suma otra refacción compatible.'
                  : `Suma ${formatMxn(express24hQuote.remainingForFree)} más para Envío en 24 horas gratis.`
              }
              recommendations={cartRecommendations}
              storeConfig={storeConfig}
              onSelectProduct={onSelectProduct}
              onAddToCart={onAddToCart}
            />
          </section>

          {/* Isolated Financial Summary & Distance Shipping Calculator */}
          <section
            aria-label="Resumen financiero y cálculo de envío"
            className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4"
          >
            <article className="w-full bg-white rounded-[18px] p-6 flex flex-col gap-5 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
              <header>
                <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                  Resumen del pedido
                </h2>
              </header>

              {/* Shipping Mode & Tapachula Distance Calculator */}
              <div className="flex flex-col gap-3 border-b border-[#E5E5EA] pb-4">
                <span className="text-[12px] uppercase tracking-[0.04em] font-semibold text-[#66666D]">
                  Modalidad de envío
                </span>

                <div className="flex flex-col gap-2">
                  {storeConfig.express24hEnabled && (
                    <label
                      className={`flex items-center justify-between gap-3 p-3 rounded-[12px] border cursor-pointer transition-colors ${
                        activeDeliveryMethod === 'express_24h'
                          ? 'border-[#0071E3] bg-[#F0F7FF]'
                          : 'border-[#D2D2D7] bg-white hover:bg-[#F5F5F7]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="cart_delivery_method"
                          checked={activeDeliveryMethod === 'express_24h'}
                          onChange={() => onChangeDeliveryMethod('express_24h')}
                          className="w-4 h-4 accent-[#0071E3]"
                        />
                        <Truck className="w-4 h-4 text-[#0071E3] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="flex flex-col">
                          <span className="text-[14px] font-semibold text-[#1D1D1F]">
                            {storeConfig.express24hLabel}
                          </span>
                          <span className="text-[12px] text-[#6E6E73]">
                            Gratis desde {formatMxn(storeConfig.express24hFreeThresholdMxn)}
                          </span>
                        </span>
                      </span>
                      <span className="text-[13px] font-semibold tabular-nums shrink-0 text-[#1D1D1F]">
                        {express24hQuote.isFree
                          ? 'Gratis'
                          : formatMxn(express24hQuote.costMxn)}
                      </span>
                    </label>
                  )}

                  {storeConfig.tapachula1hEnabled && (
                    <div
                      className={`rounded-[12px] border transition-colors ${
                        activeDeliveryMethod === 'tapachula_1h'
                          ? 'border-[#0071E3] bg-[#F0F7FF]/60'
                          : 'border-[#D2D2D7] bg-white'
                      }`}
                    >
                      <label className="flex items-center justify-between gap-3 p-3 cursor-pointer">
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="cart_delivery_method"
                            checked={activeDeliveryMethod === 'tapachula_1h'}
                            onChange={() => onChangeDeliveryMethod('tapachula_1h')}
                            className="w-4 h-4 accent-[#0071E3]"
                          />
                          <Clock className="w-4 h-4 text-[#0071E3] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="flex flex-col">
                            <span className="text-[14px] font-semibold text-[#1D1D1F]">
                              {storeConfig.tapachula1hLabel}
                            </span>
                            <span className="text-[12px] text-[#6E6E73]">
                              {distanceQuote.isFreeThreshold
                                ? `Gratis por compra mayor a ${formatMxn(storeConfig.express24hFreeThresholdMxn)}`
                                : 'Calculado según distancia en km'}
                            </span>
                          </span>
                        </span>
                        <span className="text-[13px] font-semibold tabular-nums shrink-0 text-[#1D1D1F]">
                          {distanceQuote.requiresSellerContact
                            ? 'Cotizar'
                            : distanceQuote.isFreeThreshold
                              ? 'Gratis'
                              : formatMxn(distanceQuote.priceMxn ?? 0)}
                        </span>
                      </label>

                      {activeDeliveryMethod === 'tapachula_1h' && (
                        <div className="px-3 pb-3 pt-2 border-t border-[#D2D2D7]/70 flex flex-col gap-2.5">
                          {/* Store Reference Origin */}
                          <div className="rounded-[10px] bg-[#F5F5F7] px-3 py-2 text-[12px] text-[#6E6E73] flex flex-col gap-0.5">
                            <span className="font-semibold text-[#1D1D1F]">
                              Punto de despacho en Tapachula:
                            </span>
                            <span>{storeConfig.storeOriginAddress}</span>
                          </div>

                          {/* Automatic GPS Location Button */}
                          <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={isLocating}
                            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[#1D1D1F] hover:bg-black disabled:opacity-60 text-white text-[13px] font-medium transition-colors cursor-pointer"
                          >
                            {isLocating ? (
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <Compass className="w-4 h-4 text-white shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            )}
                            <span>
                              {isLocating
                                ? 'Obteniendo GPS y calculando ruta...'
                                : 'Calcular distancia con mi ubicación (GPS gratis)'}
                            </span>
                          </button>

                          {geoFeedback && (
                            <div
                              role="status"
                              className={`flex items-start gap-2 p-2.5 rounded-[10px] text-[12px] leading-relaxed ${
                                geoFeedback.type === 'success'
                                  ? 'bg-[#F0FDF4] text-[#15803D]'
                                  : 'bg-[#FFFBEB] text-[#92400E]'
                              }`}
                            >
                              {geoFeedback.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                              )}
                              <span>{geoFeedback.message}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5E5EA]">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6E6E73]">
                              <MapPin className="w-3.5 h-3.5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                              <span>Distancia calculada o manual</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0.5"
                                max="100"
                                step="0.5"
                                value={distanceKm}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  onChangeDistanceKm(
                                    Number.isNaN(val) ? 1 : Math.max(0.5, val)
                                  );
                                }}
                                aria-label="Distancia en kilómetros en Tapachula"
                                className="w-20 min-h-[38px] px-2.5 rounded-[8px] bg-white border border-[#D2D2D7] text-[14px] font-semibold text-[#1D1D1F] tabular-nums text-right focus:outline-none focus:border-[#0071E3]"
                              />
                              <span className="text-[13px] font-medium text-[#6E6E73]">
                                km
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {storeConfig.distanceTiers.map((tier) => {
                              const isTierActive =
                                !distanceQuote.requiresSellerContact &&
                                distanceQuote.matchedTier?.id === tier.id;
                              return (
                                <button
                                  key={tier.id}
                                  type="button"
                                  onClick={() => onChangeDistanceKm(tier.maxKm)}
                                  className={`min-h-[38px] px-2.5 py-1.5 rounded-[10px] text-[12px] font-medium tabular-nums text-left transition-colors cursor-pointer ${
                                    isTierActive
                                      ? 'bg-[#1D1D1F] text-white'
                                      : 'bg-white border border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                                  }`}
                                >
                                  {tier.label} · {formatMxn(tier.priceMxn)}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() =>
                                onChangeDistanceKm(
                                  Math.max(12, storeConfig.tapachulaMaxAutoKm + 2)
                                )
                              }
                              className={`min-h-[38px] px-2.5 py-1.5 rounded-[10px] text-[12px] font-medium text-left transition-colors cursor-pointer ${
                                distanceQuote.requiresSellerContact
                                  ? 'bg-[#B45309] text-white'
                                  : 'bg-white border border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                              }`}
                            >
                              Más de {storeConfig.tapachulaMaxAutoKm} km
                            </button>
                          </div>

                          {distanceQuote.requiresSellerContact && (
                            <div className="rounded-[12px] bg-[#FFFBEB] p-3 flex flex-col gap-2.5">
                              <p className="text-[12px] leading-relaxed text-[#92400E] font-medium">
                                {storeConfig.tapachulaOverLimitMessage}
                              </p>
                              <a
                                href={sellerContactHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[#1D1D1F] hover:bg-black text-white text-[13px] font-medium transition-colors"
                              >
                                <MessageCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                <span>Contactar al vendedor</span>
                              </a>
                              <a
                                href={`tel:${storeConfig.sellerPhone.replace(/[^\d+]/g, '')}`}
                                className="inline-flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#0066CC] hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Llamar: {storeConfig.sellerPhone}</span>
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="flex flex-col gap-2.5 border-b border-[#E5E5EA] pb-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[15px] text-[#6E6E73]">
                    Subtotal repuestos
                  </span>
                  <span className="text-[15px] font-medium text-[#1D1D1F] tabular-nums">
                    {formatMxn(partsSubtotal)}
                  </span>
                </div>

                {repairSubtotal > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[15px] text-[#6E6E73]">
                      Servicio de reparación
                    </span>
                    <span className="text-[15px] font-medium text-[#1D1D1F] tabular-nums">
                      {formatMxn(repairSubtotal)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4">
                  <span className="text-[15px] text-[#6E6E73]">
                    {activeDeliveryMethod === 'tapachula_1h'
                      ? `${storeConfig.tapachula1hLabel} (${distanceKm} km)`
                      : storeConfig.express24hLabel}
                  </span>
                  {requiresSellerContact ? (
                    <span className="text-[13px] font-semibold text-[#B45309]">
                      Cotizar con vendedor
                    </span>
                  ) : shippingCost === 0 ? (
                    <span className="text-[14px] font-medium text-[#15803D]">
                      Gratis
                    </span>
                  ) : (
                    <span className="text-[15px] font-medium text-[#1D1D1F] tabular-nums">
                      {formatMxn(shippingCost)}
                    </span>
                  )}
                </div>
              </div>

              {!requiresSellerContact ? (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[17px] font-semibold text-[#1D1D1F]">
                    Total
                  </span>
                  <span className="font-headline text-[22px] font-bold text-[#1D1D1F] tabular-nums">
                    {formatMxn(estimatedTotal)}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[15px] font-semibold text-[#1D1D1F]">
                    Subtotal sin envío
                  </span>
                  <span className="font-headline text-[20px] font-bold text-[#1D1D1F] tabular-nums">
                    {formatMxn(merchandiseSubtotal)}
                  </span>
                </div>
              )}

              {hasIssues && (
                <p
                  role="alert"
                  className="text-[13px] font-medium text-[#C81E1E] bg-[#FEF2F2] px-3.5 py-2.5 rounded-[12px]"
                >
                  Corrige o quita los artículos no disponibles antes de finalizar
                  tu compra.
                </p>
              )}

              <footer className="flex flex-col gap-2 pt-1">
                {requiresSellerContact ? (
                  <a
                    href={sellerContactHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#1D1D1F] text-white hover:bg-black transition-all text-[15px] font-medium"
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Contactar al vendedor</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={hasIssues || totalCount === 0}
                    onClick={onProceedToCheckout}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] text-white hover:bg-[#0077ED] active:scale-[0.99] transition-all text-[16px] font-medium tabular-nums cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
                  >
                    <Lock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Continuar con mi pedido</span>
                  </button>
                )}
              </footer>
            </article>
          </section>
        </div>
      )}
    </div>
  );
}
