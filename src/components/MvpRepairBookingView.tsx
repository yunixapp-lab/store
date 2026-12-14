import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BatteryFull, CalendarClock, CheckCircle2, ClipboardList, MonitorSmartphone, Plus, Smartphone, Trash2, Wrench } from 'lucide-react';

export type RepairServiceId = 'screen' | 'backglass' | 'battery' | 'diagnosis';

export const REPAIR_SERVICE_OPTIONS: Array<{
  id: RepairServiceId;
  title: string;
  description: string;
  detail: string;
  icon: 'screen' | 'backglass' | 'battery' | 'diagnosis';
}> = [
  { id: 'screen', title: 'Cambio de pantalla', description: 'Pantalla rota, manchas, líneas o touch que no responde.', detail: 'El tipo de pantalla y el precio se confirman después de revisar tu modelo.', icon: 'screen' },
  { id: 'backglass', title: 'Cambio de tapa trasera', description: 'Cristal trasero quebrado o tapa dañada.', detail: 'Validamos color, acabado y compatibilidad antes de cotizar.', icon: 'backglass' },
  { id: 'battery', title: 'Cambio de batería', description: 'Poca duración, apagados o batería degradada.', detail: 'La batería adecuada y su costo se confirman en la cotización.', icon: 'battery' },
  { id: 'diagnosis', title: 'Diagnóstico general', description: 'No sabes cuál es la falla o necesitas revisión.', detail: 'El técnico revisará el equipo y te explicaremos el diagnóstico.', icon: 'diagnosis' },
];

type BookingConfig = {
  enabled: boolean;
  reservationFeeMxn: number;
  minNoticeHours: number;
  maxAdvanceDays: number;
  reservationFeeCredit: boolean;
};

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#81143D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#68102F] disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#D2D2D7] bg-white px-4 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:bg-[#F5F5F7]';
const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] outline-none focus:border-[#8A1738] focus:ring-2 focus:ring-[#8A1738]/10';
const label = 'flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';

function mxn(value: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
}

function iconFor(icon: string) {
  if (icon === 'screen') return <MonitorSmartphone className="h-6 w-6" strokeWidth={1.6} />;
  if (icon === 'backglass') return <Smartphone className="h-6 w-6" strokeWidth={1.6} />;
  if (icon === 'battery') return <BatteryFull className="h-6 w-6" strokeWidth={1.6} />;
  return <Wrench className="h-6 w-6" strokeWidth={1.6} />;
}

function localDateTimeValue(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function MvpRepairBookingView({
  mode,
  services,
  isSignedIn,
  onRemove,
  onAddMore,
  onOpenAccount,
  onCreated,
}: {
  mode: 'cart' | 'checkout';
  services: RepairServiceId[];
  isSignedIn: boolean;
  onRemove: (id: RepairServiceId) => void;
  onAddMore: () => void;
  onOpenAccount: () => void;
  onCreated: () => void;
}) {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(mode === 'checkout');
  const [deviceModel, setDeviceModel] = useState('');
  const [issue, setIssue] = useState('');
  const [phone, setPhone] = useState('');
  const [appointmentAt, setAppointmentAt] = useState(localDateTimeValue(new Date(Date.now() + 48 * 60 * 60 * 1000)));
  const [paymentMode, setPaymentMode] = useState<'prepaid' | 'cash_on_delivery'>('prepaid');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (mode !== 'checkout') return;
    let cancelled = false;
    fetch('/api/repair-booking/config', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'No se pudo consultar la agenda.');
        return data as BookingConfig;
      })
      .then(value => { if (!cancelled) setConfig(value); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'No se pudo consultar la agenda.'); })
      .finally(() => { if (!cancelled) setConfigLoading(false); });
    return () => { cancelled = true; };
  }, [mode]);

  const selectedServices = useMemo(
    () => REPAIR_SERVICE_OPTIONS.filter(item => services.includes(item.id)),
    [services]
  );
  const minAppointment = config
    ? localDateTimeValue(new Date(Date.now() + config.minNoticeHours * 60 * 60 * 1000))
    : localDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const maxAppointment = config
    ? localDateTimeValue(new Date(Date.now() + config.maxAdvanceDays * 24 * 60 * 60 * 1000))
    : undefined;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!isSignedIn) { onOpenAccount(); return; }
    if (!config?.enabled) {
      setError('La agenda con anticipo todavía no está habilitada. El administrador debe configurar la cuota de reserva.');
      return;
    }
    if (services.length === 0) {
      setError('Agrega al menos un servicio a tu bolsa.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const requestedAppointmentAt = new Date(appointmentAt);
      if (!Number.isFinite(requestedAppointmentAt.getTime())) throw new Error('Selecciona una fecha y hora válidas.');
      const response = await fetch('/api/customer/repair-orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceModel,
          issue,
          phone,
          paymentMode,
          services,
          requestedAppointmentAt: requestedAppointmentAt.toISOString(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.order) throw new Error(data.error || 'No se pudo registrar la solicitud de cita.');
      setNotice(data.message || 'Solicitud recibida.');
      onCreated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo registrar la solicitud.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'cart') {
    return <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-10">
      <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#8A1738]">Reserva de servicio</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Tu bolsa de reparaciones</h1><p className="mt-2 text-sm leading-6 text-[#6E6E73]">Selecciona los trabajos que necesitas para un mismo iPhone. No estás comprando una refacción; estás preparando una visita al taller.</p></header>
      {selectedServices.length === 0 ? <section className="rounded-2xl border border-dashed border-[#D2D2D7] bg-white p-7 text-center"><ShoppingBagFallback /><h2 className="mt-3 font-semibold">Tu bolsa está vacía</h2><p className="mt-1 text-sm text-[#6E6E73]">Agrega el servicio que necesita tu equipo para comenzar.</p><button className={button + ' mt-4'} onClick={onAddMore}>Elegir servicio</button></section>
        : <section className="rounded-2xl border border-[#E5E5EA] bg-white p-4 sm:p-6">
          <div className="grid gap-3">{selectedServices.map(item => <article key={item.id} className="flex items-start gap-3 rounded-xl border border-[#E5E5EA] p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#81143D]">{iconFor(item.icon)}</span>
            <div className="min-w-0 flex-1"><h2 className="font-semibold">{item.title}</h2><p className="mt-1 text-sm leading-5 text-[#6E6E73]">{item.description}</p><p className="mt-1 text-xs leading-5 text-[#777780]">{item.detail}</p></div>
            <button type="button" onClick={() => onRemove(item.id)} aria-label={'Quitar ' + item.title} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#777780] hover:bg-[#F5F5F7] hover:text-[#81143D]"><Trash2 className="h-4 w-4" /></button>
          </article>)}</div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
            <button className={secondary} onClick={onAddMore}><Plus className="h-4 w-4" />Agregar otro servicio</button>
            <button className={button} onClick={() => { window.history.pushState(null,'','/envio'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo({top:0,behavior:'smooth'}); }}>Elegir fecha de visita<ArrowRight className="h-4 w-4" /></button>
          </div>
        </section>}
    </div>;
  }

  return <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-10">
    <header className="flex items-center gap-3"><CalendarClock className="h-7 w-7 text-[#81143D]" /><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#8A1738]">Agenda tu visita</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Programa cuándo vienes</h1></div></header>
    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
      <div className="mb-4"><h2 className="font-semibold">Servicios seleccionados</h2><div className="mt-2 flex flex-wrap gap-2">{selectedServices.map(item => <span key={item.id} className="rounded-full bg-[#F5F7FA] px-3 py-1.5 text-xs font-medium text-[#41414A]">{item.title}</span>)}</div></div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Modelo de iPhone<input className={field} value={deviceModel} onChange={event => setDeviceModel(event.target.value)} placeholder="Ej. iPhone 13 Pro" minLength={3} maxLength={100} required /></label>
        <label className={label}>Teléfono de contacto<input className={field} value={phone} onChange={event => setPhone(event.target.value)} placeholder="Número para coordinar contigo" maxLength={30} /></label>
        <label className={label + ' sm:col-span-2'}>¿Qué le sucede a tu equipo?<textarea className={field + ' min-h-24 py-3'} value={issue} onChange={event => setIssue(event.target.value)} placeholder="Ej. Se quebró la pantalla y el touch no responde." minLength={5} maxLength={1000} required /></label>
        <label className={label + ' sm:col-span-2'}>Día y hora en que deseas acudir<input className={field} type="datetime-local" value={appointmentAt} onChange={event => setAppointmentAt(event.target.value)} min={minAppointment} max={maxAppointment} required /><span className="text-xs font-normal leading-5 text-[#777780]">Es una solicitud de horario. Tapachula Store confirmará la disponibilidad después de verificar el anticipo.</span></label>
        <label className={label + ' sm:col-span-2'}>¿Cómo pagarás el saldo de la reparación?
          <select className={field} value={paymentMode} onChange={event => setPaymentMode(event.target.value as 'prepaid' | 'cash_on_delivery')}>
            <option value="prepaid">Transferencia bancaria (STP), después de la cotización</option>
            <option value="cash_on_delivery">Pago contra entrega del equipo reparado</option>
          </select>
        </label>
        <div className="sm:col-span-2 rounded-xl border border-[#E8D6B0] bg-[#FFF9EF] p-4">
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#76572C]">Anticipo para reservar</p>
          {configLoading ? <p className="mt-1 text-sm text-[#76572C]">Consultando importe…</p>
            : config?.enabled ? <><p className="mt-1 text-2xl font-bold text-[#1D1D1F] tabular-nums">{mxn(config.reservationFeeMxn)}</p><p className="mt-1 text-xs leading-5 text-[#76572C]">Se paga por transferencia y se descuenta del total de tu reparación. No se confirma la cita hasta verificar el depósito y la disponibilidad.</p></>
            : <p className="mt-1 text-sm leading-5 text-[#76572C]">La cuota de reserva aún no está configurada por el administrador. Puedes conservar tu selección en la bolsa; la reserva se habilitará cuando se publique el importe.</p>}
        </div>
        {!isSignedIn && <div className="sm:col-span-2 rounded-xl bg-[#F5F7FA] p-4"><p className="text-sm font-semibold">Inicia sesión para solicitar tu visita</p><p className="mt-1 text-xs text-[#6E6E73]">Tu selección seguirá guardada en la bolsa.</p><button type="button" className={secondary + ' mt-3'} onClick={onOpenAccount}>Iniciar sesión o crear cuenta</button></div>}
        {error && <p role="alert" className="sm:col-span-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="sm:col-span-2 rounded-xl bg-[#F0FDF4] px-3 py-2 text-sm text-[#166534]">{notice}</p>}
        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
          <button type="button" className={secondary} onClick={() => { window.history.pushState(null,'','/carrito'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo({top:0,behavior:'smooth'}); }}><ArrowLeft className="h-4 w-4" />Volver a la bolsa</button>
          <button className={button} disabled={busy || configLoading || !config?.enabled || !isSignedIn || services.length === 0}>{busy ? 'Registrando…' : 'Solicitar y apartar visita'}<ArrowRight className="h-4 w-4" /></button>
        </div>
      </form>
    </section>
    <p className="text-xs leading-5 text-[#777780]">Dirección del taller: Quinceava Avenida Sur, Los Naranjos, colonia 16 de Septiembre, C.P. 30705, Tapachula, Chiapas.</p>
  </div>;
}

function ShoppingBagFallback() {
  return <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F7FA] text-[#81143D]"><ClipboardList className="h-6 w-6" /></div>;
}
