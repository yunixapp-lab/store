import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';

type Repair = {
  id: string;
  order_number: string;
  device_model: string;
  service_description: string;
  status: string;
  payment_status: string;
  payment_mode?: string;
  delivery_status?: string | null;
  customer_approved_at?: string | null;
  total_amount: string | number;
  created_at: string;
  delivered_at?: string | null;
  has_technician?: boolean;
  rating_id?: string | null;
  overall_score?: number | null;
  workmanship_score?: number | null;
  cleanliness_score?: number | null;
  presentation_score?: number | null;
  communication_score?: number | null;
  rating_comment?: string | null;
};
type RatingDraft = { overallScore: number; workmanshipScore: number; cleanlinessScore: number; presentationScore: number; communicationScore: number; comment: string };

function formatAmount(value: string | number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));
}

function formatDeliveryStatus(value?: string | null): string | null {
  if (!value) return null;
  const names: Record<string,string> = {
    awaiting_advance: 'Esperando el adelanto del repartidor',
    advance_submitted: 'Validando el adelanto',
    pickup_pending: 'Recolección autorizada',
    picked_up: 'Equipo recogido por el repartidor',
    awaiting_technician_receipt: 'En traslado al técnico',
    at_technician: 'Equipo recibido en el taller',
    repairing: 'Reparación en proceso',
    ready_for_return: 'Reparación lista · preparando devolución',
    returning: 'Equipo reparado en camino a tu domicilio',
    delivered_pending_customer: 'Entrega registrada · falta tu confirmación',
    awaiting_settlement: 'Entrega confirmada',
    settlement_submitted: 'Operación en liquidación',
    settled: 'Servicio completado',
  };
  return names[value] || value;
}

function formatStatus(value: string): string {
  const names: Record<string, string> = {
    awaiting_payment: 'Pendiente de pago',
    customer_approved: 'Cotización autorizada · pago al recibir',
    awaiting_delivery_advance: 'Preparando adelanto del repartidor',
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
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, RatingDraft>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/operations/workspace', {
        credentials: 'same-origin',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron consultar tus reparaciones.');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron consultar tus reparaciones.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updateRating = (orderId: string, key: keyof RatingDraft, value: number | string) => {
    setRatingDrafts(current => {
      const existing = current[orderId] || {
        overallScore: 5, workmanshipScore: 5, cleanlinessScore: 5, presentationScore: 5, communicationScore: 5, comment: '',
      };
      return { ...current, [orderId]: { ...existing, [key]: value } };
    });
  };

  const submitRating = async (order: Repair) => {
    const draft = ratingDrafts[order.id] || {
      overallScore: 5, workmanshipScore: 5, cleanlinessScore: 5, presentationScore: 5, communicationScore: 5, comment: '',
    };
    setBusyId(order.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/rating', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo guardar tu evaluación.');
      setMessage('Gracias. Tu evaluación quedó registrada y nos ayudará a reconocer el buen trabajo.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar tu evaluación.');
    } finally {
      setBusyId('');
    }
  };

  const approveCashOnDelivery = async (order: Repair) => {
    setBusyId(order.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/approve-cash-on-delivery', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo autorizar la cotización.');
      setMessage('Cotización autorizada. Pagarás al recibir tu equipo reparado. Tapachula Store coordinará la recolección.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo autorizar la cotización.');
    } finally {
      setBusyId('');
    }
  };

  const confirmDelivery = async (order: Repair) => {
    setBusyId(order.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/confirm-delivery', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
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
                    <span className="text-sm text-[#6E6E73]">{order.payment_mode === 'cash_on_delivery' ? (order.payment_status === 'paid' ? 'Pago contra entrega registrado' : 'Pago al recibir') : (order.payment_status === 'paid' ? 'Pago confirmado' : 'Pago pendiente')}</span>
                    <strong className="tabular-nums text-[#1D1D1F]">{formatAmount(order.total_amount)}</strong>
                  </div>
                  {order.payment_mode === 'cash_on_delivery' && order.delivery_status && (
                    <p className="mt-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-xs leading-5 text-[#55555D]">{formatDeliveryStatus(order.delivery_status)}</p>
                  )}
                  {order.payment_mode === 'cash_on_delivery' && order.status === 'awaiting_payment' && order.payment_status === 'unpaid' && (
                    <div className="mt-4 rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] p-3">
                      <p className="text-sm font-semibold text-[#1D1D1F]">Paga cuando recibas tu equipo</p>
                      <p className="mt-1 text-xs leading-5 text-[#55555D]">Al autorizar, aceptas la cotización. El repartidor recogerá tu teléfono, el técnico realizará la reparación y pagarás el importe indicado cuando te devuelvan el equipo.</p>
                      <button type="button" disabled={busyId === order.id} onClick={() => void approveCashOnDelivery(order)} className="mt-3 min-h-11 w-full rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                        {busyId === order.id ? 'Autorizando…' : 'Autorizar cotización y solicitar recolección'}
                      </button>
                    </div>
                  )}
                  {order.payment_mode === 'cash_on_delivery' && order.status === 'customer_approved' && (
                    <p className="mt-3 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">Tu cotización está autorizada. Estamos coordinando el adelanto del repartidor antes de recoger tu teléfono. Todavía no se ha realizado ningún cobro.</p>
                  )}
                  {order.status === 'delivered' && order.has_technician && (
                    <div className="mt-4 border-t border-[#E5E5EA] pt-4">
                      {order.rating_id ? (
                        <div className="rounded-xl bg-[#F5F7FA] p-3">
                          <p className="text-sm font-semibold text-[#1D1D1F]">Evaluación enviada</p>
                          <p className="mt-1 text-sm text-[#55555D]">Tu calificación general: {order.overall_score}/5. Gracias por ayudarnos a reconocer el buen servicio.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <h3 className="text-sm font-semibold text-[#1D1D1F]">¿Cómo fue el servicio del técnico?</h3>
                            <p className="mt-1 text-xs text-[#6E6E73]">Tu evaluación es privada y nos ayuda a asignar mejor los próximos trabajos.</p>
                          </div>
                          {([
                            ['overallScore','Calificación general'],
                            ['workmanshipScore','Calidad del trabajo'],
                            ['cleanlinessScore','Limpieza y orden'],
                            ['presentationScore','Presentación profesional'],
                            ['communicationScore','Trato y comunicación'],
                          ] as [keyof RatingDraft,string][]).map(([key,title]) => (
                            <label key={key} className="flex items-center justify-between gap-3 text-sm text-[#55555D]">
                              <span>{title}</span>
                              <select className="min-h-10 rounded-lg border border-[#D2D2D7] bg-white px-2.5 text-sm text-[#1D1D1F]" value={String(ratingDrafts[order.id]?.[key] ?? 5)} onChange={e => updateRating(order.id,key,Number(e.target.value))}>
                                {[5,4,3,2,1].map(score => <option key={score} value={score}>{score} / 5</option>)}
                              </select>
                            </label>
                          ))}
                          <textarea className="w-full rounded-xl border border-[#D2D2D7] p-3 text-sm" rows={3} maxLength={1200} placeholder="Comentario opcional sobre tu experiencia" value={ratingDrafts[order.id]?.comment || ''} onChange={e => updateRating(order.id,'comment',e.target.value)} />
                          <button type="button" disabled={busyId === order.id} onClick={() => void submitRating(order)} className="min-h-11 w-full rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                            {busyId === order.id ? 'Enviando evaluación…' : 'Enviar evaluación'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  {(order.status === 'ready' || (order.payment_mode === 'cash_on_delivery' && order.delivery_status === 'delivered_pending_customer')) && (
                    <button type="button" disabled={busyId === order.id} onClick={() => void confirmDelivery(order)} className="mt-3 min-h-11 w-full rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50">
                      {busyId === order.id ? 'Confirmando…' : order.payment_mode === 'cash_on_delivery' ? 'Confirmar recepción y pago al repartidor' : 'Confirmar que recibí mi equipo'}
                    </button>
                  )}
                </article>
              ))}
            </div>}
    </section>
  );
}
