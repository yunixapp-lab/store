import React, { useEffect, useState } from 'react';
import { AuthSession } from '../types';

type HistoryEntry = {
  id: string; subject_role: string; subject_name?: string | null; history_type: string;
  item_label: string; quantity: number; amount: string | number; occurred_at: string;
  verification_type: string;
};
type HistoryData = {
  byModel?: Array<{ model: string; total_units: number; weekly_units: number; monthly_units: number }>;
  accounts?: Array<{ id: string; full_name: string; email: string; role: string }>;
  summary: {
    total_records: number; total_amount: string | number;
    weekly_records: number; weekly_amount: string | number;
    monthly_records: number; monthly_amount: string | number;
    purchases: number; repairs: number; parts_sold: number;
  };
  entries: HistoryEntry[];
};

const money = (value: string | number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));

export function AccountHistoryPanel({ session, admin = false }: { session: AuthSession; admin?: boolean }) {
  const [data, setData] = useState<HistoryData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const query = new URLSearchParams();
        if (admin && roleFilter) query.set('role', roleFilter);
        if (admin && accountFilter) query.set('userId', accountFilter);
        const suffix = query.toString() ? '?' + query.toString() : '';
        const response = await fetch((admin ? '/api/admin/account-history' : '/api/account/history') + suffix, {
          headers: { Authorization: 'Bearer ' + session.token },
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'No se pudo cargar el historial.');
        if (active) setData(result);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    window.addEventListener('account-history-refresh', load);
    return () => { active = false; window.removeEventListener('account-history-refresh', load); };
  }, [admin, session.token, roleFilter, accountFilter]);

  const summary = data?.summary;
  const title = admin ? 'Historial maestro de operaciones'
    : session.role === 'supplier' ? 'Historial de piezas vendidas'
    : session.role === 'technician' ? 'Historial de reparaciones'
    : 'Historial de compras y reparaciones';

  return (
    <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-[#1D1D1F]">{title}</h2>
        <p className="mt-1 text-sm text-[#6E6E73]">{admin ? 'Vista global de los registros verificados de clientes, técnicos y proveedores.' : 'Registro privado generado por operaciones confirmadas. No se puede editar ni eliminar desde este panel.'}</p>
      </div>
      {admin && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-[#55555D]">Filtrar por perfil
            <select className="min-h-10 rounded-xl border border-[#D2D2D7] bg-white px-3 text-sm" value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setAccountFilter(''); }}>
              <option value="">Todos los perfiles</option>
              <option value="customer">Clientes</option>
              <option value="technician">Técnicos</option>
              <option value="supplier">Proveedores</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-[#55555D]">Consultar una cuenta
            <select className="min-h-10 rounded-xl border border-[#D2D2D7] bg-white px-3 text-sm" value={accountFilter} onChange={event => setAccountFilter(event.target.value)}>
              <option value="">Todas las cuentas</option>
              {(data?.accounts || []).filter(account => !roleFilter || account.role === roleFilter).map(account => (
                <option key={account.id} value={account.id}>{account.full_name} · {account.role} · {account.email}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {loading && <p className="text-sm text-[#6E6E73]">Cargando historial…</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!loading && summary && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl bg-[#F5F5F7] p-3"><p className="text-xs text-[#6E6E73]">Últimos 7 días</p><p className="mt-1 text-lg font-semibold text-[#1D1D1F]">{summary.weekly_records}</p><p className="text-xs text-[#6E6E73]">{money(summary.weekly_amount)}</p></div>
            <div className="rounded-xl bg-[#F5F5F7] p-3"><p className="text-xs text-[#6E6E73]">Este mes</p><p className="mt-1 text-lg font-semibold text-[#1D1D1F]">{summary.monthly_records}</p><p className="text-xs text-[#6E6E73]">{money(summary.monthly_amount)}</p></div>
            <div className="rounded-xl bg-[#F5F5F7] p-3"><p className="text-xs text-[#6E6E73]">Registros totales</p><p className="mt-1 text-lg font-semibold text-[#1D1D1F]">{summary.total_records}</p><p className="text-xs text-[#6E6E73]">Historial acumulado</p></div>
            <div className="rounded-xl bg-[#F5F5F7] p-3"><p className="text-xs text-[#6E6E73]">{admin ? 'Importe registrado' : session.role === 'supplier' ? 'Piezas vendidas' : 'Actividad registrada'}</p><p className="mt-1 text-lg font-semibold text-[#1D1D1F]">{admin ? money(summary.total_amount) : session.role === 'supplier' ? summary.parts_sold : session.role === 'technician' ? summary.repairs : summary.purchases + summary.repairs}</p><p className="text-xs text-[#6E6E73]">{admin ? 'MXN · suma global' : session.role === 'supplier' ? 'Unidades verificadas' : session.role === 'technician' ? 'Servicios registrados' : 'Compras y reparaciones'}</p></div>
          </div>
          {(session.role === 'supplier' || (admin && (roleFilter === 'supplier' || data?.accounts?.some(account => account.id === accountFilter && account.role === 'supplier')))) && (data.byModel || []).length > 0 && (
            <div className="mt-5">
              <h3 className="mb-3 text-sm font-semibold text-[#303038]">Piezas vendidas por modelo</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[440px] text-left text-sm">
                  <thead><tr className="border-b border-[#E5E5EA] text-xs text-[#6E6E73]"><th className="py-2 pr-3 font-medium">Modelo / pieza</th><th className="py-2 px-2 text-right font-medium">Total</th><th className="py-2 px-2 text-right font-medium">7 días</th><th className="py-2 pl-2 text-right font-medium">Este mes</th></tr></thead>
                  <tbody>{data.byModel.map(item => <tr key={item.model} className="border-b border-[#F0F0F2] last:border-0"><td className="py-3 pr-3 font-medium text-[#1D1D1F]">{item.model}</td><td className="py-3 px-2 text-right tabular-nums">{item.total_units}</td><td className="py-3 px-2 text-right tabular-nums">{item.weekly_units}</td><td className="py-3 pl-2 text-right tabular-nums">{item.monthly_units}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}
          <div className="mt-5">
            <h3 className="mb-3 text-sm font-semibold text-[#303038]">Movimientos recientes</h3>
            {data.entries.length === 0 ? <p className="rounded-xl bg-[#F5F5F7] px-4 py-5 text-sm text-[#6E6E73]">Todavía no existen movimientos verificados para este historial.</p> : (
              <div className="divide-y divide-[#E5E5EA]">
                {data.entries.map(entry => (
                  <article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1D1D1F]">{entry.item_label}</p>
                      <p className="mt-1 text-xs text-[#6E6E73]">{admin ? (entry.subject_name || entry.subject_role) + ' · ' : ''}{entry.history_type === 'part_sale' ? 'Venta de piezas' : entry.history_type === 'repair' ? 'Reparación' : 'Compra'} · {new Date(entry.occurred_at).toLocaleDateString('es-MX')}</p>
                      {entry.history_type === 'part_sale' && <p className="mt-1 text-xs text-[#6E6E73]">{entry.quantity} piezas</p>}
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-[#1D1D1F]">{money(entry.amount)}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
