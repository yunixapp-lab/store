import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { ArrowRight, ChevronRight, Search, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { AppleSeries, CartItem, Category, OrderRecord, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getSmartRecommendations } from '../utils/recommendations';
import { getProductPath } from '../utils/slug';
import { ProductImage } from './ProductImage';
import { RecommendationStrip } from './RecommendationStrip';
import { ScreenInstallationFaq } from './ScreenInstallationFaq';

interface StorefrontViewProps {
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

const CATEGORIES: { category: Category; label: string; detail: string }[] = [
  { category: 'Pantalla OLED', label: 'Pantallas', detail: 'Displays y módulos de imagen' },
  { category: 'Batería', label: 'Baterías', detail: 'Energía y autonomía' },
  { category: 'Tapa trasera', label: 'Tapas traseras', detail: 'Cristal y acabado exterior' },
  { category: 'Flex de carga', label: 'Flex y conectores', detail: 'Puertos y componentes' },
];

const SERIES: AppleSeries[] = ['iPhone 15', 'iPhone 14', 'iPhone 13', 'iPhone 12'];
const APPLE_SHOWCASE = [
  {
    title: 'iPhone Duo',
    description: 'Conoce el nuevo diseño de la familia iPhone.',
    image: 'https://www.apple.com/mx/iphone-duo/images/overview/media-hero/hero__dbnzxlb3ia2q_large.jpg',
    alt: 'iPhone Duo plegable abierto y mostrando la pantalla interior.',
    href: 'https://www.apple.com/mx/iphone-duo/',
  },
  {
    title: 'iPhone 18 Pro',
    description: 'Explora el modelo Pro más reciente.',
    image: 'https://www.apple.com/v/iphone-18-pro/d/images/overview/media-hero/hero_endframe__fbxsnz8txcia_large.jpg',
    alt: 'iPhone 18 Pro borgoña visto de perfil.',
    href: 'https://www.apple.com/mx/iphone-18-pro/',
  },
  {
    title: 'Accesorios para iPhone',
    description: 'Fundas y accesorios MagSafe para iPhone.',
    image: 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/aalp-featurecard-iphone-18pro-large?.v=UXRYRmFTVWRaSHBRYWJlVlg5SXpvNFdxVkFYbzZJOVZMM0oxbnN4a0h1Q1ZkbFlVWHhFUEpmZTk1Z1hqa2h0TXRqcjkwNWFvd3pMaFJnVjExRTBpSHVaSkhWaCtWeFYybmlPdFlCMzdYR0dzaWI1Qm1tbVV4THZKdS9MSDhoOHg&fmt=p-jpg&hei=1360&qlt=80&traceId=1&wid=2520',
    alt: 'Fundas, carteras y correas MagSafe para iPhone 18 Pro.',
    href: 'https://www.apple.com/mx/shop/iphone/accessories',
  },
];

export function StorefrontView({
  products, cartItems, orders, recentProductIds, storeConfig, searchTerm,
  onSearchChange, onSelectProduct, onAddToCart,
}: StorefrontViewProps) {
  const [series, setSeries] = useState<AppleSeries | 'Todas'>('Todas');
  const [category, setCategory] = useState<Category | 'Todas'>('Todas');
  const [addedId, setAddedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const timerRef = useRef<number | null>(null);
  const featuredRailRef = useRef<HTMLDivElement>(null);
  const appleShowcaseRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const live = useMemo(
    () => products.filter(p => p.published && p.brand === 'Apple'),
    [products]
  );
  const seriesOptions = useMemo(() => {
    const present = new Set(live.map(p => p.series).filter(Boolean));
    return SERIES.filter(s => present.has(s));
  }, [live]);
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLocaleLowerCase('es-MX');
    return live.filter(p => {
      const matchSeries = series === 'Todas' || p.series === series || p.name.toLocaleLowerCase('es-MX').includes(series.toLocaleLowerCase('es-MX'));
      const matchCategory = category === 'Todas' || p.category === category;
      const searchable = [p.name, p.series || '', p.category, p.shortNote, ...p.specs.map(s => s.value)].join(' ').toLocaleLowerCase('es-MX');
      return matchSeries && matchCategory && (!q || searchable.includes(q));
    });
  }, [live, series, category, searchTerm]);

  const recommendations = useMemo(() => getSmartRecommendations({
    products, cartItems, orders, recentProductIds,
    expressThresholdMxn: storeConfig.express24hFreeThresholdMxn,
    searchTerm, limit: 2,
  }), [products, cartItems, orders, recentProductIds, storeConfig.express24hFreeThresholdMxn, searchTerm]);

  const featured = useMemo(
    () => live.filter(p => p.stock > 0).slice(0, 7),
    [live]
  );
  const spotlight = featured.find(p => p.category === 'Pantalla OLED') ?? featured[0];
  const railProducts = featured.filter(p => p.id !== spotlight?.id);
  const wa = storeConfig.sellerWhatsappNumber
    ? 'https://wa.me/' + storeConfig.sellerWhatsappNumber + '?text=' + encodeURIComponent('Hola, necesito ayuda para encontrar una refacción para iPhone.')
    : null;

  const goCatalog = () => document.getElementById('productos')?.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'start',
  });
  const chooseCategory = (value: Category) => {
    setCategory(value);
    setSeries('Todas');
    goCatalog();
  };
  const clearFilters = () => {
    setSeries('Todas');
    setCategory('Todas');
    onSearchChange('');
  };
  const add = (id: string) => {
    if (!onAddToCart(id, 1)) {
      setNotice('No fue posible agregar la pieza. Revisa su disponibilidad.');
      return;
    }
    setAddedId(id);
    setNotice('La refacción se agregó a tu bolsa.');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setAddedId(v => v === id ? null : v);
      setNotice('');
    }, 1700);
  };
  const scrollFeatured = (direction: number) => {
    const rail = featuredRailRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * Math.min(420, rail.clientWidth),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };
  const scrollAppleShowcase = (direction: number) => {
    const rail = appleShowcaseRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * Math.min(360, rail.clientWidth),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="pb-14">
      <section className="relative overflow-hidden rounded-[30px] bg-[#F5F5F7] px-6 py-8 sm:px-10 sm:py-10 lg:px-14 lg:py-12">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#DCEBFF] blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-[42%] h-64 w-64 rounded-full bg-[#F5DCE5] blur-3xl" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[.18em] text-[#8A1738]">
              TIENDA EN LÍNEA · ATENCIÓN EN TAPACHULA
            </p>
            <h1 className="font-headline text-[48px] font-semibold leading-[.98] tracking-[-.065em] text-[#85153B] sm:text-[68px] lg:text-[82px]">
              Refacciones <span className="text-[#66666D]">para iPhone.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[16px] leading-7 text-[#626269] sm:text-[18px]">
              Compra en línea pantallas, baterías, tapas y accesorios para iPhone. Encuentra la pieza compatible y coordina envío o entrega en Tapachula.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/85 px-4 py-2.5 text-xs font-semibold text-[#34343A] shadow-sm">Compra con confianza</span>
            <span className="rounded-full bg-white/85 px-4 py-2.5 text-xs font-semibold text-[#34343A] shadow-sm">Asesoría técnica</span>
          </div>
        </div>
      </section>

      <section className="pt-11 sm:pt-14" aria-labelledby="featured-heading">
        <div className="mb-5 flex flex-col gap-4 px-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">REFACCIONES DESTACADAS</p>
            <h2 id="featured-heading" className="mt-2 max-w-3xl text-[27px] font-semibold leading-[1.12] tracking-[-.045em] text-[#24242A] sm:text-[36px]">
              Lo que necesitas. <span className="text-[#66666D]">Para cada reparación.</span>
            </h2>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2">
            <button type="button" onClick={() => scrollFeatured(-1)} aria-label="Ver productos anteriores" className="grid h-11 w-11 place-items-center rounded-full border border-[#DADAE0] bg-white text-[#42424A] transition hover:bg-[#F0F0F3]"><ChevronRight className="h-5 w-5 rotate-180" /></button>
            <button type="button" onClick={() => scrollFeatured(1)} aria-label="Ver más productos" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#8A1738] px-5 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(138,23,56,.22)] transition hover:bg-[#6F102D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738] focus-visible:ring-offset-2">
              <span>Ver más</span><ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div id="featured-products-rail" ref={featuredRailRef} aria-label="Productos destacados de la tienda" className="flex snap-x snap-mandatory touch-pan-x gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {spotlight && (
            <motion.article
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, amount: .15 }}
              className="group relative flex min-h-[560px] w-[min(88vw,420px)] shrink-0 snap-start flex-col overflow-hidden rounded-[26px] bg-transparent transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="relative z-10 px-6 pt-6 sm:px-7 sm:pt-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-[#1D1D1F]/25 px-3 py-1 text-[10px] font-bold tracking-[.1em] text-[#1D1D1F]">DESTACADO · PANTALLA OLED</span>
                </div>
                <h3 className="mt-5 max-w-[310px] text-[27px] font-semibold leading-[1.05] tracking-[-.045em] text-[#1D1D1F] sm:text-[30px]">
                  Pantalla OLED para iPhone.
                </h3>
                <p className="mt-2 text-[13px] font-medium text-[#303036]">{spotlight.name}</p>
                <p className="mt-3 text-[19px] font-semibold tabular-nums text-[#1D1D1F]">{formatMxn(spotlight.price)}</p>
              </div>
              <a
                href={getProductPath(spotlight)}
                onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    onSelectProduct(spotlight.id);
                  }
                }}
                aria-label={"Ver " + spotlight.name}
                className="relative mt-auto flex min-h-[320px] flex-1 items-center justify-center overflow-hidden px-5 pb-12 pt-3"
              >
                <ProductImage
                  src={spotlight.gallery[0]?.src ?? ''}
                  alt={spotlight.gallery[0]?.alt ?? spotlight.name}
                  fallbackLabel={spotlight.name}
                  loading="eager"
                  className="h-full max-h-[390px] w-full object-contain transition duration-500 group-hover:scale-[1.025]"
                />
                <span className="absolute bottom-5 left-6 rounded-full border border-[#1D1D1F]/25 px-3 py-1 text-[10px] font-semibold text-[#1D1D1F]">
                  {spotlight.stock > 0 ? 'Disponible' : 'Consultar disponibilidad'}
                </span>
                <span className="absolute bottom-4 right-5 inline-flex h-11 items-center gap-2 rounded-full border border-[#1D1D1F]/25 px-4 text-[11px] font-semibold text-[#1D1D1F] transition group-hover:bg-[#1D1D1F] group-hover:text-white">
                  Ver pieza <ArrowRight className="h-4 w-4" />
                </span>
              </a>
            </motion.article>
          )}

          {railProducts.map((p, index) => {
            const compatible = p.specs.find(s => s.label.toLowerCase().includes('compatibilidad'))?.value;
            const productHref = getProductPath(p);
            return (
              <motion.article
                key={p.id}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: .15 }}
                transition={{ duration: .3, delay: Math.min(index * .035, .18) }}
                className="group relative flex min-h-[560px] w-[min(88vw,420px)] shrink-0 snap-start flex-col overflow-hidden rounded-[26px] bg-transparent transition-transform duration-300 hover:-translate-y-1"
              >
                <div className="relative z-10 px-6 pt-6 sm:px-7 sm:pt-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-[#1D1D1F]/25 px-3 py-1 text-[10px] font-bold tracking-[.1em] text-[#1D1D1F]">{p.series ?? 'IPHONE'} · {p.category.toUpperCase()}</span>
                  </div>
                  <h3 className="mt-5 max-w-[310px] text-[26px] font-semibold leading-[1.06] tracking-[-.045em] text-[#1D1D1F] sm:text-[29px]">{p.name}</h3>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-[13px] font-medium text-[#303036]">{compatible ? 'Compatible con ' + compatible : p.shortNote}</p>
                  </div>
                  <p className="mt-3 text-[19px] font-semibold tabular-nums text-[#1D1D1F]">{formatMxn(p.price)}</p>
                </div>
                <a
                  href={productHref}
                  onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onSelectProduct(p.id);
                    }
                  }}
                  className="relative mt-auto flex min-h-[315px] flex-1 items-center justify-center overflow-hidden px-6 pb-12 pt-3"
                  aria-label={"Ver " + p.name}
                >
                  <ProductImage src={p.gallery[0]?.src ?? ''} alt={p.gallery[0]?.alt ?? p.name} fallbackLabel={p.name} loading="lazy" className="relative z-10 h-full max-h-[390px] w-full object-contain transition duration-500 group-hover:scale-[1.025]" />
                  <span className="absolute bottom-5 left-6 rounded-full border border-[#1D1D1F]/25 px-3 py-1 text-[10px] font-semibold text-[#1D1D1F]">{p.stock > 0 ? 'Disponible para envío' : 'Consultar disponibilidad'}</span>
                  <span className="absolute bottom-4 right-5 inline-flex h-11 items-center gap-2 rounded-full border border-[#1D1D1F]/25 px-4 text-[11px] font-semibold text-[#1D1D1F] transition group-hover:bg-[#1D1D1F] group-hover:text-white">Ver pieza <ArrowRight className="h-4 w-4" /></span>
                </a>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section
        className="mt-10 overflow-hidden rounded-[28px] bg-[#050505] px-5 py-8 text-white sm:mt-14 sm:px-8 sm:py-10 lg:px-12 lg:py-12"
        aria-labelledby="screen-service-heading"
      >
        <h2 id="screen-service-heading" className="mx-auto max-w-4xl text-center text-[27px] font-semibold leading-tight tracking-[-.045em] text-white sm:text-[36px] lg:text-[42px]">
          Costos y servicio de reemplazo de pantallas para iPhone
        </h2>
        <div className="mt-7 grid items-center gap-6 sm:mt-9 lg:grid-cols-[.9fr_1.1fr] lg:gap-12">
          <div className="flex min-h-[230px] items-center justify-center sm:min-h-[320px]">
            <img
              src="https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/bento-grid/iphone_18_pro.png"
              alt="iPhone Pro gris, vista frontal y posterior"
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              referrerPolicy="no-referrer"
              className="h-full max-h-[390px] w-full object-contain"
            />
          </div>
          <div className="mx-auto max-w-2xl space-y-5 text-[14px] leading-6 text-white/85 sm:text-[16px] sm:leading-7">
            <p>
              En Tapachula Store te ayudamos a encontrar la pantalla compatible con tu modelo de iPhone. La opción y el precio dependen del modelo, el tipo de pantalla y la disponibilidad del proveedor.
            </p>
            <p>
              Los precios publicados corresponden a la pieza seleccionada. Si necesitas instalación o tu equipo presenta otros daños, esos conceptos se revisan y cotizan por separado antes de confirmar el servicio.
            </p>
            <p>
              La disponibilidad y el costo pueden cambiar según el proveedor. Antes de realizar tu pedido confirmaremos la compatibilidad y las condiciones de entrega o instalación en Tapachula.
            </p>
          </div>
        </div>
      </section>

      <section className="pt-12" aria-labelledby="apple-showcase-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 px-1">
          <div>
            <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">INSPIRACIÓN APPLE</p>
            <h2 id="apple-showcase-heading" className="mt-2 text-[27px] font-semibold leading-tight tracking-[-.04em] text-[#24242A] sm:text-[33px]">Conoce los modelos y accesorios más recientes.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66666D]">Imágenes de referencia enlazadas a Apple. Las refacciones disponibles y los pedidos se gestionan en esta tienda en línea.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => scrollAppleShowcase(-1)} aria-label="Ver referencias Apple anteriores" className="grid h-10 w-10 place-items-center rounded-full border border-[#DADAE0] bg-white text-[#42424A] transition hover:bg-[#F0F0F3]"><ChevronRight className="h-5 w-5 rotate-180" /></button>
            <button type="button" onClick={() => scrollAppleShowcase(1)} aria-label="Ver más referencias Apple" className="grid h-10 w-10 place-items-center rounded-full border border-[#DADAE0] bg-white text-[#42424A] transition hover:bg-[#F0F0F3]"><ChevronRight className="h-5 w-5" /></button>
          </div>
        </div>
        <div ref={appleShowcaseRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Carrusel de modelos y accesorios Apple">
          {APPLE_SHOWCASE.map((item) => (
            <a key={item.title} href={item.href} target="_blank" rel="noopener noreferrer" className="group flex w-[min(82vw,360px)] shrink-0 snap-start flex-col overflow-hidden rounded-[24px] border border-[#E5E5EA] bg-white shadow-[0_5px_22px_rgba(28,28,35,.05)] transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(28,28,35,.10)]">
              <div className="aspect-[16/10] overflow-hidden bg-[#F5F5F7]">
                <img src={item.image} alt={item.alt} loading="lazy" decoding="async" fetchPriority="low" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="text-[18px] font-semibold tracking-[-.025em] text-[#1D1D1F]">{item.title}</h3>
                <p className="mt-1 min-h-10 text-[13px] leading-5 text-[#66666D]">{item.description}</p>
                <span className="mt-4 inline-flex items-center gap-2 text-[12px] font-semibold text-[#8A1738]">Ver en Apple <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="pt-12" aria-labelledby="categories-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">COMPRA POR CATEGORÍA</p>
            <h2 id="categories-heading" className="mt-2 text-[27px] font-semibold tracking-[-.04em] text-[#24242A] sm:text-[33px]">Encuentra tu tipo de refacción.</h2>
          </div>
          <button type="button" onClick={() => { setCategory('Todas'); goCatalog(); }} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1269D3] hover:gap-2">Ver catálogo completo <ArrowRight className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {CATEGORIES.map((item, index) => {
            const count = live.filter(p => p.category === item.category).length;
            return (
              <button key={item.category} type="button" onClick={() => chooseCategory(item.category)} className="group flex min-h-[145px] flex-col justify-between rounded-[20px] bg-white p-4 text-left shadow-[0_6px_22px_rgba(28,28,35,.045)] transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(28,28,35,.08)] sm:min-h-[165px] sm:p-5">
                <div className="flex items-start justify-between">
                  <span className="text-[30px] font-semibold leading-none tracking-[-.06em] text-[#E6D4DB] transition group-hover:text-[#8A1738]">0{index + 1}</span>
                  <span className="h-px w-10 bg-[#E8E3E5] transition group-hover:w-14 group-hover:bg-[#8A1738]" />
                </div>
                <div className="mt-5">
                  <h3 className="text-sm font-semibold text-[#27272D] sm:text-base">{item.label}</h3>
                  <p className="mt-1 text-[11px] leading-5 text-[#66666D]">{count} {count === 1 ? 'producto' : 'productos'}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section id="productos" className="scroll-mt-24 pt-14" aria-labelledby="catalog-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">CATÁLOGO EN LÍNEA</p>
            <h2 id="catalog-heading" className="mt-2 text-[29px] font-semibold tracking-[-.045em] text-[#24242A] sm:text-[37px]">Todas las refacciones.</h2>
            <p className="mt-2 text-sm text-[#66666D]">Filtra por modelo y tipo de pieza para encontrar la compatible.</p>
          </div>
          <span className="text-sm tabular-nums text-[#66666D]">{filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}</span>
        </div>

        <div className="mt-5 flex min-h-[54px] items-center gap-3 rounded-2xl bg-white px-4 shadow-sm">
          <Search className="h-5 w-5 shrink-0 text-[#898991]" />
          <input type="search" value={searchTerm} onChange={e => onSearchChange(e.target.value)} aria-label="Buscar en el catálogo" placeholder="Busca por modelo, refacción o característica..." className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#25252B] outline-none placeholder:text-[#707078]" />
          {searchTerm && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda" className="rounded-full p-2 text-[#66666D] hover:bg-[#F2F2F4]"><X className="h-4 w-4" /></button>}
        </div>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[10px] font-bold tracking-[.12em] text-[#66666D]">MODELO</span>
            <button type="button" onClick={() => setSeries('Todas')} aria-pressed={series === 'Todas'} className={"min-h-9 rounded-full px-4 text-xs font-semibold " + (series === 'Todas' ? 'bg-[#25252B] text-white' : 'bg-white text-[#626269]')}>Todos</button>
            {seriesOptions.map(s => <button key={s} type="button" onClick={() => setSeries(s)} aria-pressed={series === s} className={"min-h-9 rounded-full px-4 text-xs font-semibold " + (series === s ? 'bg-[#25252B] text-white' : 'bg-white text-[#626269]')}>{s}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[10px] font-bold tracking-[.12em] text-[#66666D]">PIEZA</span>
            <button type="button" onClick={() => setCategory('Todas')} aria-pressed={category === 'Todas'} className={"min-h-9 rounded-full px-4 text-xs font-semibold " + (category === 'Todas' ? 'bg-[#F8E5EB] text-[#8A1738]' : 'bg-white text-[#626269]')}>Todas</button>
            {CATEGORIES.map(item => <button key={item.category} type="button" onClick={() => setCategory(item.category)} aria-pressed={category === item.category} className={"min-h-9 rounded-full px-4 text-xs font-semibold " + (category === item.category ? 'bg-[#F8E5EB] text-[#8A1738]' : 'bg-white text-[#626269]')}>{item.label}</button>)}
          </div>
        </div>

        {(series !== 'Todas' || category !== 'Todas' || searchTerm.trim()) && (
          <div className="mt-3 text-right"><button type="button" onClick={clearFilters} className="text-xs font-semibold text-[#1269D3] hover:underline">Limpiar filtros</button></div>
        )}

        {filtered.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((p, index) => {
              const qty = cartItems.find(i => i.productId === p.id)?.quantity ?? 0;
              const available = p.stock > 0;
              const canAdd = available && qty < p.stock;
              const compatible = p.specs.find(s => s.label.toLowerCase().includes('compatibilidad'))?.value;
              const href = getProductPath(p);
              const open = (e: MouseEvent<HTMLAnchorElement>) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onSelectProduct(p.id);
                }
              };
              return (
                <motion.article key={p.id} initial={reduceMotion ? false : { opacity: 0, y: 12 }} whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .28, delay: (index % 3) * .04 }} className="group flex flex-col overflow-hidden rounded-[22px] border border-transparent bg-transparent shadow-none transition duration-200 hover:-translate-y-1 hover:border-[#E7E7EB]">
                  <a href={href} onClick={open} className="relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-transparent p-2 sm:p-4">
                    <ProductImage src={p.gallery[0]?.src ?? ''} alt={p.gallery[0]?.alt ?? p.name} fallbackLabel={p.name} className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.04]" />
                    <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold text-[#5F5F67]">{p.series ?? 'Apple'}</span>
                  </a>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#8A1738]">{p.category}</p><span className="text-[10px] font-medium text-[#777B82]">{p.series ?? "Apple"}</span></div>
                    <a href={href} onClick={open} className="mt-2 text-left"><h3 className="line-clamp-2 text-[17px] font-semibold leading-snug text-[#25252B] group-hover:text-[#8A1738]">{p.name}</h3></a>
                    <p className="mt-2 line-clamp-2 min-h-10 text-[12px] leading-5 text-[#66666D]">{p.shortNote}</p>
                    {compatible && <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-[#6D6D75]"><strong>Compatibilidad:</strong> {compatible}</p>}
                    <div className="mt-auto pt-5">
                      <div className="flex items-center justify-between border-t border-[#EEEEF1] pt-4">
                        <div><p className="text-[10px] font-semibold tracking-[.1em] text-[#777B82]">PRECIO DE LA PIEZA</p><p className="text-lg font-semibold tabular-nums text-[#25252B]">{formatMxn(p.price)}</p></div>
                        <span className={"text-[11px] font-semibold " + (available ? 'text-[#13856B]' : 'text-[#A26B34]')}>{available ? 'Disponible' : 'Agotado'}</span>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button type="button" disabled={!canAdd} onClick={() => add(p.id)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#8A1738] px-4 text-xs font-semibold text-white transition hover:bg-[#6F102D] disabled:bg-[#B9B9C0]">
                          {addedId === p.id ? 'Agregado' : canAdd ? 'Agregar a la bolsa' : 'No disponible'}
                        </button>
                        <button type="button" onClick={() => onSelectProduct(p.id)} aria-label={"Ver detalles de " + p.name} className="grid h-11 w-11 place-items-center rounded-full bg-[#EEEEF1] text-[#55555D] hover:bg-[#DEDEE3]"><ArrowRight className="h-4 w-4" /></button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 rounded-[24px] bg-white px-6 py-14 text-center">
            <Search className="mx-auto h-8 w-8 text-[#66666D]" />
            <h3 className="mt-4 text-lg font-semibold text-[#25252B]">No encontramos esa refacción.</h3>
            <p className="mt-2 text-sm text-[#66666D]">Prueba con otro modelo o tipo de pieza.</p>
            <button type="button" onClick={clearFilters} className="mt-5 rounded-full bg-[#8A1738] px-5 py-3 text-sm font-semibold text-white">Ver todo el catálogo</button>
          </div>
        )}
      </section>

      <section className="mt-14 rounded-[26px] bg-[#25252B] px-6 py-8 text-white sm:px-9">
        <div className="grid items-center gap-5 lg:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold tracking-[.16em] text-[#F1AFC2]">¿NO SABES QUÉ PIEZA NECESITAS?</p>
            <h2 className="mt-2 text-[25px] font-semibold tracking-[-.04em] sm:text-[30px]">Te ayudamos a encontrar la correcta.</h2>
            <p className="mt-2 text-sm leading-6 text-white/70">Comparte el modelo de tu iPhone y cuéntanos qué necesitas reparar. Te orientamos antes de tu compra.</p>
          </div>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#25252B] hover:bg-[#F2F2F4]">Hablar con un asesor <ArrowRight className="h-4 w-4" /></a>}
        </div>
      </section>

      {notice && <div role="status" aria-live="polite" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#25252B] px-5 py-3 text-xs font-semibold text-white shadow-xl">{notice}</div>}

      <ScreenInstallationFaq />

      <div className="mt-10">
        <RecommendationStrip title={cartItems.length ? 'Completa tu reparación' : 'Más piezas para explorar'} subtitle="Sugerencias de refacciones relacionadas con tu actividad en la tienda." recommendations={recommendations} storeConfig={storeConfig} onSelectProduct={onSelectProduct} onAddToCart={onAddToCart} />
      </div>

      <div className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 border-t border-[#E5E5EA] pt-7 text-[11px] font-medium text-[#898991]">
        <span>Condiciones de garantía</span>
        <span>Opciones de entrega</span>
        <span>Servicio de instalación</span>
        <span>Atención personalizada</span>
      </div>
    </div>
  );
}
