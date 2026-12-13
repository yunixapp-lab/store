import { useMemo, useState } from 'react';
import type { Category, Product, RepairAssessment, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';

interface RepairServicesViewProps {
  products: Product[];
  storeConfig: StoreConfig;
  onAddToCart: (
    productId: string,
    quantity?: number,
    withRepair?: boolean,
    repairAssessment?: RepairAssessment
  ) => boolean;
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

type ScreenPreference = 'budget_daily_use' | 'oled_original_like';

const SCREEN_SURVEY = [
  {
    key: 'liquid',
    title: '¿Tu celular tuvo contacto con agua o algún líquido?',
    helper: 'Incluye lluvia, humedad, bebidas o una caída al agua.',
    options: [
      { value: 'no', label: 'No, nunca' },
      { value: 'yes', label: 'Sí, se mojó' },
      { value: 'unsure', label: 'No estoy seguro' },
    ],
  },
  {
    key: 'display_touch',
    title: '¿La pantalla todavía muestra imagen y responde al tocarla?',
    helper: 'Considera si puedes ver la imagen y deslizar por toda la pantalla.',
    options: [
      { value: 'image_and_touch_work', label: 'Sí, se ve y responde al tocarla' },
      { value: 'image_or_touch_fails', label: 'No, la imagen o el touch presenta fallas' },
    ],
  },
  {
    key: 'preference',
    title: '¿Qué tipo de pantalla buscas?',
    helper: 'Queremos recomendarte una opción que se adapte a tu presupuesto y a tu forma de usar el celular.',
    options: [
      { value: 'budget_daily_use', label: 'Una pantalla económica para consultar mi información y darle un uso ligero' },
      { value: 'oled_original_like', label: 'Una Pantalla OLED con una calidad de imagen más cercana a la original' },
    ],
  },
] as const;

function getExactModelToken(product: Product): string {
  const match = /iPhone\s+\d+(?:\s+(?:Pro\s+Max|Pro|Plus|mini))?/i.exec(product.name);
  return match?.[0] ?? product.name;
}

function describeProduct(product: Product): string {
  return [
    product.name,
    product.shortNote,
    ...product.specs.map((spec) => spec.value),
  ].join(' ').toLowerCase();
}

function findScreenForPreference(
  products: Product[],
  selected: Product,
  preference: ScreenPreference
): Product | undefined {
  const modelToken = getExactModelToken(selected).toLowerCase();
  const sameModel = products.filter((product) =>
    product.published &&
    product.stock > 0 &&
    product.category === 'Pantalla OLED' &&
    product.name.toLowerCase().includes(modelToken)
  );

  if (preference === 'budget_daily_use') {
    return sameModel
      .filter((product) => /\b(incell|lcd|tft|econ[oó]mica|econ[oó]mico)\b/.test(describeProduct(product)))
      .sort((a, b) => a.price - b.price)[0];
  }

  return sameModel.find((product) => /\boled\b/.test(describeProduct(product))) ??
    sameModel.find((product) => /super retina|xdr/.test(describeProduct(product))) ??
    sameModel[0];
}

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
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyStep, setSurveyStep] = useState(0);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, string>>({});

  const getProductsForCategory = (category: Category) =>
    availableProducts.filter((product) => product.category === category);

  const chooseProduct = (category: Category, productId: string) => {
    setSelectedModels((current) => ({ ...current, [category]: productId }));
    setFeedback('');
  };

  const startScreenSurvey = () => {
    setSurveyStep(0);
    setSurveyAnswers({});
    setSurveyOpen(true);
    setFeedback('');
  };

  const closeScreenSurvey = () => {
    setSurveyOpen(false);
    setSurveyStep(0);
    setSurveyAnswers({});
  };

  const handleDirectRequest = (category: Category) => {
    const options = getProductsForCategory(category);
    const selectedId = selectedModels[category] ?? options[0]?.id;
    if (!selectedId) {
      setFeedback('Por el momento no hay una opción disponible para este servicio.');
      return;
    }

    if (!onAddToCart(selectedId, 1, true)) {
      setFeedback('No fue posible agregar la reparación. Revisa la disponibilidad.');
      return;
    }
    onGoToCart();
  };

  const selectedScreenOptions = getProductsForCategory('Pantalla OLED');
  const selectedScreenId = selectedModels['Pantalla OLED'] ?? selectedScreenOptions[0]?.id ?? '';
  const selectedScreen = selectedScreenOptions.find((product) => product.id === selectedScreenId);
  const preference = surveyAnswers.preference as ScreenPreference | undefined;
  const recommendedScreen = selectedScreen && preference
    ? findScreenForPreference(availableProducts, selectedScreen, preference)
    : undefined;

  const answersReady = SCREEN_SURVEY.every((question) => Boolean(surveyAnswers[question.key]));
  const needsDiagnostic =
    surveyAnswers.liquid !== 'no' ||
    surveyAnswers.display_touch !== 'image_and_touch_work';

  const surveyResult: RepairAssessment | null = answersReady && preference
    ? {
        category: 'Pantalla OLED',
        outcome: needsDiagnostic ? 'diagnostic_required' : 'preliminary_quote',
        preference,
        summary: needsDiagnostic
          ? 'Tus respuestas indican que primero debemos revisar el equipo. No confirmaremos el cambio de pantalla sin comprobar su estado.'
          : 'Tus respuestas permiten preparar una cotización preliminar. La revisión física confirmará que el equipo esté en condiciones adecuadas.',
        answers: SCREEN_SURVEY.map((question) => ({
          question: question.title,
          answer: question.options.find((option) => option.value === surveyAnswers[question.key])?.label ?? 'Sin respuesta',
        })),
        completedAt: Date.now(),
      }
    : null;

  const labor = storeConfig.repairPricesByCategory['Pantalla OLED'] ?? 0;
  const diagnosticHref = useMemo(() => {
    if (!selectedScreen || !surveyResult) return '';
    const details = surveyResult.answers.map((answer) => answer.question + ': ' + answer.answer).join('\n');
    const contactIntent = surveyResult.outcome === 'diagnostic_required'
      ? 'Quiero coordinar una revisión de mi equipo antes de reparar.'
      : surveyResult.preference === 'budget_daily_use'
        ? 'Quiero consultar disponibilidad de una pantalla económica para uso ligero.'
        : 'Quiero continuar con la cotización preliminar de una Pantalla OLED.';
    const message =
      'Hola Tapachula Store. ' + contactIntent + '\n' +
      'Modelo y pieza consultada: ' + selectedScreen.name + '\n' +
      details;
    return 'https://wa.me/' +
      storeConfig.sellerWhatsappNumber.replace(/\D/g, '') +
      '?text=' + encodeURIComponent(message);
  }, [selectedScreen, surveyResult, storeConfig.sellerWhatsappNumber]);

  const handleAcceptRecommendation = () => {
    if (!surveyResult || surveyResult.outcome !== 'preliminary_quote' || !recommendedScreen) return;
    const added = onAddToCart(recommendedScreen.id, 1, true, surveyResult);
    if (!added) {
      setFeedback('No fue posible agregar la reparación. Revisa la disponibilidad.');
      closeScreenSurvey();
      return;
    }
    closeScreenSurvey();
    onGoToCart();
  };

  const currentQuestion = SCREEN_SURVEY[surveyStep];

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
              Elige tu equipo y el servicio que necesitas. Te orientaremos antes de cotizar la pieza y la instalación.
            </p>
          </div>
          <div className="rounded-[22px] border border-white/15 bg-white/[.06] p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#F0C98D]">
              Así funciona
            </p>
            <ol className="mt-4 space-y-4">
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">01</span><span className="text-[14px] leading-6 text-white/90">Seleccionas el modelo y la reparación.</span></li>
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">02</span><span className="text-[14px] leading-6 text-white/90">Respondes tres preguntas breves.</span></li>
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">03</span><span className="text-[14px] leading-6 text-white/90">Te orientamos hacia una pieza disponible o una revisión previa.</span></li>
            </ol>
          </div>
        </div>
      </section>

      <section className="mt-8 sm:mt-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Servicios disponibles</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-.045em] text-[#17212B] sm:text-[34px]">¿Qué necesita tu celular?</h2>
          </div>
          <p className="max-w-md text-[13px] leading-6 text-[#686B72]">
            Se conservan los nombres reales de las piezas, como Pantalla OLED. La encuesta solo orienta la solicitud; la inspección confirma qué reparación necesita tu equipo.
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SERVICES.map((service, index) => {
            const options = getProductsForCategory(service.category);
            const selectedId = selectedModels[service.category] ?? options[0]?.id ?? '';
            const selected = options.find((product) => product.id === selectedId) ?? options[0];
            const laborPrice = storeConfig.repairPricesByCategory[service.category] ?? 0;
            const total = selected ? selected.price + laborPrice : 0;
            const enabled = storeConfig.repairServiceEnabled && Boolean(selected);

            return (
              <article
                key={service.category}
                className="flex min-h-[310px] flex-col rounded-[22px] border border-[#E1E2E7] bg-white p-5 shadow-[0_8px_24px_rgba(23,33,43,.035)] sm:p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#8A6A3F]">Reparación 0{index + 1}</p>
                    <h3 className="mt-2 text-[22px] font-semibold tracking-[-.035em] text-[#17212B]">{service.title}</h3>
                  </div>
                  <span className="rounded-full border border-[#E5E0D7] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.09em] text-[#7B623F]">{service.category}</span>
                </div>

                <p className="mt-3 text-[13px] leading-6 text-[#666A72]">{service.description}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#85878D]">{service.detail}</p>

                <div className="mt-5 border-t border-[#ECECF0] pt-4">
                  <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor={'model-' + index}>Modelo del equipo</label>
                  <select
                    id={'model-' + index}
                    value={selected?.id ?? ''}
                    onChange={(event) => chooseProduct(service.category, event.target.value)}
                    disabled={options.length === 0}
                    className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none transition focus:border-[#A8793C] focus:ring-2 focus:ring-[#A8793C]/15 disabled:opacity-50"
                  >
                    {options.length === 0 ? <option value="">Sin modelos disponibles</option> : options.map((product) => (
                      <option key={product.id} value={product.id}>{product.series ? product.series + ' — ' + product.name : product.name}</option>
                    ))}
                  </select>
                </div>

                <div className="mt-auto flex flex-col gap-4 pt-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#777B82]">{selected ? 'Precio estimado total' : 'Disponibilidad'}</p>
                      <p className="mt-1 text-[27px] font-semibold tracking-[-.04em] text-[#17212B] tabular-nums">{selected ? formatMxn(total) : 'Por confirmar'}</p>
                    </div>
                    {selected && <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">Refacción {formatMxn(selected.price)}<br />Instalación {formatMxn(laborPrice)}</p>}
                  </div>

                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => service.category === 'Pantalla OLED' ? startScreenSurvey() : handleDirectRequest(service.category)}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[13px] font-semibold text-white transition hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC] disabled:text-[#747881]"
                  >
                    {enabled ? service.category === 'Pantalla OLED' ? 'Responder 3 preguntas' : 'Solicitar esta reparación' : 'Próximamente'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        {feedback && <p role="status" className="mt-4 rounded-xl border border-[#E2D1B7] bg-[#FFF9F0] px-4 py-3 text-[13px] leading-5 text-[#76572C]">{feedback}</p>}
      </section>

      <section className="mt-8 grid gap-4 rounded-[22px] border border-[#E1E2E7] bg-white p-5 sm:grid-cols-3 sm:p-6">
        <div><p className="text-[13px] font-semibold text-[#17212B]">Un solo proveedor</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">Tu servicio lo contratas con Tapachula Store, no directamente con el técnico.</p></div>
        <div><p className="text-[13px] font-semibold text-[#17212B]">Revisión antes de reparar</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">Cuando tus respuestas muestran un posible riesgo, primero revisamos el equipo.</p></div>
        <div><p className="text-[13px] font-semibold text-[#17212B]">Seguimiento de la orden</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">La plataforma centraliza la atención, el estado de la reparación y la solicitud de garantía.</p></div>
      </section>

      {surveyOpen && selectedScreen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111827]/65 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="screen-survey-title">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[24px] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E7EB] px-5 py-4 sm:px-7">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Encuesta rápida · 3 preguntas</p>
                <h2 id="screen-survey-title" className="mt-1 text-[22px] font-semibold tracking-[-.04em] text-[#17212B] sm:text-[25px]">Vamos a elegir la pantalla adecuada.</h2>
                <p className="mt-1 text-[12px] text-[#71747B]">{selectedScreen.name}</p>
              </div>
              <button type="button" onClick={closeScreenSurvey} aria-label="Cerrar encuesta" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E0E1E5] text-[#434750] hover:bg-[#F5F5F7]">
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="px-5 py-5 sm:px-7 sm:py-6">
              {surveyStep < 3 && (
                <>
                  <div className="mb-5 h-1 overflow-hidden rounded-full bg-[#ECEEF1]">
                    <div className="h-full rounded-full bg-[#17212B] transition-all" style={{ width: (((surveyStep + 1) / 3) * 100) + '%' }} />
                  </div>

                  <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#8A6A3F]">Pregunta {surveyStep + 1} de 3</p>
                  <h3 className="mt-2 text-[21px] font-semibold leading-tight tracking-[-.035em] text-[#17212B]">{SCREEN_SURVEY[Math.min(surveyStep, 2)].title}</h3>
                  <p className="mt-2 text-[13px] leading-6 text-[#737780]">{SCREEN_SURVEY[Math.min(surveyStep, 2)].helper}</p>

                  <div className="mt-5 grid gap-2">
                    {SCREEN_SURVEY[Math.min(surveyStep, 2)].options.map((option) => {
                      const questionKey = SCREEN_SURVEY[Math.min(surveyStep, 2)].key;
                      const active = surveyAnswers[questionKey] === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSurveyAnswers((current) => ({ ...current, [questionKey]: option.value }))}
                          className={'min-h-[58px] rounded-xl border px-4 py-3 text-left text-[14px] font-medium transition-colors ' +
                            (active ? 'border-[#17212B] bg-[#F2F4F6] text-[#17212B] ring-1 ring-[#17212B]' : 'border-[#E0E2E6] bg-white text-[#343943] hover:border-[#9CA3AF] hover:bg-[#FAFAFB]')}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>

                  {surveyStep < 2 ? (
                    <div className="mt-6 flex items-center justify-between gap-3">
                      <button type="button" onClick={() => surveyStep === 0 ? closeScreenSurvey() : setSurveyStep((step) => step - 1)} className="min-h-11 rounded-full px-4 text-[13px] font-semibold text-[#666B74] hover:bg-[#F5F5F7]">
                        {surveyStep === 0 ? 'Cancelar' : 'Anterior'}
                      </button>
                      <button type="button" disabled={!surveyAnswers[SCREEN_SURVEY[surveyStep].key]} onClick={() => setSurveyStep((step) => step + 1)} className="min-h-11 rounded-full bg-[#17212B] px-6 text-[13px] font-semibold text-white hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC]">
                        Continuar
                      </button>
                    </div>
                  ) : (
                    <div className="mt-6 flex items-center justify-between gap-3">
                      <button type="button" onClick={() => setSurveyStep(1)} className="min-h-11 rounded-full px-4 text-[13px] font-semibold text-[#666B74] hover:bg-[#F5F5F7]">Anterior</button>
                      <button type="button" disabled={!surveyAnswers.preference} onClick={() => setSurveyStep(3)} className="min-h-11 rounded-full bg-[#17212B] px-6 text-[13px] font-semibold text-white hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC]">Ver recomendación</button>
                    </div>
                  )}
                </>
              )}
            </div>

            {surveyStep === 3 && (
              <div className="border-t border-[#E7E7EB] px-5 py-5 sm:px-7 sm:py-6">
                {surveyResult?.outcome === 'diagnostic_required' ? (
                  <div className="rounded-[18px] border border-[#E6D6BD] bg-[#FFFAF1] p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#865D27]">Revisión previa necesaria</p>
                    <h3 className="mt-2 text-[21px] font-semibold text-[#17212B]">Primero revisemos el estado de tu celular.</h3>
                    <p className="mt-2 text-[13px] leading-6 text-[#665A49]">{surveyResult.summary}</p>
                    {surveyAnswers.liquid !== 'no' && (
                      <p className="mt-3 rounded-xl bg-[#FFF0D8] px-3 py-2 text-[12px] leading-5 text-[#78521E]">
                        No conectes el celular al cargador si está mojado. No uses calor ni lo introduzcas en arroz. La revisión permitirá comprobar si hay señales de humedad o daños adicionales.
                      </p>
                    )}
                    <p className="mt-3 text-[12px] text-[#665A49]">Pieza consultada: <strong>{selectedScreen.name}</strong>. Aún no se ha confirmado que ese sea el componente que necesita tu equipo.</p>
                    <a href={diagnosticHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">Coordinar una revisión</a>
                  </div>
                ) : preference === 'budget_daily_use' && !recommendedScreen ? (
                  <div className="rounded-[18px] border border-[#E6D6BD] bg-[#FFFAF1] p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#865D27]">Opción económica no publicada</p>
                    <h3 className="mt-2 text-[21px] font-semibold text-[#17212B]">Todavía no tenemos una pantalla económica registrada para este modelo.</h3>
                    <p className="mt-2 text-[13px] leading-6 text-[#665A49]">No queremos ofrecerte una pieza distinta a la que estás buscando. Podemos consultar disponibilidad de una opción económica antes de confirmar.</p>
                    <p className="mt-3 text-[12px] text-[#665A49]">Modelo consultado: <strong>{getExactModelToken(selectedScreen)}</strong>.</p>
                    <a href={diagnosticHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">Consultar opción económica</a>
                  </div>
                ) : recommendedScreen ? (
                  <div className="rounded-[18px] border border-[#D7E5D9] bg-[#F5FAF5] p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#28633A]">Recomendación según tus respuestas</p>
                    <h3 className="mt-2 text-[21px] font-semibold text-[#17212B]">
                      {preference === 'budget_daily_use' ? 'Opción económica disponible' : 'Pantalla OLED recomendada'}
                    </h3>
                    <p className="mt-2 text-[13px] leading-6 text-[#5B665D]">
                      {preference === 'budget_daily_use'
                        ? 'Encontramos esta opción económica publicada para tu modelo. Está pensada para uso básico y cotidiano.'
                        : 'Esta opción OLED ofrece una experiencia visual más cercana a la pantalla original.'}
                    </p>
                    <div className="mt-4 border-t border-[#DDE9DF] pt-3">
                      <p className="text-[14px] font-semibold text-[#17212B]">{recommendedScreen.name}</p>
                      <div className="mt-2 flex items-center justify-between text-[13px] text-[#5B665D]"><span>Refacción</span><span>{formatMxn(recommendedScreen.price)}</span></div>
                      <div className="mt-1 flex items-center justify-between text-[13px] text-[#5B665D]"><span>Instalación</span><span>{formatMxn(labor)}</span></div>
                      <div className="mt-2 flex items-center justify-between border-t border-[#DDE9DF] pt-2 text-[15px] font-bold text-[#17212B]"><span>Total estimado</span><span>{formatMxn(recommendedScreen.price + labor)}</span></div>
                    </div>
                    <p className="mt-3 text-[11px] leading-5 text-[#5B665D]">La cotización es preliminar. La revisión física confirmará la compatibilidad y el estado general del equipo.</p>
                    <button type="button" onClick={handleAcceptRecommendation} className="mt-4 min-h-12 w-full rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">
                      Continuar con esta reparación
                    </button>
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between gap-3">
                  <button type="button" onClick={() => setSurveyStep(2)} className="min-h-10 px-3 text-[12px] font-semibold text-[#666B74] hover:underline">Cambiar respuesta</button>
                  <button type="button" onClick={closeScreenSurvey} className="min-h-10 px-3 text-[12px] font-semibold text-[#666B74] hover:underline">Cerrar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
