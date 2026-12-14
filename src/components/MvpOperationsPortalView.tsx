import React, { useCallback, useEffect, useState } from 'react';
import type { AuthSession } from '../types';
import { AdminSecurityPanel } from './AdminSecurityPanel';
import { MvpRepairBookingSettingsPanel } from './MvpRepairBookingSettingsPanel';

type Staff = { id: string; full_name: string; email: string; phone?: string; is_active: boolean; specialties?: string[] };
type RepairOrder = {
  id: string; order_number: string; device_model: string; reported_issue: string; service_description: string;
  part_quality: string; parts_amount: number | string; labor_amount: number | string; total_amount: number | string;
  status: string; payment_status: string; payment_mode: 'prepaid' | 'cash_on_delivery'; payment_reference?: string | null; created_at: string;
  customer_name: string; customer_email: string; customer_phone?: string | null; technician_name?: string | null;
  technician_amount?: number | string;
  requested_appointment_at?: string | null;
  confirmed_appointment_at?: string | null;
  appointment_status?: 'not_requested' | 'requested' | 'confirmed' | 'cancelled' | 'no_show';
  reservation_fee_amount?: number | string;
  reservation_fee_status?: 'not_required' | 'pending' | 'paid' | 'refunded';
  reservation_fee_reference?: string | null;
  reservation_fee_paid_at?: string | null;
};
type Workspace = { role: string; staff?: Staff[]; orders?: RepairOrder[] };

const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 text-sm text-[#1D1D1F] outline-none focus:border-[#8A1738] focus:ring-2 focus:ring-[#8A1738]/10';
const label = 'flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';
const button = 'inline-flex min-h-10 items-center justify-center rounded-xl bg-[#81143D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#68102F] disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D2D2D7] bg-white px-3 py-2 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-50';
const card = 'rounded-2xl border border-[#E5E5EA] bg-white p-5 sm:p-6';

function mxn(value: number | string): string {
  return new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(value||0));
}
function statusLabel(status:string):string {
  return ({quote_pending:'Nueva solicitud',awaiting_payment:'Cotización enviada',customer_approved:'Cotización aceptada',paid:'Pago confirmado',assigned:'Técnico asignado',repairing:'En reparación',ready:'Lista para entrega',delivered:'Entregada',cancelled:'Cancelada'} as Record<string,string>)[status] || status;
}

export function MvpOperationsPortalView({session,onSignOut}:{session:AuthSession;onSignOut:()=>void}) {
  const [staff,setStaff]=useState<Staff[]>([]);
  const [orders,setOrders]=useState<RepairOrder[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [paymentRefs,setPaymentRefs]=useState<Record<string,string>>({});
  const [paymentAmounts,setPaymentAmounts]=useState<Record<string,string>>({});
  const [reservationRefs,setReservationRefs]=useState<Record<string,string>>({});
  const [quotes,setQuotes]=useState<Record<string,{parts:string;labor:string;service:string;quality:string}>>({});
  const [assignments,setAssignments]=useState<Record<string,{technicianId:string;amount:string}>>({});
  const [codes,setCodes]=useState<Record<string,string>>({});
  const [techCodes,setTechCodes]=useState<Record<string,string>>({});

  const request=useCallback(async(path:string,method='GET',payload?:unknown)=>{
    const response=await fetch(path,{method,credentials:'same-origin',headers:payload?{'Content-Type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'No se pudo completar la operación.');
    return data;
  },[]);
  const refresh=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      const data=await request('/api/operations/workspace');
      setStaff(Array.isArray(data.staff)?data.staff:[]);
      setOrders(Array.isArray(data.orders)?data.orders:[]);
    }catch(reason){setError(reason instanceof Error?reason.message:'No se pudo cargar el panel.');}
    finally{setLoading(false);}
  },[request]);
  useEffect(()=>{void refresh();},[refresh]);

  const run=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');setNotice('');
    try{await action();}
    catch(reason){setError(reason instanceof Error?reason.message:'No se pudo completar la operación.');}
    finally{setBusy(false);}
  };

  const createTechnician=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();const form=event.currentTarget;const data=new FormData(form);
    await run(async()=>{
      const specialties=String(data.get('specialties')||'').split(',').map(value=>value.trim()).filter(Boolean);
      await request('/api/admin/staff','POST',{role:'technician',name:data.get('name'),email:data.get('email'),phone:data.get('phone'),password:data.get('password'),specialties});
      form.reset();setNotice('La cuenta del técnico quedó creada.');await refresh();
    });
  };

  const quoteOrder=async(order:RepairOrder)=>{
    const quote=quotes[order.id]||{parts:'0',labor:'0',service:order.service_description,quality:'Por definir'};
    await run(async()=>{
      await request('/api/admin/repair-orders/'+order.id+'/quote','POST',{
        partsAmount:Number(quote.parts),laborAmount:Number(quote.labor),
        serviceDescription:quote.service,partQuality:quote.quality,
      });
      setNotice('Cotización guardada y visible en la cuenta del cliente.');await refresh();
    });
  };

  const confirmPayment=async(order:RepairOrder)=>{
    await run(async()=>{
      const reference=paymentRefs[order.id]?.trim();
      const reservationCredit=order.reservation_fee_status==='paid'?Number(order.reservation_fee_amount||0):0;
      const balanceDue=Math.max(0,Number(order.total_amount||0)-reservationCredit);
      const paymentAmount=Number(paymentAmounts[order.id] ?? balanceDue);
      if(!reference)throw new Error('Registra la referencia del pago o el folio de caja.');
      await request('/api/admin/repair-orders/'+order.id+'/confirm-payment','POST',{paymentReference:reference,paymentAmount});
      setNotice('Saldo confirmado. Ya puedes asignar al técnico.');await refresh();
    });
  };

  const confirmReservationPayment=async(order:RepairOrder)=>{
    await run(async()=>{
      const reference=reservationRefs[order.id]?.trim();
      if(!reference)throw new Error('Registra la referencia de la transferencia del anticipo.');
      await request('/api/admin/repair-orders/'+order.id+'/confirm-reservation-payment','POST',{paymentReference:reference});
      setNotice('Anticipo verificado. Revisa la disponibilidad para confirmar la visita.');await refresh();
    });
  };

  const confirmAppointment=async(order:RepairOrder)=>{
    await run(async()=>{
      await request('/api/admin/repair-orders/'+order.id+'/confirm-appointment','POST',{});
      setNotice('Visita confirmada.');await refresh();
    });
  };

  const rotateCode=async(order:RepairOrder)=>{
    await run(async()=>{
      const result=await request('/api/admin/repair-orders/'+order.id+'/rotate-code-a','POST',{});
      setCodes(current=>({...current,[order.id]:result.customerCodeA}));
      setNotice('Se generó un nuevo código A. El anterior quedó invalidado.');
    });
  };

  const assignTechnician=async(order:RepairOrder)=>{
    const assignment=assignments[order.id]||{technicianId:'',amount:'0'};
    await run(async()=>{
      if(!assignment.technicianId)throw new Error('Selecciona un técnico.');
      const result=await request('/api/admin/repair-orders/'+order.id+'/assign','POST',{
        technicianId:assignment.technicianId,technicianAmount:Number(assignment.amount),
        supplierId:null,supplierAmount:0,deliveryDriverAmount:0,
      });
      if(result.customerCodeA)setCodes(current=>({...current,[order.id]:result.customerCodeA}));
      setNotice('Técnico asignado. Comparte el código de recepción con el cliente por el canal que acordaron.');
      await refresh();
    });
  };

  const setStaffActive=async(member:Staff)=>{
    await run(async()=>{
      await request('/api/admin/staff/'+member.id+'/status','PATCH',{isActive:!member.is_active});
      setNotice(member.is_active?'Acceso del técnico suspendido.':'Acceso del técnico reactivado.');
      await refresh();
    });
  };

  const verifyCustomerCode=async(order:RepairOrder)=>{
    await run(async()=>{
      const code=techCodes[order.id]||'';
      const result=await request('/api/technician/orders/'+order.id+'/verify-customer-code','POST',{code});
      setNotice(result.message||'Código validado. Puedes iniciar el trabajo.');
      setTechCodes(current=>({...current,[order.id]:''}));
      await refresh();
    });
  };

  const markReady=async(order:RepairOrder)=>{
    await run(async()=>{
      await request('/api/technician/orders/'+order.id+'/status','POST',{status:'ready'});
      setNotice('La orden se marcó como lista. El cliente ya puede confirmar la recepción.');
      await refresh();
    });
  };

  const copyCode=async(code:string)=>{
    try{await navigator.clipboard.writeText(code);setNotice('Código copiado. Compártelo directamente con el cliente.');}
    catch{setNotice('El código está visible para copiarlo manualmente.');}
  };

  if(loading)return <div className="mx-auto max-w-5xl py-16 text-center text-sm text-[#6E6E73]">Cargando espacio de trabajo…</div>;

  if(session.role==='technician')return <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-12">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E5EA] pb-5"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#777780]">Tapachula Store · Equipo</p><h1 className="mt-1 text-2xl font-semibold">Panel de técnico</h1><p className="mt-1 text-sm text-[#6E6E73]">{session.name} · {session.email}</p></div><button className={secondary} onClick={onSignOut}>Cerrar sesión</button></header>
    {error&&<p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">{notice}</p>}
    <section className={card}><div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Mis trabajos asignados</h2><p className="text-sm text-[#6E6E73]">Valida el código de recepción y actualiza el progreso.</p></div><button type="button" className={secondary} onClick={()=>void refresh()}>Actualizar</button></div>
      {orders.length===0?<p className="text-sm text-[#6E6E73]">Aún no tienes reparaciones asignadas.</p>:<div className="grid gap-3">{orders.map(order=><article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="font-mono text-sm">{order.order_number}</strong><span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs">{statusLabel(order.status)}</span></div><h3 className="mt-3 font-semibold">{order.device_model}</h3><p className="mt-1 text-sm text-[#55555D]">{order.service_description}</p><p className="mt-1 text-sm text-[#777780]">{order.reported_issue}</p>
        {order.status==='assigned'&&<div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><label className={label}>Código de recepción del cliente<input className={field} value={techCodes[order.id]||''} onChange={e=>setTechCodes(current=>({...current,[order.id]:e.target.value.replace(/\D/g,'').slice(0,6)}))} inputMode="numeric" placeholder="6 dígitos" maxLength={6}/></label><button className={button+' self-end'} disabled={busy||(techCodes[order.id]||'').length!==6} onClick={()=>void verifyCustomerCode(order)}>Validar y comenzar</button></div>}
        {order.status==='repairing'&&<div className="mt-4 rounded-xl bg-[#F5F7FA] p-3"><p className="text-sm text-[#55555D]">Confirma las pruebas antes de marcar el equipo listo.</p><button className={button+' mt-3 w-full'} disabled={busy} onClick={()=>void markReady(order)}>Marcar como listo</button></div>}
      </article>)}</div>}
    </section>
  </div>;

  if(session.role!=='admin')return <div className="mx-auto max-w-3xl rounded-2xl border border-[#E5E5EA] bg-white p-6"><h1 className="text-xl font-semibold">Acceso no habilitado</h1><p className="mt-2 text-sm text-[#6E6E73]">Este MVP admite únicamente cuentas de cliente, administrador y técnico.</p></div>;

  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-12">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E5EA] pb-5"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#777780]">Tapachula Store · Propietario</p><h1 className="mt-1 text-2xl font-semibold">Administración de reparaciones</h1><p className="mt-1 text-sm text-[#6E6E73]">{session.name} · {session.email}</p></div><button className={secondary} onClick={onSignOut}>Cerrar sesión</button></header>
    <AdminSecurityPanel session={session} onSignOut={onSignOut}/>
    <MvpRepairBookingSettingsPanel/>
    {error&&<p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">{notice}</p>}
    <section className={card}><h2 className="text-lg font-semibold">Registrar técnico</h2><p className="mt-1 text-sm text-[#6E6E73]">Crea sus credenciales. No hay cuentas de proveedor en el MVP.</p>
      <form onSubmit={createTechnician} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className={label}>Nombre completo<input name="name" className={field} minLength={2} required/></label>
        <label className={label}>Correo de acceso<input name="email" type="email" className={field} required/></label>
        <label className={label}>Teléfono<input name="phone" className={field}/></label>
        <label className={label}>Contraseña temporal · mínimo 12 caracteres<input name="password" type="password" className={field} minLength={12} autoComplete="new-password" required/></label>
        <label className={label+' sm:col-span-2'}>Especialidades<input name="specialties" className={field} placeholder="Pantallas, baterías, diagnóstico"/></label>
        <div className="sm:col-span-2"><button className={button} disabled={busy}>Crear cuenta de técnico</button></div>
      </form>
    </section>

    <section className={card}><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">Técnicos</h2><p className="text-sm text-[#6E6E73]">Controla accesos sin eliminar el historial.</p></div><button className={secondary} onClick={()=>void refresh()}>Actualizar</button></div>
      <div className="grid gap-2 sm:grid-cols-2">{staff.map(member=><article key={member.id} className="rounded-xl border border-[#E5E5EA] p-3"><div className="flex justify-between gap-2"><strong className="text-sm">{member.full_name}</strong><span className="text-xs text-[#6E6E73]">{member.is_active?'Activo':'Suspendido'}</span></div><p className="mt-1 text-xs text-[#6E6E73]">{member.email}</p><button className={secondary+' mt-3 w-full'} disabled={busy} onClick={()=>void setStaffActive(member)}>{member.is_active?'Suspender':'Reactivar'}</button></article>)}</div>
      {staff.length===0&&<p className="text-sm text-[#6E6E73]">Registra el primer técnico para comenzar a asignar trabajos.</p>}
    </section>

    <section className={card}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Solicitudes y órdenes</h2><p className="text-sm text-[#6E6E73]">Cotiza, registra el pago y asigna el trabajo desde un solo panel.</p></div><button className={secondary} onClick={()=>void refresh()}>Actualizar</button></div>
      {orders.length===0?<p className="text-sm text-[#6E6E73]">Aún no hay solicitudes de reparación.</p>:<div className="grid gap-3">{orders.map(order=><article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
        <div className="flex flex-wrap justify-between gap-2"><strong className="font-mono text-sm">{order.order_number}</strong><span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs">{statusLabel(order.status)}</span></div>
        <h3 className="mt-3 font-semibold">{order.device_model} · {order.customer_name}</h3><p className="mt-1 text-sm text-[#6E6E73]">{order.customer_email}{order.customer_phone?' · '+order.customer_phone:''}</p><p className="mt-2 text-sm text-[#55555D]">{order.reported_issue}</p><p className="mt-1 text-sm text-[#55555D]">{order.service_description}</p>
        {order.requested_appointment_at&&<div className="mt-3 rounded-xl border border-[#E5E5EA] bg-[#F8F8FA] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs uppercase tracking-[.1em] text-[#55555D]">Reserva de visita</strong><span className="text-xs font-semibold text-[#81143D]">{order.appointment_status==='confirmed'?'Horario confirmado':order.appointment_status==='no_show'?'Inasistencia':order.appointment_status==='cancelled'?'Cancelada':'Pendiente de confirmación'}</span></div>
          <p className="mt-1 text-sm font-semibold">{new Date(order.requested_appointment_at).toLocaleString('es-MX',{dateStyle:'full',timeStyle:'short'})}</p>
          <p className="mt-1 text-xs text-[#626269]">Anticipo: {mxn(order.reservation_fee_amount||0)} · {order.reservation_fee_status==='paid'?'transferencia verificada':order.reservation_fee_status==='refunded'?'reembolsado':'pendiente de verificar'}</p>
          {order.appointment_status==='requested'&&order.reservation_fee_status==='pending'&&<div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]"><label className={label}>Referencia de transferencia del anticipo<input className={field} value={reservationRefs[order.id]||''} onChange={e=>setReservationRefs(current=>({...current,[order.id]:e.target.value}))} maxLength={120} placeholder="Referencia bancaria"/></label><button className={button+' self-end'} disabled={busy} onClick={()=>void confirmReservationPayment(order)}>Verificar anticipo</button></div>}
          {order.appointment_status==='requested'&&order.reservation_fee_status==='paid'&&<button type="button" className={button+' mt-3 w-full'} disabled={busy} onClick={()=>void confirmAppointment(order)}>Confirmar disponibilidad y horario</button>}
        </div>}
        {order.status==='quote_pending'&&<div className="mt-4 rounded-xl bg-[#F5F7FA] p-3"><p className="mb-3 text-sm font-semibold">Preparar cotización</p><div className="grid gap-2 sm:grid-cols-2">
          <label className={label}>Costo de pieza (MXN)<input className={field} type="number" min="0" step="0.01" value={quotes[order.id]?.parts??'0'} onChange={e=>setQuotes(current=>({...current,[order.id]:{...(current[order.id]||{parts:'0',labor:'0',service:order.service_description,quality:'Por definir'}),parts:e.target.value}}))}/></label>
          <label className={label}>Mano de obra (MXN)<input className={field} type="number" min="0" step="0.01" value={quotes[order.id]?.labor??'0'} onChange={e=>setQuotes(current=>({...current,[order.id]:{...(current[order.id]||{parts:'0',labor:'0',service:order.service_description,quality:'Por definir'}),labor:e.target.value}}))}/></label>
          <label className={label+' sm:col-span-2'}>Servicio propuesto<input className={field} value={quotes[order.id]?.service??order.service_description} onChange={e=>setQuotes(current=>({...current,[order.id]:{...(current[order.id]||{parts:'0',labor:'0',service:order.service_description,quality:'Por definir'}),service:e.target.value}}))}/></label>
          <label className={label}>Calidad de la pieza<select className={field} value={quotes[order.id]?.quality??'Por definir'} onChange={e=>setQuotes(current=>({...current,[order.id]:{...(current[order.id]||{parts:'0',labor:'0',service:order.service_description,quality:'Por definir'}),quality:e.target.value}}))}>{['Por definir','Original','OEM','Premium','Compatible'].map(x=><option key={x}>{x}</option>)}</select></label>
          <div className="flex items-end"><button className={button+' w-full'} disabled={busy} onClick={()=>void quoteOrder(order)}>Enviar cotización al cliente</button></div>
        </div></div>}
        {order.status==='awaiting_payment'&&<p className="mt-3 rounded-xl bg-[#F5F7FA] p-3 text-sm">Cotización enviada. Esperando que el cliente la acepte.</p>}
        {order.status==='customer_approved'&&order.payment_mode==='prepaid'&&<div className="mt-4 grid gap-2 sm:grid-cols-3">
          <label className={label+' sm:col-span-2'}>Referencia STP del saldo verificado<input className={field} value={paymentRefs[order.id]||''} onChange={e=>setPaymentRefs(current=>({...current,[order.id]:e.target.value}))} placeholder="Clave de rastreo o folio" maxLength={120}/></label>
          <label className={label}>Saldo recibido (MXN)<input className={field} type="number" min="0" step="0.01" value={paymentAmounts[order.id]??String(Math.max(0,Number(order.total_amount||0)-(order.reservation_fee_status==='paid'?Number(order.reservation_fee_amount||0):0)))} onChange={e=>setPaymentAmounts(current=>({...current,[order.id]:e.target.value}))}/></label>
          <button className={button+' sm:col-span-3'} disabled={busy} onClick={()=>void confirmPayment(order)}>Confirmar saldo STP</button>
        </div>}
        {order.status==='customer_approved'&&order.payment_mode==='cash_on_delivery'&&<p className="mt-3 rounded-xl bg-[#FFF8E8] p-3 text-sm text-[#76572C]">Pago contra entrega. Mantener payment_status pendiente; puedes asignar al técnico ahora.</p>}
        {(order.status==='paid'||(order.status==='customer_approved'&&order.payment_mode==='cash_on_delivery'))&&<div className="mt-4 grid gap-2 sm:grid-cols-[1fr_170px_auto]"><label className={label}>Asignar técnico<select className={field} value={assignments[order.id]?.technicianId||''} onChange={e=>setAssignments(current=>({...current,[order.id]:{technicianId:e.target.value,amount:current[order.id]?.amount||'0'}}))}><option value="">Selecciona técnico</option>{staff.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label><label className={label}>Pago del técnico (MXN)<input className={field} type="number" min="0.01" step="0.01" value={assignments[order.id]?.amount||'0'} onChange={e=>setAssignments(current=>({...current,[order.id]:{technicianId:current[order.id]?.technicianId||'',amount:e.target.value}}))}/></label><button className={button+' self-end'} disabled={busy} onClick={()=>void assignTechnician(order)}>Asignar trabajo</button></div>}
        {order.status==='assigned'&&<button type="button" className={secondary+' mt-3 w-full'} disabled={busy} onClick={()=>void rotateCode(order)}>{codes[order.id]?'Reemitir código de recepción':'Generar código de recepción'}</button>}
        {codes[order.id]&&<div className="mt-3 rounded-xl border border-[#E8D6B0] bg-[#FFF9EF] p-3"><p className="text-xs font-semibold text-[#76572C]">Código de recepción · compártelo con el cliente</p><div className="mt-1 flex items-center justify-between gap-3"><strong className="font-mono text-2xl tracking-[.3em]">{codes[order.id]}</strong><button className={secondary} onClick={()=>void copyCode(codes[order.id])}>Copiar</button></div><p className="mt-1 text-xs text-[#76572C]">El técnico deberá validarlo antes de iniciar el trabajo. Si recargas, este código deja de mostrarse; compártelo ahora.</p></div>}
        {order.status==='assigned'&&<p className="mt-3 text-sm text-[#55555D]">Técnico asignado: {order.technician_name||'Asignado'} · esperando recepción y validación del código.</p>}
        {order.status==='repairing'&&<p className="mt-3 text-sm text-[#55555D]">El técnico confirmó el código y comenzó la reparación.</p>}
        {order.status==='ready'&&<p className="mt-3 rounded-xl bg-[#F0FDF4] p-3 text-sm text-[#166534]">El técnico marcó el equipo como listo. Falta la confirmación del cliente.</p>}
        {order.status==='delivered'&&<p className="mt-3 text-sm text-[#55555D]">Reparación entregada y cerrada.</p>}
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[#E5E5EA] pt-3 text-xs text-[#777780]"><span>Total reparación: {mxn(order.total_amount)}{order.reservation_fee_status==='paid'?' · Anticipo abonado: '+mxn(Number(order.reservation_fee_amount||0)):''}</span><span>{order.payment_status==='paid'?'Pago confirmado':'Saldo pendiente'} · {order.payment_mode==='cash_on_delivery'?'Contra entrega':'STP'}</span></div>
      </article>)}</div>}
    </section>
  </div>;
}
