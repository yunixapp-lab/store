import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronRight,
  Clock,
  Search,
  SearchX,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { CartItem, OrderRecord, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getProductPricing } from '../utils/pricing';
import { getSmartRecommendations } from '../utils/recommendations';
import { getProductPath } from '../utils/slug';
import { ProductImage } from './ProductImage';
import { RecommendationStrip } from './RecommendationStrip';

interface CatalogViewProps {
  products: Product[];
  cartItems: CartItem[];
  orders: OrderRecord[];
  recentProductIds: string[];
  storeConfig: StoreConfig;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onSelectProduct: (productId: string) => void;
  onAddToCart: (productId: string, quantity?: number, withRepair?: boolean) => boolean;
}

export function CatalogView({
  products,
  cartItems,
  orders,
  recentProductIds,
  storeConfig,
  searchTerm,
  onSearchChange,
  onSelectProduct,
  onAddToCart,
}: CatalogViewProps) {
  const [activeSeries, setActiveSeries] = useState<string>('Todas');
  const [activeCategory, setActiveCategory] = useState<string>('Todas');
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const publishedProducts = useMemo(
    () => products.filter((p) => p.published && p.brand === 'Apple'),
    [products]
  );

  const seriesOptions = useMemo(() => {
    const base = ['Todas', 'iPhone 15', 'iPhone 14', 'iPhone 13', 'iPhone 12'];
    const extras = publishedProducts
      .map((p) => p.series)
      .filter(
        (s): s is NonNullable<typeof s> =>
          typeof s === 'string' && !base.includes(s)
      );
    return Array.from(new Set([...base, ...extras]));
  }, [publishedProducts]);

  const categoryOptions = useMemo(() => {
    const base = [
      'Todas',
      'Pantalla OLED',
      'Tapa trasera',
      'Batería',
      'Flex de carga',
    ];
    const extras = publishedProducts
      .map((p) => p.category)
      .filter((c) => !base.includes(c));
    return Array.from(new Set([...base, ...extras]));
  }, [publishedProducts]);

  useEffect(() => {
    if (!seriesOptions.includes(activeSeries)) {
      setActiveSeries('Todas');
    }
  }, [seriesOptions, activeSeries]);

  useEffect(() => {
    if (!categoryOptions.includes(activeCategory)) {
      setActiveCategory('Todas');
    }
  }, [categoryOptions, activeCategory]);

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return publishedProducts.filter((product) => {
      const matchesSeries =
        activeSeries === 'Todas' ||
        product.series === activeSeries ||
        product.name.toLowerCase().includes(activeSeries.toLowerCase());
      const matchesCategory =
        activeCategory === 'Todas' || product.category === activeCategory;
      const matchesSearch =
        normalizedSearch === '' ||
        product.name.toLowerCase().includes(normalizedSearch) ||
        (product.series ?? '').toLowerCase().includes(normalizedSearch) ||
        product.category.toLowerCase().includes(normalizedSearch) ||
        product.specs.some((s) =>
          s.value.toLowerCase().includes(normalizedSearch)
        );
      return matchesSeries && matchesCategory && matchesSearch;
    });
  }, [publishedProducts, activeSeries, activeCategory, searchTerm]);

  const instantSuggestions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return publishedProducts.slice(0, 4);
    return publishedProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.series ?? '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [publishedProducts, searchTerm]);

  const smartRecommendations = useMemo(
    () =>
      getSmartRecommendations({
        products,
        cartItems,
        orders,
        recentProductIds,
        expressThresholdMxn: storeConfig.express24hFreeThresholdMxn,
        searchTerm:
          searchTerm.trim() || (activeSeries !== 'Todas' ? activeSeries : ''),
        limit: 2,
      }),
    [
      products,
      cartItems,
      orders,
      recentProductIds,
      storeConfig.express24hFreeThresholdMxn,
      searchTerm,
      activeSeries,
    ]
  );

  const minDistancePrice = useMemo(() => {
    if (storeConfig.distanceTiers.length === 0) return 50;
    return Math.min(...storeConfig.distanceTiers.map((t) => t.priceMxn));
  }, [storeConfig.distanceTiers]);

  const minRepairPrice = useMemo(() => {
    const vals = Object.values(storeConfig.repairPricesByCategory);
    return vals.length > 0 ? Math.min(...vals) : 300;
  }, [storeConfig.repairPricesByCategory]);

  const handleQuickAdd = (productId: string) => {
    const added = onAddToCart(productId, 1);
    if (!added) return;
    setRecentlyAddedId(productId);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === productId ? null : prev));
    }, 1500);
  };

  return (
    <div className="flex flex-col gap-8 pb-6">
      {/* Spotlight-style Search Bar */}
      <div ref={searchBoxRef} className="relative z-20">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearchFocused(false);
          }}
          className="w-full flex items-center bg-[#E8E8ED]/80 rounded-[10px] px-4 min-h-[48px] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0071E3]/40 focus-within:shadow-[0_4px_20px_rgba(0,0,0,0.06)] transition-all duration-200"
        >
          <Search
            className="w-[18px] h-[18px] text-[#6E6E73] mr-3 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setSearchFocused(true);
            }}
            aria-label="Buscar repuesto Apple iPhone"
            placeholder="Buscar repuesto iPhone (ej. iPhone 15 Pro, batería, tapa)..."
            className="w-full bg-transparent border-0 p-0 text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="inline-flex items-center justify-center w-11 h-11 -mr-2 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.06] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </form>

        <AnimatePresence>
          {searchFocused && instantSuggestions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 2 }}
              transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
              role="listbox"
              aria-label="Sugerencias instantáneas"
              className="absolute left-0 right-0 mt-2 bg-white/95 backdrop-blur-xl rounded-[18px] shadow-[0_16px_40px_rgba(0,0,0,0.1)] border border-black/[0.06] overflow-hidden divide-y divide-[#E5E5EA]"
            >
              <div className="px-4 py-2.5 bg-[#F5F5F7] text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                {searchTerm.trim()
                  ? 'Resultados coincidentes'
                  : 'Repuestos Apple destacados'}
              </div>
              {instantSuggestions.map((item) => (
                <a
                  key={item.id}
                  href={getProductPath(item)}
                  role="option"
                  aria-selected={false}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      setSearchFocused(false);
                      onSelectProduct(item.id);
                    }
                  }}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F5F5F7] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[10px] bg-[#F5F5F7] p-1.5 shrink-0 overflow-hidden">
                      <ProductImage
                        src={item.gallery[0]?.src ?? ''}
                        alt={item.name}
                        fallbackLabel={item.series ?? item.brand}
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[14px] font-semibold text-[#1D1D1F] leading-snug">
                        {item.name}
                      </span>
                      <span className="text-[12px] text-[#6E6E73]">
                        {item.series ? `Apple · ${item.series}` : 'Apple'} ·{' '}
                        {item.category}
                      </span>
                    </div>
                  </div>
                  <span className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                    {formatMxn(item.price)}
                  </span>
                </a>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Cupertino Hero Title + Series Pills */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[#86868B]">
            REPARA<span className="text-[#0071E3] font-bold">CEL</span> STORE
          </span>
          <h1 className="font-headline text-[32px] md:text-[42px] leading-[1.1] font-bold text-[#1D1D1F] tracking-[-0.022em] text-balance">
            Repuestos para Celulares Apple.
          </h1>
          <p className="text-[16px] md:text-[18px] text-[#6E6E73] max-w-2xl text-pretty">
            Pantallas Super Retina OLED, baterías OEM, tapas MagSafe y flex en pesos mexicanos (MXN) con servicio de reparación profesional.
          </p>
        </div>

        {/* Store Logistics, Repair & Screen Warranty Policy Highlights */}
        <section
          aria-label="Envíos, reparación y garantía"
          className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
        >
          <div className="bg-white rounded-[16px] p-4 flex items-start gap-3">
            <Clock
              className="w-5 h-5 text-[#0071E3] shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[#1D1D1F]">
                {storeConfig.tapachula1hEnabled
                  ? `${storeConfig.tapachula1hLabel} · ${storeConfig.express24hLabel}`
                  : storeConfig.express24hLabel}
              </span>
              <span className="text-[12px] text-[#6E6E73] tabular-nums leading-relaxed">
                Entrega local por distancia desde {formatMxn(minDistancePrice)} o envío 24 h ({formatMxn(storeConfig.express24hPriceMxn)}).
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[16px] p-4 flex items-start gap-3">
            <Wrench
              className="w-5 h-5 text-[#0071E3] shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[#1D1D1F]">
                Servicio de reparación Apple
              </span>
              <span className="text-[12px] text-[#6E6E73] tabular-nums leading-relaxed">
                {storeConfig.repairServiceEnabled
                  ? `Instalación en ${storeConfig.repairWorkshopLocation} desde ${formatMxn(minRepairPrice)}.`
                  : 'Refacciones listas para montaje técnico.'}
              </span>
            </div>
          </div>

          <div className="bg-[#FFFBEB] rounded-[16px] p-4 flex items-start gap-3">
            <ShieldAlert
              className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[#B45309]">
                Pantallas instaladas sin garantía
              </span>
              <span className="text-[12px] text-[#92400E] leading-relaxed">
                Prueba siempre tu pantalla antes de instalarla o retirar sellos.
              </span>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3">
          {/* Primary Model Line Filter Pills */}
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full"
            role="group"
            aria-label="Filtrar por modelo de iPhone"
          >
            {seriesOptions.map((series) => {
              const isSelected = activeSeries === series;
              return (
                <button
                  key={series}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveSeries(series)}
                  className={`relative min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                    isSelected
                      ? 'text-white'
                      : 'bg-white text-[#1D1D1F] hover:bg-[#E8E8ED]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="series-filter-pill"
                      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                      className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                    />
                  )}
                  <span className="relative z-10">
                    {series === 'Todas' ? 'Todos' : series}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Category Secondary Pills */}
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Categorías de repuestos Apple"
          >
            {categoryOptions.map((category) => {
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveCategory(category)}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                    selected
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-[#E8E8ED]/80 text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#E8E8ED]'
                  }`}
                >
                  {category === 'Todas' ? 'Todas las categorías' : category}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3">
        <p className="text-[13px] font-medium text-[#6E6E73] tabular-nums">
          {filteredProducts.length === 1
            ? '1 repuesto Apple disponible'
            : `${filteredProducts.length} repuestos Apple disponibles`}
        </p>
        {(activeSeries !== 'Todas' ||
          activeCategory !== 'Todas' ||
          searchTerm.trim() !== '') && (
          <button
            type="button"
            onClick={() => {
              setActiveSeries('Todas');
              setActiveCategory('Todas');
              onSearchChange('');
            }}
            className="text-[13px] font-medium text-[#0066CC] hover:underline cursor-pointer whitespace-nowrap"
          >
            Restablecer filtros
          </button>
        )}
      </div>

      {/* Apple Store Product Grid */}
      {filteredProducts.length > 0 ? (
        <section
          aria-label="Listado de repuestos"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProducts.map((product) => {
              const inCartQty =
                cartItems.find((item) => item.productId === product.id)
                  ?.quantity ?? 0;
              const remainingStock = Math.max(0, product.stock - inCartQty);
              const isAvailable = product.stock > 0;
              const isLowStock = isAvailable && product.stock <= 3;
              const canAddMore = remainingStock > 0;
              const justAdded = recentlyAddedId === product.id;

              const productHref = getProductPath(product);
              const handleProductLink = (
                e: React.MouseEvent<HTMLAnchorElement>
              ) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onSelectProduct(product.id);
                }
              };

              return (
                <motion.article
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: [0.25, 0.1, 0.25, 1] }}
                  className="w-full bg-white rounded-[18px] p-5 md:p-6 flex flex-col justify-between gap-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(0,0,0,0.06)]"
                >
                  <div className="flex flex-col gap-4">
                    {/* Clean Aspect 4/3 Image Stage */}
                    <a
                      href={productHref}
                      onClick={handleProductLink}
                      aria-label={`Ver imagen de ${product.name}`}
                      className="w-full aspect-[4/3] rounded-[14px] bg-[#F5F5F7] p-5 overflow-hidden flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                    >
                      <ProductImage
                        src={product.gallery[0]?.src ?? ''}
                        alt={product.name}
                        fallbackLabel={product.series ?? product.brand}
                      />
                    </a>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#86868B]">
                        {product.series ? `${product.series} · ` : ''}
                        {product.category}
                      </span>

                      <a
                        href={productHref}
                        onClick={handleProductLink}
                        className="text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-md"
                      >
                        <h2 className="text-[18px] leading-[1.3] font-semibold text-[#1D1D1F] hover:text-[#0066CC] transition-colors">
                          {product.name}
                        </h2>
                      </a>

                      <p className="text-[13px] text-[#6E6E73] leading-relaxed">
                        {product.shortNote}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 pt-2 border-t border-[#E5E5EA]">
                    {storeConfig.repairServiceEnabled && (
                      <div className="flex items-center justify-between gap-2 text-[12px] text-[#6E6E73] bg-[#F5F5F7] rounded-[10px] px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]">
                          <Wrench className="w-3.5 h-3.5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                          <span>Instalación disponible</span>
                        </span>
                        <span className="font-semibold text-[#1D1D1F] tabular-nums">
                          +{formatMxn(storeConfig.repairPricesByCategory[product.category] ?? 0)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      {(() => {
                        const pricing = getProductPricing(product, storeConfig);
                        return pricing.hasDiscount ? (
                          <div className="flex flex-col">
                            <span className="text-[12px] text-[#86868B] line-through tabular-nums">
                              de {formatMxn(pricing.originalPrice)}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[18px] font-semibold text-[#1D1D1F] tabular-nums">
                                a {formatMxn(pricing.salePrice)}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#C81E1E] text-[11px] font-bold tabular-nums">
                                {pricing.discountPercent}% OFF
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-[18px] font-semibold text-[#1D1D1F] tabular-nums">
                            {formatMxn(product.price)}
                          </span>
                        );
                      })()}

                      {isLowStock ? (
                        <span
                          role="status"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[12px] font-medium tabular-nums"
                        >
                          Últimas {product.stock} uds.
                        </span>
                      ) : isAvailable ? (
                        <span
                          role="status"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] text-[12px] font-medium"
                        >
                          En stock
                        </span>
                      ) : (
                        <span
                          role="status"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5F5F7] text-[#6E6E73] text-[12px] font-medium"
                        >
                          Sin stock
                        </span>
                      )}
                    </div>

                    <footer className="flex items-center justify-between gap-3">
                      <motion.button
                        type="button"
                        whileTap={canAddMore ? { scale: 0.97 } : undefined}
                        disabled={!canAddMore}
                        onClick={() => handleQuickAdd(product.id)}
                        className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2 rounded-full text-[14px] font-medium transition-colors duration-200 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] disabled:opacity-45 disabled:cursor-not-allowed ${
                          justAdded
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Agregado</span>
                          </>
                        ) : !isAvailable ? (
                          <span>Agotado</span>
                        ) : !canAddMore ? (
                          <span>Máximo en bolsa</span>
                        ) : (
                          <span>Agregar</span>
                        )}
                      </motion.button>

                      <a
                        href={productHref}
                        onClick={handleProductLink}
                        className="inline-flex items-center gap-0.5 min-h-[44px] px-2 text-[#0066CC] hover:underline text-[14px] font-medium whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-lg"
                      >
                        <span>Ver detalle</span>
                        <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    </footer>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </section>
      ) : (
        <div className="w-full bg-white rounded-[18px] p-10 text-center flex flex-col items-center gap-3">
          <SearchX className="w-8 h-8 text-[#86868B]" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-[18px] font-semibold text-[#1D1D1F]">
            No encontramos ese repuesto
          </p>
          <p className="text-[15px] text-[#6E6E73] max-w-md">
            Prueba buscando otro modelo de iPhone o restableciendo los filtros activos.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveSeries('Todas');
              setActiveCategory('Todas');
              onSearchChange('');
            }}
            className="mt-2 inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium cursor-pointer"
          >
            Ver todos los repuestos Apple
          </button>
        </div>
      )}

      {/* Smart Complementary Recommendation Strip */}
      <RecommendationStrip
        title={
          cartItems.length > 0
            ? 'Sugerencias para completar tu compra'
            : 'Recomendados para tu reparación'
        }
        subtitle="Seleccionados automáticamente según compatibilidad y tu bolsa actual."
        recommendations={smartRecommendations}
        storeConfig={storeConfig}
        onSelectProduct={onSelectProduct}
        onAddToCart={onAddToCart}
      />
    </div>
  );
}
