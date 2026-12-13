import { useEffect, useMemo, useState } from 'react';
import type { Category, Product, RepairAssessment, ScreenTechnology, StoreConfig } from '../types';
import { SCREEN_TECHNOLOGY_LABELS } from '../types';
import { formatMxn } from '../utils/currency';
import { ScreenInstallationFaq } from './ScreenInstallationFaq';

interface RepairServicesViewProps {
  products: Product[];
  storeConfig: StoreConfig;
  onAddToCart: (
    productId: string,
    quantity?: number,
    withRepair?: boolean,
    repairAssessment?: RepairAssessment,
    productOverride?: Product
  ) => boolean;
  onGoToCart: () => void;
}

type BatteryOption = {
  id: string; deviceModel: string; batteryType: 'generic' | 'original_new' | 'remanufactured';
  storeTitle: string; description: string; imageUrl: string; salePrice: number | null;
  priceConfigured: boolean; available: boolean;
};

type BackglassOption = { id:string; deviceModel:string; colorName:string; storeTitle:string; description:string; imageUrl:string; salePrice:number|null; priceConfigured:boolean; available:boolean; };

type ScreenOption = {
  id: string;
  deviceModel: string;
  screenType: ScreenTechnology;
  storeTitle: string;
  description: string;
  imageUrl: string;
  salePrice: number | null;
  priceConfigured: boolean;
  available: boolean;
};

const SCREEN_TYPES: ScreenTechnology[] = ['incell', 'oled', 'soft_oled', 'remanufactured'];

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
    detail: 'Primero identificamos el modelo y las opciones de pantalla publicadas.',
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
] as const;

function productModel(product: Product): string {
  const match = /iPhone\s+\d+(?:\s+(?:Pro\s+Max|Pro|Plus|mini))?/i.exec(product.name);
  return match?.[0] ?? product.name;
}

function toStoreProduct(option: ScreenOption): Product {
  const seriesMatch = /iPhone\s+(15|14|13|12)/i.exec(option.deviceModel);
  const series = seriesMatch ? ('iPhone ' + seriesMatch[1]) as Product['series'] : undefined;
  return {
    id: 'screen-inventory-' + option.id,
    storeScreenProductId: option.id,
    screenTechnology: option.screenType,
    deviceModel: option.deviceModel,
    name: option.storeTitle,
    brand: 'Apple',
    series,
    category: 'Pantalla OLED',
    price: option.salePrice ?? 0,
    stock: option.available ? 1 : 0,
    published: option.available && option.priceConfigured && option.salePrice !== null,
    shortNote: option.description,
    gallery: [{ src: option.imageUrl, alt: option.storeTitle }],
    specs: [
      { label: 'Modelo compatible', value: option.deviceModel },
      { label: 'Tipo de pantalla', value: SCREEN_TECHNOLOGY_LABELS[option.screenType] },
    ],
    installationTip: 'La compatibilidad y el estado general del equipo se verifican antes de instalar.',
  };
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
  const [screenModels, setScreenModels] = useState<string[]>([]);
  const [selectedScreenModel, setSelectedScreenModel] = useState('');
  const [modelLookup, setModelLookup] = useState('');
  const [screenOptions, setScreenOptions] = useState<ScreenOption[]>([]);
  const [screenModelsLoading, setScreenModelsLoading] = useState(true);
  const [screenOptionsLoading, setScreenOptionsLoading] = useState(false);
  const [screenInventoryError, setScreenInventoryError] = useState('');
  const [selectedBatteryModel, setSelectedBatteryModel] = useState('');
  const [batteryOptions, setBatteryOptions] = useState<BatteryOption[]>([]);
  const [batteryOptionsLoading, setBatteryOptionsLoading] = useState(false);
  const [selectedBatteryOptionId, setSelectedBatteryOptionId] = useState('');
  const [selectedBackglassModel,setSelectedBackglassModel]=useState('');
  const [backglassOptions,setBackglassOptions]=useState<BackglassOption[]>([]);
  const [backglassLoading,setBackglassLoading]=useState(false);
  const [selectedBackglassOptionId,setSelectedBackglassOptionId]=useState('');
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyStep, setSurveyStep] = useState(0);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, string>>({});

  const getProductsForCategory = (category: Category) =>
    availableProducts.filter((product) => product.category === category);

  useEffect(() => {
    let active = true;
    setScreenModelsLoading(true);
    fetch('/api/storefront/screen-models')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudieron consultar las pantallas publicadas.');
        return Array.isArray(data.models) ? data.models.filter((value: unknown): value is string => typeof value === 'string') : [];
      })
      .then((models: string[]) => {
        if (!active) return;
        setScreenModels(models);
        setSelectedScreenModel((current) => current && models.includes(current) ? current : (models[0] || ''));
        const batteryModels = models;
        setSelectedBatteryModel(current => current && batteryModels.includes(current) ? current : (batteryModels[0] || ''));
        setScreenInventoryError(models.length ? 'Selecciona tu modelo. Las variantes existen en el catálogo; el precio y la disponibilidad dependen de las ofertas registradas.' : 'El catálogo no contiene modelos activos en este momento.');
      })
      .catch((error) => {
        if (!active) return;
        setScreenModels([]);
        setSelectedScreenModel('');
        setScreenInventoryError('No se pudo consultar el catálogo de modelos. Intenta nuevamente más tarde.');
      })
      .finally(() => {
        if (active) setScreenModelsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedScreenModel) {
      setScreenOptions([]);
      return;
    }
    let active = true;
    setScreenOptionsLoading(true);
    setScreenInventoryError('');
    fetch('/api/storefront/screen-options?model=' + encodeURIComponent(selectedScreenModel))
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudieron consultar las opciones de pantalla.');
        return Array.isArray(data.options) ? data.options as ScreenOption[] : [];
      })
      .then((options) => {
        if (!active) return;
        setScreenOptions(options);
        setScreenInventoryError(options.length
          ? ''
          : 'No se encontraron variantes del modelo en el catálogo.');
      })
      .catch((error) => {
        if (!active) return;
        setScreenOptions([]);
        setScreenInventoryError(error instanceof Error ? error.message : 'No se pudo consultar el inventario de pantallas.');
      })
      .finally(() => {
        if (active) setScreenOptionsLoading(false);
      });
    return () => { active = false; };
  }, [selectedScreenModel]);

  useEffect(() => {
    if (!selectedBatteryModel) {
      setBatteryOptions([]);
      setSelectedBatteryOptionId('');
      return;
    }
    let active = true;
    setBatteryOptionsLoading(true);
    fetch('/api/storefront/battery-options?model=' + encodeURIComponent(selectedBatteryModel))
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudieron consultar las baterías.');
        return Array.isArray(data.options) ? data.options as BatteryOption[] : [];
      })
      .then(options => {
        if (!active) return;
        setBatteryOptions(options);
        setSelectedBatteryOptionId(current => options.some(option => option.id === current) ? current : (options[0]?.id || ''));
      })
      .catch(() => {
        if (active) { setBatteryOptions([]); setSelectedBatteryOptionId(''); }
      })
      .finally(() => { if (active) setBatteryOptionsLoading(false); });
    return () => { active = false; };
  }, [selectedBatteryModel]);


  useEffect(()=>{
    const eligible=screenModels;
    setSelectedBackglassModel(current=>current&&eligible.includes(current)?current:(eligible[0]||''));
  },[screenModels]);

  useEffect(()=>{
    if(!selectedBackglassModel){setBackglassOptions([]);setSelectedBackglassOptionId('');return;}
    let active=true;setBackglassLoading(true);
    fetch('/api/storefront/backglass-options?model='+encodeURIComponent(selectedBackglassModel))
      .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudieron consultar las tapas.');return Array.isArray(data.options)?data.options as BackglassOption[]:[];})
      .then(options=>{if(!active)return;setBackglassOptions(options);setSelectedBackglassOptionId(current=>options.some(option=>option.id===current)?current:(options[0]?.id||''));})
      .catch(()=>{if(active){setBackglassOptions([]);setSelectedBackglassOptionId('');}})
      .finally(()=>{if(active)setBackglassLoading(false);});
    return()=>{active=false;};
  },[selectedBackglassModel]);

  const handleBackglassRequest=()=>{
    const chosen=backglassOptions.find(option=>option.id===selectedBackglassOptionId);
    if(!chosen){setFeedback('Selecciona el color de tapa que buscas.');return;}
    const priceText=chosen.priceConfigured&&chosen.salePrice!==null?formatMxn(chosen.salePrice):'por confirmar';
    const availabilityText=chosen.available?'Quiero confirmar el precio final y la instalación.':'Quiero consultar si pueden conseguir este color y en qué plazo.';
    const message='Hola Tapachula Store. Quiero consultar el cambio de tapa trasera para '+selectedBackglassModel+'. Color seleccionado: '+chosen.colorName+'. Precio de la refacción: '+priceText+'. '+availabilityText;
    const phone=storeConfig.sellerWhatsappNumber.replace(/\D/g,'');
    if(!phone){setFeedback('El canal de atención no está configurado.');return;}
    window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
  };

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

  const handleBatteryRequest = () => {
    const chosen = batteryOptions.find(option => option.id === selectedBatteryOptionId);
    if (!chosen) { setFeedback('Selecciona el tipo de batería que buscas.'); return; }
    const priceText = chosen.priceConfigured && chosen.salePrice !== null ? formatMxn(chosen.salePrice) : 'por confirmar';
    const availabilityText = chosen.available ? 'Quiero confirmar el precio final y la instalación.' : 'Quiero consultar si pueden conseguir esta batería y en qué plazo.';
    const message = 'Hola Tapachula Store. Quiero consultar el cambio de batería para ' + selectedBatteryModel +
      '. Tipo: ' + chosen.storeTitle + '. Precio de la refacción: ' + priceText + '. ' + availabilityText;
    const phone = storeConfig.sellerWhatsappNumber.replace(/\D/g, '');
    if (!phone) { setFeedback('El canal de atención no está configurado.'); return; }
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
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

  const chosenOffer = screenOptions.find((option) => option.id === surveyAnswers.screenOfferId && option.available && option.priceConfigured && option.salePrice !== null);
  const needsDiagnostic =
    surveyAnswers.liquid !== 'no' ||
    surveyAnswers.display_touch !== 'image_and_touch_work';
  const preference: RepairAssessment['preference'] =
    chosenOffer?.screenType === 'incell' ? 'budget_daily_use'
      : chosenOffer ? 'oled_original_like'
      : 'not_sure';
  const surveyReady = Boolean(surveyAnswers.liquid && surveyAnswers.display_touch && surveyStep === 3);
  const surveyResult: RepairAssessment | null = surveyReady
    ? {
        category: 'Pantalla OLED',
        outcome: needsDiagnostic ? 'diagnostic_required' : 'preliminary_quote',
        preference,
        screenTechnology: chosenOffer?.screenType,
        screenProductId: chosenOffer?.id,
        summary: needsDiagnostic
          ? 'Tus respuestas indican que primero debemos revisar el equipo. No confirmaremos el cambio de pantalla sin comprobar su estado.'
          : chosenOffer
            ? 'Tus respuestas permiten preparar una cotización preliminar con la variante de pantalla seleccionada.'
            : 'Todavía no elegiste una variante disponible. Podemos orientarte y consultar opciones.',
        answers: [
          {
            question: SCREEN_SURVEY[0].title,
            answer: SCREEN_SURVEY[0].options.find((option) => option.value === surveyAnswers.liquid)?.label || 'Sin respuesta',
          },
          {
            question: SCREEN_SURVEY[1].title,
            answer: SCREEN_SURVEY[1].options.find((option) => option.value === surveyAnswers.display_touch)?.label || 'Sin respuesta',
          },
          {
            question: '¿Qué tipo de pantalla prefieres?',
            answer: chosenOffer
              ? SCREEN_TECHNOLOGY_LABELS[chosenOffer.screenType] + ' · ' + chosenOffer.storeTitle
              : 'Prefiero recibir orientación sobre las opciones disponibles.',
          },
        ],
        completedAt: Date.now(),
      }
    : null;

  const selectedStoreProduct = chosenOffer ? toStoreProduct(chosenOffer) : undefined;
  const minimumScreenPrice = screenOptions.filter((option) => option.available && option.priceConfigured && option.salePrice !== null).reduce<number | null>(
    (min, option) => min === null || (option.salePrice as number) < min ? option.salePrice : min,
    null
  );
  const hasScreenModels = screenModels.length > 0;
  const selectedSeriesMatch = /iPhone\s+(\d+)/i.exec(selectedScreenModel);
  const relatedRepairProducts = availableProducts
    .filter((product) => product.category !== 'Pantalla OLED')
    .filter((product) => product.deviceModel === selectedScreenModel || (selectedSeriesMatch && product.series === ('iPhone ' + selectedSeriesMatch[1])))
    .slice(0, 3);
  const labor = storeConfig.repairPricesByCategory['Pantalla OLED'] ?? 0;

  const contactHref = useMemo(() => {
    const details = surveyResult?.answers.map((answer) => answer.question + ': ' + answer.answer).join('\n') || '';
    const intent = surveyResult?.outcome === 'diagnostic_required'
      ? 'Quiero coordinar una revisión previa de mi equipo.'
      : 'Quiero consultar opciones de pantalla disponibles para mi modelo.';
    const message = 'Hola Tapachula Store. ' + intent + '\nModelo: ' + selectedScreenModel + '\n' + details;
    return 'https://wa.me/' +
      storeConfig.sellerWhatsappNumber.replace(/\D/g, '') +
      '?text=' + encodeURIComponent(message);
  }, [surveyResult, selectedScreenModel, storeConfig.sellerWhatsappNumber]);

  const handleAcceptRecommendation = () => {
    if (!surveyResult || surveyResult.outcome !== 'preliminary_quote' || !chosenOffer || !selectedStoreProduct) return;
    const added = onAddToCart(selectedStoreProduct.id, 1, true, surveyResult, selectedStoreProduct);
    if (!added) {
      setFeedback('No fue posible agregar la reparación. Revisa nuevamente la disponibilidad.');
      closeScreenSurvey();
      return;
    }
    closeScreenSurvey();
    onGoToCart();
  };

  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      <section className="overflow-hidden rounded-[30px] bg-[#17212B] text-white">
        <div className="grid gap-8 px-6 py-9 sm:px-9 sm:py-12 lg:grid-cols-[1.2fr_.8fr] lg:items-end lg:px-12 lg:py-14">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#F0C98D]">Servicio local · Tapachula, Chiapas</p>
            <h1 className="mt-4 max-w-3xl text-[38px] font-semibold leading-[1.02] tracking-[-.055em] sm:text-[54px]">
              Tu celular necesita una reparación. Nosotros coordinamos todo.
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/75 sm:text-[17px]">
              Elige el modelo y cuéntanos qué le sucede. Puedes comprar solo la refacción o solicitar que coordinemos su instalación; te mostraremos las opciones publicadas para tu equipo.
            </p>
            <p className="mt-3 max-w-2xl text-[12px] leading-5 text-white/65">Somos un taller y tienda independiente; no somos Apple Inc. ni un Proveedor de Servicios Autorizado por Apple. Las calidades describen la variante registrada y no representan una certificación de Apple.</p>
          </div>
          <div className="rounded-[22px] border border-white/15 bg-white/[.06] p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#F0C98D]">Así funciona</p>
            <ol className="mt-4 space-y-4">
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">01</span><span className="text-[14px] leading-6 text-white/90">Seleccionas el modelo de tu equipo.</span></li>
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">02</span><span className="text-[14px] leading-6 text-white/90">Respondes tres preguntas breves.</span></li>
              <li className="flex gap-3"><span className="text-[13px] font-semibold text-[#F0C98D]">03</span><span className="text-[14px] leading-6 text-white/90">Consultas las variantes publicadas y el precio de reparación.</span></li>
            </ol>
          </div>
        </div>
      </section>

      <section className="mt-8 sm:mt-10">
        <div className="mb-5 rounded-[22px] border border-[#E1E3E8] bg-white p-4 shadow-[0_8px_24px_rgba(23,33,43,.035)] sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8A1738]">Encuentra tu equipo</p>
              <h2 className="mt-1 text-[19px] font-semibold tracking-[-.03em] text-[#17212B]">¿Qué modelo de iPhone tienes?</h2>
              <p className="mt-1 text-[12px] leading-5 text-[#6E727A]">Busca el modelo una vez y úsalo como referencia para elegir la reparación.</p>
            </div>
            <input list="tapachula-iphone-models" value={modelLookup} onChange={(event) => {
              const value = event.target.value;
              setModelLookup(value);
              if (screenModels.includes(value)) {
                setSelectedScreenModel(value);
                if (!value.startsWith('iPhone SE')) setSelectedBatteryModel(value);
                if (/^iPhone (13 Pro Max|14|15|16)( |$|e)/.test(value)) setSelectedBackglassModel(value);
              }
            }} placeholder="Ej. iPhone 15 Pro Max" aria-label="Buscar modelo de iPhone"
              className="min-h-12 w-full rounded-xl border border-[#D7D9DF] bg-[#F8F9FB] px-4 text-[14px] text-[#242830] outline-none transition focus:border-[#8A1738] focus:ring-2 focus:ring-[#8A1738]/10 sm:w-[280px]" />
            <datalist id="tapachula-iphone-models">
              {screenModels.map((model) => <option key={model} value={model} />)}
            </datalist>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Servicios disponibles</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-.045em] text-[#17212B] sm:text-[34px]">¿Qué necesita tu celular?</h2>
          </div>
          <p className="max-w-md text-[13px] leading-6 text-[#686B72]">
            El catálogo de modelos es permanente. Las variantes aparecen aunque no tengan existencias; el precio se muestra cuando Tapachula Store lo define y publica.
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SERVICES.map((service, index) => {
            const options = getProductsForCategory(service.category);
            const selectedId = selectedModels[service.category] ?? options[0]?.id ?? '';
            const selected = options.find((product) => product.id === selectedId) ?? options[0];
            const isScreenService = service.category === 'Pantalla OLED';
            const isBatteryService = service.category === 'Batería';
            const isBackglassService = service.category === 'Tapa trasera';
            const chosenBackglass=backglassOptions.find(option=>option.id===selectedBackglassOptionId&&option.available&&option.priceConfigured&&option.salePrice!==null);
            const chosenBattery = batteryOptions.find(option => option.id === selectedBatteryOptionId && option.available && option.priceConfigured && option.salePrice !== null);
            const availableBatteries = batteryOptions.filter(option => option.available && option.priceConfigured && option.salePrice !== null);
            const batteryLabor = storeConfig.repairPricesByCategory['Batería'] ?? 0;
            const estimatedTotal = isScreenService
              ? minimumScreenPrice === null ? null : minimumScreenPrice + labor
              : isBatteryService ? chosenBattery ? (chosenBattery.salePrice as number) + batteryLabor : availableBatteries.length ? Math.min(...availableBatteries.map(option => option.salePrice as number)) + batteryLabor : null
              : isBackglassService ? chosenBackglass ? (chosenBackglass.salePrice as number) + (storeConfig.repairPricesByCategory['Tapa trasera'] ?? 0) : null
              : selected ? selected.price + (storeConfig.repairPricesByCategory[service.category] ?? 0) : null;
            const enabled = storeConfig.repairServiceEnabled && (
              isScreenService ? hasScreenModels && !screenModelsLoading
                : isBatteryService ? Boolean(selectedBatteryOptionId) && !batteryOptionsLoading
                : isBackglassService ? Boolean(selectedBackglassOptionId)&&backglassOptions.length>0&&!backglassLoading
                : Boolean(selected)
            );

            return (
              <article key={service.category} className="group flex min-h-[310px] flex-col rounded-[22px] border border-[#E1E2E7] bg-white p-5 shadow-[0_8px_24px_rgba(23,33,43,.035)] transition duration-200 hover:-translate-y-1 hover:border-[#C8B7BE] hover:shadow-[0_18px_38px_rgba(23,33,43,.08)] sm:p-6">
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
                  {isScreenService ? (
                    <>
                      <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor="screen-model-select">Modelo del equipo</label>
                      <select
                        id="screen-model-select"
                        value={selectedScreenModel}
                        onChange={(event) => setSelectedScreenModel(event.target.value)}
                        disabled={screenModelsLoading || screenModels.length === 0}
                        className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none focus:border-[#A8793C] disabled:opacity-50"
                      >
                        {screenModels.length === 0
                          ? <option value="">{screenModelsLoading ? 'Consultando catálogo…' : 'Catálogo no disponible'}</option>
                          : screenModels.map((model) => <option key={model} value={model}>{model}</option>)}
                      </select>
                      {screenInventoryError && <p className="mt-2 text-xs leading-5 text-[#8A5A28]">{screenInventoryError}</p>}
                    </>

                  ) : isBackglassService ? (
                    <>
                      <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor="backglass-model-select">Modelo del equipo</label>
                      <select id="backglass-model-select" value={selectedBackglassModel} onChange={event=>{setSelectedBackglassModel(event.target.value);setSelectedBackglassOptionId('');}} disabled={screenModelsLoading}
                        className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none focus:border-[#A8793C] disabled:opacity-50">
                        {screenModels.map(model=><option key={model} value={model}>{model}</option>)}
                      </select>
                      {backglassLoading?<p className="mt-2 text-xs text-[#777B82]">Consultando colores…</p>:<div className="mt-3 grid grid-cols-2 gap-2">
                        {backglassOptions.map(option=>{const active=selectedBackglassOptionId===option.id;return <button key={option.id} type="button" aria-pressed={active} onClick={()=>setSelectedBackglassOptionId(option.id)} className={'flex min-h-[54px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left '+(active?'border-[#17212B] bg-[#F2F4F6] ring-1 ring-[#17212B]':'border-[#E3E5E9] bg-white')}><span><span className="block text-[13px] font-semibold text-[#1D1D1F]">{option.colorName}</span><span className="block text-[10px] text-[#6E6E73]">{option.available?option.priceConfigured?'Disponible':'Precio por definir':'Sin existencias · consulta este color'}</span></span><span className="text-xs font-semibold tabular-nums">{option.priceConfigured&&option.salePrice!==null?formatMxn(option.salePrice):'Por definir'}</span></button>;})}
                        {!backglassOptions.length&&<p className="col-span-2 text-xs text-[#777B82]">Este modelo todavía no tiene colores registrados.</p>}
                      </div>}
                    </>
                  ) : isBatteryService ? (
                    <>
                      <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor="battery-model-select">Modelo del equipo</label>
                      <select id="battery-model-select" value={selectedBatteryModel} onChange={event => { setSelectedBatteryModel(event.target.value); setSelectedBatteryOptionId(''); }} disabled={screenModelsLoading || !screenModels.length}
                        className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none focus:border-[#A8793C] disabled:opacity-50">
                        {screenModels.map(model => <option key={model} value={model}>{model}</option>)}
                      </select>
                      {batteryOptionsLoading ? <p className="mt-2 text-xs text-[#777B82]">Consultando baterías…</p> : (
                        <div className="mt-3 grid gap-2">
                          {batteryOptions.map(option => {
                            const typeLabel = option.batteryType === 'generic' ? 'Genérica' : option.batteryType === 'original_new' ? 'Original nueva (según catálogo)' : 'Remanufacturada';
                            const active = selectedBatteryOptionId === option.id;
                            return <button key={option.id} type="button" aria-pressed={active} onClick={() => setSelectedBatteryOptionId(option.id)}
                              className={'flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left ' + (active ? 'border-[#17212B] bg-[#F2F4F6] ring-1 ring-[#17212B]' : 'border-[#E3E5E9] bg-white')}>
                              <span><span className="block text-[13px] font-semibold text-[#1D1D1F]">{typeLabel}</span><span className="block text-[11px] text-[#6E6E73]">{option.available ? option.priceConfigured ? 'Disponible' : 'Precio por definir' : 'Sin existencias'}</span></span>
                              <span className="text-sm font-semibold tabular-nums">{option.priceConfigured && option.salePrice !== null ? formatMxn(option.salePrice) : 'Por definir'}</span>
                            </button>;
                          })}
                          {!batteryOptions.length && <p className="text-xs text-[#777B82]">Este modelo todavía no tiene tipos de batería registrados.</p>}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <label className="block text-[11px] font-semibold uppercase tracking-[.1em] text-[#666A72]" htmlFor={'model-' + index}>Modelo del equipo</label>
                      <select
                        id={'model-' + index}
                        value={selected?.id ?? ''}
                        onChange={(event) => chooseProduct(service.category, event.target.value)}
                        disabled={options.length === 0}
                        className="mt-2 min-h-11 w-full rounded-xl border border-[#D7D9DF] bg-[#FAFAFB] px-3 text-[14px] text-[#242830] outline-none focus:border-[#A8793C] disabled:opacity-50"
                      >
                        {options.length === 0 ? <option value="">Sin modelos disponibles</option> : options.map((product) => (
                          <option key={product.id} value={product.id}>{product.series ? product.series + ' — ' + product.name : product.name}</option>
                        ))}
                      </select>
                    </>
                  )}
                </div>

                <div className="mt-auto flex flex-col gap-4 pt-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#777B82]">{estimatedTotal === null ? 'Disponibilidad' : 'Desde · refacción + instalación'}</p>
                      <p className="mt-1 text-[27px] font-semibold tracking-[-.04em] text-[#17212B] tabular-nums">{estimatedTotal === null ? 'Por confirmar' : formatMxn(estimatedTotal)}</p>
                    </div>
                    {isScreenService
                      ? <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">{screenOptions.filter(option => option.available && option.priceConfigured && option.salePrice !== null).length} variantes disponibles</p>
                      : isBatteryService && chosenBattery ? <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">Refacción {formatMxn(chosenBattery.salePrice as number)}<br />Instalación {formatMxn(batteryLabor)}</p>
                      : isBackglassService && chosenBackglass ? <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">{chosenBackglass.colorName}<br />Refacción {formatMxn(chosenBackglass.salePrice as number)}</p>
                      : !isBatteryService && !isBackglassService && selected && <p className="max-w-[130px] text-right text-[11px] leading-5 text-[#85878D]">Refacción {formatMxn(selected.price)}<br />Instalación {formatMxn(storeConfig.repairPricesByCategory[service.category] ?? 0)}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={!enabled || (isScreenService && screenOptionsLoading) || (isBackglassService && backglassLoading)}
                    onClick={() => isScreenService ? startScreenSurvey() : isBatteryService ? handleBatteryRequest() : isBackglassService ? handleBackglassRequest() : handleDirectRequest(service.category)}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[13px] font-semibold text-white transition hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC] disabled:text-[#747881]"
                  >
                    {isScreenService
                      ? screenModelsLoading ? 'Consultando disponibilidad…' : hasScreenModels ? 'Responder 3 preguntas' : 'Sin pantallas publicadas'
                      : isBatteryService ? enabled ? 'Consultar esta batería' : 'Opciones por cargar'
                      : isBackglassService ? enabled ? 'Consultar esta tapa' : 'Opciones por cargar'
                      : enabled ? 'Solicitar esta reparación' : 'Próximamente'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        {relatedRepairProducts.length > 0 && (
          <section aria-labelledby="related-repairs-title" className="mt-8 overflow-hidden rounded-[24px] bg-[#17212B] p-5 text-white sm:p-7">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#E8C99A]">Opciones que complementan tu visita</p>
                <h3 id="related-repairs-title" className="mt-2 text-[23px] font-semibold tracking-[-.04em] sm:text-[27px]">Aprovecha y revisa algo más de tu iPhone.</h3>
                <p className="mt-2 max-w-2xl text-[12px] leading-5 text-white/65">Piezas compatibles con la misma línea de equipo. Puedes agregarlas con instalación a tu bolsa; cada servicio es opcional.</p>
              </div>
              <span className="text-[11px] font-medium text-white/55">{selectedScreenModel || 'Modelos compatibles'}</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {relatedRepairProducts.map((product) => {
                const laborPrice = storeConfig.repairPricesByCategory[product.category] ?? 0;
                const installedTotal = product.price + laborPrice;
                return (
                  <article key={product.id} className="flex flex-col rounded-[17px] border border-white/10 bg-white/[.07] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#E8C99A]">{product.category}</p>
                    <h4 className="mt-2 min-h-10 text-[14px] font-semibold leading-5 text-white">{product.name}</h4>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-white/60">{product.shortNote}</p>
                    <div className="mt-4 border-t border-white/10 pt-3">
                      <div className="flex items-center justify-between text-[11px] text-white/65"><span>Refacción</span><span>{formatMxn(product.price)}</span></div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-white/65"><span>Instalación</span><span>{formatMxn(laborPrice)}</span></div>
                      <div className="mt-2 flex items-center justify-between text-[14px] font-semibold text-white"><span>Total instalado</span><span>{formatMxn(installedTotal)}</span></div>
                    </div>
                    <button type="button" onClick={() => {
                      if (!onAddToCart(product.id, 1, true)) {
                        setFeedback('No fue posible agregar este servicio. Comprueba su disponibilidad.');
                        return;
                      }
                      onGoToCart();
                    }} className="mt-4 min-h-11 rounded-full bg-white px-4 text-[12px] font-semibold text-[#17212B] transition hover:bg-[#F0E7D9]">
                      Agregar pieza + instalación
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {feedback && <p role="status" className="mt-4 rounded-xl border border-[#E2D1B7] bg-[#FFF9F0] px-4 py-3 text-[13px] leading-5 text-[#76572C]">{feedback}</p>}
      </section>

      <section className="mt-8 grid gap-4 rounded-[22px] border border-[#E1E2E7] bg-white p-5 sm:grid-cols-3 sm:p-6">
        <div><p className="text-[13px] font-semibold text-[#17212B]">Un solo proveedor</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">Tu servicio lo contratas con Tapachula Store, no directamente con el técnico.</p></div>
        <div><p className="text-[13px] font-semibold text-[#17212B]">Revisión antes de reparar</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">Cuando tus respuestas muestran un posible riesgo, primero revisamos el equipo.</p></div>
        <div><p className="text-[13px] font-semibold text-[#17212B]">Seguimiento de la orden</p><p className="mt-1 text-[12px] leading-5 text-[#777B82]">La plataforma centraliza la atención, el estado de la reparación y la solicitud de garantía.</p></div>
      </section>

      <ScreenInstallationFaq />

      {surveyOpen && selectedScreenModel && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111827]/65 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="screen-survey-title">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[24px] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E7EB] px-5 py-4 sm:px-7">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Encuesta rápida · 3 preguntas</p>
                <h2 id="screen-survey-title" className="mt-1 text-[22px] font-semibold tracking-[-.04em] text-[#17212B] sm:text-[25px]">Vamos a encontrar la pantalla adecuada.</h2>
                <p className="mt-1 text-[12px] text-[#71747B]">{selectedScreenModel}</p>
              </div>
              <button type="button" onClick={closeScreenSurvey} aria-label="Cerrar encuesta" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E0E1E5] text-[#434750] hover:bg-[#F5F5F7]">
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="px-5 py-5 sm:px-7 sm:py-6">
              {surveyStep < 2 ? (
                <>
                  <div className="mb-5 h-1 overflow-hidden rounded-full bg-[#ECEEF1]">
                    <div className="h-full rounded-full bg-[#17212B] transition-all" style={{ width: (((surveyStep + 1) / 3) * 100) + '%' }} />
                  </div>
                  <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#8A6A3F]">Pregunta {surveyStep + 1} de 3</p>
                  <h3 className="mt-2 text-[21px] font-semibold leading-tight tracking-[-.035em] text-[#17212B]">{SCREEN_SURVEY[surveyStep].title}</h3>
                  <p className="mt-2 text-[13px] leading-6 text-[#737780]">{SCREEN_SURVEY[surveyStep].helper}</p>
                  <div className="mt-5 grid gap-2">
                    {SCREEN_SURVEY[surveyStep].options.map((option) => {
                      const active = surveyAnswers[SCREEN_SURVEY[surveyStep].key] === option.value;
                      return (
                        <button key={option.value} type="button" aria-pressed={active}
                          onClick={() => setSurveyAnswers((current) => ({ ...current, [SCREEN_SURVEY[surveyStep].key]: option.value }))}
                          className={'min-h-[58px] rounded-xl border px-4 py-3 text-left text-[14px] font-medium transition-colors ' +
                            (active ? 'border-[#17212B] bg-[#F2F4F6] text-[#17212B] ring-1 ring-[#17212B]' : 'border-[#E0E2E6] bg-white text-[#343943] hover:border-[#9CA3AF] hover:bg-[#FAFAFB]')}>
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => surveyStep === 0 ? closeScreenSurvey() : setSurveyStep(0)} className="min-h-11 rounded-full px-4 text-[13px] font-semibold text-[#666B74] hover:bg-[#F5F5F7]">
                      {surveyStep === 0 ? 'Cancelar' : 'Anterior'}
                    </button>
                    <button type="button" disabled={!surveyAnswers[SCREEN_SURVEY[surveyStep].key]} onClick={() => setSurveyStep((step) => step + 1)} className="min-h-11 rounded-full bg-[#17212B] px-6 text-[13px] font-semibold text-white hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC]">
                      Continuar
                    </button>
                  </div>
                </>
              ) : surveyStep === 2 ? (
                <>
                  <div className="mb-5 h-1 overflow-hidden rounded-full bg-[#ECEEF1]">
                    <div className="h-full rounded-full bg-[#17212B] transition-all" style={{ width: '100%' }} />
                  </div>
                  <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#8A6A3F]">Pregunta 3 de 3</p>
                  <h3 className="mt-2 text-[21px] font-semibold leading-tight tracking-[-.035em] text-[#17212B]">¿Qué tipo de pantalla prefieres?</h3>
                  <p className="mt-2 text-[13px] leading-6 text-[#737780]">Te mostramos los tipos que Tapachula Store tiene publicados para este modelo. Los que no tienen existencias no se pueden seleccionar.</p>
                  <p className="mt-1 text-[11px] leading-5 text-[#85878D]">Las denominaciones de calidad describen la variante comercial registrada. No implican certificación ni autorización de Apple; la procedencia específica se confirma con un asesor.</p>

                  {screenOptionsLoading ? (
                    <p className="mt-5 rounded-xl bg-[#F5F5F7] p-4 text-sm text-[#6E6E73]">Consultando disponibilidad actual…</p>
                  ) : (
                    <div className="mt-5 grid gap-3">
                      {SCREEN_TYPES.map((screenType) => {
                        const variants = screenOptions.filter((option) => option.screenType === screenType);
                        const availableVariants = variants.filter((option) => option.available && option.priceConfigured && option.salePrice !== null);
                        return (
                          <div key={screenType} className="rounded-xl border border-[#E5E5EA] p-3">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-semibold text-[#1D1D1F]">{SCREEN_TECHNOLOGY_LABELS[screenType]}</p>
                              <span className="text-xs text-[#6E6E73]">{availableVariants.length ? 'Disponible' : variants.some(option => option.available) ? 'Precio por definir' : 'Sin existencias'}</span>
                            </div>
                            {variants.length ? (
                              <div className="mt-2 grid gap-2">
                                {variants.map((option) => {
                                  const active = surveyAnswers.screenOfferId === option.id;
                                  return (
                                    <button key={option.id} type="button" disabled={!option.available || !option.priceConfigured || option.salePrice === null} aria-pressed={active}
                                      onClick={() => setSurveyAnswers((current) => ({ ...current, screenOfferId: option.id }))}
                                      className={'flex min-h-[62px] items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ' +
                                        (active ? 'border-[#17212B] bg-[#F2F4F6] ring-1 ring-[#17212B]' : 'border-[#E3E5E9] bg-white hover:border-[#9CA3AF]')}>
                                      <span className="flex min-w-0 items-center gap-3">
                                        {option.imageUrl ? <img src={option.imageUrl} alt={option.storeTitle} className="h-14 w-14 shrink-0 rounded-lg border border-[#E5E5EA] bg-[#F5F5F7] object-contain p-1" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E5E5EA] bg-[#F5F5F7] text-[10px] text-[#777B82]">Pantalla</span>}
                                        <span className="min-w-0">
                                          <span className="block text-[13px] font-semibold text-[#1D1D1F]">{option.storeTitle}</span>
                                          <span className="mt-0.5 block text-[11px] leading-4 text-[#6E6E73]">{option.description || 'Información comercial pendiente.'}</span>
                                        </span>
                                      </span>
                                      <span className="shrink-0 text-right">
                                        <span className="block text-[14px] font-semibold tabular-nums text-[#1D1D1F]">{option.priceConfigured && option.salePrice !== null ? formatMxn(option.salePrice) : 'Precio por definir'}</span>
                                        <span className="block text-[10px] text-[#6E6E73]">{option.available ? option.priceConfigured ? 'Disponible' : 'Precio pendiente' : 'Sin existencias'}</span>
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-[#85878D]">Esta opción todavía no está publicada para tu modelo.</p>
                            )}
                          </div>
                        );
                      })}
                      <button type="button" aria-pressed={surveyAnswers.screenOfferId === 'not_sure'}
                        onClick={() => setSurveyAnswers((current) => ({ ...current, screenOfferId: 'not_sure' }))}
                        className={'min-h-[48px] rounded-xl border px-4 py-3 text-left text-[13px] font-medium ' +
                          (surveyAnswers.screenOfferId === 'not_sure' ? 'border-[#17212B] bg-[#F2F4F6]' : 'border-[#E0E2E6] bg-white')}>
                        No lo sé, ayúdame a elegir.
                      </button>
                    </div>
                  )}

                  <div className="mt-6 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => setSurveyStep(1)} className="min-h-11 rounded-full px-4 text-[13px] font-semibold text-[#666B74] hover:bg-[#F5F5F7]">Anterior</button>
                    <button type="button" disabled={screenOptionsLoading || !surveyAnswers.screenOfferId} onClick={() => setSurveyStep(3)} className="min-h-11 rounded-full bg-[#17212B] px-6 text-[13px] font-semibold text-white hover:bg-[#263747] disabled:cursor-not-allowed disabled:bg-[#D5D7DC]">Ver resultado</button>
                  </div>
                </>
              ) : (
                <div className="border-t border-[#E7E7EB] pt-5">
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
                      <p className="mt-3 text-[12px] text-[#665A49]">Modelo: <strong>{selectedScreenModel}</strong>. La pantalla seleccionada queda como preferencia, no como reparación confirmada.</p>
                      <a href={contactHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">Coordinar una revisión</a>
                    </div>
                  ) : chosenOffer && selectedStoreProduct ? (
                    <div className="rounded-[18px] border border-[#D7E5D9] bg-[#F5FAF5] p-4 sm:p-5">
                      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#28633A]">Recomendación según tus respuestas</p>
                      <h3 className="mt-2 text-[21px] font-semibold text-[#17212B]">{chosenOffer.storeTitle}</h3>
                      <p className="mt-2 text-[13px] leading-6 text-[#5B665D]">{chosenOffer.description}</p>
                      <div className="mt-4 border-t border-[#DDE9DF] pt-3">
                        <p className="text-[12px] font-semibold text-[#5B665D]">{SCREEN_TECHNOLOGY_LABELS[chosenOffer.screenType]} · {selectedScreenModel}</p>
                        <div className="mt-2 flex items-center justify-between text-[13px] text-[#5B665D]"><span>Refacción</span><span>{formatMxn(chosenOffer.salePrice ?? 0)}</span></div>
                        <div className="mt-1 flex items-center justify-between text-[13px] text-[#5B665D]"><span>Instalación</span><span>{formatMxn(labor)}</span></div>
                        <div className="mt-2 flex items-center justify-between border-t border-[#DDE9DF] pt-2 text-[15px] font-bold text-[#17212B]"><span>Total estimado</span><span>{formatMxn((chosenOffer.salePrice ?? 0) + labor)}</span></div>
                      </div>
                      <p className="mt-3 text-[11px] leading-5 text-[#5B665D]">La cotización es preliminar. La revisión física confirmará la compatibilidad y el estado general del equipo.</p>
                      <div className="mt-3 rounded-xl border border-[#E8D6B0] bg-[#FFF9EF] p-3">
                        <p className="text-[12px] font-semibold text-[#76572C]">¿El golpe también dañó la tapa trasera?</p>
                        <p className="mt-1 text-[11px] leading-5 text-[#76572C]">En una caída pueden dañarse la pantalla y la cubierta posterior. Puedes revisar las opciones de tapa trasera y pedir que te coticemos ambas piezas; es totalmente opcional.</p>
                      </div>
                      <button type="button" onClick={handleAcceptRecommendation} className="mt-4 min-h-12 w-full rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">
                        Continuar con esta reparación
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-[18px] border border-[#E6D6BD] bg-[#FFFAF1] p-4 sm:p-5">
                      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#865D27]">Te ayudamos a elegir</p>
                      <h3 className="mt-2 text-[21px] font-semibold text-[#17212B]">Consultemos las opciones para tu modelo.</h3>
                      <p className="mt-2 text-[13px] leading-6 text-[#665A49]">Todavía no hay una variante publicada que coincida con tu preferencia. Podemos confirmar disponibilidad antes de cotizar.</p>
                      <a href={contactHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#17212B] px-5 text-[14px] font-semibold text-white hover:bg-[#263747]">Consultar disponibilidad</a>
                    </div>
                  )}
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => setSurveyStep(2)} className="min-h-10 px-3 text-[12px] font-semibold text-[#666B74] hover:underline">Cambiar respuesta</button>
                    <button type="button" onClick={closeScreenSurvey} className="min-h-10 px-3 text-[12px] font-semibold text-[#666B74] hover:underline">Cerrar</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
