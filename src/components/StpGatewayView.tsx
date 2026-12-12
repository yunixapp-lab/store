import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CardPaymentDetails,
  CardPaymentInput,
  OrderRecord,
} from '../types';
import { buildCardPaymentDetails, validateCardInput } from '../utils/card';
import { formatMxn } from '../utils/currency';
import { formatClabeGroups, formatCountdown } from '../utils/stp';
import { OnlineCardForm } from './OnlineCardForm';

interface StpGatewayViewProps {
  order: OrderRecord;
  defaultHolderName?: string;
  onVerifyStpPayment: (orderId: string, customTrackingKey?: string) => void;
  onPayWithCard: (orderId: string, cardDetails: CardPaymentDetails) => void;
  onCancelStpOrder: (orderId: string) => void;
  onExpireStpOrder: (orderId: string) => void;
  onGoToAccount: () => void;
  onGoToCatalog: () => void;
}

export function StpGatewayView({
  order,
  defaultHolderName,
  onVerifyStpPayment,
  onPayWithCard,
  onCancelStpOrder,
  onExpireStpOrder,
  onGoToAccount,
  onGoToCatalog,
}: StpGatewayViewProps) {
  const stp = order.stpDetails;
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [trackingInput, setTrackingInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showCardAlternative, setShowCardAlternative] = useState(false);
  const [cardInput, setCardInput] = useState<CardPaymentInput>({
    cardNumber: '',
    cardholderName: defaultHolderName ?? '',
    expiry: '',
    cvv: '',
  });
  const [cardError, setCardError] = useState<string | null>(null);
  const [isAuthorizingCard, setIsAuthorizingCard] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const copyTimerRef = useRef<number | null>(null);
  const verifyTimerRef = useRef<number | null>(null);
  const cardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
      }
      if (cardTimerRef.current !== null) {
        window.clearTimeout(cardTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (
      !stp ||
      order.paymentMethod !== 'stp' ||
      stp.paymentStatus !== 'pending'
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= stp.expiresAt) {
        onExpireStpOrder(order.id);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [stp, order.id, order.paymentMethod, onExpireStpOrder]);

  if (!stp) {
    return (
      <div className="max-w-lg mx-auto py-10 text-center flex flex-col items-center gap-4 bg-white rounded-[18px] p-8">
        <AlertCircle className="w-9 h-9 text-[#66666D]" strokeWidth={1.5} aria-hidden="true" />
        <p className="text-[16px] font-semibold text-[#1D1D1F]">
          No hay datos de transferencia STP para esta orden.
        </p>
        <button
          type="button"
          onClick={onGoToAccount}
          className="min-h-[48px] px-6 py-2.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium cursor-pointer"
        >
          Ver mis pedidos
        </button>
      </div>
    );
  }

  const remainingMs = Math.max(0, stp.expiresAt - nowMs);
  const isPaidByCard =
    order.paymentMethod === 'card' && Boolean(order.cardDetails);
  const isPending =
    !isPaidByCard && stp.paymentStatus === 'pending' && remainingMs > 0;
  const isAccredited = !isPaidByCard && stp.paymentStatus === 'accredited';
  const isCancelledOrExpired =
    !isPaidByCard &&
    (stp.paymentStatus === 'cancelled' ||
      stp.paymentStatus === 'expired' ||
      (stp.paymentStatus === 'pending' && remainingMs === 0));

  const handleCopy = async (fieldKey: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback silent if clipboard permissions unavailable
    }
    setCopiedField(fieldKey);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 1500);
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPending || isVerifying || isAuthorizingCard) return;

    setIsVerifying(true);
    if (verifyTimerRef.current !== null) {
      window.clearTimeout(verifyTimerRef.current);
    }
    verifyTimerRef.current = window.setTimeout(() => {
      onVerifyStpPayment(order.id, trackingInput.trim() || undefined);
      setIsVerifying(false);
    }, 700);
  };

  const handleCardPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPending || isAuthorizingCard || isVerifying) return;

    const validationError = validateCardInput(cardInput);
    if (validationError) {
      setCardError(validationError);
      return;
    }

    setCardError(null);
    setIsAuthorizingCard(true);
    if (cardTimerRef.current !== null) {
      window.clearTimeout(cardTimerRef.current);
    }
    cardTimerRef.current = window.setTimeout(() => {
      onPayWithCard(order.id, buildCardPaymentDetails(cardInput));
      setIsAuthorizingCard(false);
    }, 750);
  };

  return (
    <div className="flex flex-col gap-6 pb-10">
      {/* Desktop Header */}
      <div className="hidden md:flex items-center justify-between gap-4 border-b border-[#E5E5EA] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToAccount}
            aria-label="Ir a mis pedidos"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-headline text-[28px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
              Transferencia SPEI (STP)
            </h1>
            <p className="text-[14px] text-[#6E6E73] tabular-nums">
              Orden #{order.id} · Sistema de Transferencias y Pagos
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white text-[#1D1D1F] text-[13px] font-medium">
          <Landmark className="w-4 h-4 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
          <span>Red SPEI · STP 646</span>
        </span>
      </div>

      {/* Status Banner */}
      {isPaidByCard && order.cardDetails && (
        <div
          role="status"
          aria-live="polite"
          className="w-full rounded-[18px] p-6 bg-[#F0FDF4] text-[#15803D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <BadgeCheck
              className="w-7 h-7 shrink-0 mt-0.5 text-[#008009]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-[20px] font-semibold">
                Pago con tarjeta acreditado
              </h2>
              <p className="text-[15px]">
                Tu orden <span className="font-mono font-semibold">#{order.id}</span>{' '}
                se liquidó en línea y se enviará en 24 a 48 horas hábiles.
              </p>
              <p className="text-[13px] font-mono font-medium pt-0.5 tabular-nums">
                {order.cardDetails.brand} •••• {order.cardDetails.last4} ·
                Autorización: {order.cardDetails.authorizationCode}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToAccount}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#15803D] text-white text-[14px] font-medium cursor-pointer whitespace-nowrap"
            >
              Ver mis pedidos
            </button>
            <button
              type="button"
              onClick={onGoToCatalog}
              className="min-h-[44px] px-5 py-2 rounded-full bg-white text-[#15803D] text-[14px] font-medium cursor-pointer whitespace-nowrap"
            >
              Seguir comprando
            </button>
          </div>
        </div>
      )}

      {isAccredited && (
        <div
          role="status"
          aria-live="polite"
          className="w-full rounded-[18px] p-6 bg-[#F0FDF4] text-[#15803D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <BadgeCheck
              className="w-7 h-7 shrink-0 mt-0.5 text-[#008009]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-[20px] font-semibold">
                Transferencia SPEI acreditada
              </h2>
              <p className="text-[15px]">
                Tu orden <span className="font-mono font-semibold">#{order.id}</span>{' '}
                pasó a preparación y se enviará en 24 a 48 horas hábiles.
              </p>
              {stp.trackingKey && (
                <p className="text-[13px] font-mono font-medium pt-0.5">
                  Clave de rastreo: {stp.trackingKey}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToAccount}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#15803D] text-white text-[14px] font-medium cursor-pointer whitespace-nowrap"
            >
              Ver mis pedidos
            </button>
            <button
              type="button"
              onClick={onGoToCatalog}
              className="min-h-[44px] px-5 py-2 rounded-full bg-white text-[#15803D] text-[14px] font-medium cursor-pointer whitespace-nowrap"
            >
              Seguir comprando
            </button>
          </div>
        </div>
      )}

      {isPending && (
        <div
          role="status"
          className="w-full rounded-[18px] p-5 bg-white text-[#1D1D1F] flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_20px_rgba(0,0,0,0.03)]"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#F5F5F7] flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-[15px] font-semibold">
                Esperando transferencia SPEI para orden #{order.id}
              </span>
              <span className="text-[13px] text-[#6E6E73]">
                Transfiere el monto exacto para liberar tu envío al instante.
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5F5F7] text-[#0071E3] font-mono text-[14px] font-semibold tabular-nums">
            <Clock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{formatCountdown(remainingMs)}</span>
          </div>
        </div>
      )}

      {isCancelledOrExpired && (
        <div
          role="alert"
          className="w-full rounded-[18px] p-5 bg-[#FEF2F2] text-[#C81E1E] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <XCircle className="w-6 h-6 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-[18px] font-semibold">
                {stp.paymentStatus === 'cancelled'
                  ? 'Orden cancelada'
                  : 'Referencia SPEI expirada'}
              </h2>
              <p className="text-[14px]">
                Esta referencia STP ya no está activa y el stock reservado fue
                liberado.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#C81E1E] text-white text-[14px] font-medium cursor-pointer whitespace-nowrap"
          >
            Volver a la tienda
          </button>
        </div>
      )}

      {/* Main 2-column SPEI Details + Verification */}
      {!isPaidByCard && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Ficha SPEI */}
          <section
            aria-label="Datos de transferencia STP"
            className="lg:col-span-7 bg-white rounded-[18px] p-6 flex flex-col gap-5 shadow-[0_4px_24px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#E5E5EA] pb-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] uppercase tracking-[0.04em] font-semibold text-[#66666D]">
                  Monto exacto a transferir
                </span>
                <span className="font-headline text-[30px] md:text-[32px] font-bold text-[#1D1D1F] tabular-nums">
                  {formatMxn(order.total)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleCopy('amount', order.total.toFixed(2))}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
              >
                {copiedField === 'amount' ? (
                  <>
                    <Check className="w-4 h-4 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-[#15803D]">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Copiar monto</span>
                  </>
                )}
              </button>
            </div>

            <dl className="flex flex-col divide-y divide-[#E5E5EA]">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] text-[#6E6E73]">Banco destino</dt>
                <dd className="text-[15px] font-medium text-[#1D1D1F] text-right">
                  {stp.bankName}
                </dd>
              </div>

              <div role="note" className="mb-4 rounded-xl border border-[#E8C98E] bg-[#FFF8E8] px-3.5 py-3 text-[12px] leading-5 text-[#704B17]">
                Ficha SPEI simulada para desarrollo. No realizar transferencias: no existe una cuenta bancaria STP conectada.
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] text-[#6E6E73]">Beneficiario</dt>
                <dd className="text-[15px] font-medium text-[#1D1D1F] text-right">
                  {stp.beneficiary}
                </dd>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[14px] text-[#6E6E73]">
                    CLABE interbancaria (18 dígitos)
                  </dt>
                  <dd className="font-mono text-[17px] font-semibold text-[#1D1D1F] tabular-nums tracking-tight">
                    {formatClabeGroups(stp.clabe)}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('clabe', stp.clabe)}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
                >
                  {copiedField === 'clabe' ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>CLABE copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar CLABE</span>
                    </>
                  )}
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <dt className="text-[14px] text-[#6E6E73]">
                    Referencia numérica
                  </dt>
                  <dd className="font-mono text-[15px] font-semibold text-[#1D1D1F] tabular-nums">
                    {stp.reference}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('ref', stp.reference)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
                >
                  {copiedField === 'ref' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="text-[#15803D]">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <dt className="text-[14px] text-[#6E6E73]">Concepto</dt>
                  <dd className="text-[15px] font-medium text-[#1D1D1F]">
                    {stp.concept}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('concept', stp.concept)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors"
                >
                  {copiedField === 'concept' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="text-[#15803D]">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </dl>
          </section>

          {/* Right: Instructions + STP Webhook Verification */}
          <aside className="lg:col-span-5 flex flex-col gap-5">
            <div className="bg-white rounded-[18px] p-6 flex flex-col gap-3.5">
              <h2 className="font-headline text-[18px] font-semibold text-[#1D1D1F]">
                ¿Cómo transferir por SPEI?
              </h2>
              <ol className="flex flex-col gap-2.5 text-[14px] leading-relaxed text-[#6E6E73]">
                <li>
                  <span className="font-semibold text-[#1D1D1F]">1.</span> Abre la
                  app de tu banco y elige{' '}
                  <span className="font-medium text-[#1D1D1F]">
                    Transferencia SPEI
                  </span>
                  .
                </li>
                <li>
                  <span className="font-semibold text-[#1D1D1F]">2.</span> Ingresa
                  la CLABE STP de 18 dígitos, el monto exacto (
                  <span className="font-medium text-[#1D1D1F] tabular-nums">
                    {formatMxn(order.total)}
                  </span>
                  ) y la referencia numérica.
                </li>
                <li>
                  <span className="font-semibold text-[#1D1D1F]">3.</span>{' '}
                  Confirma el abono aquí para liberar tu envío en 24–48 h.
                </li>
              </ol>
            </div>

            {isPending && (
              <form
                onSubmit={handleVerifySubmit}
                className="bg-white rounded-[18px] p-6 flex flex-col gap-4 shadow-[0_4px_24px_rgba(0,0,0,0.03)]"
              >
                <div className="flex items-center gap-2 text-[#1D1D1F]">
                  <ShieldCheck
                    className="w-5 h-5 text-[#0071E3]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <h2 className="font-headline text-[18px] font-semibold">
                    Validar abono en STP
                  </h2>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#6E6E73]">
                    Clave de rastreo SPEI (opcional)
                  </span>
                  <input
                    type="text"
                    value={trackingInput}
                    onChange={(e) => setTrackingInput(e.target.value)}
                    placeholder={`Ej. STP20261212${order.id.replace('-', '')}`}
                    className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] font-mono text-[14px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                  />
                </label>

                <button
                  type="submit"
                  disabled={isVerifying}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
                >
                  {isVerifying ? (
                    <>
                      <Loader2
                        className="w-5 h-5 animate-spin"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Consultando abono STP...</span>
                    </>
                  ) : (
                    <>
                      <BadgeCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Ya transferí · Verificar SPEI</span>
                    </>
                  )}
                </button>

                <div className="pt-2 border-t border-[#E5E5EA] flex flex-col gap-2">
                  {confirmCancel ? (
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-medium text-[#6E6E73]">
                        ¿Cancelar esta orden?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onCancelStpOrder(order.id)}
                          className="min-h-[44px] px-4 py-2 rounded-full bg-[#C81E1E] text-white font-medium cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(false)}
                          className="min-h-[44px] px-4 py-2 rounded-full border border-[#D2D2D7] text-[#1D1D1F] font-medium cursor-pointer"
                        >
                          Volver
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="w-full min-h-[44px] px-4 py-2 rounded-[12px] text-[14px] font-medium text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                    >
                      Cancelar orden pendiente
                    </button>
                  )}
                </div>
              </form>
            )}

            {isPending && (
              <div className="bg-white rounded-[18px] p-6 flex flex-col gap-3">
                <button
                  type="button"
                  aria-expanded={showCardAlternative}
                  onClick={() => setShowCardAlternative((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <CreditCard
                      className="w-5 h-5 text-[#0071E3] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="flex flex-col">
                      <span className="text-[15px] font-semibold text-[#1D1D1F]">
                        ¿Prefieres pagar con tarjeta online?
                      </span>
                      <span className="text-[13px] text-[#6E6E73]">
                        Cambia a pago inmediato con Visa, Mastercard o Amex
                      </span>
                    </div>
                  </div>
                  {showCardAlternative ? (
                    <ChevronUp
                      className="w-5 h-5 text-[#6E6E73] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="w-5 h-5 text-[#6E6E73] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </button>

                {showCardAlternative && (
                  <form
                    onSubmit={handleCardPaySubmit}
                    noValidate
                    className="flex flex-col gap-3"
                  >
                    <OnlineCardForm
                      value={cardInput}
                      onChange={(next) => {
                        setCardInput(next);
                        if (cardError) setCardError(null);
                      }}
                      defaultHolderName={defaultHolderName}
                    />

                    {cardError && (
                      <p
                        role="alert"
                        className="text-[13px] font-medium text-[#C81E1E] bg-[#FEF2F2] px-3.5 py-2.5 rounded-[12px]"
                      >
                        {cardError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isAuthorizingCard}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[12px] bg-[#1D1D1F] hover:bg-black text-white text-[15px] font-medium transition-colors cursor-pointer disabled:opacity-60 tabular-nums"
                    >
                      {isAuthorizingCard ? (
                        <>
                          <Loader2
                            className="w-5 h-5 animate-spin"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Autorizando tarjeta...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            Pagar {formatMxn(order.total)} con tarjeta
                          </span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
