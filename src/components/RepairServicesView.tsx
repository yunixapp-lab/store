import { useMemo, useState } from 'react';
import type { Category, Product, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';

interface RepairServicesViewProps {
  products: Product[];
  storeConfig: StoreConfig;
  onAddToCart: (productId: string, quantity?: number, withRepair?: boolean) => boolean;
  onGoToCart: () => void;
}

const SERVICES: {
  category: Category;
  title: string;
  description: string;
  detail: string;
}[] = [
  {
    category: 'Pantalla OLED',
    title: 'Cambio de pantalla',
    description: 'Recupera imagen, brillo y respuesta táctil.',
    detail: 'La cotización combina la refacción disponible y la instalación.',
  },
  {
    category: 'Batería',
    title: 'Cambio de batería',
    description: 'Atiende problemas de autonomía y apagados inesperados.',
    detail: 'La compatibilidad se confirma con el modelo exacto del equipo.',
  },
  {
    category: 'Flex de carga',
    title: 'Centro de carga',
    description: 'Soluciona fallas de conexión y carga del dispositivo.',
    detail: 'La revisión confirma que la falla corresponda al conector.',
  },
  {
    category: 'Tapa trasera',
    title: 'Cambio de tapa trasera',
    description: 'Restaura la cubierta posterior del teléfono.',
    detail: 'Se valida el acabado y la compatibilidad antes de confirmar.',
  },
];

export function RepairServicesView({
  products,
  storeConfig,
  onAddToCart,
  onGoToCart,
}: RepairServicesViewProps) {
  const availableProducts = useMemo(
    () => products.filter((product) => product.published && product.stock > 0),
    [products]
  );
  const [selectedModels, setSelectedModels] = useState<Partial<Record<Category, string>>>({});
  const [feedback, setFeedback] = useState('');

  const getProductsForCategory = (category: Category) =>
    availableProducts.filter((product) => product.category === category);

  const chooseProduct = (category: Category, productId: string) => {
    setSelectedModels((current) => ({ ...current, [category]: productId }));
    setFeedback('');
  };

  const handleRequest = (category: Category) => {
    const options = getProductsForCategory(category);
    const selectedId = selectedModels[category] ?? options[0]?.id;
    if (!selectedId) {
      setFeedback('Por el momento no hay una opción disponible para este servicio.');
      return;
    }

    const added = onAddToCart(selectedId, 1, true);
    if (!added) {
      setFeedback('No fue posible agregar la reparación. Revisa la disponibilidad.');
      return;
    }

    onGoToCart();
  };

  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      <section className="overflow-hidden rounded-[30px] bg-[#17212B] text-white">
        <div className="grid gap-8 px-6 py-9 sm:px-9 sm:py-12 lg:grid-cols-[1.2fr_.8fr] lg:items-end lg:px-12 lg:py-14">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#F0C98D]">
              Servicio local · Tapachula, Chiapas
            </p>
            <h1 className="mt-4 max-w-3xl text-[38px] font-semibold leading-[1.02] tracking-[-.055em] sm:text-[54px]">
              Tu celular necesita una reparación. Nosotros coordinamos todo.
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/75 sm:text-[17px]">
              Elige tu equipo y el servicio que necesitas. Tapachula Store vende la reparación completa y responde por la atención de principio a fin.
            </p>
          </div>

          <div className="rounded-[22px] border border-white/15 bg-white/[.06] p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#F0C98D]">
              Así funciona
            </p>
            <ol className="mt-4 space-y-4">
              <li className="flex gap-3">
                <span className="text-[13px] font-semibold text-[#F0C98D]">01</span>
                <span className="text-[14px] leading-6 text-white/90">Seleccionas el modelo y la reparación.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[13px] font-semibold text-[#F0C98D]">02</span>
                <span className="text-[14px] leading-6 text-white/90">Revisas el importe completo y confirmas el pago.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[13px] font-semibold text-[#F0C98D]">03</span>
                <span className="text-[14px] leading-6 text-white/90">Después del pago, Tapachula Store asigna al técnico y te informa quién atenderá tu equipo.</span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="mt-8 sm:mt-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Servicios disponibles</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-.045em] text-[#17212B] sm:text-[34px]">
              ¿Qué necesita tu celular?
            </h2>
          </div>
          <p className="max-w-md text-[13px] leading-6 text-[#686B72]">
            Los importes mostrados se calculan con las refacciones publicadas y la mano de obra configurada. La disponibilidad final se verifica antes de aceptar la orden.
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SERVICES.map((service, index) => {
            const options = getProductsForCategory(service.category);
            const selectedId = selectedModels[service.category] ?? options[0]?.id ?? '';
            const selected = options.find((product) => product.id === selectedId) ?? options[0];
            const labor = storeConfig.repairPricesByCategory[service.category] ?? 0;
            const total = selected ? selected.price + labor : 0;
            const enabled = storeConfig.repairServiceEnabled && Boolean(selected);

            return (
              <article
                key={service.category}
                className="flex min-h-[310px] flex-col rounded-[22px] border border-[#E1E2E7] bg-white p-5 shadow-[0_8px_24px_rgba(23,33,43,.035)] sm:p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#8A6A3F]">
                      Reparación 0{index + 1}
                    </p>
                    <h3 className="mt-2 text-[22px] font-semibold tracking-[-.035em] text-[#17212B]">
                      {service.title}
                    </h3>
                  </div>
                  <span className="rounded-full border border-[#E5E0D7] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.09em] text-[#7B623F]">
                    {service.category}
                  </span>
                </div>

                <p className="mt-3 text-[13px] leading-6 text-[#666A72]">{service.description}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#85878D]">{service.detail}</p>

                <div className="mt-5 border-t border-[#ECECF0] pt-4">
                  <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor={`model-${service.category}`}>
                    Modelo del equipo
                  </label>
                  <select
                    id={`model-${service.category}`}
                    value={selected?.id ?? ''}
                    onChange={(event) => chooseProduct(service.category, event.target.value)}
                    disabled={options.length === 0}
                    className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none transition focus:border-[#A8793C] focus:ring-2 focus:ring-[#A8793C]/15 disabled:opacity-50"
                  >
                    {options.length === 0 ? (
                      <option value="">Sin modelos disponibles</option>
                    ) : (
                      options.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.series ? `${product.series} — ${product.name}` : product.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="mt-auto flex flex-col gap-4 pt-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#777B82]">
                        {selected ? 'Refacción + mano de obra' : 'Disponibilidad'}
                      </p>
                      <p className="mt-1 text-[27px] font-semibold tracking-[-.04em] text-[#17212B] tabular-nums">
                        {selected ? formatMxn(total) : 'Por confirmar'}
                      </p>
                    </div>
                    {selected && (
                      <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">
                        Refacción {formatMxn(selected.price)}<br />
                        Instalación {formatMxn(labor)}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => handleRequest(service.category)}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[13px] font-semibold text-white transition hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC] disabled:text-[#747881]"
                  >
                    {enabled ? 'Solicitar esta reparación' : 'Próximamente'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {feedback && (
          <p role="status" className="mt-4 rounded-xl border border-[#E2D1B7] bg-[#FFF9F0] px-4 py-3 text-[13px] leading-5 text-[#76572C]">
            {feedback}
          </p>
        )}
      </section>

      <section className="mt-8 grid gap-4 rounded-[22px] border border-[#E1E2E7] bg-white p-5 sm:grid-cols-3 sm:p-6">
        <div>
          <p className="text-[13px] font-semibold text-[#17212B]">Un solo proveedor</p>
          <p className="mt-1 text-[12px] leading-5 text-[#777B82]">Tu servicio lo contratas con Tapachula Store, no directamente con el técnico.</p>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[#17212B]">Asignación posterior al pago</p>
          <p className="mt-1 text-[12px] leading-5 text-[#777B82]">No tienes que buscar ni escoger un técnico antes de confirmar la orden.</p>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[#17212B]">Seguimiento de la orden</p>
          <p className="mt-1 text-[12px] leading-5 text-[#777B82]">La plataforma centraliza la atención, el estado de la reparación y la solicitud de garantía.</p>
        </div>
      </section>
    </div>
  );
}
