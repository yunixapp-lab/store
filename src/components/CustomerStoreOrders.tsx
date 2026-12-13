import React, { useCallback, useEffect, useState } from 'react';
import { Clock, MessageCircle, PackageCheck, RefreshCw, Truck } from 'lucide-react';
import type { AuthSession, StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { buildSellerContactHref } from '../utils/shipping';

type CustomerStoreOrder = {
  id: string;
  order_number: string;
  total_amount: string | number;
  subtotal: string | number;
  repair_total: string | number;
  shipping_cost: string | number;
  payment_status: 'pending' | 'paid' | 'cancelled';
  order_status: string;
  delivery_label: string;
  shipping_city: string;
  created_at: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: string | number;
    repairUnitPrice: string | number;
    lineTotal: string | number;
  }>;
};

function statusLabel(order: CustomerStoreOrder): string {
  if (order.payment_status === 'cancelled' || order.order_status === 'cancelled') return 'Cancelado';
  if (order.payment_status === 'pending') return 'Transferencia pendiente';
  if (order.order_status === 'preparing') return 'En preparación';
  if (order.order_status === 'shipped') return 'Enviado';
  if (order.order_status === 'delivered') return 'Entregado';
  return 'Pago confirmado';
}

export function CustomerStoreOrders({
  session,
  storeConfig,
}: {
  session: AuthSession;
  storeConfig: StoreConfig;
}) {
  const [orders, setOrders] = useState<CustomerStoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/customer/store/orders', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No pudimos consultar tus pedidos.');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos consultar tus pedidos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, session.email]);

  return (
    <section aria-label="Pedidos de tienda" className="rounded-[18px] border border-[#E5E5EA] bg-white p-5 md:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold text-[#1D1D1F]">Pedidos de Tapachula Store</h2>
          <p className="mt-1 text-[13px] text-[#6E6E73]">Consulta aquí el pago y el estado de tus compras de refacciones.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#D2D2D7] px-3 py-2 text-xs font-medium text-[#303038] disabled:opacity-50">
          <RefreshCw className="h-3.5 w-3.5"/> Actualizar
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm text-[#A32626]">{error}</p>}
      {loading ? (
        <p className="py-5 text-center text-sm text-[#6E6E73]">Consultando tus pedidos…</p>
      ) : orders.length === 0 ? (
        <p className="rounded-xl bg-[#F5F5F7] px-4 py-5 text-sm text-[#6E6E73]">Todavía no tienes pedidos de refacciones.</p>
      ) : orders.map(order => {
        const pending = order.payment_status === 'pending';
        const cancelled = order.payment_status === 'cancelled';
        const paymentMessage = 'Hola Tapachula Store. Necesito las instrucciones oficiales de transferencia para el pedido ' +
          order.order_number + ' por ' + formatMxn(Number(order.total_amount)) +
          '. Por favor confirmen el total y envíenme la referencia correspondiente.';
        const paymentHref = buildSellerContactHref(storeConfig, paymentMessage);
        return (
          <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</p>
                <p className="mt-1 text-xs text-[#777780]">{new Date(order.created_at).toLocaleString('es-MX')}</p>
              </div>
              <span className={
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ' +
                (cancelled ? 'bg-[#FEF2F2] text-[#A32626]' : pending ? 'bg-[#FFF7E8] text-[#8A5A12]' : 'bg-[#EFF8F2] text-[#18734F]')
              }>
                {pending ? <Clock className="h-3.5 w-3.5"/> : cancelled ? <PackageCheck className="h-3.5 w-3.5"/> : <Truck className="h-3.5 w-3.5"/>}
                {statusLabel(order)}
              </span>
            </div>
            <ul className="space-y-1 text-sm text-[#44444C]">
              {order.items.map((item,index) => (
                <li key={order.id + '-' + index} className="flex justify-between gap-3">
                  <span>{item.quantity} × {item.name}</span>
                  <span className="shrink-0 tabular-nums">{formatMxn(Number(item.lineTotal))}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3">
              <span className="text-xs text-[#6E6E73]">{order.delivery_label} · {order.shipping_city}</span>
              <strong className="text-lg tabular-nums text-[#1D1D1F]">{formatMxn(Number(order.total_amount))}</strong>
            </div>
            {pending && (
              <div className="rounded-xl bg-[#F4F8FC] p-3">
                <p className="text-xs leading-5 text-[#45627D]">No transfieras todavía. Espera las instrucciones bancarias oficiales y la referencia que te comparta Tapachula Store. Tu pedido se prepara después de verificar el abono.</p>
                <a href={paymentHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white">
                  <MessageCircle className="h-4 w-4"/> Solicitar instrucciones
                </a>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
