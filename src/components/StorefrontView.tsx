import { useMemo, useRef } from 'react';
import type { MouseEvent } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CartItem, CatalogCartPart, OrderRecord, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getSmartRecommendations } from '../utils/recommendations';
import { getProductPath } from '../utils/slug';
import { ProductImage } from './ProductImage';
import { RecommendationStrip } from './RecommendationStrip';
import { ScreenInstallationFaq } from './ScreenInstallationFaq';
import { LivePartsCatalog } from './LivePartsCatalog';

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
  onAddCatalogPart: (part: CatalogCartPart) => boolean;
  onGoToCart: () => void;
}

const APPLE_SHOWCASE = [
  {
    title: 'Fundas y protección',
    description: 'Explora fundas, protección y accesorios MagSafe para tu modelo.',
    image: 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/aalp-featurecard-iphone-18pro-large?.v=UXRYRmFTVWRaSHBRYWJlVlg5SXpvNFdxVkFYbzZJOVZMM0oxbnN4a0h1Q1ZkbFlVWHhFUEpmZTk1Z1hqa2h0TXRqcjkwNWFvd3pMaFJnVjExRTBpSHVaSkhWaCtWeFYybmlPdFlCMzdYR0dzaWI1Qm1tbVV4THZKdS9MSDhoOHg&fmt=p-jpg&hei=1360&qlt=80&traceId=1&wid=2520',
    alt: 'Fundas y carteras MagSafe para iPhone en la tienda oficial de Apple.',
    href: 'https://www.apple.com/mx/shop/iphone/accessories',
  },
  {
    title: 'Carga MagSafe',
    description: 'Consulta cargadores magnéticos y opciones compatibles con tu iPhone.',
    image: 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/MGD74?.v=cHA4NjZqTnhYNU12bDVIaFFHNUxnemV5anh5cFo1c1prUGQ5ZHBXUzY4MHhwd2F1dWM5TE1maUVxSVV1anZjQXdYczhRdkV0elVtZUJkWHRSQU9iaHc&fmt=jpeg&hei=1200&qlt=90&traceId=1&wid=1200',
    alt: 'Cargador MagSafe de Apple.',
    href: 'https://www.apple.com/mx/shop/iphone/accessories/magsafe',
  },
  {
    title: 'Cargadores y adaptadores',
    description: 'Revisa adaptadores USB-C y accesorios de carga en Apple México.',
    image: 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/MWVV3?.v=K2gxOHVmMm8rTkNyQmllZWViWlNIVGV5anh5cFo1c1prUGQ5ZHBXUzY4MkxZRW05UENvR2I1ditwQTlTUkJwZHVBYVpQODZ2VDA1a1lBSm83UHYrTWc&fmt=jpeg&hei=1200&qlt=90&traceId=1&wid=1200',
    alt: 'Adaptador de corriente USB-C de Apple.',
    href: 'https://www.apple.com/mx/shop/iphone/accessories/chargers-adapters',
  },
  {
    title: 'AirPods',
    description: 'Descubre audífonos y accesorios de audio desde la tienda oficial.',
    image: 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/aalp-featurecard-airpods-lifestyle-large?.v=UXRYRmFTVWRaSHBRYWJlVlg5SXpvMGYzYmh0eE84OEtob2NrZUZKMkJIOU8wOGlydTBXYW9RUUJQNDdobklqQ0p4cEZJaFRnVVBXK2ZIU2xkbXhyTFBXdlJRYjdSZWJHVUh4aFVDb0hhVVVnQ1JYbWZPcUZ6Y2o1NHVHL1Y3elA&fmt=p-jpg&hei=1360&qlt=80&traceId=1&wid=2520',
    alt: 'Audífonos AirPods mostrados en la tienda oficial de Apple.',
    href: 'https://www.apple.com/mx/shop/iphone/accessories',
  },
];

export function StorefrontView({
  products, cartItems, orders, recentProductIds, storeConfig, searchTerm,
  onSearchChange, onSelectProduct, onAddToCart, onAddCatalogPart, onGoToCart,
}: StorefrontViewProps) {
    const featuredRailRef = useRef<HTMLDivElement>(null);
  const appleShowcaseRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const live = useMemo(
    () => products.filter(p => p.published && p.brand === 'Apple'),
    [products]
  );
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
              Explora piezas y refacciones compatibles con tu modelo de iPhone. Cada opción muestra su precio y existencia publicados; la instalación aparece únicamente cuando su servicio y tarifa están configurados.
            </p>
            <p className="mt-3 max-w-2xl text-[12px] leading-5 text-[#777780]">Tapachula Store es una tienda y servicio técnico independiente. No somos Apple Inc., una Apple Store ni un Proveedor de Servicios Autorizado por Apple.</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/85 px-4 py-2.5 text-xs font-semibold text-[#34343A] shadow-sm">Compra con confianza</span>
            <span className="rounded-full bg-white/85 px-4 py-2.5 text-xs font-semibold text-[#34343A] shadow-sm">Asesoría técnica</span>
          </div>
        </div>
      </section>

      <LivePartsCatalog
        searchTerm={searchTerm}
        onSearchChange={onSearchChange}
        whatsappNumber={storeConfig.sellerWhatsappNumber}
        cartItems={cartItems}
        onAddToCart={onAddCatalogPart}
        onGoToCart={onGoToCart}
      />

      {featured.length > 0 && (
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
      )}

      <section
        className="mt-10 overflow-hidden rounded-[28px] bg-[#050505] px-5 py-8 text-white sm:mt-14 sm:px-8 sm:py-10 lg:px-12 lg:py-12"
        aria-labelledby="screen-service-heading"
      >
        <p className="text-center text-[10px] font-semibold uppercase tracking-[.2em] text-white/65 sm:text-xs">
          TAPACHULA STORE
        </p>
        <h2 id="screen-service-heading" className="mx-auto mt-2 max-w-4xl text-center text-[27px] font-semibold leading-tight tracking-[-.045em] text-white sm:text-[36px] lg:text-[42px]">
          Encuentra la pantalla ideal para tu iPhone.
        </h2>
        <div className="mt-7 grid items-center gap-6 sm:mt-9 lg:grid-cols-[.9fr_1.1fr] lg:gap-12">
          <div className="flex min-h-[230px] flex-col items-center justify-center rounded-[22px] border border-white/15 bg-white/[0.04] p-6 text-center sm:min-h-[320px]">
            <p className="text-[clamp(3.5rem,9vw,7rem)] font-semibold leading-none tracking-[-.08em] text-white">OLED</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {['Soft OLED','Incell','Remanufacturada'].map((label) => (
                <span key={label} className="rounded-full border border-white/25 px-3 py-1.5 text-xs font-medium text-white/80">{label}</span>
              ))}
            </div>
            <p className="mt-5 max-w-xs text-xs leading-5 text-white/55">Opciones por modelo, sujetas a precio e inventario publicados.</p>
          </div>
          <div className="mx-auto max-w-2xl space-y-5 text-[14px] leading-6 text-white/85 sm:text-[16px] sm:leading-7">
            <p>
              Explora nuestro catálogo de pantallas para distintos modelos de iPhone y encuentra la opción que corresponde a tu equipo.
            </p>
            <p>
              Compara las alternativas disponibles, revisa sus características y consulta el precio de cada pieza antes de agregarla a tu bolsa.
            </p>
            <p>
              La disponibilidad depende del modelo y del proveedor. Si tienes dudas sobre la compatibilidad, nuestro equipo puede orientarte antes de realizar tu pedido en línea.
            </p>
          </div>
        </div>
      </section>



      <section className="pt-12" aria-labelledby="apple-showcase-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 px-1">
          <div>
            <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">COMPRA DIRECTAMENTE EN APPLE</p>
            <h2 id="apple-showcase-heading" className="mt-2 text-[27px] font-semibold leading-tight tracking-[-.04em] text-[#24242A] sm:text-[33px]">Accesorios para seguir disfrutando tu iPhone.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66666D]">Explora fundas, carga MagSafe, adaptadores y audio en Apple México. La compra, el pago, la disponibilidad y la entrega se gestionan directamente con Apple; Tapachula Store no vende estos accesorios ni está afiliada ni autorizada por Apple Inc.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => scrollAppleShowcase(-1)} aria-label="Ver accesorios Apple anteriores" className="grid h-10 w-10 place-items-center rounded-full border border-[#DADAE0] bg-white text-[#42424A] transition hover:bg-[#F0F0F3]"><ChevronRight className="h-5 w-5 rotate-180" /></button>
            <button type="button" onClick={() => scrollAppleShowcase(1)} aria-label="Ver más accesorios Apple" className="grid h-10 w-10 place-items-center rounded-full border border-[#DADAE0] bg-white text-[#42424A] transition hover:bg-[#F0F0F3]"><ChevronRight className="h-5 w-5" /></button>
          </div>
        </div>
        <div ref={appleShowcaseRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Accesorios disponibles en la tienda oficial de Apple">
          {APPLE_SHOWCASE.map((item) => (
            <a key={item.title} href={item.href} target="_blank" rel="noopener noreferrer" className="group flex w-[min(82vw,360px)] shrink-0 snap-start flex-col overflow-hidden rounded-[24px] border border-[#E5E5EA] bg-white shadow-[0_5px_22px_rgba(28,28,35,.05)] transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(28,28,35,.10)]">
              <div className="aspect-[16/10] overflow-hidden bg-[#F5F5F7]">
                <img src={item.image} alt={item.alt} loading="lazy" decoding="async" fetchPriority="low" referrerPolicy="no-referrer" className="h-full w-full object-contain p-5 transition duration-500 group-hover:scale-[1.025]" />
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
