import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';
import { uploadDeliveryEvidence } from '../utils/deliveryEvidence';

type PartnerAccount = {
  capital_limit_mxn: string | number;
  reserved_capital_mxn: string | number;
  available_capital_mxn: string | number;
};
type Assignment = {
  id: string;
  order_number: string;
  device_model: string;
  service_description: string;
  reported_issue: string;
  delivery_status: string;
  repair_status: string;
  advance_amount_mxn: string | number;
  customer_name: string;
  customer_phone: string;
  pickup_address: string;
  pickup_city: string;
  pickup_postal_code?: string | null;
  total_amount: string | number;
  delivery_driver_amount: string | number;
  store_settlement_amount_mxn?: string | number | null;
  collected_amount_mxn?: string | number | null;
  collection_method?: string | null;
};
type Draft = { reference: string; amount: string; method: 'cash' | 'transfer' };
const field = 'w-full min-h-11 rounded-xl border border-[#D2D2D7] bg-white px-3.5 text-sm text-[#1D1D1F] outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15';
const button = 'inline-flex min-h-10 items-center justify-center rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D2D2D7] bg-white px-4 py-2 text-sm font-semibold text-[#1D1D1F] disabled:opacity-50';
const card = 'rounded-2xl border border-[#E5E5EA] bg-white p-5';
function mxn(value: string | number): string {
  return new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(value || 0));
}
const statusNames: Record<string,string> = {
  awaiting_advance:'Adelanto pendiente', advance_submitted:'Adelanto enviado a revisión',
  pickup_pending:'Listo para recolección', picked_up:'Equipo recogido',
  awaiting_technician_receipt:'Esperando recepción del técnico', at_technician:'En taller',
  repairing:'En reparación', ready_for_return:'Listo para regresar',
  returning:'En camino al cliente', delivered_pending_customer:'Esperando confirmación del cliente',
  awaiting_settlement:'Liquidación pendiente', settlement_submitted:'Liquidación enviada a revisión',
  settled:'Operación liquidada', cancelled:'Cancelada',
};

export function DeliveryPartnerPanel({session,onSignOut}:{session:AuthSession;onSignOut:()=>void}) {
  const [account,setAccount]=useState<PartnerAccount|null>(null);
  const [assignments,setAssignments]=useState<Assignment[]>([]);
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [busy,setBusy]=useState('');
  const [uploading,setUploading]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const load=useCallback(async()=>{
    setError('');
    try{
      const response=await fetch('/api/operations/workspace',{credentials:'same-origin'});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'No se pudo cargar el panel.');
      setAccount(data.account||null);
      setAssignments(Array.isArray(data.deliveryAssignments)?data.deliveryAssignments:[]);
    }catch(e){setError(e instanceof Error?e.message:'No se pudo cargar el panel.');}
  },[]);
  useEffect(()=>{void load();},[load]);

  const request=async(path:string,payload:unknown)=>{
    const response=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'No se pudo completar la operación.');
    return data;
  };
  const run=async(id:string,action:()=>Promise<void>)=>{
    setBusy(id);setError('');setNotice('');
    try{await action();await load();}
    catch(e){setError(e instanceof Error?e.message:'No se pudo completar la operación.');}
    finally{setBusy('');}
  };
  const defaultDraft=(assignment:Assignment):Draft=>({
    reference:'',
    amount:String(assignment.delivery_status==='awaiting_advance'
      ? assignment.advance_amount_mxn
      : assignment.delivery_status==='returning'
        ? assignment.total_amount
        : assignment.delivery_status==='awaiting_settlement'
          ? assignment.store_settlement_amount_mxn || 0
          : ''),
    method:'cash',
  });
  const draft=(id:string,assignment:Assignment):Draft=>drafts[id]||defaultDraft(assignment);
  const updateDraft=(id:string,assignment:Assignment,key:keyof Draft,value:string)=>{
    setDrafts(current=>({ ...current,[id]:{...(current[id]||defaultDraft(assignment)),[key]:value} }));
  };
  const upload=(assignment:Assignment,evidenceType:string,file?:File)=>{
    if(!file)return;
    setUploading(assignment.id);setError('');setNotice('');
    void uploadDeliveryEvidence(assignment.id,evidenceType,file)
      .then(()=>setNotice('Fotografía guardada de forma privada.'))
      .catch(e=>setError(e instanceof Error?e.message:'No se pudo guardar la fotografía.'))
      .finally(()=>setUploading(''));
  };
  const photo=(assignment:Assignment,evidenceType:string,labelText:string)=>(
    <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#B8B8C0] px-3 text-center text-sm font-semibold text-[#45454D] hover:bg-[#F7F7F9]">
      {uploading===assignment.id?'Guardando fotografía…':labelText}
      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploading)||Boolean(busy)} onChange={e=>{const file=e.target.files?.[0];upload(assignment,evidenceType,file);e.currentTarget.value='';}}/>
    </label>
  );
  const act=(assignment:Assignment,path:string,payload:unknown,message:string)=>run(assignment.id,async()=>{
    await request(path,payload);setNotice(message);
  });
  const renderActions=(a:Assignment)=>{
    const d=draft(a.id,a);
    if(a.delivery_status==='awaiting_advance')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        <p className="text-sm text-[#55555D]">Transfiere el adelanto exacto a Tapachula Store. No inicies la recolección hasta que administración lo valide.</p>
        <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Adelanto requerido</span><p className="text-xl font-semibold tabular-nums">{mxn(a.advance_amount_mxn)}</p></div>
        {photo(a,'advance_transfer','Adjuntar comprobante del adelanto')}
        <input className={field} placeholder="Referencia de la transferencia" value={d.reference} onChange={e=>updateDraft(a.id,a,'reference',e.target.value)}/>
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/advance',{amountMxn:Number(d.amount),paymentReference:d.reference},'Adelanto enviado para revisión.')}>Enviar adelanto a revisión</button>
      </div>
    );
    if(a.delivery_status==='advance_submitted')return <p className="mt-4 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">El adelanto está pendiente de verificación del administrador. La recolección aún no está autorizada.</p>;
    if(a.delivery_status==='pickup_pending')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        {photo(a,'device_pickup','Fotografiar el equipo al recibirlo')}
        <p className="text-xs text-[#6E6E73]">Registra el estado exterior, pantalla, esquinas y accesorios entregados antes de salir del domicilio.</p>
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/pickup',{},'Recolección registrada.')}>Confirmar recolección</button>
      </div>
    );
    if(a.delivery_status==='picked_up')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        {photo(a,'technician_handover','Fotografiar entrega al técnico')}
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/handover',{},'Entrega al técnico registrada.')}>Registrar entrega al técnico</button>
      </div>
    );
    if(a.delivery_status==='awaiting_technician_receipt')return <p className="mt-4 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">El técnico debe confirmar que recibió el equipo y documentar su condición.</p>;
    if(['at_technician','repairing'].includes(a.delivery_status))return <p className="mt-4 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">El equipo está en el taller. Recibirás la asignación de retorno cuando el técnico marque la reparación como lista.</p>;
    if(a.delivery_status==='ready_for_return')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        {photo(a,'ready_device_pickup','Fotografiar equipo reparado al recibirlo')}
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/collect-ready',{},'Equipo reparado recibido. Ya puedes regresar con el cliente.')}>Confirmar recepción para entrega</button>
      </div>
    );
    if(a.delivery_status==='returning')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        {photo(a,'customer_delivery','Fotografiar entrega del equipo al cliente')}
        <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Cobrar al cliente</span><p className="text-xl font-semibold tabular-nums">{mxn(a.total_amount)}</p></div>
        <label className="block text-xs font-medium text-[#55555D]">Importe recibido
          <input className={field+' mt-1'} type="number" min="0" step="0.01" value={d.amount} onChange={e=>updateDraft(a.id,a,'amount',e.target.value)}/>
        </label>
        <label className="block text-xs font-medium text-[#55555D]">Forma de cobro
          <select className={field+' mt-1'} value={d.method} onChange={e=>updateDraft(a.id,a,'method',e.target.value)}><option value="cash">Efectivo</option><option value="transfer">Transferencia</option></select>
        </label>
        {d.method==='transfer'&&<>
          <input className={field} placeholder="Referencia de la transferencia" value={d.reference} onChange={e=>updateDraft(a.id,a,'reference',e.target.value)}/>
          {photo(a,'customer_payment','Adjuntar comprobante de transferencia del cliente')}
        </>}
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/collect-payment',{collectedAmountMxn:Number(d.amount),collectionMethod:d.method,collectionReference:d.reference},'Cobro registrado. El cliente debe confirmar la recepción.')}>Registrar cobro y entrega</button>
      </div>
    );
    if(a.delivery_status==='delivered_pending_customer')return <p className="mt-4 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">El cobro quedó registrado. Espera a que el cliente confirme la recepción desde su cuenta; después podrás liquidar el saldo de la tienda.</p>;
    if(a.delivery_status==='awaiting_settlement')return(
      <div className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4">
        <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Saldo que debes entregar a Tapachula Store</span><p className="text-xl font-semibold tabular-nums">{mxn(a.store_settlement_amount_mxn||0)}</p><p className="mt-1 text-xs text-[#6E6E73]">Tu adelanto y tu compensación ya están descontados de este saldo.</p></div>
        {Number(a.store_settlement_amount_mxn||0)>0&&photo(a,'store_settlement','Adjuntar comprobante de liquidación')}
        <input className={field} placeholder="Referencia de la liquidación" value={d.reference} onChange={e=>updateDraft(a.id,a,'reference',e.target.value)}/>
        <button className={button+' w-full'} disabled={busy===a.id||uploading===a.id} onClick={()=>void act(a,'/api/delivery/assignments/'+a.id+'/settle',{amountMxn:Number(a.store_settlement_amount_mxn||0),paymentReference:d.reference},'Liquidación enviada a Tapachula Store.')}>Enviar liquidación</button>
      </div>
    );
    if(a.delivery_status==='settlement_submitted')return <p className="mt-4 rounded-xl bg-[#F5F7FA] p-3 text-sm text-[#55555D]">La liquidación está pendiente de confirmación administrativa.</p>;
    if(a.delivery_status==='settled')return <p className="mt-4 text-sm font-semibold text-[#16733B]">Operación completada y liquidada.</p>;
    return null;
  };

  return(
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E5EA] pb-5">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-[#777780]">Tapachula Store · Área privada</p><h1 className="mt-1 text-2xl font-semibold text-[#1D1D1F]">Panel de repartidor</h1><p className="mt-1 text-sm text-[#6E6E73]">{session.name} · {session.email}</p></div>
        <button type="button" className={secondary} onClick={onSignOut}>Cerrar sesión</button>
      </header>
      {error&&<p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice&&<p role="status" className="rounded-xl bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">{notice}</p>}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-[#1D1D1F]">Capital operativo</h2><p className="text-sm text-[#6E6E73]">Solo se reserva dinero cuando aceptas una operación.</p></div><button className={secondary} onClick={()=>void load()}>Actualizar</button></div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Límite autorizado</span><p className="mt-1 text-lg font-semibold tabular-nums">{mxn(account?.capital_limit_mxn||0)}</p></div>
          <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Capital comprometido</span><p className="mt-1 text-lg font-semibold tabular-nums">{mxn(account?.reserved_capital_mxn||0)}</p></div>
          <div className="rounded-xl bg-[#F5F5F7] p-3"><span className="text-xs text-[#6E6E73]">Disponible para nuevos trabajos</span><p className="mt-1 text-lg font-semibold tabular-nums">{mxn(account?.available_capital_mxn||0)}</p></div>
        </div>
      </section>
      <section className={card}>
        <h2 className="font-semibold text-[#1D1D1F]">Mis servicios asignados</h2>
        <p className="mt-1 text-sm text-[#6E6E73]">Solo aparecen las órdenes asignadas a tu cuenta. Los costos de proveedores, técnicos y márgenes comerciales permanecen privados.</p>
        <div className="mt-4 flex flex-col gap-3">
          {assignments.map(a=>(
            <article key={a.id} className="rounded-xl border border-[#E5E5EA] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-sm font-semibold">{a.order_number}</span><span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs">{statusNames[a.delivery_status]||a.delivery_status}</span></div>
              <h3 className="mt-2 font-semibold text-[#1D1D1F]">{a.device_model} · {a.service_description}</h3>
              <p className="mt-1 text-sm text-[#6E6E73]">{a.reported_issue}</p>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div><span className="text-xs text-[#777780]">Cliente</span><p className="font-medium">{a.customer_name} · {a.customer_phone}</p></div>
                <div><span className="text-xs text-[#777780]">Recoger en</span><p className="font-medium">{a.pickup_address}, {a.pickup_city} {a.pickup_postal_code||''}</p></div>
                <div><span className="text-xs text-[#777780]">Adelanto solicitado</span><p className="font-medium tabular-nums">{mxn(a.advance_amount_mxn)}</p></div>
                <div><span className="text-xs text-[#777780]">Compensación por entrega</span><p className="font-medium tabular-nums">{mxn(a.delivery_driver_amount)}</p></div>
              </div>
              {renderActions(a)}
            </article>
          ))}
          {assignments.length===0&&<p className="text-sm text-[#6E6E73]">Todavía no tienes servicios asignados.</p>}
        </div>
      </section>
    </div>
  );
}
