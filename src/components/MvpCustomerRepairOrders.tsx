import React, { useCallback, useEffect, useState } from 'react';
import type { AuthSession } from '../types';

type RepairOrder = {
  id: string;
  order_number: string;
  device_model: string;
  reported_issue: string;
  service_description: string;
  part_quality: string;
  parts_amount: number | string;
  labor_amount: number | string;
  total_amount: number | string;
  status: string;
  payment_status: string;
  payment_mode: 'prepaid' | 'cash_on_delivery';
  payment_reference?: string | null;
  created_at: string;
  delivered_at?: string | null;
  has_technician?: boolean;
  technician_name?: string | null;
  rating_id?: string | null;
  overall_score?: number | null;
  requested_appointment_at?: string | null;
  confirmed_appointment_at?: string | null;
  appointment_status?: 'not_requested' | 'requested' | 'confirmed' | 'cancelled' | 'no_show';
  reservation_fee_amount?: number | string;
  reservation_fee_status?: 'not_required' | 'pending' | 'paid' | 'refunded';
};

const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 text-sm text-[#1D1D1F] outline-none focus:border-[#8A1738] focus:ring-2 focus:ring-[#8A1738]/10';
const label = 'flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';
const button = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-[#81143D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#68102F] disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D2D2D7] bg-white px-3.5 py-2 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-50';

function money(value: number | string): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    quote_pending: 'Solicitud recibida',
    awaiting_payment: 'Cotización lista',
    customer_approved: 'Cotización aceptada',
    paid: 'Pago confirmado',
    assigned: 'Técnico asignado',
    repairing: 'En reparación',
    ready: 'Lista para entrega',
    delivered: 'Entregada',
    cancelled: 'Cancelada',
    warranty_review: 'En revisión de garantía',
  };
  return labels[status] || status;
}

export function MvpCustomerRepairOrders({ session, onSignOut, onOpenRepairs }: { session: AuthSession; onSignOut: () => void; onOpenRepairs: () => void }) {
  const [orders, setOrders] = useState<RepairOrder[]>([]);
  const [customerCodes, setCustomerCodes] = useState<Record<string,string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/operations/workspace', { credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron consultar tus solicitudes.');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron consultar tus solicitudes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const revealCustomerCode = async (order: RepairOrder) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/customer-code', {
        credentials: 'same-origin',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo consultar el código de recepción.');
      setCustomerCodes(current => ({ ...current, [order.id]: data.customerCodeA }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo consultar el código de recepción.');
    } finally { setBusy(false); }
  };

  const acceptQuote = async (order: RepairOrder) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/accept-quote', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo aceptar la cotización.');
      setNotice('Cotización aceptada. Coordina el pago con Tapachula Store; el pedido avanzará cuando el administrador confirme el cobro.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo aceptar la cotización.');
    } finally { setBusy(false); }
  };

  const confirmDelivery = async (order: RepairOrder) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/confirm-delivery', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo confirmar la recepción.');
      setNotice('Recepción confirmada. La reparación quedó cerrada.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo confirmar la recepción.');
    } finally { setBusy(false); }
  };

  const submitRating = async (order: RepairOrder, form: HTMLFormElement) => {
    setBusy(true); setError(''); setNotice('');
    const formData = new FormData(form);
    const score = Number(formData.get('score') || 5);
    try {
      const response = await fetch('/api/customer/repair-orders/' + order.id + '/rating', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          overallScore: score, workmanshipScore: score, cleanlinessScore: score,
          presentationScore: score, communicationScore: score,
          comment: String(formData.get('comment') || ''),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo guardar tu evaluación.');
      setNotice('Gracias por evaluar el servicio.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar tu evaluación.');
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
        <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#777780]">Mi cuenta · Tapachula Store</p><p className="mt-1 text-sm font-semibold text-[#1D1D1F]">{session.name}</p><p className="text-xs text-[#6E6E73]">{session.email}</p></div>
        <div className="flex items-center gap-2"><button type="button" onClick={onOpenRepairs} className={secondary}>Nueva reserva</button><button type="button" onClick={onSignOut} className={secondary}>Cerrar sesión</button></div>
      </header>
      <section className="rounded-3xl bg-[#17212B] p-6 text-white sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-white/65">Atención local · Tapachula</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Repara tu iPhone, con seguimiento claro.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">Describe la falla. El equipo revisará tu solicitud, preparará una cotización y podrás seguir cada etapa desde esta cuenta.</p>
      </section>

      <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-semibold text-[#1D1D1F]">Programar otra reparación</h2><p className="mt-1 text-sm leading-6 text-[#6E6E73]">Agrega los servicios a tu bolsa, selecciona fecha y hora, y solicita la visita con el anticipo de reserva.</p></div>
          <button type="button" onClick={onOpenRepairs} className={button}>Elegir servicios</button>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-semibold text-[#1D1D1F]">Mis reparaciones</h2><p className="mt-1 text-sm text-[#6E6E73]">Consulta cotizaciones y avances de tus equipos.</p></div>
          <button type="button" onClick={() => void load()} className={secondary}>Actualizar</button>
        </div>
        {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-3 rounded-xl bg-[#F0FDF4] px-3 py-2 text-sm text-[#166534]">{notice}</p>}
        {loading ? <p className="text-sm text-[#6E6E73]">Consultando tus reparaciones…</p>
          : orders.length === 0 ? <p className="text-sm text-[#6E6E73]">Todavía no tienes reparaciones. Puedes iniciar una reserva desde los servicios disponibles.</p>
          : <div className="flex flex-col gap-3">
            {orders.map(order => (
              <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</span>
                  <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-semibold text-[#55555D]">{statusLabel(order.status)}</span>
                </div>
                <h3 className="mt-3 font-semibold text-[#1D1D1F]">{order.device_model}</h3>
                <p className="mt-1 text-sm text-[#6E6E73]">{order.reported_issue}</p>
                <p className="mt-1 text-sm text-[#55555D]">{order.service_description}</p>
                {order.requested_appointment_at && <div className="mt-3 rounded-xl bg-[#F5F7FA] p-3">
                  <p className="text-xs font-semibold uppercase tracking-[.1em] text-[#55555D]">Visita solicitada</p>
                  <p className="mt-1 text-sm font-semibold text-[#1D1D1F]">{new Date(order.requested_appointment_at).toLocaleString('es-MX',{dateStyle:'full',timeStyle:'short'})}</p>
                  <p className="mt-1 text-xs leading-5 text-[#626269]">{order.appointment_status === 'confirmed' ? 'Horario confirmado por Tapachula Store.' : order.appointment_status === 'cancelled' ? 'La cita fue cancelada. Contacta a Tapachula Store para reprogramar.' : order.appointment_status === 'no_show' ? 'La visita quedó registrada como inasistencia.' : 'Horario pendiente de confirmación y sujeto a disponibilidad.'}</p>
                  {Number(order.reservation_fee_amount || 0) > 0 && <p className="mt-2 text-xs font-medium text-[#55555D]">Anticipo {money(Number(order.reservation_fee_amount))} · {order.reservation_fee_status === 'paid' ? 'transferencia verificada y abonada' : order.reservation_fee_status === 'refunded' ? 'anticipo reembolsado' : 'pendiente de verificar'}</p>}
                </div>}
                {order.status !== 'quote_pending' && (
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E5E5EA] pt-3 sm:grid-cols-3">
                    <div><p className="text-xs text-[#777780]">Pieza</p><p className="font-semibold">{money(order.parts_amount)}</p></div>
                    <div><p className="text-xs text-[#777780]">Mano de obra</p><p className="font-semibold">{money(order.labor_amount)}</p></div>
                    <div className="col-span-2 sm:col-span-1"><p className="text-xs text-[#777780]">Total reparación</p><p className="text-lg font-bold">{money(order.total_amount)}</p></div>
                    {order.reservation_fee_status === 'paid' && Number(order.reservation_fee_amount || 0) > 0 && <div className="col-span-2 sm:col-span-3 rounded-lg bg-[#F0FDF4] px-3 py-2"><p className="text-xs text-[#166534]">Anticipo aplicado: −{money(Number(order.reservation_fee_amount))} · Saldo restante: {money(Math.max(0,Number(order.total_amount)-Number(order.reservation_fee_amount)))}</p></div>}
                  </div>
                )}
                {order.status === 'quote_pending' && <p className="mt-3 rounded-xl bg-[#F5F7FA] px-3 py-2 text-sm text-[#55555D]">Recibimos tu solicitud. Estamos preparando una cotización.</p>}
                {order.status === 'awaiting_payment' && (
                  <div className="mt-3 rounded-xl bg-[#F5F7FA] p-3">
                    <p className="text-sm font-semibold">Tu cotización está lista</p>
                    <p className="mt-1 text-xs leading-5 text-[#626269]">Revisa el importe. El anticipo de reserva verificado se descuenta del total; el saldo se paga por transferencia o contra entrega, según tu elección.</p>
                    <button type="button" className={button + ' mt-3 w-full'} disabled={busy} onClick={() => void acceptQuote(order)}>Aceptar cotización</button>
                  </div>
                )}
                {order.status === 'customer_approved' && (
                  <p className="mt-3 rounded-xl bg-[#FFF8E8] px-3 py-3 text-sm leading-5 text-[#76572C]">
                    {order.payment_mode === 'cash_on_delivery'
                      ? 'Cotización aceptada. El anticipo ya se descontó del total. El saldo restante se paga cuando recibas el equipo reparado.'
                      : 'Cotización aceptada. El anticipo ya se descontó del total. Coordina la transferencia del saldo restante y espera la verificación del administrador; no deposites a una cuenta que no te hayan confirmado.'}
                  </p>
                )}
                {order.status === 'assigned' && (
                  <div className="mt-3 rounded-xl bg-[#F5F7FA] p-3">
                    <p className="text-sm text-[#55555D]">Tu técnico ya está asignado. Muéstrale este código cuando entregues el equipo. {order.payment_mode === 'cash_on_delivery' && order.payment_status !== 'paid' ? 'El pago sigue pendiente y será contra entrega.' : 'El pago STP ya fue verificado.'}</p>
                    <button type="button" className={secondary + ' mt-3 w-full'} disabled={busy} onClick={() => void revealCustomerCode(order)}>{customerCodes[order.id] ? 'Actualizar código de recepción' : 'Mostrar código de recepción'}</button>
                    {customerCodes[order.id] && <div className="mt-3 rounded-xl border border-[#E8D6B0] bg-[#FFF9EF] px-4 py-3 text-center"><p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#76572C]">Código A · entrégalo al técnico</p><p className="mt-1 font-mono text-3xl font-bold tracking-[.28em] text-[#1D1D1F]">{customerCodes[order.id]}</p><p className="mt-1 text-[11px] text-[#76572C]">No lo compartas antes de entregar físicamente tu equipo.</p></div>}
                  </div>
                )}
                {order.status === 'repairing' && <p className="mt-3 rounded-xl bg-[#F5F7FA] px-3 py-2 text-sm text-[#55555D]">El técnico confirmó la recepción y está trabajando en tu equipo.</p>}
                {order.status === 'ready' && (
                  <div className="mt-3 rounded-xl bg-[#F0FDF4] p-3">
                    <p className="text-sm font-semibold text-[#166534]">Tu equipo está listo</p>
                    <p className="mt-1 text-xs leading-5 text-[#3F684B]">Recibe el equipo reparado y confirma la entrega. Si elegiste pago contra entrega, realiza el pago antes de confirmar aquí.</p>
                    <button type="button" className={button + ' mt-3 w-full'} disabled={busy} onClick={() => void confirmDelivery(order)}>{busy ? 'Confirmando…' : order.payment_mode === 'cash_on_delivery' ? 'Confirmar recepción y pago' : 'Confirmar recepción'}</button>
                  </div>
                )}
                {order.status === 'delivered' && (
                  <div className="mt-3 rounded-xl bg-[#F5F7FA] p-3">
                    {order.rating_id ? <p className="text-sm font-semibold">Servicio calificado · {order.overall_score}/5</p> :
                      <form onSubmit={event => {event.preventDefault(); void submitRating(order,event.currentTarget);}} className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                        <label className={label}>Califica el servicio
                          <select name="score" className={field} defaultValue="5">{[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select>
                        </label>
                        <label className={label}>Comentario opcional
                          <input name="comment" className={field} maxLength={1200} placeholder="Cuéntanos cómo te fue" />
                        </label>
                        <button type="submit" className={button + ' self-end'} disabled={busy}>Enviar</button>
                      </form>}
                  </div>
                )}
              </article>
            ))}
          </div>}
      </section>
    </div>
  );
}
