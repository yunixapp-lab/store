import React from 'react';
import { INITIAL_STORE_CONFIG } from '../data/initialStore';

export function MvpLandingView({onOpenAccount}:{onOpenAccount:()=>void}) {
  const storeAddress = INITIAL_STORE_CONFIG.storeOriginAddress;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${INITIAL_STORE_CONFIG.storeOriginLatitude},${INITIAL_STORE_CONFIG.storeOriginLongitude}`;

  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 pb-8">
    <section className="overflow-hidden rounded-[28px] bg-[#17212B] px-6 py-10 text-white sm:px-10 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-white/65">Servicio local · Tapachula, Chiapas</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-[-.045em] sm:text-6xl">Tu iPhone en buenas manos. Tu reparación bajo control.</h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-white/75">Cuéntanos qué le sucede a tu equipo. Recibirás una cotización antes de autorizar el trabajo y podrás consultar su avance desde tu cuenta.</p>
      <button type="button" onClick={onOpenAccount} className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#17212B] transition hover:bg-white/90">Solicitar reparación</button>
    </section>
    <section className="grid gap-4 sm:grid-cols-3">
      {[
        ['01','Describe la falla','Indica el modelo de tu iPhone y qué problema presenta.'],
        ['02','Revisa tu cotización','El administrador prepara el precio de la pieza y la mano de obra. Tú decides si aceptas.'],
        ['03','Sigue tu reparación','Un técnico asignado valida la entrega, realiza el trabajo y actualiza el estado.'],
      ].map(([number,title,description])=><article key={number} className="rounded-2xl border border-[#E5E5EA] bg-white p-5"><p className="text-xs font-bold tracking-[.16em] text-[#8A1738]">{number}</p><h2 className="mt-3 text-lg font-semibold text-[#1D1D1F]">{title}</h2><p className="mt-2 text-sm leading-6 text-[#6E6E73]">{description}</p></article>)}
    </section>
    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-[#1D1D1F]">Dos formas de pago</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#F5F7FA] p-4"><p className="font-semibold text-[#1D1D1F]">Transferencia SPEI por STP</p><p className="mt-1 text-sm leading-5 text-[#6E6E73]">El pago se mantiene pendiente hasta que Tapachula Store verifique el depósito.</p></div>
        <div className="rounded-xl bg-[#F5F7FA] p-4"><p className="font-semibold text-[#1D1D1F]">Pago contra entrega</p><p className="mt-1 text-sm leading-5 text-[#6E6E73]">Pagas al recibir el equipo reparado y confirmar la entrega desde tu cuenta.</p></div>
      </div>
      <p className="mt-4 text-xs leading-5 text-[#777780]">Atención inicial limitada a Tapachula. Las reparaciones, cotizaciones y pagos se coordinan directamente con Tapachula Store.</p>
    </section>
    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#8A1738]">Atención presencial</p>
          <h2 className="mt-2 text-lg font-semibold text-[#1D1D1F]">También puedes visitarnos</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6E6E73]">{storeAddress}</p>
        </div>
        <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-[#D2D2D7] px-5 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:bg-[#F5F5F7]">Cómo llegar</a>
      </div>
    </section>
  </div>;
}
