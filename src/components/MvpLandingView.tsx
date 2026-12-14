import React from 'react';
import { ArrowRight, BatteryFull, CalendarClock, MonitorSmartphone, ShoppingBag, Smartphone, Wrench } from 'lucide-react';
import { REPAIR_SERVICE_OPTIONS } from './MvpRepairBookingView';
import type { RepairServiceId } from './MvpRepairBookingView';
import { INITIAL_STORE_CONFIG } from '../data/initialStore';

const iconFor = (icon: string) => {
  if (icon === 'screen') return <MonitorSmartphone className="h-7 w-7" strokeWidth={1.6} />;
  if (icon === 'backglass') return <Smartphone className="h-7 w-7" strokeWidth={1.6} />;
  if (icon === 'battery') return <BatteryFull className="h-7 w-7" strokeWidth={1.6} />;
  return <Wrench className="h-7 w-7" strokeWidth={1.6} />;
};

export function MvpLandingView({
  onOpenAccount,
  serviceCartCount,
  onAddService,
  onOpenCart,
}: {
  onOpenAccount: () => void;
  serviceCartCount: number;
  onAddService: (id: RepairServiceId) => void;
  onOpenCart: () => void;
}) {
  const storeAddress = INITIAL_STORE_CONFIG.storeOriginAddress;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${INITIAL_STORE_CONFIG.storeOriginLatitude},${INITIAL_STORE_CONFIG.storeOriginLongitude}`;

  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 pb-8">
    <section className="overflow-hidden rounded-[28px] bg-[#17212B] px-6 py-10 text-white sm:px-10 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-white/65">Servicio técnico local · Tapachula, Chiapas</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-[-.045em] sm:text-6xl">Reparamos tu iPhone. Reserva tu visita y llega con todo listo.</h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-white/75">Elige los servicios que necesita tu equipo, solicita día y hora, y recibe una cotización antes de autorizar el trabajo. El anticipo de reserva se acredita a tu reparación.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={onOpenCart} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#17212B] transition hover:bg-white/90">Ver mi bolsa{serviceCartCount > 0 ? ` · ${serviceCartCount}` : ''}<ArrowRight className="h-4 w-4" /></button>
        <button type="button" onClick={onOpenAccount} className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Mi cuenta</button>
      </div>
    </section>

    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#8A1738]">Servicios disponibles</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#1D1D1F]">¿Qué necesita tu iPhone?</h2><p className="mt-1 text-sm text-[#6E6E73]">Puedes agregar más de un servicio para el mismo equipo.</p></div>
        <button type="button" onClick={onOpenCart} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#D2D2D7] bg-white px-4 py-2 text-sm font-semibold text-[#1D1D1F]">Bolsa <ShoppingBag className="h-4 w-4" />{serviceCartCount}</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {REPAIR_SERVICE_OPTIONS.map(item => <article key={item.id} className="flex min-h-[220px] flex-col rounded-2xl border border-[#E5E5EA] bg-white p-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#81143D]">{iconFor(item.icon)}</div>
          <h3 className="mt-4 text-lg font-semibold text-[#1D1D1F]">{item.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-6 text-[#6E6E73]">{item.description}</p>
          <button type="button" onClick={() => onAddService(item.id)} className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:border-[#81143D] hover:text-[#81143D]">Agregar a bolsa <ArrowRight className="h-4 w-4" /></button>
        </article>)}
      </div>
    </section>

    <section className="grid gap-4 sm:grid-cols-3">
      {[
        ['01','Arma tu solicitud','Elige los servicios y dinos qué modelo de iPhone tienes.'],
        ['02','Aparta día y hora','Solicita una visita con un anticipo que se descuenta de la reparación. Confirmamos el horario al validar el pago.'],
        ['03','Recibe tu cotización','Revisamos el equipo, confirmamos la pieza y mano de obra, y tú decides si autorizas.'],
      ].map(([number,title,description])=><article key={number} className="rounded-2xl border border-[#E5E5EA] bg-white p-5"><p className="text-xs font-bold tracking-[.16em] text-[#8A1738]">{number}</p><h2 className="mt-3 text-lg font-semibold text-[#1D1D1F]">{title}</h2><p className="mt-2 text-sm leading-6 text-[#6E6E73]">{description}</p></article>)}
    </section>

    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-[#81143D]" /><h2 className="text-lg font-semibold text-[#1D1D1F]">Reserva de visita y pago</h2></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#F5F7FA] p-4"><p className="font-semibold text-[#1D1D1F]">Anticipo de reserva</p><p className="mt-1 text-sm leading-5 text-[#6E6E73]">Se paga por transferencia y se descuenta de la reparación. La fecha se confirma cuando verificamos el depósito y la disponibilidad.</p></div>
        <div className="rounded-xl bg-[#F5F7FA] p-4"><p className="font-semibold text-[#1D1D1F]">Saldo de la reparación</p><p className="mt-1 text-sm leading-5 text-[#6E6E73]">Después de recibir la cotización, puedes elegir transferencia o pago contra entrega del equipo reparado.</p></div>
      </div>
      <p className="mt-4 text-xs leading-5 text-[#777780]">No transfieras hasta recibir los datos bancarios oficiales de Tapachula Store. La referencia se valida manualmente.</p>
    </section>

    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#8A1738]">Atención presencial</p><h2 className="mt-2 text-lg font-semibold text-[#1D1D1F]">Puedes acudir al taller</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#6E6E73]">{storeAddress}</p></div>
        <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-[#D2D2D7] px-5 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:bg-[#F5F5F7]">Cómo llegar</a>
      </div>
    </section>
  </div>;
}
