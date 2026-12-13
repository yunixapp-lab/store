import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, RefreshCw, XCircle } from 'lucide-react';
import { formatMxn } from '../utils/currency';

type PaymentStatus = {
  orderNumber: string;
  paymentStatus: 'pending' | 'paid' | 'cancelled';
  orderStatus: string;
  totalAmount: number;
  provider: string | null;
};

export function ConektaPaymentReturnView({
  orderNumber,
  onGoToAccount,
  onGoToCatalog,
}: {
  orderNumber: string;
  onGoToAccount: () => void;
  onGoToCatalog: () => void;
}) {
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let checks = 0;
    let finished = false;

    const check = async () => {
      if (!orderNumber) {
        if (active) {
          setError('No encontramos el identificador del pedido.');
          setChecking(false);
        }
        return;
      }

      try {
        const response = await fetch(
          '/api/store/orders/' + encodeURIComponent(orderNumber) + '/conekta-status',
          { credentials: 'same-origin', cache: 'no-store' }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'No se pudo consultar el estado del pedido.');
        if (!active) return;

        const next = data as PaymentStatus;
        setPayment(next);
        setError('');
        finished = next.paymentStatus === 'paid' || next.paymentStatus === 'cancelled';
      } catch (requestError) {
        if (!active) return;
        setError(requestError instanceof Error ? requestError.message : 'No se pudo consultar el estado del pago.');
      }

      checks += 1;
      setAttempt(checks);
      if (active && !finished && checks < 9) {
        timer = window.setTimeout(check, 5000);
      } else if (active) {
        setChecking(false);
      }
    };

    void check();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [orderNumber]);

  const isPaid = payment?.paymentStatus === 'paid';
  const isCancelled = payment?.paymentStatus === 'cancelled';

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-5 rounded-[24px] border border-[#E5E5EA] bg-white p-6 text-center shadow-[0_12px_36px_rgba(20,20,30,.06)] sm:p-9">
      {isPaid ? (
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#13856B]" strokeWidth={1.6} />
      ) : isCancelled ? (
        <XCircle className="mx-auto h-12 w-12 text-[#B42318]" strokeWidth={1.6} />
      ) : (
        <Clock3 className="mx-auto h-12 w-12 text-[#8A671A]" strokeWidth={1.6} />
      )}

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#8A1738]">TAPACHULA STORE</p>
        <h1 className="mt-3 text-[27px] font-semibold tracking-[-.04em] text-[#1D1D1F] sm:text-[32px]">
          {isPaid ? 'Pago confirmado' : isCancelled ? 'El pago no se completó' : 'Estamos verificando tu pago'}
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[14px] leading-6 text-[#66666D]">
          {isPaid
            ? 'Conekta confirmó el pago. Tu pedido ya puede continuar con la preparación.'
            : isCancelled
              ? 'No se confirmó el pago de este pedido. Puedes consultar otras opciones desde tu cuenta.'
              : 'Estamos esperando la confirmación oficial de Conekta. No necesitas capturar folios ni comprobantes.'}
        </p>
      </div>

      {payment && (
        <div className="rounded-[16px] bg-[#F5F5F7] px-4 py-4 text-left">
          <div className="flex items-center justify-between gap-3 text-[13px]">
            <span className="text-[#6E6E73]">Pedido</span>
            <span className="font-mono font-semibold text-[#1D1D1F]">{payment.orderNumber}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
            <span className="text-[#6E6E73]">Total</span>
            <span className="font-semibold tabular-nums text-[#1D1D1F]">{formatMxn(payment.totalAmount)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
            <span className="text-[#6E6E73]">Estado</span>
            <span className="font-semibold text-[#1D1D1F]">
              {isPaid ? 'Pagado' : isCancelled ? 'Cancelado' : 'Pendiente de confirmación'}
            </span>
          </div>
          {payment.provider && (
            <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
              <span className="text-[#6E6E73]">Proveedor</span>
              <span className="font-semibold text-[#1D1D1F]">{payment.provider}</span>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-[#FFF4F2] px-4 py-3 text-[13px] text-[#9B2C21]">
          {error}
        </p>
      )}
      {!isPaid && !isCancelled && checking && (
        <p className="text-[11px] text-[#8A8A92]">Comprobación automática · intento {Math.max(attempt, 1)} de 9</p>
      )}
      {!isPaid && !isCancelled && !checking && payment?.paymentStatus === 'pending' && (
        <p className="text-[12px] leading-5 text-[#66666D]">
          La confirmación puede tardar un poco más. Puedes actualizar el estado desde aquí o revisar tu cuenta.
        </p>
      )}

      <div className="flex flex-col justify-center gap-2 sm:flex-row">
        <button type="button" onClick={onGoToAccount} className="min-h-11 rounded-full bg-[#1D1D1F] px-5 text-[13px] font-semibold text-white hover:bg-black">
          Ver mi cuenta
        </button>
        <button type="button" onClick={onGoToCatalog} className="min-h-11 rounded-full border border-[#D2D2D7] px-5 text-[13px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]">
          Volver a la tienda
        </button>
        {!isPaid && !isCancelled && (
          <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D2D2D7] px-5 text-[13px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]">
            <RefreshCw className="h-4 w-4" /> Actualizar
          </button>
        )}
      </div>
    </section>
  );
}
