import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthSession, OrderRecord } from '../types';

type TicketMessage = { id: string; author_role: string; message: string; created_at: string };
type Ticket = {
  id: string; ticket_number: string; category: string; subject: string; customer_message: string;
  status: string; customer_name_snapshot?: string; customer_email_snapshot?: string;
  customer_phone_snapshot?: string; order_snapshot?: any; resolution_summary?: string | null;
  created_at: string; updated_at: string; messages: TicketMessage[];
};
type Faq = { question: string; answer: string };

export const POST_PURCHASE_FAQ: Faq[] = [
  { question: '¿Qué hago si tengo un problema con un servicio técnico?', answer: 'Entra a tu cuenta y abre un ticket de servicio técnico. Describe qué sucede, cuándo lo notaste y agrega el número de pedido si lo tienes. Tapachula Store revisará tu expediente y se comunicará contigo.' },
  { question: '¿Qué pasa si elegí el modelo incorrecto?', answer: 'Si el pedido todavía no sale a entrega, solicita el cambio cuanto antes. Confirmaremos la compatibilidad y la diferencia de precio: si el modelo correcto cuesta más, podrás cubrir la diferencia; si cuesta menos, se revisará el saldo a favor o reembolso correspondiente. Si la entrega ya está en ruta, la tarifa del servicio de entrega realizado o intentado se conserva; cuando el producto regrese y sea revisado, se calcula el importe de la mercancía.' },
  { question: '¿La tarifa de entrega se devuelve si cambio de opinión o elegí mal?', answer: 'La entrega es un servicio separado de la mercancía. Cuando la ruta ya inició o se realizó un intento de entrega, esa tarifa se conserva porque el servicio fue prestado. Si cancelas antes de que el pedido se prepare o salga a ruta, revisaremos el pedido y los servicios que realmente se hayan realizado para calcular el reembolso.' },
  { question: 'Hice una compra y me arrepentí. ¿Puedo cancelarla?', answer: 'Puedes solicitar la cancelación durante los primeros 10 minutos después de realizar el pedido. Si todavía no comenzó la preparación ni la entrega, se cancela y se tramita el reembolso del importe pagado. Abre un ticket de cancelación para dejar registrada la hora de tu solicitud.' },
  { question: '¿Qué pasa si mi pedido ya está en camino?', answer: 'Si el pedido ya está en ruta, no lo recibas si deseas rechazarlo y comunícate de inmediato mediante un ticket. Cuando el paquete regrese y se revise, te informaremos el importe de la mercancía que corresponde devolver. La tarifa de entrega se conserva cuando el servicio ya fue realizado o se intentó.' },
  { question: '¿Puedo cancelar después de recibir el producto?', answer: 'Una vez recibido, no se procesa como una cancelación inmediata por cambio de opinión. Si existe un problema con el producto o recibiste un modelo distinto al solicitado, abre un ticket y describe lo ocurrido para revisar el caso y ofrecerte una solución.' },
  { question: '¿Cómo se calcula el saldo si cambio a otro modelo?', answer: 'Comparamos el precio pagado por la mercancía con el precio del modelo correcto. Si el nuevo modelo cuesta más, se solicita únicamente la diferencia antes de confirmar el cambio. Si cuesta menos, se registra el saldo a favor o el reembolso que corresponda. La entrega se calcula por separado.' },
  { question: '¿Dónde puedo consultar el avance de mi solicitud?', answer: 'En Mi cuenta, dentro de Centro de soporte, podrás consultar el número de ticket, su estado y las respuestas de Tapachula Store. Mantén la conversación dentro del mismo expediente para que no se pierda el contexto.' },
];

const CATEGORY_LABELS: Record<string, string> = {
  technical_service: 'Problema con servicio técnico',
  order_issue: 'Problema con mi pedido',
  wrong_model: 'Modelo o pieza incorrecta',
  cancellation: 'Solicitud de cancelación',
  delivery: 'Problema con la entrega',
  other: 'Otro asunto',
};
const STATUS_LABELS: Record<string, string> = {
  open: 'Recibido', in_review: 'En revisión', waiting_customer: 'Necesitamos tu respuesta',
  resolved: 'Atendido', closed: 'Cerrado',
};
const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15';

export function SupportCenter({ session, orders = [] }: { session: AuthSession; orders?: OrderRecord[] }) {
  const isAdmin = session.role === 'admin';
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [category, setCategory] = useState('technical_service');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState('in_review');
  const [resolution, setResolution] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = tickets.find((ticket) => ticket.id === selectedId) || tickets[0] || null;

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/support/tickets', { credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron cargar tus solicitudes.');
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      setSelectedId((current) => current && data.tickets?.some((ticket: Ticket) => ticket.id === current)
        ? current : (data.tickets?.[0]?.id || ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar soporte.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadTickets(); }, [loadTickets]);

  const createTicket = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/support/tickets', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, orderId: orderId || null, subject, message }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo crear el ticket.');
      setSubject(''); setMessage(''); setOrderId('');
      setNotice('Tu solicitud quedó registrada. Conserva el número de ticket.');
      await loadTickets();
      if (data.ticket?.id) setSelectedId(data.ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el ticket.');
    } finally { setSaving(false); }
  };

  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !reply.trim() || saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/support/tickets/${selected.id}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo enviar la respuesta.');
      setReply(''); setNotice('Mensaje agregado al expediente.');
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar el mensaje.');
    } finally { setSaving(false); }
  };

  const updateTicket = async () => {
    if (!selected || saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/support/tickets/${selected.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, resolutionSummary: resolution }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo actualizar el expediente.');
      setNotice('Expediente actualizado.');
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar.');
    } finally { setSaving(false); }
  };

  const dateLabel = (value: string) => new Date(value).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  const relatedOrders = useMemo(() => orders.filter((order) => Boolean(order.id)), [orders]);

  return (
    <section className="rounded-[22px] border border-[#E5E5EA] bg-white p-5 sm:p-7 flex flex-col gap-6" aria-labelledby="support-center-title">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">{isAdmin ? 'Atención al cliente' : 'Acompañamiento postcompra'}</p>
        <h2 id="support-center-title" className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-[#17212B]">{isAdmin ? 'Expedientes de soporte' : 'Centro de soporte'}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#686B72]">{isAdmin
          ? 'Consulta el contexto de cada cliente, su pedido y la conversación antes de responder. Registra el estado y la resolución para mantener un historial claro.'
          : 'Antes de abrir una solicitud, consulta estas respuestas. Si tu situación necesita atención personal, crea un ticket y explica qué ocurrió.'}</p>
      </div>

      {!isAdmin && (
        <div className="rounded-2xl bg-[#F5F5F7] p-4 sm:p-5">
          <h3 className="font-semibold text-[#242830]">Dudas frecuentes después de comprar</h3>
          <div className="mt-2 divide-y divide-[#E2E3E7]">
            {POST_PURCHASE_FAQ.map((item) => <details key={item.question} className="py-3">
              <summary className="cursor-pointer text-sm font-semibold text-[#242830]">{item.question}</summary>
              <p className="pt-2 text-sm leading-6 text-[#686B72]">{item.answer}</p>
            </details>)}
          </div>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">{notice}</p>}

      {!isAdmin && (
        <form onSubmit={createTicket} className="rounded-2xl border border-[#E5E5EA] p-4 sm:p-5 flex flex-col gap-3">
          <div>
            <h3 className="font-semibold text-[#242830]">Abrir una solicitud</h3>
            <p className="mt-1 text-xs leading-5 text-[#686B72]">Utiliza este formulario para problemas que necesitan revisión. No es necesario abrir un ticket para una duda ya respondida arriba.</p>
          </div>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#55555D]">Tipo de solicitud
            <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#55555D]">Pedido relacionado (opcional)
            <select className={field} value={orderId} onChange={(e) => setOrderId(e.target.value)}>
              <option value="">No vincular un pedido</option>
              {relatedOrders.map((order) => <option key={order.id} value={order.id}>Pedido #{order.id} · {order.summary}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#55555D]">Asunto
            <input className={field} required minLength={4} maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ej. La pantalla no responde al tacto" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#55555D]">Cuéntanos qué ocurrió
            <textarea className={field + ' min-h-28 resize-y'} required minLength={10} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe el problema, cuándo comenzó y qué necesitas que revisemos." />
          </label>
          <button disabled={saving} className="min-h-11 rounded-xl bg-[#0071E3] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Registrando…' : 'Crear ticket de soporte'}</button>
        </form>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-[#242830]">{isAdmin ? 'Todos los expedientes' : 'Mis solicitudes'}</h3>
            <button type="button" onClick={() => void loadTickets()} className="text-xs font-semibold text-[#0066CC]">Actualizar</button>
          </div>
          {loading ? <p className="py-6 text-sm text-[#686B72]">Cargando expedientes…</p>
            : tickets.length === 0 ? <p className="py-6 text-sm text-[#686B72]">{isAdmin ? 'Todavía no hay tickets.' : 'Todavía no has abierto solicitudes.'}</p>
            : <div className="mt-3 flex max-h-[520px] flex-col gap-2 overflow-y-auto">
              {tickets.map((ticket) => <button key={ticket.id} type="button" onClick={() => { setSelectedId(ticket.id); setStatus(ticket.status); setResolution(ticket.resolution_summary || ''); }} className={`rounded-xl border p-3 text-left transition ${selected?.id === ticket.id ? 'border-[#0071E3] bg-[#F3F8FE]' : 'border-[#E5E5EA] hover:bg-[#F8F8FA]'}`}>
                <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold">{ticket.ticket_number}</span><span className="rounded-full bg-[#F0F1F3] px-2 py-1 text-[10px] font-semibold">{STATUS_LABELS[ticket.status] || ticket.status}</span></div>
                <p className="mt-2 text-sm font-semibold text-[#242830]">{ticket.subject}</p>
                {isAdmin && <p className="mt-1 text-xs text-[#686B72]">{ticket.customer_name_snapshot} · {ticket.customer_email_snapshot}</p>}
                <p className="mt-1 text-xs text-[#686B72]">{CATEGORY_LABELS[ticket.category] || ticket.category} · {dateLabel(ticket.created_at)}</p>
              </button>)}
            </div>}
        </div>

        <div className="min-w-0 rounded-2xl border border-[#E5E5EA] p-4 sm:p-5">
          {!selected ? <p className="text-sm text-[#686B72]">Selecciona un expediente para consultar su conversación.</p> : <>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5E5EA] pb-3">
              <div><p className="font-mono text-xs text-[#686B72]">{selected.ticket_number}</p><h3 className="mt-1 font-semibold text-[#242830]">{selected.subject}</h3><p className="mt-1 text-xs text-[#686B72]">{CATEGORY_LABELS[selected.category] || selected.category}</p></div>
              <span className="rounded-full bg-[#F0F1F3] px-2.5 py-1 text-xs font-semibold">{STATUS_LABELS[selected.status] || selected.status}</span>
            </div>
            {isAdmin && <div className="mt-3 rounded-xl bg-[#F5F5F7] p-3 text-xs leading-5 text-[#55555D]">
              <p><strong>Cliente:</strong> {selected.customer_name_snapshot} · {selected.customer_email_snapshot} · {selected.customer_phone_snapshot || 'Sin teléfono'}</p>
              {selected.order_snapshot && <p className="mt-1"><strong>Pedido:</strong> {selected.order_snapshot.orderNumber} · Total {new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(selected.order_snapshot.total || 0))} · Entrega {new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(selected.order_snapshot.shippingCost || 0))} · {selected.order_snapshot.status}</p>}
            </div>}
            <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto">
              <div className="rounded-xl bg-[#F5F5F7] p-3"><p className="text-[10px] font-bold uppercase text-[#777982]">Mensaje inicial · {dateLabel(selected.created_at)}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#333740]">{selected.customer_message}</p></div>
              {(selected.messages || []).map((entry) => <div key={entry.id} className={`rounded-xl p-3 ${entry.author_role === 'admin' ? 'bg-[#EDF5FF]' : 'bg-[#F5F5F7]'}`}><p className="text-[10px] font-bold uppercase text-[#777982]">{entry.author_role === 'admin' ? 'Tapachula Store' : 'Cliente'} · {dateLabel(entry.created_at)}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#333740]">{entry.message}</p></div>)}
            </div>
            {isAdmin && <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#55555D]">Estado
                <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(STATUS_LABELS).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#55555D] sm:col-span-2">Resolución interna / resumen de atención
                <textarea className={field + ' min-h-20'} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Registra qué se revisó y cómo se resolvió." />
              </label>
              <button type="button" onClick={() => void updateTicket()} disabled={saving} className="min-h-10 rounded-xl border border-[#D2D2D7] px-4 text-sm font-semibold disabled:opacity-50">Guardar estado y resolución</button>
            </div>}
            {selected.status !== 'closed' && <form onSubmit={sendReply} className="mt-4 flex flex-col gap-2">
              <label className="text-xs font-semibold text-[#55555D]">{isAdmin ? 'Responder al cliente' : 'Agregar información al expediente'}
                <textarea className={field + ' mt-1 min-h-20'} value={reply} onChange={(e) => setReply(e.target.value)} required minLength={1} maxLength={5000} placeholder={isAdmin ? 'Escribe una respuesta clara y personalizada…' : 'Agrega detalles o responde a lo que te solicitamos…'} />
              </label>
              <button disabled={saving} className="min-h-10 rounded-xl bg-[#1D1D1F] px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Enviando…' : 'Enviar mensaje'}</button>
            </form>}
          </>}
        </div>
      </div>
    </section>
  );
}
