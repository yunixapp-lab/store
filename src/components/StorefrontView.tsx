import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import {
  ArrowRight, ArrowUpRight, BatteryCharging, Cable, Check, CheckCircle2,
  ChevronRight, Clock3, Gem, Headphones, Monitor, PackageCheck, Search,
  ShieldCheck, Smartphone, Sparkles, Wrench, X, Zap,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import type { AppleSeries, CartItem, Category, OrderRecord, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getSmartRecommendations } from '../utils/recommendations';
import { getProductPath } from '../utils/slug';
import { ProductImage } from './ProductImage';
import { RecommendationStrip } from './RecommendationStrip';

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

const CATEGORIES: { category: Category; label: string; detail: string; icon: LucideIcon; tone: string; accent: string; wash: string }[] = [
  { category: 'Pantalla OLED', label: 'Pantallas', detail: 'Claridad en cada detalle', icon: Monitor, tone: 'from-[#DCE8F8] to-[#F1F5FC]', accent: '#456C9C', wash: '#E6EEF9' },
  { category: 'Batería', label: 'Baterías', detail: 'Energía que vuelve contigo', icon: BatteryCharging, tone: 'from-[#DFE9D9] to-[#F2F5EB]', accent: '#58764D', wash: '#E9F0E3' },
  { category: 'Tapa trasera', label: 'Tapas traseras', detail: 'El acabado que lo transforma', icon: Smartphone, tone: 'from-[#F4DFD9] to-[#F9EFEB]', accent: '#B66E62', wash: '#F8EAE5' },
  { category: 'Flex de carga', label: 'Flex y conectores', detail: 'Precisión en cada conexión', icon: Cable, tone: 'from-[#EFE5CF] to-[#F7F1E5]', accent: '#A27B3E', wash: '#F4EBD8' },
];
const SERIES: AppleSeries[] = ['iPhone 15', 'iPhone 14', 'iPhone 13', 'iPhone 12'];

export function StorefrontView({
  products, cartItems, orders, recentProductIds, storeConfig, searchTerm,
  onSearchChange, onSelectProduct, onAddToCart,
}: StorefrontViewProps) {
  const [series, setSeries] = useState<AppleSeries | 'Todas'>('Todas');
  const [category, setCategory] = useState<Category | 'Todas'>('Todas');
  const [addedId, setAddedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const timerRef = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const live = useMemo(() => products.filter(p => p.published && p.brand === 'Apple'), [products]);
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

  const hero = live.find(p => p.category === 'Pantalla OLED' && p.stock > 0) ?? live.find(p => p.stock > 0) ?? live[0];
  const categoryStories = CATEGORIES.map((item, index) => ({
    ...item,
    product: live.find(p => p.category === item.category && p.stock > 0) ?? live.find(p => p.category === item.category) ?? live[index % Math.max(live.length, 1)],
  }));

  const goCatalog = () => document.getElementById('productos')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  const chooseCategory = (value: Category) => { setCategory(value); setSeries('Todas'); goCatalog(); };
  const clearFilters = () => { setSeries('Todas'); setCategory('Todas'); onSearchChange(''); };
  const add = (id: string) => {
    if (!onAddToCart(id, 1)) { setNotice('No fue posible agregar la pieza. Revisa su disponibilidad.'); return; }
    setAddedId(id);
    setNotice('La refacción se agregó a tu bolsa.');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setAddedId(v => v === id ? null : v);
      setNotice('');
    }, 1800);
  };
  const wa = storeConfig.sellerWhatsappNumber
    ? 'https://wa.me/' + storeConfig.sellerWhatsappNumber + '?text=' + encodeURIComponent('Hola, necesito ayuda para encontrar una refacción para iPhone.')
    : null;

  const openProduct = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      onSelectProduct(id);
    }
  };

  return (
    <div className="reparacel-editorial pb-12">
      <div className="mb-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full border border-[#E6DED0] bg-[#FBF8F2] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[.16em] text-[#52685A] sm:justify-between sm:px-6">
        <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[#9A7D4E]" />Selección de componentes para iPhone</span>
        <span className="hidden text-[#9B907D] sm:inline">Precisión · Estilo · Confianza</span>
        <span className="inline-flex items-center gap-1.5 text-[#78906E]"><CheckCircle2 className="h-3.5 w-3.5" />Atención personalizada</span>
      </div>

      <section className="relative isolate overflow-hidden rounded-[34px] border border-[#E8E0D3] bg-[#F2ECE1] shadow-[0_24px_70px_rgba(57,50,38,.08)]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-36 h-[540px] w-[540px] rounded-full bg-[#D7E4D6]/80 blur-[2px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-52 left-[28%] h-[440px] w-[440px] rounded-full bg-[#E6CFCA]/55 blur-[2px]" />
        <div aria-hidden="true" className="pointer-events-none absolute right-[36%] top-10 h-32 w-32 rounded-full border border-white/50" />
        <div aria-hidden="true" className="pointer-events-none absolute right-[33%] top-7 h-40 w-40 rounded-full border border-white/40" />
        <div className="relative grid min-h-[570px] items-center gap-8 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.02fr_.98fr] lg:gap-4 lg:px-16 lg:py-16">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: .7, ease: [.22, 1, .36, 1] }}
            className="relative z-10 max-w-[650px]"
          >
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#D6DCCF] bg-white/65 px-4 py-2 text-[10px] font-semibold uppercase tracking-[.18em] text-[#566B57] backdrop-blur">
              <Gem className="h-3.5 w-3.5 text-[#A58A5B]" />
              The ReparaCel edit · Vol. 01
            </div>
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[.25em] text-[#9B8060]">Una nueva forma de elegir refacciones</p>
            <h1 className="max-w-[700px] font-display text-[57px] font-medium leading-[.88] tracking-[-.045em] text-[#26382D] sm:text-[72px] lg:text-[84px]">
              La precisión
              <span className="mt-2 block font-display italic font-normal text-[#69836B]">también es belleza.</span>
            </h1>
            <p className="mt-7 max-w-[470px] text-[14px] leading-7 text-[#687467] sm:text-[15px]">
              Refacciones para iPhone seleccionadas con cuidado. Encuentra la pieza exacta, descubre sus detalles y vuelve a disfrutar cada función.
            </p>
            <form role="search" onSubmit={e => { e.preventDefault(); goCatalog(); }} className="mt-8 flex min-h-[60px] max-w-[540px] items-center gap-3 rounded-full border border-white/90 bg-white/85 px-5 shadow-[0_15px_38px_rgba(62,75,58,.11)] backdrop-blur">
              <Search className="h-[18px] w-[18px] shrink-0 text-[#789079]" />
              <input type="search" value={searchTerm} onChange={e => onSearchChange(e.target.value)} aria-label="Buscar refacciones para iPhone" placeholder="¿Qué pieza estás buscando?" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#304237] outline-none placeholder:text-[#A0A79B]" />
              {searchTerm && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda" className="rounded-full p-2 text-[#899488] hover:bg-[#F1F3EE]"><X className="h-4 w-4" /></button>}
              <button type="submit" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#355442] text-white transition hover:bg-[#243E30] sm:h-11 sm:w-11" aria-label="Buscar"><ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] font-medium text-[#657565]">
              <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#718A6F]" />Compatibilidad por modelo</span>
              <span className="inline-flex items-center gap-2"><Headphones className="h-4 w-4 text-[#718A6F]" />Asesoría cercana</span>
            </div>
            <button type="button" onClick={goCatalog} className="mt-8 inline-flex items-center gap-2 border-b border-[#8A9C83] pb-1.5 text-[12px] font-semibold tracking-[.04em] text-[#355442] transition hover:gap-3">
              Descubrir la colección <ArrowUpRight className="h-4 w-4" />
            </button>
          </motion.div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: .94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: .85, delay: .12, ease: [.22, 1, .36, 1] }}
            className="relative mx-auto w-full max-w-[540px] lg:translate-x-3"
          >
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 aspect-square w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E1E9DD_42%,#C8D7C6_100%)] shadow-[inset_0_0_50px_rgba(255,255,255,.65)]" />
            <div aria-hidden="true" className="absolute left-[9%] top-[18%] h-3 w-3 rounded-full bg-[#C48C7E] shadow-[0_0_0_8px_rgba(196,140,126,.12)]" />
            <div aria-hidden="true" className="absolute right-[8%] top-[28%] h-2 w-2 rounded-full bg-[#A58A5B] shadow-[0_0_0_7px_rgba(165,138,91,.12)]" />
            <motion.div
              animate={reduceMotion ? undefined : { y: [0, -10, 0], rotate: [0, .6, 0] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 mx-auto w-[88%] rounded-[30px] border border-white/75 bg-white/65 p-5 shadow-[0_28px_80px_rgba(50,68,50,.17)] backdrop-blur-md sm:p-7"
            >
              <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[.19em] text-[#879486]">
                <span>ReparaCel · Selección</span>
                <span className="inline-flex items-center gap-1.5 text-[#6B866B]"><span className="h-1.5 w-1.5 rounded-full bg-[#829D7E]" />Curated for iPhone</span>
              </div>
              <div className="relative mt-5 flex aspect-[1.08/1] items-center justify-center overflow-hidden rounded-[23px] bg-[linear-gradient(145deg,#F5F4EE_0%,#E6EBE1_100%)] p-8">
                <div aria-hidden="true" className="absolute inset-5 rounded-full border border-white/65" />
                {hero ? (
                  <ProductImage src={hero.gallery[0]?.src ?? ''} alt={hero.gallery[0]?.alt ?? hero.name} fallbackLabel={hero.name} className="relative z-10 h-full w-full object-contain drop-shadow-[0_22px_22px_rgba(40,54,39,.15)]" />
                ) : <Smartphone className="h-28 w-28 text-[#93A38F]" strokeWidth={1} />}
                <span className="absolute bottom-4 left-4 rounded-full border border-white/70 bg-white/70 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.16em] text-[#607461]">Pieza destacada</span>
              </div>
              <div className="mt-5 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[9px] font-semibold uppercase tracking-[.17em] text-[#9A9B8C]">La selección del día</p>
                  <p className="mt-1 line-clamp-2 font-display text-[25px] leading-tight text-[#304237]">{hero?.name ?? 'Refacciones para iPhone'}</p>
                  {hero && <p className="mt-1 text-sm font-semibold text-[#67816A]">{formatMxn(hero.price)}</p>}
                </div>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#355442] text-[#F5E9CC]"><Sparkles className="h-5 w-5" /></span>
              </div>
            </motion.div>
            <div className="absolute -bottom-3 -left-1 z-20 hidden items-center gap-3 rounded-2xl border border-white/80 bg-[#FBF8F2] px-4 py-3 shadow-[0_14px_35px_rgba(49,67,48,.13)] sm:flex">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E7EDE2] text-[#6B866B]"><Check className="h-4 w-4" /></span>
              <span><strong className="block text-[11px] text-[#415545]">Elegir bien importa</strong><small className="text-[10px] text-[#8A9586]">Compatibilidad primero</small></span>
            </div>
            <div className="absolute -right-2 bottom-[18%] z-20 hidden rounded-2xl border border-white/70 bg-[#E8DAD4]/90 px-4 py-3 text-center shadow-lg sm:block">
              <span className="block font-display text-[24px] leading-none text-[#8B6055]">01</span>
              <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[.16em] text-[#946E64]">Detalle</span>
            </div>
          </motion.div>
        </div>
        <div className="relative border-t border-white/60 bg-white/35 px-6 py-3.5">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[9px] font-semibold uppercase tracking-[.17em] text-[#72816F] sm:justify-between sm:px-8">
            <span>Hecho para reparar</span><span>Diseñado para elegir mejor</span><span>Una pieza a la vez</span>
          </div>
        </div>
      </section>

      <section aria-label="Beneficios de ReparaCel" className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { icon: ShieldCheck, title: 'Compra con claridad', detail: 'Consulta condiciones y garantía por producto.', tone: 'bg-[#E8EEE4] text-[#637C60]' },
          { icon: PackageCheck, title: storeConfig.express24hEnabled ? storeConfig.express24hLabel : 'Opciones de entrega', detail: 'Conoce las opciones antes de finalizar.', tone: 'bg-[#E8EDF5] text-[#667F9E]' },
          { icon: Wrench, title: storeConfig.repairServiceEnabled ? 'Instalación disponible' : 'Pensado para técnicos', detail: storeConfig.repairServiceEnabled ? 'Servicio en ' + storeConfig.repairWorkshopLocation + '.' : 'Refacciones para reparación profesional.', tone: 'bg-[#F5E8E3] text-[#AA766B]' },
          { icon: Headphones, title: 'Estamos para ayudarte', detail: 'Te orientamos para identificar la pieza.', tone: 'bg-[#F2EBD9] text-[#9A7C49]' },
        ].map(item => { const Icon = item.icon; return (
          <div key={item.title} className="group flex items-start gap-3 rounded-[21px] border border-[#EAE3D8] bg-[#FFFEFA] p-4 transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(53,68,49,.07)]">
            <span className={'grid h-11 w-11 shrink-0 place-items-center rounded-2xl ' + item.tone}><Icon className="h-[19px] w-[19px]" strokeWidth={1.6} /></span>
            <div><p className="text-[12px] font-semibold text-[#3D5142]">{item.title}</p><p className="mt-1 text-[10px] leading-5 text-[#899184]">{item.detail}</p></div>
          </div>
        ); })}
      </section>

      <section className="pt-20 sm:pt-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#A17E56]">Encuentra tu pieza</p>
            <h2 className="mt-2 font-display text-[44px] leading-[.98] tracking-[-.035em] text-[#2E4034] sm:text-[55px]">Una colección,<br /><span className="italic text-[#7A9277]">cuatro especialidades.</span></h2>
            <p className="mt-4 max-w-lg text-[13px] leading-6 text-[#7D8679]">Explora por tipo de refacción y encuentra una opción que encaje con tu equipo.</p>
          </div>
          <button type="button" onClick={() => { setCategory('Todas'); goCatalog(); }} className="mb-1 inline-flex items-center gap-2 border-b border-[#A5B29C] pb-1.5 text-[11px] font-semibold uppercase tracking-[.12em] text-[#526A55] transition hover:gap-3">Ver toda la tienda <ArrowUpRight className="h-4 w-4" /></button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((item, index) => {
            const Icon = item.icon;
            const count = live.filter(p => p.category === item.category).length;
            const featured = live.find(p => p.category === item.category && p.stock > 0) ?? live.find(p => p.category === item.category);
            return (
              <motion.button
                key={item.category}
                type="button"
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: .2 }}
                transition={{ duration: .55, delay: index * .07, ease: [.22, 1, .36, 1] }}
                onClick={() => chooseCategory(item.category)}
                className={'group relative isolate flex min-h-[250px] flex-col overflow-hidden rounded-[26px] border border-white/80 bg-gradient-to-br ' + item.tone + ' p-5 text-left shadow-[0_10px_28px_rgba(69,75,59,.045)] transition duration-500 hover:-translate-y-2 hover:shadow-[0_25px_45px_rgba(69,75,59,.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079]'}
              >
                <div aria-hidden="true" className="absolute -right-10 -top-12 h-44 w-44 rounded-full border border-white/60 transition duration-700 group-hover:scale-125" />
                <div aria-hidden="true" className="absolute -right-4 -top-5 h-32 w-32 rounded-full border border-white/50" />
                <div className="relative z-10 flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/70 bg-white/55 backdrop-blur" style={{ color: item.accent }}><Icon className="h-5 w-5" strokeWidth={1.55} /></span>
                  <span className="font-display text-[22px] italic text-[#879184]/75">0{index + 1}</span>
                </div>
                {featured && (
                  <div className="absolute bottom-7 right-3 z-0 h-28 w-28 opacity-70 transition duration-500 group-hover:scale-110 group-hover:rotate-3">
                    <ProductImage src={featured.gallery[0]?.src ?? ''} alt={featured.gallery[0]?.alt ?? featured.name} fallbackLabel={featured.name} className="h-full w-full object-contain drop-shadow-[0_12px_12px_rgba(35,47,36,.12)]" />
                  </div>
                )}
                <div className="relative z-10 mt-auto max-w-[78%]">
                  <h3 className="font-display text-[31px] leading-none text-[#314437]">{item.label}</h3>
                  <p className="mt-2 text-[10px] leading-5 text-[#69786A]">{item.detail}</p>
                  <span className="mt-4 inline-flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.14em]" style={{ color: item.accent }}>{count} {count === 1 ? 'producto' : 'productos'} <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="relative mt-20 overflow-hidden rounded-[32px] bg-[#30483A] px-6 py-9 text-[#FBF8F1] sm:px-10 sm:py-12 lg:px-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-10 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative grid gap-6 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[.24em] text-[#D9C49B]">El cuidado está en los detalles</p>
            <h2 className="mt-3 font-display text-[39px] leading-[.98] tracking-[-.025em] sm:text-[49px]">Una buena reparación<br /><span className="italic text-[#D9C49B]">comienza al elegir.</span></h2>
          </div>
          <div className="flex flex-col gap-4 border-t border-white/15 pt-5 lg:border-l lg:border-t-0 lg:pl-9 lg:pt-0">
            <p className="max-w-xl text-[13px] leading-7 text-[#D5DED4]">Cada equipo tiene sus particularidades. Por eso reunimos la información importante para que puedas comparar, revisar compatibilidad y tomar una decisión con confianza.</p>
            <div className="flex flex-wrap gap-3">
              <span className="rounded-full border border-white/20 px-4 py-2 text-[9px] font-semibold uppercase tracking-[.13em] text-[#E3E9DC]">Compatibilidad clara</span>
              <span className="rounded-full border border-white/20 px-4 py-2 text-[9px] font-semibold uppercase tracking-[.13em] text-[#E3E9DC]">Detalles de producto</span>
              <span className="rounded-full border border-white/20 px-4 py-2 text-[9px] font-semibold uppercase tracking-[.13em] text-[#E3E9DC]">Atención humana</span>
            </div>
          </div>
        </div>
      </section>

      <section id="productos" className="scroll-mt-24 pt-20 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#A17E56]">The collection</p>
            <h2 className="mt-2 font-display text-[45px] leading-[.98] tracking-[-.04em] text-[#2E4034] sm:text-[58px]">Piezas con propósito.</h2>
            <p className="mt-3 max-w-xl text-[13px] leading-6 text-[#7D8679]">Cada detalle importa. Elige tu modelo y descubre las refacciones disponibles.</p>
          </div>
          <span className="rounded-full border border-[#E4DDCF] bg-[#FFFEFA] px-4 py-2 text-[10px] font-semibold uppercase tracking-[.12em] text-[#7C887B]">{filtered.length} {filtered.length === 1 ? 'pieza' : 'piezas'}</span>
        </div>

        <div className="mt-7 flex min-h-[58px] items-center gap-3 rounded-full border border-[#E7E0D5] bg-[#FFFEFA] px-5 shadow-[0_8px_24px_rgba(69,75,59,.045)]">
          <Search className="h-[17px] w-[17px] shrink-0 text-[#82927F]" />
          <input type="search" value={searchTerm} onChange={e => onSearchChange(e.target.value)} aria-label="Buscar en el catálogo" placeholder="Busca por modelo, nombre de pieza o especificación..." className="min-w-0 flex-1 bg-transparent py-3 text-[12px] text-[#304237] outline-none placeholder:text-[#A3AA9E]" />
          {searchTerm && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda" className="rounded-full p-2 text-[#889587] hover:bg-[#F2F1EA]"><X className="h-4 w-4" /></button>}
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 w-14 text-[9px] font-semibold uppercase tracking-[.16em] text-[#9A9E91]">Modelo</span>
            <button type="button" onClick={() => setSeries('Todas')} aria-pressed={series === 'Todas'} className={'rounded-full px-4 py-2.5 text-[10px] font-semibold transition ' + (series === 'Todas' ? 'bg-[#355442] text-white shadow-sm' : 'border border-[#E6DFD4] bg-[#FFFEFA] text-[#6E7A6E] hover:border-[#AAB9A5]')}>Todos</button>
            {seriesOptions.map(s => <button key={s} type="button" onClick={() => setSeries(s)} aria-pressed={series === s} className={'rounded-full px-4 py-2.5 text-[10px] font-semibold transition ' + (series === s ? 'bg-[#355442] text-white shadow-sm' : 'border border-[#E6DFD4] bg-[#FFFEFA] text-[#6E7A6E] hover:border-[#AAB9A5]')}>{s}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 w-14 text-[9px] font-semibold uppercase tracking-[.16em] text-[#9A9E91]">Pieza</span>
            <button type="button" onClick={() => setCategory('Todas')} aria-pressed={category === 'Todas'} className={'rounded-full px-4 py-2.5 text-[10px] font-semibold transition ' + (category === 'Todas' ? 'bg-[#E4EBDD] text-[#496448]' : 'border border-[#E6DFD4] bg-[#FFFEFA] text-[#6E7A6E] hover:border-[#AAB9A5]')}>Todas</button>
            {CATEGORIES.map(item => <button key={item.category} type="button" onClick={() => setCategory(item.category)} aria-pressed={category === item.category} className={'rounded-full px-4 py-2.5 text-[10px] font-semibold transition ' + (category === item.category ? 'bg-[#E4EBDD] text-[#496448]' : 'border border-[#E6DFD4] bg-[#FFFEFA] text-[#6E7A6E] hover:border-[#AAB9A5]')}>{item.label}</button>)}
          </div>
        </div>
        {(series !== 'Todas' || category !== 'Todas' || searchTerm.trim()) && <div className="mt-4 text-right"><button type="button" onClick={clearFilters} className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#718A70] hover:underline">Limpiar filtros</button></div>}

        {filtered.length ? (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((p, index) => {
              const qty = cartItems.find(i => i.productId === p.id)?.quantity ?? 0;
              const available = p.stock > 0;
              const canAdd = available && qty < p.stock;
              const compatible = p.specs.find(s => s.label.toLowerCase().includes('compatibilidad'))?.value;
              const href = getProductPath(p);
              const tone = CATEGORIES.find(c => c.category === p.category);
              const open = (e: MouseEvent<HTMLAnchorElement>) => openProduct(e, p.id);
              return (
                <motion.article
                  key={p.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 22 }}
                  whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: .12 }}
                  transition={{ duration: .55, delay: (index % 3) * .06, ease: [.22, 1, .36, 1] }}
                  className="group flex flex-col overflow-hidden rounded-[26px] border border-[#EAE3D8] bg-[#FFFEFA] shadow-[0_10px_30px_rgba(69,75,59,.045)] transition duration-500 hover:-translate-y-1.5 hover:border-[#C8D3C2] hover:shadow-[0_24px_48px_rgba(55,72,55,.12)]"
                >
                  <a href={href} onClick={open} className="relative flex aspect-[1.18/1] items-center justify-center overflow-hidden p-8" style={{ background: tone?.wash ?? '#F2F1EA' }}>
                    <div aria-hidden="true" className="absolute inset-5 rounded-full border border-white/65 transition duration-700 group-hover:scale-105" />
                    <ProductImage src={p.gallery[0]?.src ?? ''} alt={p.gallery[0]?.alt ?? p.name} fallbackLabel={p.name} className="relative z-10 h-full w-full object-contain transition duration-700 group-hover:scale-[1.055] drop-shadow-[0_18px_16px_rgba(43,53,42,.11)]" />
                    <span className="absolute left-4 top-4 rounded-full border border-white/80 bg-white/75 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.12em] text-[#647564] backdrop-blur">{p.series ?? 'Apple'}</span>
                    <span className="absolute right-4 top-4 rounded-full bg-white/70 px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[.14em] text-[#8A8D7F]">{p.category}</span>
                    <span className="absolute bottom-4 right-4 grid h-9 w-9 place-items-center rounded-full border border-white/80 bg-white/70 text-[#617960] opacity-0 shadow-sm transition duration-300 group-hover:translate-x-0 group-hover:opacity-100"><ArrowUpRight className="h-4 w-4" /></span>
                  </a>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <p className="text-[9px] font-semibold uppercase tracking-[.17em]" style={{ color: tone?.accent ?? '#718A70' }}>{p.category}</p>
                    <a href={href} onClick={open} className="mt-2 text-left">
                      <h3 className="line-clamp-2 font-display text-[26px] leading-[1.03] text-[#304237] transition group-hover:text-[#718A70]">{p.name}</h3>
                    </a>
                    <p className="mt-3 line-clamp-2 min-h-10 text-[11px] leading-5 text-[#8A9286]">{p.shortNote}</p>
                    {compatible && <p className="mt-3 line-clamp-2 text-[10px] leading-5 text-[#7B877A]"><strong className="font-semibold text-[#5C6E5C]">Compatible con:</strong> {compatible}</p>}
                    <div className="mt-auto pt-5">
                      <div className="flex items-end justify-between border-t border-[#EFEAE1] pt-4">
                        <div><p className="text-[8px] font-semibold uppercase tracking-[.17em] text-[#A2A496]">Precio</p><p className="mt-1 font-display text-[27px] leading-none text-[#304237]">{formatMxn(p.price)}</p></div>
                        <span className={'mb-1 inline-flex items-center gap-1.5 text-[9px] font-semibold ' + (available ? 'text-[#6F896D]' : 'text-[#B17B6C')}><span className={'h-1.5 w-1.5 rounded-full ' + (available ? 'bg-[#86A17E]' : 'bg-[#C58C7E]')} />{available ? 'Disponible' : 'Agotado'}</span>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button type="button" disabled={!canAdd} onClick={() => add(p.id)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#355442] px-4 text-[10px] font-semibold uppercase tracking-[.1em] text-white transition hover:bg-[#263F30] disabled:bg-[#C2C9BC]">{addedId === p.id ? <Check className="h-4 w-4" /> : <ShoppingBagIcon />} {addedId === p.id ? 'Añadido' : canAdd ? 'Añadir a la bolsa' : 'No disponible'}</button>
                        <button type="button" onClick={() => onSelectProduct(p.id)} aria-label={'Ver detalles de ' + p.name} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E5DED2] text-[#657A65] transition hover:border-[#9CAC97] hover:bg-[#F3F5EF]"><ArrowUpRight className="h-4 w-4" /></button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <div className="mt-7 rounded-[28px] border border-dashed border-[#D8D9CB] bg-[#FFFEFA] px-6 py-16 text-center">
            <Search className="mx-auto h-8 w-8 text-[#91A08C]" />
            <h3 className="mt-4 font-display text-[30px] text-[#34493A]">No encontramos esa pieza.</h3>
            <p className="mt-2 text-[12px] text-[#859083]">Prueba con otro modelo o tipo de refacción.</p>
            <button type="button" onClick={clearFilters} className="mt-6 rounded-full bg-[#355442] px-6 py-3 text-[10px] font-semibold uppercase tracking-[.12em] text-white">Ver toda la colección</button>
          </div>
        )}
      </section>

      <section className="relative mt-20 overflow-hidden rounded-[32px] bg-[#E9DED6] px-6 py-9 sm:px-10 sm:py-12 lg:px-14">
        <div aria-hidden="true" className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#D0DCCD]/80 blur-2xl" />
        <div className="relative grid items-center gap-7 lg:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <p className="text-[9px] font-semibold uppercase tracking-[.23em] text-[#9A6D61]">Un poco de ayuda nunca está de más</p>
            <h2 className="mt-3 font-display text-[42px] leading-[.98] text-[#3F4B3F] sm:text-[52px]">¿Buscas la pieza<br /><span className="italic text-[#9A6D61]">perfecta para tu iPhone?</span></h2>
            <p className="mt-4 max-w-xl text-[12px] leading-6 text-[#776E66]">Cuéntanos qué modelo tienes y qué necesitas reparar. Te orientamos antes de que elijas.</p>
          </div>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#355442] px-6 text-[10px] font-semibold uppercase tracking-[.12em] text-white shadow-[0_12px_28px_rgba(53,84,66,.18)] transition hover:-translate-y-1 hover:bg-[#263F30]">Hablar con un asesor <ArrowUpRight className="h-4 w-4" /></a>}
        </div>
      </section>

      {notice && <motion.div initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} role="status" aria-live="polite" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/20 bg-[#30483A] px-5 py-3 text-[11px] font-semibold text-white shadow-2xl">{notice}</motion.div>}

      <div className="mt-16 rounded-[28px] border border-[#EAE3D8] bg-[#FFFEFA] px-5 py-6 sm:px-8">
        <RecommendationStrip title={cartItems.length ? 'Completa tu reparación' : 'Más piezas para descubrir'} subtitle="Una selección de refacciones relacionadas con tu actividad en la tienda." recommendations={recommendations} storeConfig={storeConfig} onSelectProduct={onSelectProduct} onAddToCart={onAddToCart} />
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-x-7 gap-y-3 border-t border-[#E6DED2] pt-7 text-[9px] font-semibold uppercase tracking-[.15em] text-[#93998C]">
        <span><ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#7C9478]" />Condiciones de garantía</span>
        <span><Clock3 className="mr-1.5 inline h-3.5 w-3.5 text-[#7C9478]" />Opciones de entrega</span>
        <span><Wrench className="mr-1.5 inline h-3.5 w-3.5 text-[#7C9478]" />Servicio de instalación</span>
        <span><Zap className="mr-1.5 inline h-3.5 w-3.5 text-[#A58A5B]" />Atención técnica</span>
      </div>
    </div>
  );
}

function ShoppingBagIcon() {
  return <PackageCheck className="h-4 w-4" />;
}
