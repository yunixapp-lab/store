import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BatteryFull, CircleHelp, Search, Smartphone, Wrench } from 'lucide-react';
import { formatMxn } from '../utils/currency';

type CategoryKey = 'screens' | 'batteries' | 'backglasses' | 'other' | 'services';
type CatalogModel = { id: string; displayName: string; generation: number; sortOrder: number };
type CatalogVariant = {
  id: string; deviceModel: string; variant: string; title: string;
  description: string; imageUrl: string; salePrice: number | null;
  priceConfigured: boolean; published: boolean; available: boolean;
};
type OtherProduct = {
  id: string; name: string; category: string; description: string;
  salePrice: number | null; priceConfigured: boolean; published: boolean; available: boolean;
};
type CatalogService = {
  id: string; category: string; deviceModel: string; variant: string;
  serviceName: string; price: number;
};
type PublicCatalog = {
  models: CatalogModel[]; screens: CatalogVariant[]; batteries: CatalogVariant[];
  backglasses: CatalogVariant[]; otherProducts: OtherProduct[];
  services: CatalogService[];
};
const TABS: { id: CategoryKey; label: string; detail: string }[] = [
  { id: 'screens', label: 'Pantallas', detail: 'Incell, OLED, Soft OLED y remanufacturadas' },
  { id: 'batteries', label: 'Baterías', detail: 'Opciones para cada modelo compatible' },
  { id: 'backglasses', label: 'Tapas traseras', detail: 'Elige el acabado de tu iPhone' },
  { id: 'other', label: 'Otros repuestos', detail: 'Conectores y piezas adicionales' },
  { id: 'services', label: 'Servicios', detail: 'Reparaciones y asistencia técnica' },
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
  salvia: '#9AA68C', 'azul pacifico': '#526E91', medianoche: '#363A47',
};
const SERVICE_DEFAULTS = [
  { category: 'screen_installation', title: 'Cambio de pantalla', description: 'Opciones de pantalla por modelo y tecnología.' },
  { category: 'battery_installation', title: 'Cambio de batería', description: 'Sustitución de batería y revisión de autonomía.' },
  { category: 'backglass_installation', title: 'Cambio de tapa trasera', description: 'Elige el modelo y el color de la tapa.' },
  { category: 'port_maintenance', title: 'Centro de carga', description: 'Revisión y mantenimiento del puerto de carga.' },
  { category: 'technical_service', title: 'Diagnóstico técnico', description: 'Orientación y revisión de fallas del dispositivo.' },
];
function normalizeColor(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function colorSwatch(value: string): string {
  const key = normalizeColor(value);
  const exact = Object.entries(SWATCHES).find(([name]) => normalizeColor(name) === key);
  if (exact) return exact[1];
  if (key.includes('rojo')) return '#C93543';
  if (key.includes('verde')) return '#6F9279';
  if (key.includes('azul')) return '#6687B6';
  if (key.includes('negro')) return '#292A2C';
  return '#B9BBC1';
}
function deviceImage(model: CatalogModel): string | null {
  const match = model.displayName.match(/iPhone\s+(1[1-8])/i);
  if (match) return '/api/iphone-image/' + match[1];
  if (model.displayName === 'iPhone Air') return '/api/iphone-image/17';
  return null;
}
function publicPrice(item: CatalogVariant): string {
  return item.published && item.priceConfigured && item.salePrice !== null
    ? formatMxn(item.salePrice)
    : 'Precio por definir';
}
function statusLabel(item: CatalogVariant): string {
  if (!item.available) return item.published ? 'Sin existencias' : 'Disponibilidad por confirmar';
  if (!item.published) return 'Pendiente de publicación';
  if (!item.priceConfigured || item.salePrice === null) return 'Precio por definir';
  return 'Disponible';
}
function whatsappLink(phone: string, model: string, item: CatalogVariant): string {
  const normalized = phone.replace(/\D/g, '');
  const publicPriceText = item.published && item.priceConfigured && item.salePrice !== null
    ? formatMxn(item.salePrice)
    : 'por confirmar';
  const message = 'Hola Tapachula Store. Quiero consultar ' + item.title + '. Modelo: ' +
    model + '. Variante: ' + item.variant + '. Precio: ' + publicPriceText +
    '. ¿Me confirman disponibilidad y compatibilidad?';
  return 'https://wa.me/' + normalized + '?text=' + encodeURIComponent(message);
}
function optionTitle(category: CategoryKey, value: string): string {
  if (category === 'screens') return SCREEN_LABELS[value] || value;
  if (category === 'batteries') return BATTERY_LABELS[value] || value;
  return value;
}
function ProductStatus({ item }: { item: CatalogVariant }) {
  const state = statusLabel(item);
  const available = state === 'Disponible';
  return <span className={'text-[11px] font-semibold ' + (available ? 'text-[#14856A]' : 'text-[#777B82]')}>{state}</span>;
}

export function LivePartsCatalog({
  searchTerm, onSearchChange, whatsappNumber,
}: {
  searchTerm: string; onSearchChange: (value: string) => void; whatsappNumber: string;
}) {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [category, setCategory] = useState<CategoryKey>('screens');
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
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
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const variants = category === 'screens' ? (catalog?.screens || [])
    : category === 'batteries' ? (catalog?.batteries || [])
      : category === 'backglasses' ? (catalog?.backglasses || []) : [];
  const query = searchTerm.trim().toLocaleLowerCase('es-MX');
  const visibleModels = useMemo(() => {
    if (!catalog || category === 'other' || category === 'services') return [];
    return catalog.models.filter(model => {
      if (!query) return true;
      const modelText = model.displayName.toLocaleLowerCase('es-MX');
      return modelText.includes(query) || variants.some(item =>
        item.deviceModel === model.displayName &&
        (item.title + ' ' + item.variant + ' ' + item.description).toLocaleLowerCase('es-MX').includes(query)
      );
    });
  }, [catalog, category, variants, query]);

  const otherProducts = (catalog?.otherProducts || []).filter(item =>
    !query || (item.name + ' ' + item.category + ' ' + item.description).toLocaleLowerCase('es-MX').includes(query)
  );
  const counts = {
    screens: catalog?.screens.length || 0,
    batteries: catalog?.batteries.length || 0,
    backglasses: catalog?.backglasses.length || 0,
    other: otherProducts.length,
    services: SERVICE_DEFAULTS.length,
  };
  const phone = whatsappNumber.replace(/\D/g, '');

  return <section id="productos" className="scroll-mt-24 pt-14" aria-labelledby="master-catalog-heading">
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold tracking-[.16em] text-[#8A1738]">CATÁLOGO MAESTRO · NEON</p>
        <h2 id="master-catalog-heading" className="mt-2 text-[29px] font-semibold tracking-[-.045em] text-[#24242A] sm:text-[37px]">Cada iPhone. Cada refacción.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66666D]">Todos los modelos permanecen visibles. El precio y la existencia se actualizan desde el panel administrativo.</p>
      </div>
      <div className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#55555D] shadow-sm">
        {catalog?.models.length ?? '—'} modelos
      </div>
    </div>

    <div className="mb-5 flex min-h-[52px] items-center gap-3 rounded-2xl bg-white px-4 shadow-sm">
      <Search className="h-5 w-5 shrink-0 text-[#898991]" />
      <input type="search" value={searchTerm} onChange={event => onSearchChange(event.target.value)}
        aria-label="Buscar modelo o refacción" placeholder="Busca iPhone 14, pantalla OLED, batería o color…"
        className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#25252B] outline-none placeholder:text-[#707078]" />
      {searchTerm && <button type="button" onClick={() => onSearchChange('')} className="text-xs font-semibold text-[#8A1738]">Limpiar</button>}
    </div>

    <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-5" role="tablist" aria-label="Catálogo de productos y servicios">
      {TABS.map(tab => <button key={tab.id} type="button" role="tab" aria-selected={category === tab.id}
        onClick={() => setCategory(tab.id)}
        className={'rounded-2xl border px-3 py-3 text-left transition ' + (category === tab.id ? 'border-[#8A1738] bg-[#F9EDF1]' : 'border-[#E5E5EA] bg-white hover:border-[#C9A1AE]')}>
        <span className="block text-sm font-semibold text-[#25252B]">{tab.label}</span>
        <span className="mt-1 block text-[10px] leading-4 text-[#74747C]">{tab.detail}</span>
        <span className="mt-2 block text-[11px] font-semibold text-[#8A1738]">{counts[tab.id]} {tab.id === 'other' ? 'productos' : tab.id === 'services' ? 'servicios' : 'variantes'}</span>
      </button>)}
    </div>

    {loading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-[390px] animate-pulse rounded-[22px] bg-[#F0F0F3]" />)}</div>}
    {!loading && error && <div className="rounded-2xl border border-[#E5E5EA] bg-white px-5 py-8 text-center">
      <CircleHelp className="mx-auto h-8 w-8 text-[#777B82]" /><p className="mt-3 text-sm text-[#55555D]">{error}</p>
      <button type="button" onClick={() => setRetry(value => value + 1)} className="mt-4 rounded-full bg-[#25252B] px-5 py-2.5 text-xs font-semibold text-white">Reintentar</button>
    </div>}

    {!loading && !error && category !== 'other' && category !== 'services' && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {visibleModels.map(model => {
        const options = variants.filter(item => item.deviceModel === model.displayName);
        const selectedId = selectedColors[model.id];
        const selected = options.find(item => item.id === selectedId) || options[0];
        const backglass = category === 'backglasses';
        const image = selected?.imageUrl || options.find(item => item.imageUrl)?.imageUrl || deviceImage(model);
        return <article key={model.id} className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#E5E5EA] bg-white shadow-[0_5px_20px_rgba(25,25,35,.045)]">
          <div className="relative flex h-[190px] items-center justify-center overflow-hidden bg-[#F7F7F8] px-5 py-3">
            {image
              ? <img src={image} alt={'Imagen de referencia del ' + model.displayName} loading="lazy" decoding="async" className="h-full w-full object-contain" />
              : <div className="flex flex-col items-center gap-2 text-[#9A9AA2]"><Smartphone className="h-16 w-16" /><span className="text-xs">{model.displayName}</span></div>}
            <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold text-[#66666D]">Imagen de referencia</span>
          </div>
          <div className="flex flex-1 flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#8A1738]">{backglass ? 'TAPA TRASERA' : category === 'screens' ? 'PANTALLAS' : 'BATERÍAS'}</p><h3 className="mt-1 text-lg font-semibold tracking-[-.025em] text-[#24242A]">{model.displayName}</h3></div>
              <span className="rounded-full bg-[#F4F4F6] px-2 py-1 text-[10px] font-semibold text-[#55555D]">{options.length} opciones</span>
            </div>

            {backglass ? <>
              <p className="mt-4 text-xs font-semibold text-[#55555D]">Elige el color de la tapa</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {options.map(option => <button key={option.id} type="button" aria-label={'Seleccionar ' + option.variant + ' para ' + model.displayName}
                  aria-pressed={selected?.id === option.id} onClick={() => setSelectedColors(current => ({ ...current, [model.id]: option.id }))}
                  className={'flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ' + (selected?.id === option.id ? 'border-[#8A1738] bg-[#F9EDF1] text-[#571027]' : 'border-[#E3E3E7] bg-white text-[#4D4D55] hover:border-[#AAAAB2]')}>
                  <span className="h-4 w-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: colorSwatch(option.variant) }} />
                  {option.variant}
                </button>)}
              </div>
              {selected && <div className="mt-auto pt-4">
                <div className="flex flex-wrap items-end justify-between gap-2 border-t border-[#EEEEF1] pt-3">
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-[#777B82]">Color seleccionado</p><p className="mt-1 text-sm font-semibold text-[#25252B]">{selected.variant}</p></div>
                  <div className="text-right"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#777B82]">Precio de la pieza</p><p className="mt-1 text-base font-semibold tabular-nums text-[#25252B]">{publicPrice(selected)}</p></div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <ProductStatus item={selected} />
                  {phone.length >= 10 && <a href={whatsappLink(phone, model.displayName, selected)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#8A1738] px-4 text-[11px] font-semibold text-white">Consultar color <ArrowRight className="h-3.5 w-3.5" /></a>}
                </div>
              </div>}
              {!options.length && <p className="mt-4 text-xs text-[#777B82]">Los colores de este modelo se están registrando.</p>}
            </> : <div className="mt-4 flex flex-1 flex-col gap-2">
              {options.map(option => <div key={option.id} className="rounded-xl border border-[#E8E8EC] px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#292930]">{optionTitle(category, option.variant)}</span><ProductStatus item={option} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2"><span className="text-xs text-[#777B82]">{option.title}</span><strong className="text-xs tabular-nums text-[#292930]">{publicPrice(option)}</strong></div>
                {phone.length >= 10 && <a href={whatsappLink(phone, model.displayName, option)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex text-[11px] font-semibold text-[#8A1738]">Consultar esta opción <ArrowRight className="ml-1 h-3.5 w-3.5" /></a>}
              </div>)}
              {!options.length && <p className="text-xs text-[#777B82]">El administrador está completando las opciones de este modelo.</p>}
            </div>}
          </div>
        </article>;
      })}
    </div>}

    {!loading && !error && category === 'other' && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {otherProducts.map(item => <article key={item.id} className="rounded-[22px] border border-[#E5E5EA] bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3"><span className="text-[10px] font-semibold uppercase tracking-wide text-[#8A1738]">{item.category}</span><Smartphone className="h-7 w-7 text-[#A5A5AC]" /></div>
        <h3 className="mt-3 text-base font-semibold text-[#25252B]">{item.name}</h3><p className="mt-1 text-sm text-[#777B82]">{item.description}</p>
        <div className="mt-4 flex items-center justify-between border-t border-[#EEEEF1] pt-3"><strong className="text-sm">{item.published && item.priceConfigured && item.salePrice !== null ? formatMxn(item.salePrice) : 'Precio por definir'}</strong><span className="text-xs text-[#777B82]">{item.available ? 'Disponible' : 'Consultar'}</span></div>
      </article>)}
      {!otherProducts.length && <div className="rounded-2xl bg-white px-5 py-10 text-center text-sm text-[#777B82]">Los repuestos adicionales aparecerán aquí cuando se agreguen al catálogo maestro.</div>}
    </div>}

    {!loading && !error && category === 'services' && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {SERVICE_DEFAULTS.map(service => {
        const matches = (catalog?.services || []).filter(item => item.category === service.category);
        const prices = matches.map(item => item.price).filter(value => Number.isFinite(value) && value >= 0);
        const priceLabel = prices.length ? 'Desde ' + formatMxn(Math.min(...prices)) : 'Cotización según modelo';
        return <article key={service.category} className="flex flex-col rounded-[22px] border border-[#E5E5EA] bg-white p-5 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F9EDF1] text-[#8A1738]"><Wrench className="h-5 w-5" /></div>
          <h3 className="mt-4 text-lg font-semibold text-[#25252B]">{service.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-6 text-[#777B82]">{service.description}</p>
          <div className="mt-4 flex items-center justify-between border-t border-[#EEEEF1] pt-3"><strong className="text-sm text-[#25252B]">{priceLabel}</strong><a href="/reparaciones" className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A1738]">Ver servicio <ArrowRight className="h-3.5 w-3.5" /></a></div>
        </article>;
      })}
    </div>}

    <p className="mt-5 text-xs leading-5 text-[#777B82]">Las imágenes de los modelos son referenciales. Los precios y la disponibilidad que se muestran corresponden únicamente a la información publicada y al inventario activo; no se exponen costos ni datos de proveedores.</p>
  </section>;
}
