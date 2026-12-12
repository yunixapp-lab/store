import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';

type Repair = {
  id: string;
  order_number: string;
  device_model: string;
  service_description: string;
  status: string;
  payment_status: string;
  total_amount: string | number;
  created_at: string;
  delivered_at?: string | null;
};

function formatAmount(value: string | number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));
}
function formatStatus(value: string): string {
  const names: Record<string, string> = {
    awaiting_payment: 'Pendiente de pago',
    paid: 'Pago confirmado',
    assigned: 'Técnico asignado',
    repairing: 'En reparación',
    ready: 'Lista para entrega',
    delivered: 'Entregada',
    cancelled: 'Cancelada',
    warranty_review: 'Revisión de garantía',
    quote_pending: 'Cotización pendiente',
  };
  return names[value] || value;
}

export function CustomerRepairOrders({ session }: { session: AuthSession }) {
  const [orders, setOrders] = useState<Repair[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/operations/workspace', {
        headers: { Authorization: 'Bearer ' + session.token },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron consultar tus reparaciones.');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron consultar tus reparaciones.');
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  useEffect(() => { void load(); }, [load]);

  const confirmDelivery = async (order: Repair) => {
    setBusyId(order.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/confirm-delivery', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + session.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo confirmar la recepción.');
      setMessage('Recepción confirmada. La reparación quedó cerrada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo confirmar la recepción.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="rounded-[18px] border border-[#E5E5EA] bg-white p-5 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#1D1D1F]">Seguimiento de reparaciones</h2>
          <p className="mt-1 text-sm text-[#6E6E73]">Consulta solo las órdenes asociadas a tu cuenta.</p>
        </div>
        <button type="button" onClick={() => void load()} className="min-h-10 rounded-xl border border-[#D2D2D7] px-3.5 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]">Actualizar</button>
      </div>
      {error && <p role="alert" className="mb-3 rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm text-[#B42318]">{error}</p>}
      {message && <p role="status" className="mb-3 rounded-xl bg-[#F0FDF4] px-3 py-2 text-sm text-[#166534]">{message}</p>}
      {loading ? <p className="text-sm text-[#6E6E73]">Consultando tus reparaciones…</p>
        : orders.length === 0
          ? <p className="text-sm text-[#6E6E73]">Todavía no tienes reparaciones registradas.</p>
          : <div className="flex flex-col gap-3">
              {orders.map(order => (
                <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</span>
                    <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#55555D]">{formatStatus(order.status)}</span>
                  </div>
                  <p className="mt-2 font-semibold text-[#1D1D1F]">{order.device_model}</p>
                  <p className="mt-0.5 text-sm text-[#6E6E73]">{order.service_description}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3">
                    <span className="text-sm text-[#6E6E73]">{order.payment_status === 'paid' ? 'Pago confirmado' : 'Pago pendiente'}</span>
                    <strong className="tabular-nums text-[#1D1D1F]">{formatAmount(order.total_amount)}</strong>
                  </div>
                  {order.status === 'ready' && (
                    <button type="button" disabled={busyId === order.id} onClick={() => void confirmDelivery(order)} className="mt-3 min-h-11 w-full rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50">
                      {busyId === order.id ? 'Confirmando…' : 'Confirmar que recibí mi equipo'}
                    </button>
                  )}
                </article>
              ))}
            </div>}
    </section>
  );
}
