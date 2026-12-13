import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import { CartItem, OrderRecord, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getProductPricing } from '../utils/pricing';
import { getSmartRecommendations } from '../utils/recommendations';
import { getProductSlug } from '../utils/slug';
import { getIPhoneModelImageUrl } from '../utils/iphoneImage';
import { ProductImage } from './ProductImage';
import { RecommendationStrip } from './RecommendationStrip';

interface ProductDetailViewProps {
  product: Product;
  products: Product[];
  cartItems: CartItem[];
  orders: OrderRecord[];
  recentProductIds: string[];
  cartQuantity: number;
  storeConfig: StoreConfig;
  onBack: () => void;
  onSelectProduct: (productId: string) => void;
  onAddToCart: (
    productId: string,
    quantity: number,
    withRepair?: boolean
  ) => boolean;
  onGoToCart: () => void;
}

export function ProductDetailView({
  product,
  products,
  cartItems,
  orders,
  recentProductIds,
  cartQuantity,
  storeConfig,
  onBack,
  onSelectProduct,
  onAddToCart,
  onGoToCart,
}: ProductDetailViewProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [withRepair, setWithRepair] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [showBagLink, setShowBagLink] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const remainingAddable = Math.max(0, product.stock - cartQuantity);
  const maxQty = Math.min(20, remainingAddable);
  const isAvailable = product.published && product.stock > 0;
  const isLowStock = isAvailable && product.stock <= 3;
  const canAdd = isAvailable && remainingAddable > 0;

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
    setWithRepair(false);
    setJustAdded(false);
    setShowBagLink(false);
  }, [product.id]);

  useEffect(() => {
    if (maxQty > 0 && quantity > maxQty) {
      setQuantity(maxQty);
    }
  }, [maxQty, quantity]);

  const uniqueGallery = useMemo(() => {
    const seenSources = new Set<string>();
    return product.gallery.filter((image) => {
      const source = getIPhoneModelImageUrl(image.alt, product.name) ?? image.src;
      if (seenSources.has(source)) return false;
      seenSources.add(source);
      return true;
    });
  }, [product.gallery, product.name]);
  const currentAsset = uniqueGallery[selectedImageIdx] ?? uniqueGallery[0];
  const repairUnitPrice = storeConfig.repairServiceEnabled
    ? storeConfig.repairPricesByCategory[product.category] ?? 0
    : 0;
  const activeUnitTotal =
    product.price + (withRepair && storeConfig.repairServiceEnabled ? repairUnitPrice : 0);

  const complementaryRecommendations = useMemo(
    () =>
      getSmartRecommendations({
        products,
        cartItems,
        orders,
        recentProductIds,
        expressThresholdMxn: storeConfig.express24hFreeThresholdMxn,
        currentProductId: product.id,
        limit: 2,
      }),
    [
      products,
      cartItems,
      orders,
      recentProductIds,
      storeConfig.express24hFreeThresholdMxn,
      product.id,
    ]
  );

  const handleAdd = () => {
    if (!canAdd) return;
    const added = onAddToCart(
      product.id,
      quantity,
      withRepair && storeConfig.repairServiceEnabled
    );
    if (!added) return;
    setQuantity(1);
    setJustAdded(true);
    setShowBagLink(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  return (
    <div className="flex flex-col gap-8 pb-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center justify-between gap-2"
      >
        <ol className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-[#6E6E73]">
          <li>
            <a
              href="/"
              onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onBack();
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 rounded-full text-[#0066CC] hover:underline font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Tienda</span>
            </a>
          </li>
          <li aria-hidden="true" className="text-[#66666D]">
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </li>
          <li>{product.series ?? 'Apple'}</li>
          <li aria-hidden="true" className="text-[#66666D]">
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </li>
          <li
            aria-current="page"
            className="text-[#1D1D1F] font-medium text-pretty"
          >
            {product.name}
          </li>
        </ol>

        <span className="hidden sm:inline-flex font-mono text-[12px] text-[#66666D]">
          /repuesto/{getProductSlug(product)}
        </span>
      </nav>

      {/* Apple Buy 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Sticky High-Clarity Gallery */}
        <section
          aria-label="Galería del repuesto"
          className="lg:col-span-6 flex flex-col gap-4 lg:sticky lg:top-20"
        >
          <div className="w-full aspect-square bg-transparent rounded-[24px] overflow-hidden flex items-center justify-center p-2 md:p-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${currentAsset?.src ?? ''}-${selectedImageIdx}`}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                className="w-full h-full flex items-center justify-center"
              >
                <ProductImage
                  src={currentAsset?.src ?? ''}
                  alt={currentAsset?.alt ?? product.name}
                  fallbackLabel={product.name}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {uniqueGallery.length > 1 && (
            <div
              className="grid grid-cols-4 gap-3"
              role="group"
              aria-label="Miniaturas de la galería"
            >
              {uniqueGallery.map((img, index) => {
                const selected = index === selectedImageIdx;
                return (
                  <button
                    key={img.src + index}
                    type="button"
                    aria-pressed={selected}
                    aria-label={img.alt}
                    onClick={() => setSelectedImageIdx(index)}
                    className={`aspect-square rounded-[14px] bg-transparent p-2 overflow-hidden cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                      selected
                        ? 'border-2 border-[#0071E3]'
                        : 'border border-[#D2D2D7] hover:border-[#86868B]'
                    }`}
                  >
                    <ProductImage
                      src={img.src}
                      alt={img.alt}
                      fallbackLabel={`Vista ${index + 1}`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Configurator / Buy Box + Clean Specs Table */}
        <div className="lg:col-span-6 flex flex-col gap-8">
          <section aria-label="Información de precio y compra">
            <article className="w-full bg-white rounded-[24px] p-6 md:p-8 flex flex-col gap-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
              <div className="flex flex-col gap-2">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#66666D]">
                  {product.series ? `COMPATIBLE CON IPHONE · ${product.series}` : 'COMPATIBLE CON IPHONE'} ·{' '}
                  {product.category}
                </span>
                <h1 className="font-headline text-[28px] md:text-[32px] leading-[1.15] font-bold text-[#1D1D1F] tracking-[-0.022em] text-balance">
                  {product.name}
                </h1>
                <p className="text-[15px] text-[#6E6E73] leading-relaxed">
                  {product.shortNote}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {(() => {
                    const pricing = getProductPricing(product, storeConfig);
                    return pricing.hasDiscount ? (
                      <div className="flex flex-col">
                        <span className="text-[14px] text-[#66666D] line-through tabular-nums">
                          de {formatMxn(pricing.originalPrice)}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-headline text-[26px] md:text-[28px] font-semibold text-[#1D1D1F] tabular-nums">
                            a {formatMxn(pricing.salePrice)}
                          </span>
                          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FEF2F2] text-[#C81E1E] text-[12px] font-bold tabular-nums">
                            {pricing.discountPercent}% DESCUENTO
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="font-headline text-[26px] md:text-[28px] font-semibold text-[#1D1D1F] tabular-nums">
                        {formatMxn(product.price)}
                      </span>
                    );
                  })()}

                  {!product.published ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
                    >
                      <AlertCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Pausado en tienda</span>
                    </span>
                  ) : isLowStock ? (
                    <span
                      role="status"
                      className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFFBEB] text-[#B45309] text-[13px] font-medium tabular-nums"
                    >
                      Stock bajo ({product.stock} uds.)
                    </span>
                  ) : isAvailable ? (
                    <span
                      role="status"
                      className="inline-flex items-center px-3 py-1 rounded-full bg-[#F0FDF4] text-[#15803D] text-[13px] font-medium tabular-nums"
                    >
                      Disponible ({product.stock} uds.)
                    </span>
                  ) : (
                    <span
                      role="status"
                      className="inline-flex items-center px-3 py-1 rounded-full bg-[#F5F5F7] text-[#6E6E73] text-[13px] font-medium"
                    >
                      Agotado
                    </span>
                  )}
                </div>
              </div>

              {cartQuantity > 0 && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[12px] bg-[#F5F5F7] text-[#1D1D1F] text-[14px] font-medium">
                  <span>Ya tienes {cartQuantity} en tu bolsa</span>
                  <button
                    type="button"
                    onClick={onGoToCart}
                    className="inline-flex items-center gap-0.5 font-medium text-[#0066CC] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>Ver bolsa</span>
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <span className="text-[15px] font-medium text-[#1D1D1F]">
                  Cantidad
                </span>

                <div className="inline-flex items-center border border-[#D2D2D7] rounded-[12px] bg-white overflow-hidden">
                  <button
                    type="button"
                    aria-label="Disminuir cantidad"
                    disabled={!canAdd || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="inline-flex items-center justify-center w-11 h-11 text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                  >
                    <Minus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <span className="text-[16px] font-semibold text-[#1D1D1F] tabular-nums min-w-[44px] text-center">
                    {canAdd ? quantity : 0}
                  </span>

                  <button
                    type="button"
                    aria-label="Aumentar cantidad"
                    disabled={!canAdd || quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="inline-flex items-center justify-center w-11 h-11 text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Optional Repair / Installation Service Toggle */}
              {storeConfig.repairServiceEnabled && repairUnitPrice > 0 && (
                <label
                  className={`flex items-start justify-between gap-3 p-4 rounded-[14px] border transition-colors cursor-pointer ${
                    withRepair
                      ? 'border-[#0071E3] bg-[#F0F7FF]'
                      : 'border-[#D2D2D7] bg-[#F5F5F7]/70 hover:bg-[#F5F5F7]'
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={withRepair}
                      onChange={(e) => setWithRepair(e.target.checked)}
                      className="w-5 h-5 mt-0.5 accent-[#0071E3] shrink-0"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-[14px] font-semibold text-[#1D1D1F]">
                        Agregar servicio de reparación ({product.category})
                      </span>
                      <span className="text-[12px] text-[#6E6E73]">
                        Instalación en taller {storeConfig.repairWorkshopLocation} con prueba de funcionamiento.
                      </span>
                    </span>
                  </span>
                  <span className="text-[14px] font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                    +{formatMxn(repairUnitPrice)}
                  </span>
                </label>
              )}

              {/* Primary Add to Bag CTA */}
              <div className="flex flex-col gap-3">
                <motion.button
                  type="button"
                  whileTap={canAdd ? { scale: 0.99 } : undefined}
                  disabled={!canAdd}
                  onClick={handleAdd}
                  className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] text-white transition-colors duration-200 text-[16px] font-medium tabular-nums cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 ${
                    justAdded
                      ? 'bg-[#15803D]'
                      : 'bg-[#0071E3] hover:bg-[#0077ED]'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Agregado a tu bolsa</span>
                    </>
                  ) : (
                    <span>
                      {!product.published
                        ? 'Producto no disponible'
                        : product.stock === 0
                          ? 'Sin stock disponible'
                          : remainingAddable === 0
                            ? 'Stock máximo en bolsa'
                            : `Agregar a la bolsa · ${formatMxn(
                                activeUnitTotal * quantity
                              )}`}
                    </span>
                  )}
                </motion.button>

                {showBagLink && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-wrap items-center justify-center gap-3 text-[14px] font-medium text-[#15803D]"
                  >
                    <span>Listo en tu bolsa</span>
                    <button
                      type="button"
                      onClick={onGoToCart}
                      className="inline-flex items-center gap-0.5 text-[#0066CC] hover:underline cursor-pointer"
                    >
                      <span>Revisar bolsa</span>
                      <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Installed Screen Non-Warranty Notice */}
              <div
                role="note"
                className="flex items-start gap-2.5 px-4 py-3 rounded-[12px] bg-[#FFFBEB] text-[#92400E] text-[13px] leading-relaxed"
              >
                <AlertTriangle
                  className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[#B45309]">
                    Política de garantía:
                  </strong>{' '}
                  {storeConfig.installedScreenWarrantyNotice}
                </span>
              </div>

              {/* Vertical Trust Benefits List */}
              <ul className="flex flex-col gap-3 pt-4 border-t border-[#E5E5EA]">
                {storeConfig.tapachula1hEnabled && (
                  <li className="flex items-center gap-3 text-[14px] text-[#1D1D1F]">
                    <Clock className="w-[18px] h-[18px] text-[#0071E3] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {storeConfig.tapachula1hLabel} desde{' '}
                      <span className="font-semibold tabular-nums">
                        {formatMxn(storeConfig.distanceTiers[0]?.priceMxn ?? 50)}
                      </span>{' '}
                      según distancia
                    </span>
                  </li>
                )}
                {storeConfig.express24hEnabled && (
                  <li className="flex items-center gap-3 text-[14px] text-[#1D1D1F]">
                    <Truck className="w-[18px] h-[18px] text-[#008009] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span className="tabular-nums">
                      {storeConfig.express24hLabel} (gratis desde{' '}
                      {formatMxn(storeConfig.express24hFreeThresholdMxn)})
                    </span>
                  </li>
                )}
                <li className="flex items-center gap-3 text-[14px] text-[#1D1D1F]">
                  <ShieldCheck className="w-[18px] h-[18px] text-[#0071E3] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>{storeConfig.warrantyGeneralText}</span>
                </li>
                <li className="flex items-center gap-3 text-[14px] text-[#1D1D1F]">
                  <Wrench className="w-[18px] h-[18px] text-[#6E6E73] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>Si contratas instalación, Tapachula Store realiza pruebas funcionales antes de entregar el equipo.</span>
                </li>
              </ul>
            </article>
          </section>

          {/* Clean Technical Specs Table */}
          <section
            aria-label="Especificaciones técnicas"
            className="flex flex-col gap-3 px-1"
          >
            <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
              Especificaciones técnicas
            </h2>

            <dl className="divide-y divide-[#E5E5EA] border-t border-b border-[#E5E5EA]">
              {product.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4"
                >
                  <dt className="sm:col-span-4 text-[14px] font-medium text-[#6E6E73]">
                    {spec.label}
                  </dt>
                  <dd className="sm:col-span-8 text-[14px] font-medium text-[#1D1D1F] leading-relaxed">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Subtle Installation Note */}
          <section aria-label="Recomendación de instalación">
            <div
              role="note"
              className="w-full flex items-start gap-3.5 p-5 rounded-[18px] bg-[#FFFBEB] text-[#B45309]"
            >
              <Wrench className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <h2 className="text-[15px] font-semibold text-[#B45309]">
                  Recomendación técnica de instalación
                </h2>
                <p className="text-[14px] leading-relaxed text-[#92400E]">
                  {product.installationTip}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Complementary Smart Upsells */}
      <RecommendationStrip
        title="Completa tu reparación"
        subtitle="Repuestos compatibles seleccionados para acompañar esta pieza."
        recommendations={complementaryRecommendations}
        storeConfig={storeConfig}
        onSelectProduct={onSelectProduct}
        onAddToCart={(id, qty = 1) => onAddToCart(id, qty)}
      />
    </div>
  );
}
