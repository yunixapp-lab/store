import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BatteryFull, Check, ChevronRight, CircleHelp,
  Search, ShoppingBag, ShieldCheck, Smartphone, Wrench, X,
} from 'lucide-react';
import { formatMxn } from '../utils/currency';
import type { CartItem, CatalogCartPart, CatalogCartPartKind } from '../types';

type CategoryKey = 'screens' | 'batteries' | 'backglasses';
type CatalogModel = { id: string; displayName: string; generation: number; sortOrder: number };
type CatalogVariant = {
  id: string;
  deviceModel: string;
  variant: string;
  title: string;
  description: string;
  imageUrl: string;
  salePrice: number | null;
  priceConfigured: boolean;
  published: boolean;
  available: boolean;
};
type OtherProduct = {
  id: string; name: string; category: string; description: string;
  salePrice: number | null; priceConfigured: boolean; published: boolean; available: boolean;
};
type CatalogService = {
  id: string; category: string; deviceModel: string; variant: string;
  serviceName: string; price: number;
};
type ModelParts = {
  screens: CatalogVariant[];
  batteries: CatalogVariant[];
  backglasses: CatalogVariant[];
};
type PublicCatalog = {
  models: CatalogModel[];
  otherProducts: OtherProduct[];
  services: CatalogService[];
  bundleOffer?: { active: boolean; discountMxn: number };
};
type ModalSelection = Partial<Record<CategoryKey, string>>;

const DETAIL_TABS: { id: CategoryKey; label: string; subtitle: string }[] = [
  { id: 'screens', label: 'Pantalla', subtitle: 'Tecnologías y calidades' },
  { id: 'batteries', label: 'Batería', subtitle: 'Opciones de reemplazo' },
  { id: 'backglasses', label: 'Tapa trasera', subtitle: 'Colores y acabados' },
];
const SCREEN_LABELS: Record<string, string> = {
  incell: 'Incell', oled: 'OLED', soft_oled: 'Soft OLED', remanufactured: 'Remanufacturada',
};
const BATTERY_LABELS: Record<string, string> = {
  generic: 'Genérica', original_new: 'Original nueva', remanufactured: 'Remanufacturada',
};
const SWATCHES: Record<string, string> = {
  negro: '#242426', 'negro espacial': '#34363A', 'gris espacial': '#696B70',
  grafito: '#55565C', plata: '#D6D8DC', blanco: '#F5F5F2', 'blanco estelar': '#EEE9DD',
  oro: '#C9AE82', verde: '#78917C', 'verde alpino': '#6F8273',
  'verde medianoche': '#3B514A', 'verde azulado': '#4F8888', azul: '#6687B6',
  'azul medianoche': '#263B59', 'azul pacífico': '#526E91', 'azul sierra': '#7C94B5',
  'azul profundo': '#284A79', 'azul neblina': '#9DB6CA', 'azul cielo': '#91B8D4',
  ultramarino: '#465CA8', morado: '#A58BBE', 'morado oscuro': '#65536F',
  lavanda: '#B8A5D0', rosa: '#E7A9B9', 'rosa pálido': '#E6C6CB',
  amarillo: '#E5CA61', 'naranja cósmico': '#C87946', naranja: '#C87946',
  'titanio negro': '#49484A', 'titanio blanco': '#D7D8D9',
  'titanio natural': '#B8A993', 'titanio azul': '#687A91',
  'titanio del desierto': '#B5A18B', burdeos: '#6D293A', borgoña: '#6D293A',
  glaciar: '#C9D8E4', 'blanco nube': '#E8E8E6', 'oro claro': '#D9C7A5',
  'cielo nocturno': '#3C4558', rojo: '#C93543', '(product)red': '#C93543',
  salvia: '#9AA68C', medianoche: '#363A47',
};
const SERVICE_DEFAULTS = [
  { category: 'screen_installation', title: 'Cambio de pantalla', description: 'Reemplazo de pantalla y revisión de respuesta táctil.' },
  { category: 'battery_installation', title: 'Cambio de batería', description: 'Atiende problemas de autonomía o apagados inesperados.' },
  { category: 'backglass_installation', title: 'Cambio de tapa trasera', description: 'Elige el color y acabado compatible con tu iPhone.' },
  { category: 'port_maintenance', title: 'Centro de carga', description: 'Diagnóstico y mantenimiento del puerto de carga.' },
  { category: 'technical_service', title: 'Diagnóstico técnico', description: 'Orientación para identificar la falla de tu dispositivo.' },
];
const formatMoney = (value: number) => formatMxn(value);
const normalizeColor = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function colorSwatch(value: string): string {
  const key = normalizeColor(value);
  const match = Object.entries(SWATCHES).find(([name]) => normalizeColor(name) === key);
  if (match) return match[1];
  if (key.includes('rojo')) return '#C93543';
  if (key.includes('verde')) return '#6F9279';
  if (key.includes('azul')) return '#6687B6';
  if (key.includes('negro')) return '#292A2C';
  return '#B9BBC1';
}

function modelImage(model: CatalogModel): string | null {
  const name = model.displayName.toLocaleLowerCase('es-MX');
  if (name === 'iphone 16e') return '/api/iphone-image/16e';
  if (name === 'iphone 17e') return '/api/iphone-image/17e';
  if (name === 'iphone air') return '/api/iphone-image/air';
  if (name.startsWith('iphone se (')) return '/api/iphone-image/se';
  const match = model.displayName.match(/iPhone\s+(1[1-8])/i);
  if (match) return '/api/iphone-image/' + match[1];
  return null;
}

function itemPrice(item: CatalogVariant): string {
  return item.published && item.priceConfigured && item.salePrice !== null
    ? formatMoney(item.salePrice)
    : 'Precio por definir';
}

function itemStatus(item: CatalogVariant): string {
  if (!item.available) return item.published ? 'Sin existencias' : 'Disponibilidad por confirmar';
  if (!item.published) return 'Pendiente de publicar';
  if (!item.priceConfigured || item.salePrice === null) return 'Precio por definir';
  return 'Disponible';
}

function isPubliclyOrderable(item: CatalogVariant): boolean {
  return item.available && item.published && item.priceConfigured && item.salePrice !== null;
}

function requestHref(phone: string, model: string, item: CatalogVariant, extras = ''): string {
  const digits = phone.replace(/\D/g, '');
  const price = item.published && item.priceConfigured && item.salePrice !== null
    ? formatMoney(item.salePrice) : 'por confirmar';
  const message = 'Hola Tapachula Store. Quiero consultar ' + item.title +
    '. Modelo: ' + model + '. Variante: ' + item.variant +
    '. Precio mostrado: ' + price + '. ' + extras;
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
}

function StatusText({ item }: { item: CatalogVariant }) {
  const available = isPubliclyOrderable(item);
  return <span className={'text-[11px] font-semibold ' + (available ? 'text-[#168365]' : 'text-[#74747C]')}>{itemStatus(item)}</span>;
}

function VariantCard({
  item, selected, onSelect, phone, model,
}: {
  item: CatalogVariant; selected: boolean; onSelect: () => void; phone: string; model: string;
}) {
  const label = item.variant in SCREEN_LABELS ? SCREEN_LABELS[item.variant]
    : item.variant in BATTERY_LABELS ? BATTERY_LABELS[item.variant] : item.variant;
  return <div data-selected={selected} className={'parts-option-card rounded-2xl border p-3 transition ' + (selected ? 'border-[#8A1738] bg-[#FCF7F9] ring-1 ring-[#8A1738]/15' : 'border-[#E6E6EA] bg-white')}>
    <button type="button" onClick={onSelect} aria-pressed={selected} className="flex min-h-11 w-full items-start gap-3 text-left">
      <span className="flex h-[92px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#ECECF0] bg-[#F6F6F8]">
        {item.imageUrl ? <img src={item.imageUrl} alt={label + ' para ' + model} loading="lazy" decoding="async" className="h-full w-full object-contain" /> :
          <span className="relative flex h-[68px] w-[38px] items-center justify-center rounded-[10px] border-[3px] border-[#9B9BA3] bg-white shadow-sm">
            {item.deviceModel && <span className="absolute left-1/2 top-1.5 h-1 w-3 -translate-x-1/2 rounded-full bg-[#BFC0C7]"/>}
            {item.variant in SWATCHES || Object.keys(SWATCHES).some(color => normalizeColor(color) === normalizeColor(item.variant))
              ? <span className="h-8 w-5 rounded-md border border-black/10" style={{backgroundColor:colorSwatch(item.variant)}}/>
              : item.variant.toLowerCase().includes('batter') || item.title.toLowerCase().includes('batería')
                ? <BatteryFull className="h-7 w-7 text-[#777780]"/>
                : <Smartphone className="h-7 w-7 text-[#777780]"/>}
          </span>}
      </span>
      <span className="min-w-0 flex-1 pt-1">
        <span className="block text-sm font-semibold text-[#25252B]">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-[#777780]">{item.description || item.title}</span>
        <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-[#8A1738]">Seleccionar esta opción <ChevronRight className="h-3 w-3"/></span>
      </span>
      <span data-selected={selected} className="parts-selection-mark mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#BFC0C7] text-white" style={selected ? { background: '#8A1738', borderColor: '#8A1738' } : undefined}>
        {selected && <Check className="h-3.5 w-3.5" />}
      </span>
    </button>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECECF0] pt-2.5">
      <div className="flex flex-col gap-0.5"><strong className="text-sm tabular-nums text-[#292930]">{itemPrice(item)}</strong><StatusText item={item} /></div>
      {phone.length >= 10 && <a href={requestHref(phone, model, item, 'Quiero confirmar compatibilidad, existencia y costo de instalación.')} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#8A1738] hover:bg-[#F9EDF1]">Consultar <ArrowRight className="h-3.5 w-3.5" /></a>}
    </div>
  </div>;
}

export function LivePartsCatalog({
  searchTerm, onSearchChange, whatsappNumber, cartItems, onAddToCart, onGoToCart,
}: {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  whatsappNumber: string;
  cartItems: CartItem[];
  onAddToCart: (part: CatalogCartPart) => boolean;
  onGoToCart: () => void;
}) {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [modelPartsById, setModelPartsById] = useState<Record<string, ModelParts>>({});
  const [selectedModel, setSelectedModel] = useState<CatalogModel | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailRetry, setDetailRetry] = useState(0);
  const [activeTab, setActiveTab] = useState<CategoryKey>('screens');
  const [selection, setSelection] = useState<ModalSelection>({});
  const [cartNotice, setCartNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/storefront/catalog', { signal: controller.signal, headers: { Accept: 'application/json' } })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudo cargar el catálogo.');
        return data as PublicCatalog;
      })
      .then(setCatalog)
      .catch(reason => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'No se pudo consultar el catálogo.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!selectedModel) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedModel(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedModel]);

  const query = searchTerm.trim().toLocaleLowerCase('es-MX');
  const visibleModels = useMemo(() => {
    const models = catalog?.models || [];
    if (!query) return models;
    return models.filter(model => model.displayName.toLocaleLowerCase('es-MX').includes(query));
  }, [catalog, query]);

  const counts = { models: catalog?.models.length ?? 0 };
  const phone = whatsappNumber.replace(/\D/g, '');
  const emptyModelParts: ModelParts = { screens: [], batteries: [], backglasses: [] };
  const modelVariants = selectedModel ? (modelPartsById[selectedModel.id] || emptyModelParts) : emptyModelParts;
  const activeVariants = modelVariants[activeTab];
  const activeSelectedVariant = activeVariants.find(item => item.id === selection[activeTab]) || activeVariants[0] || null;
  const activePartKind: CatalogCartPartKind = activeTab === 'screens'
    ? 'screen' : activeTab === 'batteries' ? 'battery' : 'backglass';
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const activePartInCart = Boolean(activeSelectedVariant && cartItems.some(item =>
    item.catalogPart?.kind === activePartKind &&
    item.catalogPart.catalogProductId === activeSelectedVariant.id
  ));
  const activePartCanBeAdded = Boolean(activeSelectedVariant && isPubliclyOrderable(activeSelectedVariant));
  const addActivePartToCart = () => {
    if (!selectedModel || !activeSelectedVariant || !activePartCanBeAdded || activePartInCart) return;
    const part: CatalogCartPart = {
      catalogProductId: activeSelectedVariant.id,
      kind: activePartKind,
      deviceModel: selectedModel.displayName,
      variant: activeSelectedVariant.variant,
      title: activeSelectedVariant.title,
      description: activeSelectedVariant.description || '',
      imageUrl: activeSelectedVariant.imageUrl || '',
      unitPrice: Number(activeSelectedVariant.salePrice),
      availableAtSelection: true,
    };
    const added = onAddToCart(part);
    setCartNotice(added
      ? activeSelectedVariant.title + ' se agregó a tu bolsa.'
      : 'No se pudo agregar esta pieza. Vuelve a intentarlo.');
  };
  const selectedScreen = modelVariants.screens.find(item => item.id === selection.screens) || modelVariants.screens[0] || null;
  const selectedBackglass = modelVariants.backglasses.find(item => item.id === selection.backglasses) || modelVariants.backglasses[0] || null;
  const bundleDiscount = catalog?.bundleOffer?.active ? Math.max(0, Number(catalog.bundleOffer.discountMxn) || 0) : 0;
  const bundleEligible = Boolean(selectedScreen && selectedBackglass &&
    isPubliclyOrderable(selectedScreen) && isPubliclyOrderable(selectedBackglass) &&
    selectedScreen.salePrice !== null && selectedBackglass.salePrice !== null && bundleDiscount > 0);
  const rawBundleTotal = bundleEligible
    ? (selectedScreen?.salePrice || 0) + (selectedBackglass?.salePrice || 0) : 0;
  const actualBundleSaving = bundleEligible ? Math.min(bundleDiscount, rawBundleTotal) : 0;
  const bundleTotal = Math.max(0, rawBundleTotal - actualBundleSaving);

  const chooseDefaults = (parts: ModelParts): ModalSelection => ({
    screens: parts.screens.find(isPubliclyOrderable)?.id || parts.screens[0]?.id,
    batteries: parts.batteries.find(isPubliclyOrderable)?.id || parts.batteries[0]?.id,
    backglasses: parts.backglasses.find(isPubliclyOrderable)?.id || parts.backglasses[0]?.id,
  });

  const openModel = (model: CatalogModel) => {
    setCartNotice('');
    setSelectedModel(model);
    setActiveTab('screens');
    setDetailError('');
    setSelection(modelPartsById[model.id] ? chooseDefaults(modelPartsById[model.id]) : {});
  };

  useEffect(() => {
    if (!selectedModel || modelPartsById[selectedModel.id]) {
      setDetailLoading(false);
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError('');
    fetch('/api/storefront/model-catalog?model=' + encodeURIComponent(selectedModel.displayName), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudieron consultar las piezas de este modelo.');
        return data as ModelParts;
      })
      .then(parts => {
        if (controller.signal.aborted) return;
        setModelPartsById(current => ({ ...current, [selectedModel.id]: parts }));
        setSelection(chooseDefaults(parts));
      })
      .catch(reason => {
        if (controller.signal.aborted) return;
        setDetailError(reason instanceof Error ? reason.message : 'No se pudieron cargar las piezas.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [selectedModel, modelPartsById, detailRetry]);

  const submitBundleRequest = () => {
    if (!selectedModel || !selectedScreen || !selectedBackglass || phone.length < 10) return;
    const text = 'Hola Tapachula Store. Quiero cotizar el paquete de reparación combinada para ' +
      selectedModel.displayName + ': pantalla ' + selectedScreen.variant + ' y tapa trasera ' +
      selectedBackglass.variant + '. Precio de ambas refacciones antes del ahorro: ' +
      formatMoney(rawBundleTotal) + '. Ahorro de paquete publicado: ' + formatMoney(actualBundleSaving) +
      '. Total de refacciones del paquete: ' + formatMoney(bundleTotal) +
      '. Confirmen mano de obra, compatibilidad y disponibilidad antes de confirmar.';
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  };

  return <section id="productos" className="scroll-mt-24 pt-14" aria-labelledby="master-catalog-heading">
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">CATÁLOGO DE PRODUCTOS Y SERVICIOS</p>
        <h2 id="master-catalog-heading" className="mt-2 text-[29px] font-semibold tracking-[-.045em] text-[#24242A] sm:text-[37px]">Encuentra la pieza para tu iPhone.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66666D]">Selecciona tu modelo para explorar pantallas, baterías y tapas traseras compatibles.</p>
      </div>
      <div className="rounded-xl bg-white px-4 py-3 text-center shadow-sm">
        <strong className="block text-lg tabular-nums text-[#25252B]">{counts.models}</strong>
        <span className="text-[10px] text-[#777780]">modelos en catálogo</span>
      </div>
    </div>

    <div className="mb-5 flex min-h-[52px] items-center gap-3 rounded-2xl bg-white px-4 shadow-sm">
      <Search className="h-5 w-5 shrink-0 text-[#898991]" />
      <input type="search" value={searchTerm} onChange={event => onSearchChange(event.target.value)}
        aria-label="Buscar modelo de iPhone" placeholder="Busca un modelo: iPhone 14, 15 Pro, 17e…"
        className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#25252B] outline-none placeholder:text-[#707078]" />
      {searchTerm && <button type="button" onClick={() => onSearchChange('')} className="text-xs font-semibold text-[#8A1738]">Limpiar</button>}
    </div>

    {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({length:8},(_,index)=><div key={index} className="h-[260px] animate-pulse rounded-[22px] bg-[#F0F0F3]"/>)}</div>}
    {!loading && error && <div className="rounded-2xl border border-[#E5E5EA] bg-white px-5 py-8 text-center"><CircleHelp className="mx-auto h-8 w-8 text-[#777B82]"/><p className="mt-3 text-sm text-[#55555D]">{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)} className="mt-4 rounded-full bg-[#25252B] px-5 py-2.5 text-xs font-semibold text-white">Reintentar</button></div>}

    {!loading && !error && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {visibleModels.map(model => {
        const image = modelImage(model);
        return <button key={model.id} type="button" onClick={() => openModel(model)}
          className="parts-model-card group flex min-h-[250px] flex-col overflow-hidden rounded-[22px] border border-[#E5E5EA] bg-white text-left shadow-[0_5px_20px_rgba(25,25,35,.035)] transition hover:-translate-y-1 hover:border-[#D7B8C4] hover:shadow-[0_14px_30px_rgba(28,28,35,.09)]">
          <div className="flex h-[154px] w-full items-center justify-center overflow-hidden bg-[#F7F7F8] px-4 py-2">
            {image ? (
              <>
                <img
                  src={image}
                  alt={'iPhone '+model.displayName.replace(/^iPhone\s*/i,'')}
                  loading="lazy"
                  decoding="async"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                    const fallback = event.currentTarget.nextElementSibling as HTMLElement | null;
                    if (fallback) fallback.style.display = 'flex';
                  }}
                  className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.035]"
                />
                <span aria-hidden="true" style={{display:'none'}} className="h-full w-full flex-col items-center justify-center gap-2 text-[#A8A8AF]">
                  <Smartphone className="h-14 w-14"/>
                  <span className="text-[10px] font-medium text-[#777780]">{model.displayName}</span>
                </span>
              </>
            ) : <span className="flex h-full flex-col items-center justify-center gap-2 text-[#A8A8AF]"><Smartphone className="h-16 w-16"/><span className="text-[10px] font-medium text-[#777780]">{model.displayName}</span></span>}
          </div>
          <div className="flex flex-1 flex-col p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="text-base font-semibold text-[#25252B]">{model.displayName}</h3><ChevronRight className="h-4 w-4 shrink-0 text-[#92929A] transition-transform group-hover:translate-x-1"/></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-[#F4F4F6] px-2 py-1 text-[10px] text-[#65656D]">Pantallas</span>
              <span className="rounded-full bg-[#F4F4F6] px-2 py-1 text-[10px] text-[#65656D]">Baterías</span>
              <span className="rounded-full bg-[#F4F4F6] px-2 py-1 text-[10px] text-[#65656D]">Tapas traseras</span>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#8A1738]">Ver piezas y colores <ArrowRight className="h-3.5 w-3.5"/></span>
          </div>
        </button>;
      })}
      {!visibleModels.length && <div className="col-span-full rounded-2xl bg-white px-5 py-12 text-center text-sm text-[#777780]">No encontramos ese modelo. Prueba otra búsqueda.</div>}
    </div>}

    {!loading && !error && <section className="mt-12" aria-labelledby="store-services-heading">
      <div className="mb-4"><p className="text-[11px] font-semibold tracking-[.14em] text-[#8A1738]">SERVICIOS</p><h3 id="store-services-heading" className="mt-1 text-xl font-semibold text-[#25252B]">También podemos ayudarte con</h3></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICE_DEFAULTS.map(service => {
          const prices=(catalog?.services||[]).filter(item=>item.category===service.category).map(item=>item.price).filter(value=>Number.isFinite(value)&&value>0);
          return <a key={service.category} href="/reparaciones" className="flex gap-3 rounded-2xl border border-[#E5E5EA] bg-white p-4 transition hover:border-[#D7B8C4]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F9EDF1] text-[#8A1738]"><Wrench className="h-5 w-5"/></span>
            <span className="min-w-0"><strong className="block text-sm text-[#25252B]">{service.title}</strong><span className="mt-1 block text-xs leading-5 text-[#777780]">{service.description}</span><span className="mt-2 block text-xs font-semibold text-[#8A1738]">{prices.length?'Desde '+formatMoney(Math.min(...prices)):'Cotización según modelo'}</span></span>
          </a>;
        })}
      </div>
      {(catalog?.otherProducts||[]).length>0 && <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(catalog?.otherProducts||[]).map(item=><article key={item.id} className="rounded-2xl border border-[#E5E5EA] bg-white p-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A1738]">{item.category}</p><h4 className="mt-2 text-sm font-semibold text-[#25252B]">{item.name}</h4><p className="mt-1 text-xs text-[#777780]">{item.description}</p><div className="mt-3 flex justify-between gap-2 text-xs"><strong>{item.published&&item.priceConfigured&&item.salePrice!==null?formatMoney(item.salePrice):'Precio por definir'}</strong><span className="text-[#777780]">{item.available?'Disponible':'Consultar'}</span></div></article>)}
      </div>}
    </section>}

    {selectedModel && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[3px] sm:items-center sm:p-4" onMouseDown={event=>{if(event.target===event.currentTarget)setSelectedModel(null);}}>
      <section role="dialog" aria-modal="true" aria-labelledby="device-modal-title" className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-[#F8F8FA] shadow-2xl sm:max-h-[90vh] sm:rounded-[28px]">
        <header className="flex items-start justify-between gap-4 border-b border-[#E5E5EA] bg-white px-5 py-4 sm:px-7">
          <div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#8A1738]">CATÁLOGO COMPATIBLE</p><h3 id="device-modal-title" className="mt-1 text-xl font-semibold tracking-[-.03em] text-[#25252B]">{selectedModel.displayName}</h3><p className="mt-1 text-xs text-[#777780]">Selecciona la pieza que necesitas.</p></div>
          <button type="button" onClick={()=>setSelectedModel(null)} aria-label="Cerrar detalles del modelo" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1F1F4] text-[#36363D] hover:bg-[#E6E6EA]"><X className="h-5 w-5"/></button>
        </header>
        <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="flex gap-2 overflow-x-auto border-b border-[#E5E5EA] bg-white p-3 md:flex-col md:overflow-visible md:border-b-0 md:border-r md:p-4">
            {DETAIL_TABS.map((tab,index)=>{
              const total=modelVariants[tab.id].length;
              return <button key={tab.id} type="button" onClick={()=>setActiveTab(tab.id)} aria-pressed={activeTab===tab.id}
                className={'parts-category-tab flex min-w-[150px] items-center gap-3 rounded-xl px-3 py-3 text-left transition md:min-w-0 '+(activeTab===tab.id?'bg-[#F9EDF1] text-[#6F1736]':'text-[#505059] hover:bg-[#F5F5F7]')}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white">{index===0?<Smartphone className="h-5 w-5"/>:index===1?<BatteryFull className="h-5 w-5"/>:<span className="h-4 w-4 rounded-full border border-[#888]" style={{background:'#B6A0BD'}}/>}</span>
                <span className="min-w-0 flex-1"><strong className="block text-xs">{tab.label}</strong><span className="mt-0.5 block text-[10px] text-[#777780]">{detailLoading?'Cargando…':total+' opciones'}</span></span>
                <ChevronRight className="hidden h-4 w-4 shrink-0 md:block"/>
              </button>;
            })}
            <div className="hidden rounded-xl bg-[#F7F7F8] p-3 text-[11px] leading-5 text-[#777780] md:block">Las opciones permanecen visibles aunque todavía no tengan precio o existencias registradas.</div>
          </aside>

          <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
            {detailLoading && <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl bg-white text-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E3D7DD] border-t-[#8A1738]"/><p className="text-sm font-semibold text-[#37343A]">Cargando piezas de {selectedModel.displayName}</p><p className="text-xs text-[#777780]">Consultamos únicamente este modelo.</p></div>}
            {!detailLoading && detailError && <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl bg-white p-5 text-center"><CircleHelp className="h-8 w-8 text-[#92929A]"/><p className="mt-3 text-sm text-[#55555D]">{detailError}</p><button type="button" onClick={()=>setDetailRetry(value=>value+1)} className="mt-4 rounded-full bg-[#25252B] px-5 py-2.5 text-xs font-semibold text-white">Reintentar</button></div>}
            {!detailLoading && !detailError && <>
            {activeTab==='screens' && <div className="space-y-4">
              <div><h4 className="text-lg font-semibold text-[#25252B]">Pantallas para {selectedModel.displayName}</h4><p className="mt-1 text-xs text-[#777780]">Mira la referencia visual de cada alternativa, compara sus características y elige la que necesitas.</p></div>
              {modelVariants.screens.map(item=><VariantCard key={item.id} item={item} selected={selection.screens===item.id} onSelect={()=>{setSelection(current=>({...current,screens:item.id}));setCartNotice('');}} phone={whatsappNumber} model={selectedModel.displayName}/>)}
              {!modelVariants.screens.length && <p className="rounded-xl bg-white p-4 text-sm text-[#777780]">Las variantes de pantalla para este modelo todavía se están registrando.</p>}
              {selectedScreen && modelVariants.backglasses.length>0 && <div className="rounded-2xl border border-[#E7D5DC] bg-[#FFF9FB] p-4 sm:p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#8A1738]">RECOMENDACIÓN PARA TU REPARACIÓN</p>
                <h5 className="mt-1 text-base font-semibold text-[#29252A]">¿El golpe también dañó la tapa trasera?</h5>
                <p className="mt-1 text-sm leading-6 text-[#6F6268]">A veces una misma caída rompe la pantalla y la cubierta posterior. Revisa el color de la tapa de {selectedModel.displayName} y consulta ambas piezas en una sola solicitud.</p>
                <button type="button" onClick={()=>setActiveTab('backglasses')} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#8A1738] px-4 text-xs font-semibold text-white">Ver colores de tapa <ArrowRight className="h-4 w-4"/></button>
                {bundleEligible && <div className="mt-4 rounded-xl border border-[#E5D2DA] bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-[#29252B]">Ahorro por combinar las dos piezas</strong><span className="rounded-full bg-[#EAF5EF] px-2.5 py-1 text-[11px] font-semibold text-[#18734F]">Ahorras {formatMoney(actualBundleSaving)}</span></div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#777780]"><span>Pantalla + tapa seleccionadas</span><span className="tabular-nums line-through">{formatMoney(rawBundleTotal)}</span></div>
                  <div className="mt-1 flex items-center justify-between gap-3"><span className="text-sm font-semibold text-[#25252B]">Total de refacciones con ahorro</span><strong className="text-lg tabular-nums text-[#25252B]">{formatMoney(bundleTotal)}</strong></div>
                  <p className="mt-1 text-[10px] leading-4 text-[#777780]">El descuento se aplica a las dos refacciones. La instalación y disponibilidad se confirman antes de aceptar.</p>
                  {phone.length>=10 && <button type="button" onClick={submitBundleRequest} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-[#25252B] px-4 text-xs font-semibold text-white">Cotizar reparación combinada <ArrowRight className="h-4 w-4"/></button>}
                </div>}
              </div>}
            </div>}

            {activeTab==='batteries' && <div className="space-y-4">
              <div><h4 className="text-lg font-semibold text-[#25252B]">Baterías para {selectedModel.displayName}</h4><p className="mt-1 text-xs text-[#777780]">Revisa la imagen y descripción de cada tipo de batería antes de elegir.</p></div>
              {modelVariants.batteries.map(item=><VariantCard key={item.id} item={item} selected={selection.batteries===item.id} onSelect={()=>{setSelection(current=>({...current,batteries:item.id}));setCartNotice('');}} phone={whatsappNumber} model={selectedModel.displayName}/>)}
              {!modelVariants.batteries.length && <p className="rounded-xl bg-white p-4 text-sm text-[#777780]">Las variantes de batería para este modelo todavía se están registrando.</p>}
            </div>}

            {activeTab==='backglasses' && <div className="space-y-4">
              <div><h4 className="text-lg font-semibold text-[#25252B]">Tapas traseras para {selectedModel.displayName}</h4><p className="mt-1 text-xs text-[#777780]">Compara la imagen y el color de cada tapa trasera para identificar el acabado de tu equipo.</p></div>
              {modelVariants.backglasses.length>0 ? <div className="grid gap-3 sm:grid-cols-2">
                {modelVariants.backglasses.map(item=><article key={item.id}
                  data-selected={selection.backglasses===item.id} className={'parts-option-card rounded-2xl border p-3 transition '+(selection.backglasses===item.id?'border-[#8A1738] bg-[#FCF7F9] ring-1 ring-[#8A1738]/15':'border-[#E6E6EA] bg-white hover:border-[#D0C0C6]')}>
                  <button type="button" aria-pressed={selection.backglasses===item.id} onClick={()=>{setSelection(current=>({...current,backglasses:item.id}));setCartNotice('');}} className="flex min-h-[112px] w-full items-center gap-3 text-left">
                    <span className="flex h-[104px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#ECECF0] bg-[#F6F6F8]">
                      {item.imageUrl ? <img src={item.imageUrl} alt={'Tapa trasera color '+item.variant+' para '+selectedModel.displayName} loading="lazy" decoding="async" className="h-full w-full object-contain"/> :
                        <span className="relative h-[82px] w-[42px] rounded-[11px] border-[3px] border-[#A5A5AD] p-1 shadow-sm" style={{backgroundColor:colorSwatch(item.variant)}}>
                          <span className="absolute left-1.5 top-1.5 h-5 w-5 rounded-lg border border-black/15 bg-black/10"/>
                          <span className="absolute bottom-1 left-1/2 h-1 w-3 -translate-x-1/2 rounded-full bg-black/20"/>
                        </span>}
                    </span>
                    <span className="min-w-0 flex-1"><strong className="block text-sm text-[#292930]">{item.variant}</strong><span className="mt-1 block text-[10px] leading-4 text-[#777780]">{item.description || 'Acabado compatible con '+selectedModel.displayName}</span><span className="mt-1 block text-[10px] text-[#777780]">{itemStatus(item)}</span></span>
                    {selection.backglasses===item.id&&<Check className="h-4 w-4 shrink-0 text-[#8A1738]"/>}
                  </button>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#ECECF0] pt-2.5"><strong className="text-sm tabular-nums text-[#292930]">{itemPrice(item)}</strong>{phone.length>=10&&<a href={requestHref(phone,selectedModel.displayName,item,'Quiero confirmar color, disponibilidad y costo de instalación.')} target="_blank" rel="noopener noreferrer" className="text-[11px] font-semibold text-[#8A1738]">Consultar color</a>}</div>
                </article>)}
              </div> : <p className="rounded-xl bg-white p-4 text-sm text-[#777780]">Los colores para este modelo todavía se están registrando.</p>}
            </div>}
            </>}
          </div>
        </div>
        <footer className="border-t border-[#E5E5EA] bg-white px-4 py-4 sm:px-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              {activeSelectedVariant ? <>
                <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#8A1738]">
                  {activePartInCart ? 'PIEZA EN TU BOLSA' : 'PIEZA SELECCIONADA'}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <strong className="text-sm text-[#292930]">{activeSelectedVariant.title}</strong>
                  <span className="text-sm font-semibold tabular-nums text-[#25252B]">
                    {itemPrice(activeSelectedVariant)}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-4 text-[#777780]">
                  {activePartCanBeAdded
                    ? 'La compatibilidad y existencia se confirmarán antes de procesar tu pedido.'
                    : 'Esta opción no tiene precio y existencia confirmados; no se puede agregar todavía.'}
                </p>
              </> : <p className="text-xs leading-5 text-[#777780]">Selecciona una pieza disponible para continuar.</p>}
              <p role="status" aria-live="polite" className="mt-1 min-h-4 text-[11px] font-medium text-[#16804A]">{cartNotice}</p>
            </div>
            <div className="flex flex-col gap-2 sm:min-w-[190px]">
              <button
                type="button"
                disabled={!activePartCanBeAdded || activePartInCart}
                onClick={addActivePartToCart}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#8A1738] px-5 text-xs font-semibold text-white transition hover:bg-[#72132E] disabled:cursor-not-allowed disabled:bg-[#D8D0D3] disabled:text-[#696168] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738] focus-visible:ring-offset-2"
              >
                {activePartInCart ? 'Ya está en tu bolsa' : 'Agregar a la bolsa'}
                {!activePartInCart && <ArrowRight className="h-4 w-4"/>}
              </button>
              {cartCount > 0 && (
                <button
                  type="button"
                  onClick={()=>{setSelectedModel(null);onGoToCart();}}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#8A1738] bg-white px-5 text-xs font-semibold text-[#8A1738] hover:bg-[#FCF7F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738] focus-visible:ring-offset-2"
                >
                  <ShoppingBag className="h-4 w-4"/> Ver bolsa ({cartCount})
                </button>
              )}
              <button type="button" onClick={()=>setSelectedModel(null)} className="inline-flex min-h-9 items-center justify-center rounded-full px-5 text-xs font-semibold text-[#6B6870] hover:bg-[#F5F5F7]">
                Seguir explorando
              </button>
            </div>
          </div>
        </footer>
      </section>
    </div>}
  </section>;
}
