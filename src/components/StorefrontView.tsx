import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import {
  ArrowRight, BatteryCharging, Cable, Check, CheckCircle2, ChevronRight,
  Clock3, Headphones, Monitor, PackageCheck, Search, ShieldCheck,
  Smartphone, Sparkles, Wrench, X,
} from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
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

const CATEGORIES: { category: Category; label: string; detail: string; icon: LucideIcon }[] = [
  { category: 'Pantalla OLED', label: 'Pantallas', detail: 'Displays y módulos de imagen', icon: Monitor },
  { category: 'Batería', label: 'Baterías', detail: 'Energía y autonomía', icon: BatteryCharging },
  { category: 'Tapa trasera', label: 'Tapas traseras', detail: 'Cristal y acabado exterior', icon: Smartphone },
  { category: 'Flex de carga', label: 'Flex y conectores', detail: 'Puertos y componentes', icon: Cable },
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
  const storyRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: storyRef, offset: ['start start', 'end end'] });
  const op1 = useTransform(scrollYProgress, [0, .1, .29, .39], [1, 1, 0, 0]);
  const op2 = useTransform(scrollYProgress, [.28, .4, .61, .73], [0, 1, 1, 0]);
  const op3 = useTransform(scrollYProgress, [.62, .75, 1], [0, 1, 1]);
  const y1 = useTransform(scrollYProgress, [0, .36], [0, -22]);
  const y2 = useTransform(scrollYProgress, [.28, .4, .61, .73], [22, 0, 0, -20]);
  const y3 = useTransform(scrollYProgress, [.62, .75, 1], [22, 0, 0]);
  const imageScale = useTransform(scrollYProgress, [0, .5, 1], [.95, 1.03, 1]);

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
  const story = [
    { id: '01', label: 'PANTALLAS', title: 'Vuelve a ver cada detalle.', body: 'Encuentra el display para tu modelo y revisa la compatibilidad antes de elegir.', category: 'Pantalla OLED' as Category, icon: Monitor, product: live.find(p => p.category === 'Pantalla OLED' && p.stock > 0) ?? hero },
    { id: '02', label: 'BATERÍAS', title: 'Energía para seguir.', body: 'Consulta capacidad, características y lo que incluye cada batería.', category: 'Batería' as Category, icon: BatteryCharging, product: live.find(p => p.category === 'Batería' && p.stock > 0) ?? hero },
    { id: '03', label: 'COMPONENTES', title: 'Cada pieza tiene su lugar.', body: 'Explora tapas, flex y componentes por familia de iPhone. La compatibilidad va primero.', category: 'Flex de carga' as Category, icon: Cable, product: live.find(p => p.category === 'Flex de carga' && p.stock > 0) ?? live.find(p => p.category === 'Tapa trasera' && p.stock > 0) ?? hero },
  ];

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
    }, 1700);
  };
  const wa = storeConfig.sellerWhatsappNumber
    ? 'https://wa.me/' + storeConfig.sellerWhatsappNumber + '?text=' + encodeURIComponent('Hola, necesito ayuda para encontrar una refacción para iPhone.')
    : null;

  const panel = (item: (typeof story)[number]) => {
    const Icon = item.icon;
    const p = item.product;
    return (
      <div className="grid h-full items-center gap-6 lg:grid-cols-[.9fr_1.1fr] lg:gap-12">
        <div className="max-w-xl">
          <p className="mb-5 flex items-center gap-3 text-[11px] font-semibold tracking-[.16em] text-[#1269D3]">
            <span>{item.id}</span><span className="h-px w-9 bg-[#A9BDD6]" /><span>{item.label}</span>
          </p>
          <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#EAF2FC] text-[#1269D3]"><Icon className="h-6 w-6" /></div>
          <h3 className="text-[34px] font-semibold leading-[1.08] tracking-[-.04em] text-[#152238] sm:text-[44px] lg:text-[50px]">{item.title}</h3>
          <p className="mt-5 max-w-md text-[15px] leading-7 text-[#637187]">{item.body}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => chooseCategory(item.category)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#1269D3] px-6 text-sm font-semibold text-white transition hover:bg-[#0B58B7]">Explorar piezas <ArrowRight className="h-4 w-4" /></button>
            {p && <span className="text-sm font-semibold text-[#24334A]">{formatMxn(p.price)}</span>}
          </div>
          <p className="mt-7 flex items-center gap-2 text-xs font-medium text-[#748399]"><ShieldCheck className="h-4 w-4 text-[#16866E]" />Verifica la compatibilidad antes de comprar</p>
        </div>
        <div className="relative mx-auto w-full max-w-[550px]">
          <div className="absolute inset-8 rounded-full bg-[#DCEBFC] blur-3xl" />
          <motion.div style={reduceMotion ? undefined : { scale: imageScale }} className="relative rounded-[28px] border border-[#E7ECF3] bg-white p-5 shadow-[0_25px_65px_rgba(27,53,85,.11)] sm:p-8">
            <div className="flex items-center justify-between text-[10px] font-semibold tracking-[.14em] text-[#8795A8]"><span>REPARACEL · REFACCIONES</span><span className="rounded-full bg-[#ECF8F3] px-3 py-1 text-[#16866E]">POR MODELO</span></div>
            <div className="mt-5 flex aspect-[1.25/1] items-center justify-center rounded-[20px] bg-[#F5F7FA] p-7">
              {p ? <ProductImage src={p.gallery[0]?.src ?? ''} alt={p.gallery[0]?.alt ?? p.name} fallbackLabel={p.name} className="h-full w-full object-contain" /> : <Smartphone className="h-24 w-24 text-[#A4B2C3]" />}
            </div>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#8492A5]">{p ? (p.series || 'Apple') + ' · ' + p.category : 'PIEZAS PARA IPHONE'}</p>
                <p className="mt-1 line-clamp-2 text-base font-semibold text-[#1C2B40]">{p?.name ?? 'Refacciones para iPhone'}</p>
                <p className="mt-1 text-xs text-[#77869A]">{p?.shortNote ?? 'Encuentra la pieza que necesitas.'}</p>
              </div>
              {p && <button type="button" disabled={!p.published || p.stock < 1} onClick={() => add(p.id)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#D9E2ED] px-4 text-xs font-semibold text-[#1B5FB7] hover:bg-[#F2F7FD] disabled:opacity-40">{addedId === p.id ? <Check className="h-4 w-4" /> : null}{addedId === p.id ? 'Agregado' : 'Agregar'}</button>}
            </div>
          </motion.div>
          <div className="absolute -bottom-4 -left-3 hidden rounded-2xl border border-[#E7ECF3] bg-white px-4 py-3 text-xs font-semibold text-[#32435A] shadow-lg sm:block"><CheckCircle2 className="mr-2 inline h-4 w-4 text-[#16866E]" />{p && p.stock > 0 ? 'Disponible en catálogo' : 'Consulta disponibilidad'}</div>
        </div>
      </div>
    );
  };

  return (
    <div className="pb-12">
      <section className="relative isolate overflow-hidden rounded-[30px] bg-[#F2F5F9]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 h-[420px] w-[420px] rounded-full bg-[#CFE4FF]/70 blur-[85px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/3 h-[320px] w-[320px] rounded-full bg-[#E2EAF4]/80 blur-[90px]" />
        <div className="relative grid items-center gap-9 px-6 py-10 sm:px-9 sm:py-12 lg:grid-cols-[1.04fr_.96fr] lg:gap-12 lg:px-14 lg:py-16">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#D8E3F0] bg-white/75 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#42617F]"><Sparkles className="h-3.5 w-3.5 text-[#1269D3]" />Especialistas en refacciones para iPhone</div>
            <h1 className="max-w-[680px] text-[38px] font-semibold leading-[1.04] tracking-[-.05em] text-[#17263C] sm:text-[50px] lg:text-[60px]">La pieza correcta.<span className="block text-[#1269D3]">La reparación empieza aquí.</span></h1>
            <p className="mt-5 max-w-xl text-[15px] leading-7 text-[#627187] sm:text-[17px]">Pantallas, baterías, tapas y componentes para iPhone. Encuentra la refacción por modelo y revisa sus detalles antes de comprar.</p>
            <form role="search" onSubmit={e => { e.preventDefault(); goCatalog(); }} className="mt-8 flex min-h-[58px] items-center gap-3 rounded-2xl border border-[#E1E7EF] bg-white px-4 shadow-[0_12px_35px_rgba(37,62,92,.09)]">
              <Search className="h-5 w-5 shrink-0 text-[#73839A]" />
              <input type="search" value={searchTerm} onChange={e => onSearchChange(e.target.value)} aria-label="Buscar refacciones para iPhone" placeholder="Busca por modelo, pieza o característica..." className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#172235] outline-none placeholder:text-[#929EAE]" />
              {searchTerm && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda" className="rounded-full p-2 text-[#738198] hover:bg-[#EEF2F7]"><X className="h-4 w-4" /></button>}
              <button type="submit" className="hidden min-h-10 items-center gap-2 rounded-xl bg-[#1269D3] px-4 text-[13px] font-semibold text-white hover:bg-[#0C5BBB] sm:inline-flex">Buscar <ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[12px] font-medium text-[#61738A]"><span><CheckCircle2 className="mr-1 inline h-4 w-4 text-[#16866E]" />Compatibilidad por modelo</span><span><CheckCircle2 className="mr-1 inline h-4 w-4 text-[#16866E]" />Atención técnica</span></div>
          </div>
          <div className="relative mx-auto w-full max-w-[480px]">
            <div className="absolute inset-8 rounded-full bg-[#A9CEFA]/55 blur-3xl" />
            <div className="relative rounded-[28px] border border-white/90 bg-white/80 p-5 shadow-[0_25px_70px_rgba(28,57,91,.12)] backdrop-blur-sm sm:p-7">
              <div className="flex items-center justify-between text-[10px] font-semibold tracking-[.15em] text-[#8291A5]"><span>REPARACEL · SELECCIÓN</span><span className="rounded-full bg-[#EAF5F1] px-2.5 py-1 text-[#16866E]">CATÁLOGO APPLE</span></div>
              <div className="mt-5 flex aspect-[1.1/1] items-center justify-center rounded-[22px] bg-[#F2F5F9] p-7">{hero ? <ProductImage src={hero.gallery[0]?.src ?? ''} alt={hero.gallery[0]?.alt ?? hero.name} fallbackLabel={hero.name} className="h-full w-full object-contain" /> : <Smartphone className="h-24 w-24 text-[#A4B2C3]" />}</div>
              <div className="mt-5 flex items-end justify-between gap-4"><div className="min-w-0"><p className="text-[10px] font-semibold text-[#8795A8]">ENCUENTRA TU REFACCIÓN</p><p className="mt-1 text-lg font-semibold text-[#1C2B40]">{hero?.name ?? 'Refacciones para iPhone'}</p>{hero && <p className="mt-1 text-sm font-semibold text-[#1269D3]">{formatMxn(hero.price)}</p>}</div><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#1269D3] text-white"><ShieldCheck className="h-6 w-6" /></span></div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Ventajas de ReparaCel" className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { icon: ShieldCheck, title: 'Garantía clara', detail: 'Consulta cobertura y condiciones por pieza.' },
          { icon: PackageCheck, title: storeConfig.express24hEnabled ? storeConfig.express24hLabel : 'Opciones de entrega', detail: 'Información de entrega antes de pagar.' },
          { icon: Wrench, title: storeConfig.repairServiceEnabled ? 'Instalación disponible' : 'Piezas para técnicos', detail: storeConfig.repairServiceEnabled ? 'Servicio en ' + storeConfig.repairWorkshopLocation + '.' : 'Refacciones para reparación profesional.' },
          { icon: Headphones, title: 'Atención personal', detail: 'Te ayudamos a identificar la pieza correcta.' },
        ].map(item => { const Icon = item.icon; return <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-[#E9EDF3] bg-white p-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EEF4FB] text-[#1269D3]"><Icon className="h-5 w-5" /></span><div><p className="text-[13px] font-semibold text-[#23344B]">{item.title}</p><p className="mt-1 text-[11px] leading-5 text-[#7B899B]">{item.detail}</p></div></div>; })}
      </section>

      <section className="pt-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold tracking-[.17em] text-[#1269D3]">COMPRA POR CATEGORÍA</p><h2 className="mt-2 text-[28px] font-semibold tracking-[-.04em] text-[#17263C] sm:text-[34px]">Encuentra lo que necesitas.</h2><p className="mt-2 text-sm text-[#718096]">Cuatro familias de piezas, un mismo lugar para encontrarlas.</p></div><button type="button" onClick={() => { setCategory('Todas'); goCatalog(); }} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1269D3] hover:gap-2">Ver catálogo completo <ArrowRight className="h-4 w-4" /></button></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{CATEGORIES.map(item => { const Icon = item.icon; const count = live.filter(p => p.category === item.category).length; return <button key={item.category} type="button" onClick={() => chooseCategory(item.category)} className="group flex min-h-[178px] flex-col justify-between rounded-[22px] border border-[#E6EBF2] bg-white p-5 text-left transition duration-300 hover:-translate-y-1 hover:border-[#C9DDF5] hover:shadow-[0_18px_40px_rgba(33,67,109,.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1269D3]"><div className="flex justify-between"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#EEF4FB] text-[#1269D3] group-hover:bg-[#1269D3] group-hover:text-white"><Icon className="h-6 w-6" /></span><span className="font-mono text-[11px] text-[#A3AFBE]">{String(CATEGORIES.indexOf(item) + 1).padStart(2, '0')}</span></div><div className="mt-5 flex items-end justify-between"><div><h3 className="text-base font-semibold text-[#1C2B40]">{item.label}</h3><p className="mt-1 text-xs text-[#8390A1]">{item.detail}</p><p className="mt-2 text-[10px] font-semibold text-[#1269D3]">{count} {count === 1 ? 'producto' : 'productos'}</p></div><ChevronRight className="h-5 w-5 text-[#A4B0BF] group-hover:translate-x-1 group-hover:text-[#1269D3]" /></div></button>; })}</div>
      </section>

      <section className="mt-16 overflow-hidden rounded-[30px] bg-[#F3F6FA]">
        <div className="px-6 pb-3 pt-9 sm:px-10 sm:pt-12 lg:px-14"><p className="text-[10px] font-semibold tracking-[.17em] text-[#1269D3]">PIEZAS QUE HACEN LA DIFERENCIA</p><h2 className="mt-2 max-w-2xl text-[29px] font-semibold tracking-[-.04em] text-[#17263C] sm:text-[38px]">Conoce cada componente antes de elegir.</h2></div>
        {reduceMotion ? (
          <div className="grid gap-4 px-6 py-7 sm:px-10 lg:grid-cols-3 lg:px-14">{story.map(item => { const Icon = item.icon; return <article key={item.id} className="rounded-2xl border border-[#E6EBF2] bg-white p-5"><Icon className="h-6 w-6 text-[#1269D3]" /><p className="mt-4 text-[10px] font-semibold text-[#1269D3]">{item.label}</p><h3 className="mt-2 text-xl font-semibold text-[#17263C]">{item.title}</h3><p className="mt-2 text-sm leading-6 text-[#68788E]">{item.body}</p><button type="button" onClick={() => chooseCategory(item.category)} className="mt-4 text-sm font-semibold text-[#1269D3]">Explorar <ArrowRight className="inline h-4 w-4" /></button></article>; })}</div>
        ) : (
          <div ref={storyRef} className="relative h-[245vh] min-h-[1500px]"><div className="sticky top-16 relative flex h-[calc(100vh-64px)] min-h-[560px] items-center overflow-hidden px-6 py-8 sm:px-10 lg:px-14">
            <motion.div style={{ opacity: op1, y: y1 }} className="absolute inset-0 px-6 py-8 sm:px-10 lg:px-14">{panel(story[0])}</motion.div>
            <motion.div style={{ opacity: op2, y: y2 }} className="absolute inset-0 px-6 py-8 sm:px-10 lg:px-14">{panel(story[1])}</motion.div>
            <motion.div style={{ opacity: op3, y: y3 }} className="absolute inset-0 px-6 py-8 sm:px-10 lg:px-14">{panel(story[2])}</motion.div>
            <div className="absolute bottom-5 left-6 right-6 flex justify-between text-[10px] font-medium text-[#8997A9] sm:left-10 sm:right-10 lg:left-14 lg:right-14"><span>DESCUBRE · COMPARA · ELIGE</span><span>Desliza para explorar</span></div>
          </div></div>
        )}
      </section>

      <section id="productos" className="scroll-mt-24 pt-14">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold tracking-[.17em] text-[#1269D3]">CATÁLOGO REPARACEL</p><h2 className="mt-2 text-[29px] font-semibold tracking-[-.04em] text-[#17263C] sm:text-[36px]">Refacciones para tu iPhone.</h2><p className="mt-2 text-sm text-[#718096]">Revisa la pieza, el modelo compatible y su disponibilidad.</p></div><span className="text-sm text-[#7E8B9D]">{filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}</span></div>
        <div className="mt-5 flex min-h-[52px] items-center gap-3 rounded-2xl border border-[#E3E9F1] bg-white px-4 shadow-sm"><Search className="h-5 w-5 shrink-0 text-[#8291A4]" /><input type="search" value={searchTerm} onChange={e => onSearchChange(e.target.value)} aria-label="Buscar en el catálogo" placeholder="Buscar por modelo, refacción o especificación..." className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#1C2B40] outline-none placeholder:text-[#9AA6B5]" />{searchTerm && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda"><X className="h-4 w-4 text-[#7D8BA0]" /></button>}</div>
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-[11px] font-semibold text-[#8794A5]">MODELO</span><button type="button" onClick={() => setSeries('Todas')} aria-pressed={series === 'Todas'} className={'min-h-9 rounded-full px-4 text-xs font-semibold ' + (series === 'Todas' ? 'bg-[#17263C] text-white' : 'bg-white text-[#5F6F83]')}>Todos</button>{seriesOptions.map(s => <button key={s} type="button" onClick={() => setSeries(s)} aria-pressed={series === s} className={'min-h-9 rounded-full px-4 text-xs font-semibold ' + (series === s ? 'bg-[#17263C] text-white' : 'bg-white text-[#5F6F83]')}>{s}</button>)}</div>
          <div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-[11px] font-semibold text-[#8794A5]">PIEZA</span><button type="button" onClick={() => setCategory('Todas')} aria-pressed={category === 'Todas'} className={'min-h-9 rounded-full px-4 text-xs font-semibold ' + (category === 'Todas' ? 'bg-[#E5F0FC] text-[#135EAF]' : 'bg-white text-[#66768A]')}>Todas</button>{CATEGORIES.map(item => <button key={item.category} type="button" onClick={() => setCategory(item.category)} aria-pressed={category === item.category} className={'min-h-9 rounded-full px-4 text-xs font-semibold ' + (category === item.category ? 'bg-[#E5F0FC] text-[#135EAF]' : 'bg-white text-[#66768A]')}>{item.label}</button>)}</div>
        </div>
        {(series !== 'Todas' || category !== 'Todas' || searchTerm.trim()) && <div className="mt-3 text-right"><button type="button" onClick={clearFilters} className="text-xs font-semibold text-[#1269D3] hover:underline">Limpiar filtros</button></div>}
        {filtered.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((p, index) => {
            const qty = cartItems.find(i => i.productId === p.id)?.quantity ?? 0;
            const available = p.stock > 0;
            const canAdd = available && qty < p.stock;
            const compatible = p.specs.find(s => s.label.toLowerCase().includes('compatibilidad'))?.value;
            const href = getProductPath(p);
            const open = (e: MouseEvent<HTMLAnchorElement>) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); onSelectProduct(p.id); } };
            return <motion.article key={p.id} initial={reduceMotion ? false : { opacity: 0, y: 14 }} whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .32, delay: (index % 3) * .05 }} className="group flex flex-col overflow-hidden rounded-[22px] border border-[#E7ECF2] bg-white transition hover:-translate-y-1 hover:border-[#CADCF0] hover:shadow-[0_20px_45px_rgba(35,66,105,.09)]">
              <a href={href} onClick={open} className="relative flex aspect-[4/3] items-center justify-center bg-[#F4F6F9] p-7"><ProductImage src={p.gallery[0]?.src ?? ''} alt={p.gallery[0]?.alt ?? p.name} fallbackLabel={p.name} className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.04]" /><span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold text-[#62748A]">{p.series ?? 'Apple'}</span></a>
              <div className="flex flex-1 flex-col p-5"><p className="text-[10px] font-semibold text-[#1269D3]">{p.category}</p><a href={href} onClick={open} className="mt-2 text-left"><h3 className="line-clamp-2 text-[17px] font-semibold leading-snug text-[#1B2B41] group-hover:text-[#1269D3]">{p.name}</h3></a><p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[#7B899C]">{p.shortNote}</p>{compatible && <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-[#6B7A8E]"><strong>Compatibilidad:</strong> {compatible}</p>}
                <div className="mt-auto pt-5"><div className="flex items-center justify-between border-t border-[#EEF1F5] pt-4"><div><p className="text-[10px] text-[#91A0B1]">PRECIO</p><p className="text-lg font-semibold text-[#17263C]">{formatMxn(p.price)}</p></div><span className={'text-[11px] font-semibold ' + (available ? 'text-[#16866E]' : 'text-[#9A6B37]')}>{available ? 'Disponible' : 'Agotado'}</span></div>
                  <div className="mt-4 flex gap-2"><button type="button" disabled={!canAdd} onClick={() => add(p.id)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#1269D3] px-4 text-xs font-semibold text-white hover:bg-[#0B58B7] disabled:bg-[#B7C2CF]">{addedId === p.id ? <Check className="h-4 w-4" /> : null}{addedId === p.id ? 'Agregado' : canAdd ? 'Agregar a la bolsa' : 'No disponible'}</button><button type="button" onClick={() => onSelectProduct(p.id)} aria-label={'Ver detalles de ' + p.name} className="grid h-11 w-11 place-items-center rounded-full border border-[#DCE4ED] text-[#52657D] hover:border-[#1269D3] hover:text-[#1269D3]"><ArrowRight className="h-4 w-4" /></button></div>
                </div>
              </div>
            </motion.article>;
          })}</div>
        ) : <div className="mt-6 rounded-[24px] border border-dashed border-[#D7E0EA] bg-white px-6 py-14 text-center"><Search className="mx-auto h-8 w-8 text-[#91A0B1]" /><h3 className="mt-4 text-lg font-semibold text-[#1B2B41]">No encontramos esa refacción.</h3><p className="mt-2 text-sm text-[#78879A]">Prueba con otro modelo o tipo de pieza.</p><button type="button" onClick={clearFilters} className="mt-5 rounded-full bg-[#1269D3] px-5 py-3 text-sm font-semibold text-white">Ver todo el catálogo</button></div>}
      </section>

      <section className="mt-16 rounded-[28px] bg-[#15263C] px-6 py-9 text-white sm:px-10 lg:px-14"><div className="grid items-center gap-7 lg:grid-cols-[1fr_auto]"><div className="max-w-2xl"><p className="text-[10px] font-semibold tracking-[.17em] text-[#8EBEFF]">¿NO SABES QUÉ PIEZA NECESITAS?</p><h2 className="mt-3 text-[28px] font-semibold tracking-[-.04em] sm:text-[34px]">Te ayudamos a encontrar la correcta.</h2><p className="mt-3 text-sm leading-6 text-[#C2CDDA]">Comparte el modelo de tu iPhone y cuéntanos qué necesitas reparar. Nuestro equipo puede orientarte antes de tu compra.</p></div>{wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#17263C] hover:bg-[#EAF2FC]">Hablar con un asesor <ArrowRight className="h-4 w-4" /></a>}</div></section>
      {notice && <div role="status" aria-live="polite" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#17263C] px-5 py-3 text-xs font-semibold text-white shadow-xl">{notice}</div>}
      <div className="mt-10"><RecommendationStrip title={cartItems.length ? 'Completa tu reparación' : 'Más piezas para explorar'} subtitle="Sugerencias de refacciones relacionadas con tu actividad en la tienda." recommendations={recommendations} storeConfig={storeConfig} onSelectProduct={onSelectProduct} onAddToCart={onAddToCart} /></div>
      <div className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 border-t border-[#E7ECF2] pt-7 text-[11px] font-medium text-[#8996A7]"><span><ShieldCheck className="mr-1 inline h-4 w-4" />Condiciones de garantía</span><span><Clock3 className="mr-1 inline h-4 w-4" />Opciones de entrega</span><span><Wrench className="mr-1 inline h-4 w-4" />Servicio de instalación</span></div>
    </div>
  );
}
