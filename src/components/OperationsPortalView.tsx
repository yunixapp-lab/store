import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';

type StaffMember = {
  id: string; email: string; full_name: string; phone?: string;
  role: 'technician' | 'supplier'; business_name?: string;
  specialties?: string[]; is_active: boolean;
};
type RepairOrder = {
  id: string; order_number: string; device_model: string; reported_issue: string;
  service_description: string; part_quality: string; parts_amount: string | number;
  labor_amount: string | number; total_amount: string | number;
  status: string; payment_status: string; created_at: string;
  customer_name: string; customer_email: string; technician_name?: string;
  supplier_name?: string; part_status?: string;
};
type Obligation = {
  id: string; repair_order_id: string; order_number: string;
  payee_role: string; amount: string | number; status: string;
  payee_name: string; business_name?: string; part_status?: string;
};
type Workspace = {
  role: string; staff?: StaffMember[]; orders?: RepairOrder[];
  obligations?: Obligation[]; requests?: any[];
};

const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 text-sm text-[#1D1D1F] outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15';
const label = 'flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';
const button = 'inline-flex min-h-10 items-center justify-center rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D2D2D7] bg-white px-4 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:bg-[#F5F5F7] disabled:opacity-50';
const card = 'rounded-2xl border border-[#E5E5EA] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.025)]';

function mxn(value: string | number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));
}
function prettyStatus(value: string): string {
  const labels: Record<string, string> = {
    quote_pending: 'Cotización pendiente', awaiting_payment: 'Pendiente de pago',
    paid: 'Pagada', assigned: 'Asignada', repairing: 'En reparación',
    ready: 'Lista para entrega', delivered: 'Entregada', cancelled: 'Cancelada',
    warranty_review: 'Revisión de garantía', requested: 'Solicitada',
    code_issued: 'Código emitido', payment_pending: 'Entrega confirmada · pago pendiente',
    not_requested: 'Sin solicitud', paid_supplier: 'Pagada',
  };
  return labels[value] || value;
}
async function clipboard(value: string): Promise<void> {
  try { await navigator.clipboard.writeText(value); } catch { /* el código permanece visible */ }
}

export function OperationsPortalView({ session, onSignOut }: {
  session: AuthSession; onSignOut: () => void;
}) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ownerCodes, setOwnerCodes] = useState<Record<string, string>>({});
  const [techCodes, setTechCodes] = useState<Record<string, string>>({});
  const [supplierCodes, setSupplierCodes] = useState<Record<string, string>>({});
  const [ownerSupplierCodes, setOwnerSupplierCodes] = useState<Record<string, string>>({});
  const [paymentRefs, setPaymentRefs] = useState<Record<string, string>>({});
  const [assignments, setAssignments] = useState<Record<string, { technicianId: string; technicianAmount: string; supplierId: string; supplierAmount: string; partDescription: string }>>({});

  const request = useCallback(async (path: string, method = 'GET', payload?: unknown) => {
    const response = await fetch(path, {
      method,
      headers: {
        Authorization: 'Bearer ' + session.token,
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
    return data;
  }, [session.token]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await request('/api/operations/workspace');
      setWorkspace(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el panel.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.'); }
    finally { setBusy(false); }
  };

  const createStaff = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      const specialties = String(form.get('specialties') || '').split(',').map(v => v.trim()).filter(Boolean);
      await request('/api/admin/staff', 'POST', {
        role: form.get('role'), name: form.get('name'), email: form.get('email'),
        phone: form.get('phone'), password: form.get('password'),
        businessName: form.get('businessName'), specialties,
      });
      formElement.reset();
      setNotice('La cuenta del integrante del equipo quedó creada.');
      await refresh();
    });
  };

  const createOrder = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await request('/api/admin/repair-orders', 'POST', {
        customerEmail: form.get('customerEmail'),
        deviceModel: form.get('deviceModel'),
        issue: form.get('issue'),
        serviceDescription: form.get('serviceDescription'),
        partQuality: form.get('partQuality'),
        partsAmount: Number(form.get('partsAmount')),
        laborAmount: Number(form.get('laborAmount')),
      });
      formElement.reset();
      setNotice('Cotización creada. El técnico y el proveedor se asignarán después de confirmar el pago.');
      await refresh();
    });
  };

  const confirmCustomerPayment = async (order: RepairOrder) => {
    await run(async () => {
      const reference = paymentRefs[order.id]?.trim();
      if (!reference) throw new Error('Registra la referencia del pago del cliente antes de confirmar.');
      await request('/api/admin/repair-orders/' + order.id + '/confirm-payment', 'POST', {
        paymentReference: reference,
      });
      setNotice('Pago del cliente confirmado. Ahora asigna al técnico y al proveedor.');
      await refresh();
    });
  };

  const assignOrder = async (order: RepairOrder) => {
    await run(async () => {
      const draft = assignments[order.id] || { technicianId: '', technicianAmount: '0', supplierId: '', supplierAmount: '0', partDescription: order.service_description };
      if (!draft.technicianId) throw new Error('Selecciona al técnico que realizará la reparación.');
      const data = await request('/api/admin/repair-orders/' + order.id + '/assign', 'POST', {
        technicianId: draft.technicianId,
        technicianAmount: Number(draft.technicianAmount || 0),
        supplierId: draft.supplierId || null,
        supplierAmount: Number(draft.supplierAmount || 0),
        partDescription: draft.partDescription,
      });
      setOwnerCodes(prev => ({ ...prev, [order.id]: data.customerCodeA }));
      setNotice('Orden asignada. Comparte el código A con el cliente para que lo presente al técnico.');
      await refresh();
    });
  };

  const rotateCustomerCode = async (order: RepairOrder) => {
    await run(async () => {
      const data = await request('/api/admin/repair-orders/' + order.id + '/rotate-code-a', 'POST', {});
      setOwnerCodes(prev => ({ ...prev, [order.id]: data.customerCodeA }));
      setNotice('Se emitió un nuevo código A. El anterior quedó invalidado.');
    });
  };

  const loadSupplierCode = async (obligation: Obligation) => {
    await run(async () => {
      const data = await request('/api/admin/payment-obligations/' + obligation.id + '/supplier-code');
      setOwnerSupplierCodes(prev => ({ ...prev, [obligation.id]: data.supplierCodeB }));
      setNotice('Código B consultado para ' + obligation.order_number + '. Usa este mismo código al registrar el pago del proveedor.');
    });
  };

  const markObligationPaid = async (obligation: Obligation) => {
    await run(async () => {
      const reference = paymentRefs[obligation.id]?.trim();
      const supplierCodeB = ownerSupplierCodes[obligation.id] || '';
      if (!reference) throw new Error('Registra la referencia de la transferencia al proveedor o técnico.');
      if (obligation.payee_role === 'supplier' && !supplierCodeB) throw new Error('Primero consulta el código B correspondiente a esta entrega.');
      await request('/api/admin/payment-obligations/' + obligation.id + '/mark-paid', 'POST', {
        amount: Number(obligation.amount),
        paymentReference: reference,
        supplierCodeB: supplierCodeB || undefined,
        paidAt: new Date().toISOString(),
      });
      setNotice('Pago interno registrado manualmente. La obligación quedó liquidada.');
      await refresh();
    });
  };

  const verifyCustomerCode = async (order: any) => {
    await run(async () => {
      const code = techCodes[order.id]?.trim() || '';
      const data = await request('/api/technician/orders/' + order.id + '/verify-customer-code', 'POST', { code });
      if (data.supplierCodeB) setSupplierCodes(prev => ({ ...prev, [order.id]: data.supplierCodeB }));
      setTechCodes(prev => ({ ...prev, [order.id]: '' }));
      setNotice(data.message || 'Código A validado.');
      await refresh();
    });
  };

  const updateTechStatus = async (orderId: string, status: 'ready') => {
    await run(async () => {
      await request('/api/technician/orders/' + orderId + '/status', 'POST', { status });
      setNotice(status === 'ready' ? 'El equipo quedó marcado como listo para entrega.' : 'El trabajo se marcó en reparación.');
      await refresh();
    });
  };

  const confirmSupplierDelivery = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      const data = await request('/api/supplier/confirm-delivery', 'POST', {
        code: form.get('code'), deliveryReference: form.get('deliveryReference'),
      });
      formElement.reset();
      setNotice(data.message || 'Entrega confirmada. El pago permanece pendiente.');
      await refresh();
    });
  };

  const confirmCustomerDelivery = async (orderId: string) => {
    await run(async () => {
      await request('/api/customer/repair-orders/' + orderId + '/confirm-delivery', 'POST', {});
      setNotice('Recepción confirmada. La orden quedó cerrada.');
      await refresh();
    });
  };

  const heading = session.role === 'admin' ? 'Operación de reparaciones'
    : session.role === 'technician' ? 'Panel de técnico'
    : session.role === 'supplier' ? 'Panel de proveedor'
    : 'Mis reparaciones';

  if (loading && !workspace) {
    return <div className="mx-auto max-w-5xl py-16 text-center text-sm text-[#6E6E73]">Cargando espacio de trabajo…</div>;
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E5EA] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#777780]">Tapachula Store · Área privada</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1D1D1F]">{heading}</h1>
          <p className="mt-1 text-sm text-[#6E6E73]">{session.name} · {session.email}</p>
        </div>
        <button type="button" className={secondary} onClick={onSignOut}>Cerrar sesión</button>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] px-4 py-3 text-sm text-[#174A7A]">{notice}</div>}

      {session.role === 'admin' && (
        <>
          <section className={card}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#1D1D1F]">Registrar integrante</h2>
                <p className="text-sm text-[#6E6E73]">Elige un rol y crea credenciales privadas. Solo el propietario puede hacerlo.</p>
              </div>
            </div>
            <form onSubmit={createStaff} className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className={label}>Tipo de cuenta
                <select name="role" className={field} required>
                  <option value="technician">Técnico</option>
                  <option value="supplier">Proveedor</option>
                </select>
              </label>
              <label className={label}>Nombre o razón social
                <input name="name" className={field} minLength={2} required />
              </label>
              <label className={label}>Correo de acceso
                <input name="email" type="email" className={field} required />
              </label>
              <label className={label}>Teléfono interno
                <input name="phone" className={field} />
              </label>
              <label className={label}>Contraseña temporal (mínimo 12 caracteres)
                <input name="password" type="password" minLength={12} autoComplete="new-password" className={field} required />
              </label>
              <label className={label}>Nombre comercial (proveedores)
                <input name="businessName" className={field} placeholder="Opcional" />
              </label>
              <label className={label + ' md:col-span-2'}>Especialidades o categorías (separadas por coma)
                <input name="specialties" className={field} placeholder="Pantallas, baterías, puertos de carga" />
              </label>
              <div className="md:col-span-2">
                <button className={button} type="submit" disabled={busy}>Crear cuenta privada</button>
              </div>
            </form>
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold text-[#1D1D1F]">Crear cotización de reparación</h2>
            <p className="mb-4 text-sm text-[#6E6E73]">El cliente debe tener una cuenta registrada. El precio al cliente es independiente del costo interno de la pieza.</p>
            <form onSubmit={createOrder} className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className={label}>Correo de la cuenta del cliente
                <input name="customerEmail" type="email" className={field} required />
              </label>
              <label className={label}>Modelo del dispositivo
                <input name="deviceModel" className={field} placeholder="iPhone 15 Pro" required />
              </label>
              <label className={label + ' md:col-span-2'}>Falla reportada
                <textarea name="issue" className={field + ' min-h-20 py-3'} required />
              </label>
              <label className={label + ' md:col-span-2'}>Servicio cotizado
                <input name="serviceDescription" className={field} placeholder="Cambio de pantalla OLED" required />
              </label>
              <label className={label}>Calidad de la pieza
                <select name="partQuality" className={field}>
                  <option>Original</option><option>OEM</option><option>Premium</option><option>Compatible</option><option>Por definir</option>
                </select>
              </label>
              <label className={label}>Costo de pieza al cliente (MXN)
                <input name="partsAmount" type="number" min="0" step="0.01" className={field} required />
              </label>
              <label className={label}>Mano de obra al cliente (MXN)
                <input name="laborAmount" type="number" min="0" step="0.01" className={field} required />
              </label>
              <p className="md:col-span-2 rounded-xl bg-[#F5F5F7] px-3.5 py-3 text-sm text-[#55555D]">
                La asignación del técnico y la reserva de piezas se realizan después de verificar el pago del cliente.
              </p>
              <div className="md:col-span-2">
                <button className={button} type="submit" disabled={busy}>Guardar cotización</button>
              </div>
            </form>
          </section>

          <section className={card}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-semibold text-[#1D1D1F]">Personal y proveedores</h2><p className="text-sm text-[#6E6E73]">Cada integrante solo accede al panel correspondiente a su rol.</p></div>
              <button className={secondary} type="button" onClick={() => void refresh()} disabled={busy}>Actualizar</button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(workspace?.staff || []).map(s => (
                <article className="rounded-xl border border-[#E5E5EA] p-4" key={s.id}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#1D1D1F]">{s.business_name || s.full_name}</p>
                    <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 text-xs text-[#55555D]">{s.role === 'technician' ? 'Técnico' : 'Proveedor'}</span>
                  </div>
                  <p className="mt-1 text-sm text-[#6E6E73]">{s.email}</p>
                  {s.phone && <p className="text-sm text-[#6E6E73]">{s.phone}</p>}
                </article>
              ))}
              {(workspace?.staff || []).length === 0 && <p className="text-sm text-[#6E6E73]">Todavía no hay técnicos ni proveedores registrados.</p>}
            </div>
          </section>

          <section className={card}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-semibold text-[#1D1D1F]">Órdenes de reparación</h2><p className="text-sm text-[#6E6E73]">El propietario conserva visibilidad completa y decide cuándo confirmar el cobro.</p></div>
              <span className="text-sm tabular-nums text-[#6E6E73]">{(workspace?.orders || []).length} órdenes</span>
            </div>
            <div className="flex flex-col gap-3">
              {(workspace?.orders || []).map(order => (
                <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</p><p className="mt-1 font-semibold text-[#1D1D1F]">{order.device_model} · {order.service_description}</p><p className="mt-1 text-sm text-[#6E6E73]">{order.customer_name} · {order.customer_email}</p></div>
                    <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#55555D]">{prettyStatus(order.status)}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-3 xl:grid-cols-6">
                    <div><p className="text-xs text-[#777780]">Pieza cliente</p><p className="font-semibold">{mxn(order.parts_amount)}</p></div>
                    <div><p className="text-xs text-[#777780]">Mano de obra cliente</p><p className="font-semibold">{mxn(order.labor_amount)}</p></div>
                    <div><p className="text-xs text-[#777780]">Pago técnico</p><p className="font-semibold">{mxn(order.technician_amount || 0)}</p></div>
                    <div><p className="text-xs text-[#777780]">Costo proveedor</p><p className="font-semibold">{mxn(order.supplier_amount || 0)}</p></div>
                    <div><p className="text-xs text-[#777780]">Margen bruto</p><p className="font-semibold">{mxn(order.gross_margin ?? Number(order.total_amount) - Number(order.technician_amount || 0) - Number(order.supplier_amount || 0))}</p></div>
                    <div><p className="text-xs text-[#777780]">Total cliente</p><p className="font-semibold">{mxn(order.total_amount)}</p></div>
                  </div>
                  <p className="mt-1 text-xs text-[#6E6E73]">Pago del cliente: {order.payment_status === 'paid' ? 'Confirmado' : 'Pendiente'}</p>
                  <p className="mt-2 text-xs text-[#6E6E73]">Técnico: {order.technician_name || 'Sin asignar'} · Proveedor: {order.supplier_name || 'Sin asignar'} · Pieza: {prettyStatus(order.part_status || 'not_requested')}</p>
                  {order.status === 'awaiting_payment' && order.payment_status === 'unpaid' && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-[#E5E5EA] pt-3 sm:flex-row">
                      <input className={field} placeholder="Referencia del cobro del cliente verificado" value={paymentRefs[order.id] || ''} onChange={e => setPaymentRefs(p => ({ ...p, [order.id]: e.target.value }))} />
                      <button className={button} type="button" disabled={busy} onClick={() => void confirmCustomerPayment(order)}>Confirmar pago y generar código A</button>
                    </div>
                  )}
                  {order.status === 'paid' && order.payment_status === 'paid' && !order.technician_name && (
                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E5E5EA] pt-3 md:grid-cols-2">
                      <label className={label}>Técnico
                        <select className={field} value={assignments[order.id]?.technicianId || ''} onChange={e => setAssignments(prev => ({ ...prev, [order.id]: { technicianId: e.target.value, technicianAmount: prev[order.id]?.technicianAmount || '0', supplierId: prev[order.id]?.supplierId || '', supplierAmount: prev[order.id]?.supplierAmount || '0', partDescription: prev[order.id]?.partDescription || order.service_description } }))}>
                          <option value="">Seleccionar técnico</option>
                          {(workspace?.staff || []).filter(s => s.role === 'technician' && s.is_active).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                        </select>
                      </label>
                      <label className={label}>Proveedor
                        <select className={field} value={assignments[order.id]?.supplierId || ''} onChange={e => setAssignments(prev => ({ ...prev, [order.id]: { technicianId: prev[order.id]?.technicianId || '', technicianAmount: prev[order.id]?.technicianAmount || '0', supplierId: e.target.value, supplierAmount: prev[order.id]?.supplierAmount || '0', partDescription: prev[order.id]?.partDescription || order.service_description } }))}>
                          <option value="">Sin proveedor (pieza propia)</option>
                          {(workspace?.staff || []).filter(s => s.role === 'supplier' && s.is_active).map(s => <option key={s.id} value={s.id}>{s.business_name || s.full_name}</option>)}
                        </select>
                      </label>
                      <label className={label}>Pago al técnico (MXN)
                        <input type="number" min="0" step="0.01" className={field} value={assignments[order.id]?.technicianAmount ?? '0'} onChange={e => setAssignments(prev => ({ ...prev, [order.id]: { technicianId: prev[order.id]?.technicianId || '', technicianAmount: e.target.value, supplierId: prev[order.id]?.supplierId || '', supplierAmount: prev[order.id]?.supplierAmount || '0', partDescription: prev[order.id]?.partDescription || order.service_description } }))} />
                      </label>
                      <label className={label}>Costo de compra al proveedor (MXN)
                        <input type="number" min="0" step="0.01" className={field} value={assignments[order.id]?.supplierAmount ?? '0'} onChange={e => setAssignments(prev => ({ ...prev, [order.id]: { technicianId: prev[order.id]?.technicianId || '', technicianAmount: prev[order.id]?.technicianAmount || '0', supplierId: prev[order.id]?.supplierId || '', supplierAmount: e.target.value, partDescription: prev[order.id]?.partDescription || order.service_description } }))} />
                      </label>
                      <label className={label}>Pieza solicitada
                        <input className={field} value={assignments[order.id]?.partDescription ?? order.service_description} onChange={e => setAssignments(prev => ({ ...prev, [order.id]: { technicianId: prev[order.id]?.technicianId || '', technicianAmount: prev[order.id]?.technicianAmount || '0', supplierId: prev[order.id]?.supplierId || '', supplierAmount: prev[order.id]?.supplierAmount || '0', partDescription: e.target.value } }))} />
                      </label>
                      <div className="md:col-span-2">
                        <button type="button" className={button} disabled={busy} onClick={() => void assignOrder(order)}>Asignar y generar código A</button>
                      </div>
                    </div>
                  )}
                  {ownerCodes[order.id] && (
                    <div className="mt-3 rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] p-3">
                      <p className="text-xs font-semibold text-[#174A7A]">Código A para entregar al cliente · visible solo durante esta sesión</p>
                      <div className="mt-1 flex items-center justify-between gap-3"><strong className="font-mono text-2xl tracking-[0.2em] text-[#1D1D1F]">{ownerCodes[order.id]}</strong><button type="button" className={secondary} onClick={() => void clipboard(ownerCodes[order.id])}>Copiar</button></div>
                      <button type="button" className={secondary + ' mt-3 w-full'} disabled={busy} onClick={() => void rotateCustomerCode(order)}>Generar un nuevo código A</button>
                    </div>
                  )}
                  {order.status === 'assigned' && !ownerCodes[order.id] && (
                    <button type="button" className={secondary + ' mt-3 w-full'} disabled={busy} onClick={() => void rotateCustomerCode(order)}>Generar código A para el cliente</button>
                  )}
                </article>
              ))}
              {(workspace?.orders || []).length === 0 && <p className="text-sm text-[#6E6E73]">Todavía no hay órdenes de reparación.</p>}
            </div>
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold text-[#1D1D1F]">Pagos internos pendientes</h2>
            <p className="mb-4 text-sm text-[#6E6E73]">La confirmación de entrega del proveedor nunca paga automáticamente. Registra el pago aquí cuando tú lo ejecutes.</p>
            <div className="flex flex-col gap-3">
              {(workspace?.obligations || []).map(o => (
                <article key={o.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><p className="font-semibold text-[#1D1D1F]">{o.business_name || o.payee_name}</p><p className="text-xs text-[#6E6E73]">{o.payee_role === 'supplier' ? 'Proveedor' : 'Técnico'} · {o.order_number}</p></div>
                    <strong className="text-lg tabular-nums text-[#1D1D1F]">{mxn(o.amount)}</strong>
                  </div>
                  {o.payee_role === 'supplier' && ['code_issued','payment_pending','paid'].includes(o.part_status || '') && (
                    <div className="mt-3 rounded-xl border border-[#E5E5EA] bg-[#F8F8FA] p-3">
                      {ownerSupplierCodes[o.id] ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div><p className="text-xs text-[#6E6E73]">Código B de seguimiento</p><strong className="font-mono text-xl tracking-[0.18em] text-[#1D1D1F]">{ownerSupplierCodes[o.id]}</strong></div>
                          <button type="button" className={secondary} onClick={() => void clipboard(ownerSupplierCodes[o.id])}>Copiar</button>
                        </div>
                      ) : (
                        <button type="button" className={secondary} disabled={busy} onClick={() => void loadSupplierCode(o)}>Consultar código B de esta pieza</button>
                      )}
                    </div>
                  )}
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    {o.status === 'pending' && (o.payee_role !== 'supplier' || o.part_status === 'payment_pending') ? (
                      <>
                        <input className={field} placeholder="Referencia de tu transferencia" value={paymentRefs[o.id] || ''} onChange={e => setPaymentRefs(p => ({ ...p, [o.id]: e.target.value }))} />
                        <button type="button" className={button} disabled={busy} onClick={() => void markObligationPaid(o)}>Registrar como pagado</button>
                      </>
                    ) : o.status === 'pending' ? (
                      <span className="text-sm text-[#6E6E73]">Pendiente de entrega de pieza por el proveedor.</span>
                    ) : <span className="text-sm font-semibold text-[#16733B]">Pago registrado · {prettyStatus(o.status)}</span>}
                  </div>
                </article>
              ))}
              {(workspace?.obligations || []).length === 0 && <p className="text-sm text-[#6E6E73]">No hay obligaciones registradas.</p>}
            </div>
          </section>
        </>
      )}

      {session.role === 'technician' && (
        <section className={card}>
          <div className="mb-4"><h2 className="text-lg font-semibold text-[#1D1D1F]">Tus órdenes asignadas</h2><p className="text-sm text-[#6E6E73]">No se muestran proveedores, costos de compra, márgenes ni trabajos de otros técnicos.</p></div>
          <div className="flex flex-col gap-3">
            {(workspace?.orders || []).map(order => (
              <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-mono font-semibold">{order.order_number}</p><span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs">{prettyStatus(order.status)}</span></div>
                <h3 className="mt-2 font-semibold text-[#1D1D1F]">{order.device_model}</h3>
                <p className="mt-1 text-sm text-[#55555D]">{order.reported_issue}</p>
                <p className="mt-1 text-sm text-[#6E6E73]">{order.service_description}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3"><span className="text-sm text-[#6E6E73]">Tu pago acordado: {mxn(order.technician_amount || 0)}</span><span className="text-xs text-[#6E6E73]">El proveedor y sus costos permanecen ocultos</span></div>
                {order.status === 'assigned' && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input className={field} inputMode="numeric" maxLength={6} placeholder="Código A del cliente" value={techCodes[order.id] || ''} onChange={e => setTechCodes(p => ({ ...p, [order.id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
                    <button type="button" className={button} disabled={busy} onClick={() => void verifyCustomerCode(order)}>Validar código A</button>
                  </div>
                )}
                {supplierCodes[order.id] && (
                  <div className="mt-3 rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] p-3">
                    <p className="text-xs font-semibold text-[#174A7A]">Código B · entrégalo al área de suministro</p>
                    <div className="mt-1 flex items-center justify-between gap-3"><strong className="font-mono text-2xl tracking-[0.2em]">{supplierCodes[order.id]}</strong><button type="button" className={secondary} onClick={() => void clipboard(supplierCodes[order.id])}>Copiar</button></div>
                    <p className="mt-1 text-xs text-[#6E6E73]">No muestra la identidad del proveedor ni información del cliente.</p>
                  </div>
                )}
                {order.status === 'repairing' && <button type="button" className={button + ' mt-3'} disabled={busy} onClick={() => void updateTechStatus(order.id, 'ready')}>Marcar equipo listo para entrega</button>}
              </article>
            ))}
            {(workspace?.orders || []).length === 0 && <p className="text-sm text-[#6E6E73]">No tienes órdenes asignadas.</p>}
          </div>
        </section>
      )}

      {session.role === 'supplier' && (
        <section className={card}>
          <div className="mb-4"><h2 className="text-lg font-semibold text-[#1D1D1F]">Solicitudes de piezas</h2><p className="text-sm text-[#6E6E73]">Solo ves las solicitudes asignadas a tu cuenta. No se muestran clientes, técnicos ni precios de venta.</p></div>
          <div className="mb-5 grid gap-3 md:grid-cols-2">
            {(workspace?.requests || []).map(item => (
              <article key={item.id} className="rounded-xl border border-[#E5E5EA] p-4">
                <p className="font-semibold text-[#1D1D1F]">{item.part_description}</p>
                <p className="mt-1 text-sm text-[#6E6E73]">{item.requested_quality} · Cantidad: {item.quantity}</p>
                <p className="mt-2 text-lg font-semibold tabular-nums text-[#1D1D1F]">{mxn(item.assigned_amount)}</p>
                <p className="mt-1 text-xs text-[#6E6E73]">Estado: {prettyStatus(item.status)}</p>
              </article>
            ))}
            {(workspace?.requests || []).length === 0 && <p className="text-sm text-[#6E6E73]">No tienes solicitudes asignadas.</p>}
          </div>
          <div className="rounded-xl bg-[#F5F5F7] p-4">
            <h3 className="font-semibold text-[#1D1D1F]">Confirmar entrega de pieza</h3>
            <p className="mb-3 mt-1 text-sm text-[#6E6E73]">Introduce el código B que recibiste. La confirmación registra la entrega; no ejecuta el pago.</p>
            <form onSubmit={confirmSupplierDelivery} className="grid gap-3 md:grid-cols-2">
              <label className={label}>Código B
                <input name="code" className={field} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
              </label>
              <label className={label}>Referencia de entrega (opcional)
                <input name="deliveryReference" className={field} />
              </label>
              <div className="md:col-span-2"><button type="submit" className={button} disabled={busy}>Confirmar entrega</button></div>
            </form>
          </div>
        </section>
      )}

      {session.role === 'customer' && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-[#1D1D1F]">Mis reparaciones</h2>
          {(workspace?.orders || []).map((order: any) => (
            <article className="mt-3 rounded-xl border border-[#E5E5EA] p-4" key={order.id}>
              <p className="font-mono text-sm font-semibold">{order.order_number}</p>
              <p className="mt-1 font-semibold">{order.device_model} · {order.service_description}</p>
              <p className="mt-1 text-sm text-[#6E6E73]">{prettyStatus(order.status)} · {mxn(order.total_amount)}</p>
              {order.status === 'ready' && <button className={button + ' mt-3'} type="button" disabled={busy} onClick={() => void confirmCustomerDelivery(order.id)}>Confirmar que recibí mi equipo</button>}
            </article>
          ))}
          {(workspace?.orders || []).length === 0 && <p className="mt-2 text-sm text-[#6E6E73]">No tienes reparaciones registradas.</p>}
        </section>
      )}
    </div>
  );
}
