import React, { useEffect, useState } from 'react';

type Settings = {
  enabled: boolean;
  reservation_fee_mxn: number | string;
  min_notice_hours: number;
  max_advance_days: number;
};

const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 text-sm text-[#1D1D1F] outline-none focus:border-[#8A1738] focus:ring-2 focus:ring-[#8A1738]/10';
const label = 'flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';
const button = 'inline-flex min-h-10 items-center justify-center rounded-xl bg-[#81143D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#68102F] disabled:opacity-50';

export function MvpRepairBookingSettingsPanel() {
  const [fee, setFee] = useState('0');
  const [enabled, setEnabled] = useState(false);
  const [minNoticeHours, setMinNoticeHours] = useState('24');
  const [maxAdvanceDays, setMaxAdvanceDays] = useState('30');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/repair-booking/settings', { credentials: 'same-origin', cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'No se pudo cargar la configuración de citas.');
        return data.settings as Settings;
      })
      .then(value => {
        if (cancelled || !value) return;
        setEnabled(Boolean(value.enabled));
        setFee(String(value.reservation_fee_mxn ?? 0));
        setMinNoticeHours(String(value.min_notice_hours ?? 24));
        setMaxAdvanceDays(String(value.max_advance_days ?? 30));
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'No se pudo cargar la configuración.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/repair-booking/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          reservationFeeMxn: Number(fee),
          minNoticeHours: Number(minNoticeHours),
          maxAdvanceDays: Number(maxAdvanceDays),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo guardar la configuración.');
      setNotice(data.message || 'Configuración guardada.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar la configuración.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
    <div className="mb-4">
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#8A1738]">Agenda y anticipo</p>
      <h2 className="mt-1 text-lg font-semibold">Cuota para reservar una visita</h2>
      <p className="mt-1 text-sm leading-6 text-[#6E6E73]">El anticipo se acredita al total de la reparación. La cita queda confirmada solo después de verificar la transferencia y revisar la disponibilidad.</p>
    </div>
    {loading ? <p className="text-sm text-[#6E6E73]">Cargando configuración…</p> : <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <label className={label}>Anticipo de reserva (MXN)
        <input className={field} type="number" min="0.01" max="5000" step="0.01" value={fee} onChange={event => setFee(event.target.value)} required />
      </label>
      <label className={label}>Anticipación mínima (horas)
        <input className={field} type="number" min="1" max="168" step="1" value={minNoticeHours} onChange={event => setMinNoticeHours(event.target.value)} required />
      </label>
      <label className={label}>Días máximos para agendar
        <input className={field} type="number" min="1" max="180" step="1" value={maxAdvanceDays} onChange={event => setMaxAdvanceDays(event.target.value)} required />
      </label>
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#E5E5EA] px-3.5 text-sm font-medium text-[#33333A]">
        <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} className="h-4 w-4 accent-[#81143D]" />
        Habilitar reservas con anticipo
      </label>
      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs leading-5 text-[#777780]">No se muestra CLABE ni se simula ningún cobro. El cliente debe esperar las instrucciones bancarias oficiales y el administrador registra la referencia tras comprobar el abono.</p>
        <button className={button} disabled={busy}>{busy ? 'Guardando…' : 'Guardar configuración'}</button>
      </div>
    </form>}
    {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 rounded-xl bg-[#F0FDF4] px-3 py-2 text-sm text-[#166534]">{notice}</p>}
  </section>;
}
