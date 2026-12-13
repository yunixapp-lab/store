import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import {
  ConektaBnplProvider,
  CartItem,
  OrderRecord,
  Product,
  ShippingDeliveryMethod,
  ShippingInfo,
  StoreConfig,
  UserProfile,
} from '../types';
import {
  getRepairPickupReturnFeeMxn,
  isTapachulaServiceCity,
  REPAIR_PICKUP_RETURN_FREE_THRESHOLD_MXN,
} from '../utils/repairPickupReturn';
import { formatMxn } from '../utils/currency';
import { getSmartRecommendations } from '../utils/recommendations';
import {
  buildSellerContactHref,
  calculateDistanceShipping,
  calculateExpress24hCost,
  calculateUserDeliveryDistance,
} from '../utils/shipping';
import { RecommendationStrip } from './RecommendationStrip';
import { catalogCartPartToProduct } from '../utils/catalogCart';

interface CheckoutViewProps {
  user: UserProfile;
  isSignedIn: boolean;
  items: CartItem[];
  products: Product[];
  orders: OrderRecord[];
  recentProductIds: string[];
  storeConfig: StoreConfig;
  deliveryMethod: ShippingDeliveryMethod;
  distanceKm: number;
  onChangeDeliveryMethod: (method: ShippingDeliveryMethod) => void;
  onChangeDistanceKm: (km: number) => void;
  onBackToCart: () => void;
  onAddToCart: (
    productId: string,
    quantity?: number,
    withRepair?: boolean
  ) => boolean;
  onSelectProduct: (productId: string) => void;
  onConfirmOrder: (shipping: ShippingInfo) => Promise<{
    order: OrderRecord | null;
    redirectUrl?: string;
    error?: string;
  }>;
  onOpenStpGateway: (orderId: string) => void;
  onGoToCatalog: () => void;
  onGoToAccount: () => void;
}

export function CheckoutView({
  user,
  isSignedIn,
  items,
  products,
  orders,
  recentProductIds,
  storeConfig,
  deliveryMethod,
  distanceKm,
  onChangeDeliveryMethod,
  onChangeDistanceKm,
  onBackToCart,
  onAddToCart,
  onSelectProduct,
  onConfirmOrder,
  onGoToCatalog,
  onGoToAccount,
}: CheckoutViewProps) {
  const [fullName, setFullName] = useState(isSignedIn ? user.name : '');
  const [phone, setPhone] = useState(isSignedIn ? user.phone : '');
  const [address, setAddress] = useState(isSignedIn ? user.address : '');
  const [city, setCity] = useState(isSignedIn ? user.city : 'Tapachula');
  const [postalCode, setPostalCode] = useState(
    isSignedIn ? user.postalCode : '30700'
  );
  const [conektaProviders, setConektaProviders] = useState<Array<{ id: ConektaBnplProvider; label: string }>>([]);
  const [selectedConektaProvider, setSelectedConektaProvider] = useState<ConektaBnplProvider | null>(null);
  const [repairPickupReturnSelected, setRepairPickupReturnSelected] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/payments/conekta/config', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!active || data?.enabled !== true || !Array.isArray(data.providers)) return;
        const allowed = data.providers.filter((item: unknown): item is { id: ConektaBnplProvider; label: string } => {
          if (!item || typeof item !== 'object') return false;
          const candidate = item as { id?: unknown; label?: unknown };
          return typeof candidate.id === 'string' &&
            ['azteca_bnpl','aplazo_bnpl','coppel_bnpl','creditea_bnpl'].includes(candidate.id) &&
            typeof candidate.label === 'string';
        });
        setConektaProviders(allowed);
        setSelectedConektaProvider(allowed[0]?.id ?? null);
      })
      .catch(() => {
        // Do not display financing options when server activation cannot be verified.
      });
    return () => { active = false; };
  }, []);

  const [isLocating, setIsLocating] = useState(false);
  const [geoFeedback, setGeoFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDetectLocation = async () => {
    setIsLocating(true);
    setGeoFeedback(null);
    try {
      const result = await calculateUserDeliveryDistance(storeConfig);
      onChangeDistanceKm(result.distanceKm);
      const roadNote =
        result.source === 'navigation' ? 'por ruta vial' : 'por distancia lineal';
      setGeoFeedback({
        type: 'success',
        message: `Ubicación detectada a ${result.distanceKm} km (${roadNote}) desde ${storeConfig.storeOriginAddress}.`,
      });
    } catch (err) {
      setGeoFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo obtener la ubicación satelital.',
      });
    } finally {
      setIsLocating(false);
    }
  };
  const [isAuthorizingCard, setIsAuthorizingCard] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(
    null
  );

  const authTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (authTimerRef.current !== null) {
        window.clearTimeout(authTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isSignedIn) {
      setFullName((prev) => prev || user.name);
      setPhone((prev) => prev || user.phone);
      setAddress((prev) => prev || user.address);
      setCity((prev) => prev || user.city);
      setPostalCode((prev) => prev || user.postalCode);
    }
  }, [isSignedIn, user]);

  const resolvedLines = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId) ??
        (item.catalogPart ? catalogCartPartToProduct(item.catalogPart, item.productId) : null);
      if (!product || !product.published || product.stock < item.quantity) {
        return null;
      }
      const repairUnitPrice =
        storeConfig.repairServiceEnabled && item.withRepair
          ? storeConfig.repairPricesByCategory[product.category] ?? 0
          : 0;
      return {
        product,
        quantity: item.quantity,
        withRepair: Boolean(item.withRepair && repairUnitPrice > 0),
        repairUnitPrice,
      };
    })
    .filter(
      (
        entry
      ): entry is {
        product: Product;
        quantity: number;
        withRepair: boolean;
        repairUnitPrice: number;
      } => entry !== null
    );

  const hasCatalogParts = items.some((item) => Boolean(item.catalogPart));
  const itemCount = resolvedLines.reduce((acc, l) => acc + l.quantity, 0);
  const partsSubtotal = resolvedLines.reduce(
    (acc, l) => acc + l.product.price * l.quantity,
    0
  );
  const repairTotal = resolvedLines.reduce(
    (acc, l) => acc + l.repairUnitPrice * l.quantity,
    0
  );
  const merchandiseSubtotal = partsSubtotal + repairTotal;
  const hasRepairService = resolvedLines.some((line) => line.withRepair);
  const hasStandardMerchandise = resolvedLines.some((line) => !line.withRepair);
  const isTapachulaCity = isTapachulaServiceCity(city);
  const selectedRepairPickupReturn =
    hasRepairService && repairPickupReturnSelected && isTapachulaCity;
  const repairPickupReturnFee = selectedRepairPickupReturn
    ? getRepairPickupReturnFeeMxn(merchandiseSubtotal)
    : 0;

  useEffect(() => {
    if ((!hasRepairService || !isTapachulaCity) && repairPickupReturnSelected) {
      setRepairPickupReturnSelected(false);
    }
  }, [hasRepairService, isTapachulaCity, repairPickupReturnSelected]);

  const hasScreenItem = resolvedLines.some(
    (l) => l.product.category === 'Pantalla OLED'
  );

  const activeDeliveryMethod: ShippingDeliveryMethod =
    deliveryMethod === 'tapachula_1h' && storeConfig.tapachula1hEnabled
      ? 'tapachula_1h'
      : 'express_24h';

  const express24hQuote = useMemo(
    () => calculateExpress24hCost(merchandiseSubtotal, storeConfig),
    [merchandiseSubtotal, storeConfig]
  );

  const distanceQuote = useMemo(
    () => calculateDistanceShipping(distanceKm, storeConfig),
    [distanceKm, storeConfig]
  );

  const requiresSellerContact =
    hasStandardMerchandise &&
    activeDeliveryMethod === 'tapachula_1h' &&
    distanceQuote.requiresSellerContact;

  const calculatedShippingCost =
    activeDeliveryMethod === 'express_24h'
      ? express24hQuote.costMxn
      : distanceQuote.priceMxn ?? 0;
  const shippingCost = hasStandardMerchandise ? calculatedShippingCost : 0;
  const total = merchandiseSubtotal + shippingCost + repairPickupReturnFee;

  const standardDeliveryLabel = activeDeliveryMethod === 'tapachula_1h'
    ? `${storeConfig.tapachula1hLabel} (${distanceKm} km)`
    : storeConfig.express24hLabel;
  const deliveryLabel = [
    hasStandardMerchandise ? standardDeliveryLabel : '',
    hasRepairService
      ? selectedRepairPickupReturn
        ? 'Recolección y devolución a domicilio en Tapachula'
        : 'Reparación · entrega personal del equipo'
      : '',
  ].filter(Boolean).join(' · ');

  const sellerContactMessage = useMemo(() => {
    const itemsText = resolvedLines
      .map(
        (l) =>
          `${l.quantity}x ${l.product.name}${l.withRepair ? ' (+ reparación)' : ''}`
      )
      .join(', ');
    return `Hola ${storeConfig.sellerName}, quiero cotizar envío de ${distanceKm} km en Tapachula. Dirección: ${address.trim() || 'Por confirmar'}, ${city.trim() || 'Tapachula'}. Pedido: ${itemsText}.`;
  }, [resolvedLines, distanceKm, address, city, storeConfig.sellerName]);

  const sellerContactHref = useMemo(
    () => buildSellerContactHref(storeConfig, sellerContactMessage),
    [storeConfig, sellerContactMessage]
  );

  const paymentContactMessage = useMemo(() => {
    const itemsText = resolvedLines.map(line => `${line.quantity}x ${line.product.name}${line.withRepair ? ' (+ instalación)' : ''}`).join(', ');
    return `Hola ${storeConfig.sellerName}, quiero confirmar disponibilidad real y coordinar mi pedido antes de pagar. Artículos: ${itemsText}. ¿Me pueden confirmar el total y las opciones para continuar?`;
  }, [resolvedLines, storeConfig.sellerName]);
  const paymentContactHref = useMemo(
    () => buildSellerContactHref(storeConfig, paymentContactMessage),
    [storeConfig, paymentContactMessage]
  );
  const catalogQuoteMessage = useMemo(() => {
    const lines = resolvedLines.map((line) => {
      const cartEntry = items.find((item) => item.productId === line.product.id);
      const part = cartEntry?.catalogPart;
      const variantNote = part
        ? part.deviceModel + ' · ' + part.variant
        : line.product.deviceModel || line.product.series || '';
      const installationNote = line.withRepair && line.repairUnitPrice > 0
        ? ' + instalación ' + formatMxn(line.repairUnitPrice * line.quantity)
        : '';
      return line.quantity + ' × ' + line.product.name +
        (variantNote ? ' (' + variantNote + ')' : '') +
        ' — ' + formatMxn(line.product.price * line.quantity) + installationNote;
    });
    return [
      'Hola ' + storeConfig.sellerName + '. Quiero continuar con esta selección de Tapachula Store:',
      ...lines,
      'Subtotal de piezas: ' + formatMxn(partsSubtotal),
      ...(repairTotal > 0 ? ['Instalación estimada: ' + formatMxn(repairTotal)] : []),
      'Estimado antes de entrega: ' + formatMxn(merchandiseSubtotal),
      'Confirmen existencia real, compatibilidad, proveedor asignado, instalación y costo de entrega. Entiendo que esta solicitud no es un pedido confirmado ni un pago.',
    ].join('\\n');
  }, [resolvedLines, items, storeConfig.sellerName, partsSubtotal, repairTotal, merchandiseSubtotal]);
  const catalogQuoteHref = useMemo(
    () => buildSellerContactHref(storeConfig, catalogQuoteMessage),
    [storeConfig, catalogQuoteMessage]
  );
  const hasWhatsappContact = storeConfig.sellerWhatsappNumber.replace(/\D/g, '').length >= 10;
  const requiresCheckoutAdvisor = requiresSellerContact || conektaProviders.length === 0 || hasCatalogParts;

  const checkoutUpsell = useMemo(
    () =>
      getSmartRecommendations({
        products,
        cartItems: items,
        orders,
        recentProductIds,
        expressThresholdMxn: storeConfig.express24hFreeThresholdMxn,
        limit: 1,
      }),
    [
      products,
      items,
      orders,
      recentProductIds,
      storeConfig.express24hFreeThresholdMxn,
    ]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthorizingCard || requiresSellerContact) return;
    setFormError(null);
    if (!isSignedIn) {
      setFormError('Inicia sesión o crea tu cuenta antes de confirmar el pedido. Así podremos asociar tus compras a tu historial privado.');
      return;
    }
    if (conektaProviders.length === 0) {
      setFormError('El pago en línea todavía no está habilitado. Conekta está en preparación; contacta a un asesor para confirmar disponibilidad y coordinar tu pedido. No realices transferencias ni compartas datos de tarjeta por chat.');
      return;
    }
    if (hasCatalogParts) {
      setFormError('Las piezas seleccionadas desde el catálogo requieren que un asesor confirme existencias y proveedor. Usa la opción de WhatsApp; no se registrará ningún pedido hasta completar esa validación.');
      return;
    }
    if (!selectedConektaProvider || !conektaProviders.some(provider => provider.id === selectedConektaProvider)) {
      setFormError('Selecciona un proveedor de financiamiento disponible.');
      return;
    }
    if (repairPickupReturnSelected && (!hasRepairService || !isTapachulaCity)) {
      setFormError('La recolección y devolución está disponible únicamente para reparaciones dentro de la ciudad de Tapachula.');
      return;
    }
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    const trimmedCity = city.trim();
    const trimmedPostal = postalCode.trim();
    if (!trimmedName || !trimmedPhone || !trimmedAddress || !trimmedCity || !trimmedPostal) {
      setFormError('Completa todos los campos de envío sin dejar espacios vacíos.');
      return;
    }
    if (trimmedPhone.replace(/\\D/g, '').length < 7) {
      setFormError('Ingresa un teléfono de contacto válido (mínimo 7 dígitos).');
      return;
    }
    const baseShipping: Omit<ShippingInfo, 'paymentMethod' | 'cardDetails'> = {
      fullName: trimmedName, phone: trimmedPhone, address: trimmedAddress, city: trimmedCity,
      postalCode: trimmedPostal, deliveryMethod: activeDeliveryMethod, deliveryLabel,
      distanceKm: activeDeliveryMethod === 'tapachula_1h' ? distanceKm : undefined,
      shippingCost, repairTotal,
      repairPickupReturn: selectedRepairPickupReturn ? {
        fullName: trimmedName, phone: trimmedPhone, address: trimmedAddress, city: trimmedCity,
        postalCode: trimmedPostal, feeMxn: repairPickupReturnFee, status: 'requested',
      } : undefined,
    };
    setIsAuthorizingCard(true);
    try {
      const result = await onConfirmOrder({
        ...baseShipping,
        paymentMethod: 'conekta_bnpl',
        conektaProvider: selectedConektaProvider as ConektaBnplProvider,
      });
      if (result.error || !result.order) {
        setFormError(result.error || 'No se pudo guardar tu pedido. Intenta nuevamente.');
        return;
      }
      if (result.redirectUrl) {
        window.location.assign(result.redirectUrl);
        return;
      }
      setConfirmedOrder(result.order);
    } catch {
      setFormError('No se pudo conectar con el servidor. Tu pedido no se registró; intenta nuevamente.');
    } finally {
      setIsAuthorizingCard(false);
    }
  };

  if (confirmedOrder) {
    return (
      <section
        aria-label="Pedido confirmado"
        className="max-w-lg mx-auto flex flex-col gap-6 py-8"
      >
        <div className="w-full rounded-[24px] p-8 bg-white flex flex-col items-center text-center gap-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="w-14 h-14 rounded-full bg-[#F5F5F7] flex items-center justify-center">
            <Clock className="w-8 h-8 text-[#55555D]" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[#15803D]">
            Pedido registrado · pago pendiente
          </span>
          <h1 className="font-headline text-[26px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
            Tu pedido está registrado
          </h1>
          <p className="text-[16px] leading-relaxed text-[#6E6E73] text-pretty">
            Tu pedido{' '}
            <span className="font-mono text-[14px] font-semibold text-[#1D1D1F]">#{confirmedOrder.id}</span>{' '}
            por <strong className="font-semibold text-[#1D1D1F] tabular-nums">{formatMxn(confirmedOrder.total)}</strong>{' '}
            quedó guardado. El pago sigue pendiente y no se marcará como compra hasta que Tapachula Store confirme el abono. Modalidad: {confirmedOrder.deliveryLabel ?? storeConfig.express24hLabel}.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onGoToAccount}
            className="flex-1 inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-[12px] border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] text-[15px] font-medium cursor-pointer"
          >
            Ver mis pedidos
          </button>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="flex-1 inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium cursor-pointer"
          >
            Seguir comprando
          </button>
        </div>
      </section>
    );
  }

  if (itemCount === 0 || resolvedLines.length !== items.length) {
    return (
      <section
        aria-label="Bolsa no lista para pago"
        className="max-w-lg mx-auto bg-white rounded-[18px] p-10 text-center flex flex-col items-center gap-4 my-4"
      >
        <ShoppingBag className="w-10 h-10 text-[#66666D]" strokeWidth={1.5} aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
            {items.length === 0
              ? 'No hay productos en tu bolsa'
              : 'Algunos artículos cambiaron de disponibilidad'}
          </h1>
          <p className="text-[15px] text-[#6E6E73]">
            {items.length === 0
              ? 'Agrega repuestos iPhone desde la tienda antes de continuar.'
              : 'Revisa tu bolsa para ajustar cantidades o quitar productos pausados.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onBackToCart}
              className="flex-1 inline-flex items-center justify-center min-h-[48px] px-5 py-2.5 rounded-[12px] border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] text-[15px] font-medium cursor-pointer"
            >
              Revisar bolsa
            </button>
          )}
          <button
            type="button"
            onClick={onGoToCatalog}
            className="flex-1 inline-flex items-center justify-center min-h-[48px] px-5 py-2.5 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium cursor-pointer"
          >
            Ir a la tienda
          </button>
        </div>
      </section>
    );
  }

  if (hasCatalogParts) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
        <header className="flex flex-col gap-3 border-b border-[#E5E5EA] pb-5">
          <button
            type="button"
            onClick={onBackToCart}
            className="inline-flex min-h-10 w-fit items-center gap-2 rounded-full px-3 text-sm font-semibold text-[#66666D] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738]"
          >
            <ArrowLeft className="h-4 w-4"/> Volver a mi bolsa
          </button>
          <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#8A1738]">REVISIÓN DE TU SELECCIÓN · PASO 2 DE 3</p>
          <h1 className="text-2xl font-semibold tracking-[-.035em] text-[#25252B] sm:text-3xl">Tu selección está lista para confirmar.</h1>
          <p className="max-w-2xl text-sm leading-6 text-[#68656B]">
            Revisamos contigo las piezas elegidas antes de registrar un pedido. Un asesor confirmará existencia real, compatibilidad y proveedor.
          </p>
          <ol aria-label="Avance de compra" className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6F6A70]">
            <li className="inline-flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#16804A] text-white"><CheckCircle2 className="h-4 w-4"/></span> Selección</li>
            <li aria-hidden="true" className="text-[#C7C2C6]">—</li>
            <li className="inline-flex items-center gap-2 text-[#8A1738]"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#8A1738] text-white">2</span> Confirmación</li>
            <li aria-hidden="true" className="text-[#C7C2C6]">—</li>
            <li className="inline-flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F0EEF0]">3</span> Pedido y pago</li>
          </ol>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-label="Piezas seleccionadas" className="flex flex-col gap-3">
            {resolvedLines.map((line) => {
              const cartEntry = items.find((item) => item.productId === line.product.id);
              const part = cartEntry?.catalogPart;
              return (
                <article key={line.product.id} className="flex items-center gap-3 rounded-2xl border border-[#E6E1E4] bg-white p-3 sm:gap-4 sm:p-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F5F5F7] p-2">
                    {line.product.gallery[0]?.src ? (
                      <img src={line.product.gallery[0].src} alt={line.product.name} loading="lazy" decoding="async" className="h-full w-full object-contain"/>
                    ) : (
                      <ShoppingBag className="h-7 w-7 text-[#9B969B]"/>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold leading-5 text-[#25252B]">{line.product.name}</h2>
                    <p className="mt-1 text-xs leading-5 text-[#777078]">
                      {part ? part.deviceModel + ' · ' + part.variant : line.product.deviceModel || line.product.series || 'Refacción'}
                      {line.withRepair ? ' · Instalación solicitada' : ''}
                    </p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-[#25252B]">
                      {line.quantity} × {formatMxn(line.product.price)} = {formatMxn(line.product.price * line.quantity)}
                    </p>
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="h-fit rounded-2xl border border-[#E7D8DE] bg-white p-5 shadow-[0_8px_28px_rgba(34,22,27,.045)]">
            <div className="flex items-center gap-2 text-[#16804A]">
              <CheckCircle2 className="h-5 w-5"/>
              <span className="text-xs font-semibold">Selección guardada en tu bolsa</span>
            </div>
            <h2 className="mt-3 text-lg font-semibold text-[#25252B]">Resumen</h2>
            <div className="mt-4 flex flex-col gap-2 border-b border-[#ECE8EA] pb-4 text-sm">
              <div className="flex items-center justify-between gap-3"><span className="text-[#6E6870]">Piezas</span><strong className="tabular-nums text-[#25252B]">{formatMxn(partsSubtotal)}</strong></div>
              {repairTotal > 0 && <div className="flex items-center justify-between gap-3"><span className="text-[#6E6870]">Instalación estimada</span><strong className="tabular-nums text-[#25252B]">{formatMxn(repairTotal)}</strong></div>}
              <div className="flex items-center justify-between gap-3 pt-2"><span className="font-semibold text-[#25252B]">Estimado antes de entrega</span><strong className="tabular-nums text-[#25252B]">{formatMxn(merchandiseSubtotal)}</strong></div>
            </div>
            <p className="mt-3 text-xs leading-5 text-[#6F6870]">
              No es un pedido confirmado ni un cobro. El costo de entrega y la disponibilidad final se confirman contigo.
            </p>
            <a
              href={catalogQuoteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#8A1738] px-5 text-sm font-semibold text-white transition hover:bg-[#72132E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738] focus-visible:ring-offset-2"
            >
              <MessageCircle className="h-4 w-4"/> {hasWhatsappContact ? 'Solicitar confirmación por WhatsApp' : 'Llamar a un asesor'}
            </a>
            <button
              type="button"
              onClick={onGoToCatalog}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#DAD4D8] px-5 text-sm font-semibold text-[#5F5960] hover:bg-[#F8F6F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A1738]"
            >
              Seguir explorando piezas
            </button>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-10">
      {/* Desktop Header + Numbered Checkout Steps */}
      <div className="flex flex-col gap-4 border-b border-[#E5E5EA] pb-5">
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToCart}
            aria-label="Volver a tu bolsa"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-headline text-[30px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
              Finalizar compra
            </h1>
            <p className="text-[14px] text-[#6E6E73]">
              Revisa tu pedido, confirma la modalidad de entrega y consulta las opciones de pago habilitadas.
            </p>
          </div>
        </div>

        {/* Clean Numbered Steps */}
        <ol
          aria-label="Pasos del checkout"
          className="flex flex-wrap items-center gap-2 sm:gap-4 text-[13px] font-medium"
        >
          <li className="inline-flex items-center gap-2 text-[#1D1D1F]">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#1D1D1F] text-white text-[12px] font-semibold tabular-nums">
              1
            </span>
            <span>Envío y distancia</span>
          </li>
          <li aria-hidden="true" className="text-[#D2D2D7]">
            /
          </li>
          <li className="inline-flex items-center gap-2 text-[#1D1D1F]">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0071E3] text-white text-[12px] font-semibold tabular-nums">
              2
            </span>
            <span>Método de pago</span>
          </li>
          <li aria-hidden="true" className="text-[#D2D2D7]">
            /
          </li>
          <li className="inline-flex items-center gap-2 text-[#66666D]">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#E8E8ED] text-[#6E6E73] text-[12px] font-semibold tabular-nums">
              3
            </span>
            <span>Confirmación</span>
          </li>
        </ol>
      </div>

      {!isSignedIn && (
        <div className="rounded-xl border border-[#E5E5EA] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#424248]">Inicia sesión o crea tu cuenta para que esta compra quede vinculada a tu historial.</p>
          <button type="button" onClick={onGoToAccount} className="min-h-10 rounded-lg bg-[#1D1D1F] px-4 text-sm font-medium text-white">Iniciar sesión</button>
        </div>
      )}
      {requiresCheckoutAdvisor && (
        <section aria-label="Continuar con tu pedido" className="flex flex-col gap-3 rounded-2xl border border-[#E8D7DE] bg-white p-5 shadow-[0_5px_22px_rgba(35,20,27,.04)] sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#8A1738]">TU BOLSA ESTÁ LISTA</p>
            <h2 className="mt-1 text-base font-semibold text-[#25252B]">Confirma los detalles antes de pagar</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-[#68656B]">
              {hasCatalogParts
                ? 'Las piezas del catálogo requieren confirmar existencia, proveedor y compatibilidad. Un asesor revisará tu selección y te indicará cómo continuar.'
                : 'Los pagos en línea todavía no están habilitados. Un asesor puede confirmar disponibilidad, precio final y las opciones disponibles para continuar.'}
            </p>
          </div>
          <a href={paymentContactHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#8A1738] px-5 text-xs font-semibold text-white hover:bg-[#72132E]">
            <MessageCircle className="h-4 w-4" aria-hidden="true"/> Solicitar confirmación por WhatsApp
          </a>
        </section>
      )}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-7 flex flex-col gap-8">
          {/* 1. Shipping Data & Delivery Speed / Distance Calculator */}
          <section
            aria-label="1. Envío y cálculo por distancia"
            className="bg-white rounded-[18px] p-6 flex flex-col gap-5"
          >
            <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
              1. Datos de envío y entrega
            </h2>

            {/* Product shipping is separate from local repair logistics. */}
            {hasStandardMerchandise && (
            <div className="flex flex-col gap-2.5">
              <span className="text-[13px] font-medium text-[#6E6E73]">
                Tiempo y tarifa de entrega
              </span>

              {storeConfig.express24hEnabled && (
                <label
                  className={`flex items-center justify-between gap-4 p-4 rounded-[12px] border cursor-pointer transition-colors ${
                    activeDeliveryMethod === 'express_24h'
                      ? 'border-2 border-[#0071E3] bg-[#F0F7FF]/40'
                      : 'border-[#D2D2D7] hover:bg-[#F5F5F7]/50'
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="delivery_method"
                      checked={activeDeliveryMethod === 'express_24h'}
                      onChange={() => {
                        onChangeDeliveryMethod('express_24h');
                        setFormError(null);
                      }}
                      className="w-5 h-5 mt-0.5 accent-[#0071E3]"
                    />
                    <span className="flex flex-col">
                      <span className="text-[15px] font-semibold text-[#1D1D1F]">
                        {storeConfig.express24hLabel}
                      </span>
                      <span className="text-[13px] text-[#6E6E73]">
                        Paquetería asegurada · Gratis desde {formatMxn(storeConfig.express24hFreeThresholdMxn)}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[14px] font-semibold text-[#1D1D1F] tabular-nums">
                      {express24hQuote.isFree
                        ? 'Gratis'
                        : formatMxn(express24hQuote.costMxn)}
                    </span>
                    <Truck className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </label>
              )}

              {storeConfig.tapachula1hEnabled && (
                <div
                  className={`rounded-[12px] border transition-colors ${
                    activeDeliveryMethod === 'tapachula_1h'
                      ? 'border-2 border-[#0071E3] bg-[#F0F7FF]/40'
                      : 'border-[#D2D2D7]'
                  }`}
                >
                  <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
                    <span className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="delivery_method"
                        checked={activeDeliveryMethod === 'tapachula_1h'}
                        onChange={() => {
                          onChangeDeliveryMethod('tapachula_1h');
                          if (!city.trim()) setCity('Tapachula');
                          setFormError(null);
                        }}
                        className="w-5 h-5 mt-0.5 accent-[#0071E3]"
                      />
                      <span className="flex flex-col">
                        <span className="text-[15px] font-semibold text-[#1D1D1F]">
                          {storeConfig.tapachula1hLabel}
                        </span>
                        <span className="text-[13px] text-[#6E6E73]">
                          Tarifa calculada por kilómetros desde nuestro punto en Tapachula
                        </span>
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="text-[14px] font-semibold text-[#1D1D1F] tabular-nums">
                        {distanceQuote.requiresSellerContact
                          ? 'Cotizar'
                          : formatMxn(distanceQuote.priceMxn ?? 0)}
                      </span>
                      <Clock className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  </label>

                  {activeDeliveryMethod === 'tapachula_1h' && (
                    <div className="px-4 pb-4 pt-3 border-t border-[#E5E5EA] flex flex-col gap-3.5">
                      {/* Store Reference Origin */}
                      <div className="rounded-[12px] bg-[#F5F5F7] p-3 text-[12px] text-[#6E6E73] flex flex-col gap-0.5">
                        <span className="font-semibold text-[#1D1D1F]">
                          Punto de partida de la tienda:
                        </span>
                        <span>{storeConfig.storeOriginAddress}</span>
                      </div>

                      {/* GPS Detection Button */}
                      <button
                        type="button"
                        onClick={handleDetectLocation}
                        disabled={isLocating}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[#1D1D1F] hover:bg-black disabled:opacity-60 text-white text-[13px] font-medium transition-colors cursor-pointer"
                      >
                        {isLocating ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Compass className="w-4 h-4 text-white shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>
                          {isLocating
                            ? 'Obteniendo GPS y calculando ruta...'
                            : 'Calcular distancia con mi ubicación (GPS gratis)'}
                        </span>
                      </button>

                      {geoFeedback && (
                        <div
                          role="status"
                          className={`flex items-start gap-2 p-3 rounded-[10px] text-[12px] leading-relaxed ${
                            geoFeedback.type === 'success'
                              ? 'bg-[#F0FDF4] text-[#15803D]'
                              : 'bg-[#FFFBEB] text-[#92400E]'
                          }`}
                        >
                          {geoFeedback.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{geoFeedback.message}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E5EA]">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1D1D1F]">
                          <MapPin className="w-4 h-4 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                          <span>Distancia calculada o ajustada (km)</span>
                        </span>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0.5"
                            max="100"
                            step="0.5"
                            value={distanceKm}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              onChangeDistanceKm(
                                Number.isNaN(val) ? 1 : Math.max(0.5, val)
                              );
                            }}
                            aria-label="Distancia en km"
                            className="w-24 min-h-[44px] px-3 rounded-[10px] bg-white border border-[#D2D2D7] text-[15px] font-semibold text-[#1D1D1F] tabular-nums text-right focus:outline-none focus:border-[#0071E3]"
                          />
                          <span className="text-[14px] font-medium text-[#6E6E73]">
                            km
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {storeConfig.distanceTiers.map((tier) => {
                          const selected =
                            !distanceQuote.requiresSellerContact &&
                            distanceQuote.matchedTier?.id === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => onChangeDistanceKm(tier.maxKm)}
                              className={`min-h-[44px] px-3 py-2 rounded-[10px] text-[12px] font-medium tabular-nums transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#1D1D1F] text-white'
                                  : 'bg-white border border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                              }`}
                            >
                              <span className="block">{tier.label}</span>
                              <span className="block font-semibold">
                                {formatMxn(tier.priceMxn)}
                              </span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            onChangeDistanceKm(
                              Math.max(12, storeConfig.tapachulaMaxAutoKm + 2)
                            )
                          }
                          className={`min-h-[44px] px-3 py-2 rounded-[10px] text-[12px] font-medium transition-colors cursor-pointer ${
                            distanceQuote.requiresSellerContact
                              ? 'bg-[#B45309] text-white'
                              : 'bg-white border border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                          }`}
                        >
                          <span className="block">
                            Más de {storeConfig.tapachulaMaxAutoKm} km
                          </span>
                          <span className="block font-semibold">
                            Contactar
                          </span>
                        </button>
                      </div>

                      {distanceQuote.requiresSellerContact && (
                        <div className="rounded-[12px] bg-[#FFFBEB] p-4 flex flex-col gap-3">
                          <p className="text-[13px] leading-relaxed text-[#92400E] font-medium">
                            {storeConfig.tapachulaOverLimitMessage}
                          </p>
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <a
                              href={sellerContactHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[#1D1D1F] hover:bg-black text-white text-[14px] font-medium transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>Contactar al vendedor</span>
                            </a>
                            <a
                              href={`tel:${storeConfig.sellerPhone.replace(/[^\d+]/g, '')}`}
                              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-white border border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7] text-[13px] font-medium transition-colors"
                            >
                              <Phone className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>{storeConfig.sellerPhone}</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            {hasRepairService && (
              <div className="rounded-[14px] border border-[#E3D6C1] bg-[#FFFCF6] p-4 flex flex-col gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#8A673A]">Servicio local de reparaciones</p>
                  <h3 className="mt-1 text-[16px] font-semibold text-[#24242A]">¿Quieres que recojamos y devolvamos tu celular?</h3>
                  <p className="mt-1 text-[13px] leading-5 text-[#66666D]">Viaje redondo dentro de la ciudad de Tapachula. Tú decides si deseas agregarlo.</p>
                </div>

                {isTapachulaCity ? (
                  <label className={`flex cursor-pointer items-start justify-between gap-3 rounded-[12px] border p-3 transition-colors ${repairPickupReturnSelected ? 'border-[#8A1738] bg-white' : 'border-[#D9D9DE] bg-white hover:border-[#B8B8C0]'}`}>
                    <span className="flex min-w-0 items-start gap-3">
                      <input
                        type="checkbox"
                        checked={repairPickupReturnSelected}
                        onChange={(event) => {
                          setRepairPickupReturnSelected(event.target.checked);
                          setFormError(null);
                        }}
                        className="mt-1 h-4 w-4 shrink-0 accent-[#8A1738]"
                      />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-[#24242A]">Sí, quiero recolección y devolución</span>
                        <span className="mt-1 block text-[12px] leading-5 text-[#66666D]">
                          {merchandiseSubtotal > REPAIR_PICKUP_RETURN_FREE_THRESHOLD_MXN
                            ? 'Tu orden supera $2,000. Tapachula Store cubre los $100 como bono de cortesía.'
                            : 'Recogemos tu celular y lo devolvemos a tu domicilio por una tarifa única de $100.'}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      {merchandiseSubtotal > REPAIR_PICKUP_RETURN_FREE_THRESHOLD_MXN ? (
                        <>
                          <span className="block text-[11px] text-[#8A8A91] line-through">$100</span>
                          <span className="block text-[13px] font-bold text-[#16804A]">GRATIS</span>
                        </>
                      ) : (
                        <span className="block text-[14px] font-bold text-[#24242A]">$100</span>
                      )}
                    </span>
                  </label>
                ) : (
                  <p className="rounded-[10px] bg-white px-3 py-2.5 text-[12px] leading-5 text-[#777B82]">
                    Disponible únicamente dentro de la ciudad de Tapachula. Cambia la ciudad de entrega para consultar esta opción.
                  </p>
                )}
                <p className="text-[11px] leading-5 text-[#777B82]">La recolección y el horario de devolución se coordinan contigo después de confirmar la orden.</p>
              </div>
            )}

            <div className="flex flex-col gap-4 pt-2 border-t border-[#E5E5EA]">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Nombre completo
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Tu nombre y apellido"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Teléfono de contacto
                </span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Número para coordinar entrega"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Dirección de entrega
                </span>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Calle, colonia, número y referencia"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#6E6E73]">
                    Ciudad
                  </span>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ej. Tapachula"
                    className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#6E6E73]">
                    Código postal
                  </span>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Ej. 30700"
                    className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] tabular-nums placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
                  />
                </label>
              </div>
            </div>
          </section>

          <p className="px-1 text-[12px] leading-5 text-[#66666D]">
            Al continuar, utilizaremos tus datos para gestionar el pedido y la entrega. Consulta nuestro{' '}
            <a href="/aviso-de-privacidad" className="font-semibold text-[#155E9A] underline underline-offset-2">aviso de privacidad</a>.
          </p>

          {/* 2. Conekta: mostrar únicamente opciones confirmadas por el servidor */}
          <section
            aria-label="2. Método de pago"
            className="bg-white rounded-[18px] p-6 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
                2. Pago seguro
              </h2>
              <p className="text-[14px] text-[#6E6E73]">
                Solo mostraremos métodos que el servidor confirme como activos para esta cuenta.
              </p>
            </div>

            {conektaProviders.length > 0 && !hasCatalogParts ? (
              <div className="rounded-[12px] border border-[#D2D2D7] bg-white p-4">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold text-[#1D1D1F]">Financiamiento disponible mediante Conekta</h3>
                    <p className="mt-1 text-[12px] leading-5 text-[#6E6E73]">Selecciona únicamente una de las opciones que aparece habilitada por el servidor. La aprobación, los plazos y las condiciones dependen del proveedor.</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {conektaProviders.map(provider => (
                    <label key={provider.id} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors ${selectedConektaProvider === provider.id ? 'border-[#0071E3] bg-[#F0F7FF] text-[#1D1D1F]' : 'border-[#E5E5EA] text-[#55555D]'}`}>
                      <input
                        type="radio"
                        name="conekta_provider"
                        value={provider.id}
                        checked={selectedConektaProvider === provider.id}
                        onChange={() => setSelectedConektaProvider(provider.id)}
                        className="h-4 w-4 accent-[#0071E3]"
                      />
                      <span>{provider.label}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-5 text-[#6E6E73]">El pago se realiza dentro del flujo seguro del proveedor. No compartas por chat números de tarjeta, CVV, contraseñas ni códigos de verificación.</p>
              </div>
            ) : (
              <div className="rounded-[14px] border border-[#E8C98E] bg-[#FFF8E8] p-4">
                <p className="text-[14px] font-semibold text-[#704B17]">Los pagos en línea todavía no están habilitados.</p>
                <p className="mt-2 text-[13px] leading-6 text-[#704B17]">{hasCatalogParts
                  ? 'Tu selección contiene piezas del catálogo compartido. Antes de aceptar un pedido se debe confirmar disponibilidad real, asignar proveedor y validar compatibilidad. El precio que ves es el precio público, nunca el costo del proveedor.'
                  : 'La integración con Conekta aún no está activa en esta tienda. Por ahora no se aceptan pagos con tarjeta ni transferencias desde este checkout, y no se generará ninguna ficha bancaria. Contacta a un asesor para confirmar existencias, precio final y cómo continuar.'}</p>
                <p className="mt-2 text-[11px] leading-5 text-[#704B17]">Nunca compartas números completos de tarjeta, CVV, contraseñas ni códigos de seguridad por chat.</p>
                <a href={paymentContactHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#17212B] px-5 text-[13px] font-semibold text-white hover:bg-[#263747]">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" /> Contactar a un asesor
                </a>
              </div>
            )}
          </section>
        </div>

        {/* 3. Confirm Order Box */}
        <section
          aria-label="3. Confirmación"
          className="lg:col-span-5 lg:sticky lg:top-20"
        >
          <article className="w-full bg-white rounded-[18px] p-6 flex flex-col gap-5 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
            <h2 className="font-headline text-[19px] font-semibold text-[#1D1D1F]">
              3. Confirmación del pedido
            </h2>

            {hasScreenItem && (
              <div
                role="note"
                className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[12px] bg-[#FFFBEB] text-[#92400E] text-[12px] leading-relaxed"
              >
                <AlertTriangle
                  className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{storeConfig.installedScreenWarrantyNotice}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 border-b border-[#E5E5EA] pb-4">
              {resolvedLines.map(
                ({ product, quantity, withRepair, repairUnitPrice }) => (
                  <div
                    key={product.id}
                    className="flex items-start justify-between gap-3 text-[14px]"
                  >
                    <div className="flex flex-col">
                      <span className="text-[#1D1D1F] leading-snug text-pretty">
                        {product.name}{' '}
                        <span className="font-semibold whitespace-nowrap">
                          ×{quantity}
                        </span>
                      </span>
                      {withRepair && repairUnitPrice > 0 && (
                        <span className="text-[12px] text-[#0066CC] tabular-nums">
                          + Servicio de reparación ({formatMxn(repairUnitPrice * quantity)})
                        </span>
                      )}
                    </div>
                    <span className="font-medium text-[#1D1D1F] tabular-nums shrink-0">
                      {formatMxn((product.price + repairUnitPrice) * quantity)}
                    </span>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-col gap-2 border-b border-[#E5E5EA] pb-4 text-[14px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#6E6E73]">Subtotal</span>
                <span className="font-medium text-[#1D1D1F] tabular-nums">
                  {formatMxn(merchandiseSubtotal)}
                </span>
              </div>
              {hasStandardMerchandise && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#6E6E73]">{standardDeliveryLabel}</span>
                  {requiresSellerContact ? (
                    <span className="font-semibold text-[#B45309]">Cotizar con vendedor</span>
                  ) : shippingCost === 0 ? (
                    <span className="font-medium text-[#15803D]">Gratis</span>
                  ) : (
                    <span className="font-medium text-[#1D1D1F] tabular-nums">{formatMxn(shippingCost)}</span>
                  )}
                </div>
              )}
              {hasRepairService && (
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[14px] leading-5 text-[#6E6E73]">
                    {selectedRepairPickupReturn ? 'Recolección y devolución del equipo' : 'Entrega personal del equipo'}
                  </span>
                  <span className={`text-[14px] font-semibold ${selectedRepairPickupReturn && repairPickupReturnFee === 0 ? 'text-[#16804A]' : 'text-[#1D1D1F]'}`}>
                    {selectedRepairPickupReturn
                      ? repairPickupReturnFee === 0 ? 'Bono de cortesía · $0' : formatMxn(repairPickupReturnFee)
                      : 'Sin costo'}
                  </span>
                </div>
              )}
            </div>

            {!requiresSellerContact ? (
              <div className="flex items-center justify-between gap-4">
                <span className="text-[15px] font-semibold text-[#1D1D1F]">
                  Total ({itemCount}{' '}
                  {itemCount === 1 ? 'repuesto' : 'repuestos'})
                </span>
                <span className="font-headline text-[22px] font-bold text-[#1D1D1F] tabular-nums">
                  {formatMxn(total)}
                </span>
              </div>
            ) : (
              <div className="rounded-[12px] bg-[#FFFBEB] px-3.5 py-3 text-[13px] text-[#92400E] leading-relaxed">
                Para entregas mayores a {storeConfig.tapachulaMaxAutoKm} km no se muestra tarifa fija en línea. Contacta al vendedor para cerrar tu costo de envío o cambia a <strong>{storeConfig.express24hLabel}</strong>.
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            {requiresCheckoutAdvisor ? (
              <a
                href={requiresSellerContact ? sellerContactHref : paymentContactHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#1D1D1F] text-white hover:bg-black transition-all text-[15px] font-medium"
              >
                <MessageCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Confirmar con un asesor</span>
              </a>
            ) : (
              <button
                type="submit"
                disabled={isAuthorizingCard}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] text-white hover:bg-[#0077ED] active:scale-[0.99] transition-all text-[15px] font-medium tabular-nums cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
              >
                {isAuthorizingCard ? (
                  <>
                    <Loader2
                      className="w-5 h-5 animate-spin"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Guardando pedido...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Continuar con Conekta · {formatMxn(total)}</span>
                  </>
                )}
              </button>
            )}
          </article>

          {checkoutUpsell.length > 0 && (
            <div className="mt-4">
              <RecommendationStrip
                compact
                title="Completa tu reparación"
                subtitle={
                  express24hQuote.isFree
                    ? 'Envío en 24 horas sin costo activo.'
                    : `Te faltan ${formatMxn(express24hQuote.remainingForFree)} para Envío en 24 horas gratis.`
                }
                recommendations={checkoutUpsell}
                storeConfig={storeConfig}
                onSelectProduct={onSelectProduct}
                onAddToCart={onAddToCart}
              />
            </div>
          )}
        </section>
      </form>
    </div>
  );
}
