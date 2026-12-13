import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';
import { formatMxn } from '../utils/currency';

type PendingStoreOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  shipping_city: string;
  shipping_address: string;
  total_amount: string | number;
  payment_status: string;
  created_at: string;
  items: Array<{ name: string; quantity: number; lineTotal: string | number }>;
};

export function StoreOrderReviewPanel({ session }: { session: AuthSession }) {
  const [orders, setOrders] = useState<PendingStoreOrder[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/store/orders', {
      credentials: 'same-origin',
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const rows = Array.isArray(data.orders) ? data.orders : [];
      setOrders(rows);
      setAmounts(prev => {
        const next = { ...prev };
        rows.forEach((order: PendingStoreOrder) => {
          if (!next[order.id]) next[order.id] = String(order.total_amount);
        });
        return next;
      });
    } else {
      setNotice(data.error || 'No se pudieron cargar los pedidos pendientes.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const cancel = async (order: PendingStoreOrder) => {
    if (cancelConfirmId !== order.id) {
      setCancelConfirmId(order.id);
      setNotice('Vuelve a pulsar para cancelar el pedido pendiente y liberar el inventario reservado.');
      return;
    }
    setBusy(order.id);
    setNotice('');
    try {
      const response = await fetch('/api/admin/store/orders/' + order.id + '/cancel', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNotice(data.error || 'No se pudo cancelar el pedido.');
        return;
      }
      setNotice('Pedido cancelado e inventario liberado.');
      setOrders(prev => prev.filter(item => item.id !== order.id));
      setCancelConfirmId(null);
    } catch {
      setNotice('No se pudo conectar con el servidor.');
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (order: PendingStoreOrder) => {
    const reference = (references[order.id] || '').trim();
    const receivedAmount = Number(amounts[order.id]);
    if (!reference || !Number.isFinite(receivedAmount)) {
      setNotice('Captura la referencia bancaria y el importe recibido.');
      return;
    }
    setBusy(order.id);
    setNotice('');
    try {
      const response = await fetch('/api/admin/store/orders/' + order.id + '/confirm-payment', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference, receivedAmount }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNotice(data.error || 'No se pudo confirmar el pago.');
        return;
      }
      setNotice('Pago verificado. La compra ya forma parte del historial y las estadísticas.');
      setOrders(prev => prev.filter(item => item.id !== order.id));
      window.dispatchEvent(new Event('account-history-refresh'));
    } catch {
      setNotice('No se pudo conectar con el servidor.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-[18px] border border-[#E5E5EA] bg-white p-5 md:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold text-[#1D1D1F]">Pedidos por verificar</h2>
          <p className="mt-1 text-[13px] text-[#6E6E73]">Solo registra una venta después de comprobar el abono real en la cuenta bancaria.</p>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-full border border-[#D2D2D7] px-3 py-2 text-[13px] font-medium text-[#1D1D1F]">Actualizar</button>
      </div>
      {notice && <p role="status" className="rounded-xl bg-[#F5F5F7] px-3 py-2 text-[13px] text-[#424248]">{notice}</p>}
      {orders.length === 0 ? (
        <p className="rounded-xl bg-[#F5F5F7] px-4 py-5 text-sm text-[#6E6E73]">No hay pedidos pendientes de verificación.</p>
      ) : orders.map(order => (
        <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</p>
              <p className="mt-1 text-sm text-[#424248]">{order.customer_name} · {order.customer_phone}</p>
              <p className="text-xs text-[#6E6E73]">{order.shipping_address}, {order.shipping_city}</p>
            </div>
            <p className="text-lg font-semibold tabular-nums text-[#1D1D1F]">{formatMxn(Number(order.total_amount))}</p>
          </div>
          <ul className="space-y-1 text-sm text-[#55555D]">
            {order.items.map((item, index) => <li key={index}>{item.quantity} × {item.name} · {formatMxn(Number(item.lineTotal))}</li>)}
          </ul>
          <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
            <input aria-label="Referencia bancaria" value={references[order.id] || ''} onChange={event => setReferences(prev => ({ ...prev, [order.id]: event.target.value }))} placeholder="Referencia bancaria real" className="min-h-11 rounded-lg border border-[#D2D2D7] px-3 text-sm" />
            <input aria-label="Importe recibido" inputMode="decimal" value={amounts[order.id] || ''} onChange={event => setAmounts(prev => ({ ...prev, [order.id]: event.target.value }))} className="min-h-11 rounded-lg border border-[#D2D2D7] px-3 text-sm" />
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy === order.id} onClick={() => void confirm(order)} className="min-h-11 rounded-lg bg-[#1D1D1F] px-4 text-sm font-medium text-white disabled:opacity-50">{busy === order.id ? 'Verificando…' : 'Confirmar pago'}</button>
              <button type="button" disabled={busy === order.id} onClick={() => void cancel(order)} className="min-h-11 rounded-lg border border-[#D9B7B7] bg-white px-4 text-sm font-medium text-[#A32626] disabled:opacity-50">{cancelConfirmId === order.id ? 'Confirmar cancelación' : 'Cancelar pedido'}</button>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
