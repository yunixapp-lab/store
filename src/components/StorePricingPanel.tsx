import React, { useEffect, useState } from 'react';

type ProductType = 'screen' | 'battery' | 'backglass';
type ProductPrice = { id:string; productType:ProductType; deviceModel:string; variant:string; title:string; salePrice:number|null; published:boolean; offers:{supplierName:string;supplierCost:number;quantity:number;active:boolean}[] };
type ServicePrice = { id:string; category:string; deviceModel:string; variant:string; serviceName:string; price:number; isActive:boolean };
type Draft = { price:string };
type BundleOffer = { active:boolean; discountMxn:number };
const field='w-full min-h-10 rounded-xl border border-[#D2D2D7] bg-white px-3 text-sm text-[#1D1D1F] outline-none focus:border-[#0071E3]';
const label='flex flex-col gap-1.5 text-[13px] font-medium text-[#55555D]';
const button='inline-flex min-h-10 items-center justify-center rounded-xl bg-[#1D1D1F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary='inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D2D2D7] bg-white px-3 py-2 text-sm font-semibold text-[#1D1D1F] disabled:opacity-50';
const money=(v:number|null)=>v===null?'Sin precio':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(v);
const categories=[['screen_installation','Instalación de pantalla'],['battery_installation','Instalación de batería'],['backglass_installation','Instalación de tapa trasera'],['port_maintenance','Mantenimiento de puerto de carga'],['technical_service','Servicio técnico'],['local_delivery','Mandadito / entrega local'],['other','Otro servicio']];
export function StorePricingPanel(){
 const [products,setProducts]=useState<ProductPrice[]>([]);
 const [services,setServices]=useState<ServicePrice[]>([]);
 const [bundleOffer,setBundleOffer]=useState<BundleOffer>({active:false,discountMxn:0});
 const [drafts,setDrafts]=useState<Record<string,Draft>>({});
 const [serviceDrafts,setServiceDrafts]=useState<Record<string,ServicePrice>>({});
 const [newService,setNewService]=useState({category:'screen_installation',deviceModel:'',variant:'',serviceName:'',price:'',isActive:true});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const call=async(path:string,method='GET',body?:unknown)=>{const r=await fetch(path,{method,credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'No se pudo completar.');return d;};
 const refresh=async()=>{const d=await call('/api/admin/store-pricing');setProducts(d.products||[]);setServices(d.services||[]);setBundleOffer({active:Boolean(d.bundleOffer?.active),discountMxn:Number(d.bundleOffer?.discountMxn||0)});};
 useEffect(()=>{void refresh().catch(e=>setError(e instanceof Error?e.message:'No se pudo cargar precios.'));},[]);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false);}};
 const saveBundleOffer=()=>void run(async()=>{
   if(bundleOffer.active&&(!Number.isFinite(bundleOffer.discountMxn)||bundleOffer.discountMxn<=0))throw new Error('Para activar la oferta configura un ahorro mayor que cero.');
   await call('/api/admin/store-pricing/bundle-offer','PATCH',bundleOffer);
   setNotice(bundleOffer.active?'Ahorro real del paquete activado en la tienda.':'Oferta combinada desactivada.');
   await refresh();
 });
 const saveProduct=(p:ProductPrice)=>void run(async()=>{const raw=(drafts[p.productType+':'+p.id]?.price??String(p.salePrice??'')).trim();await call('/api/admin/store-pricing/product','PATCH',{productType:p.productType,productId:p.id,salePrice:raw===''?null:Number(raw)});setNotice('Precio comercial actualizado. El costo del proveedor y los pedidos anteriores no se modificaron.');await refresh();});
 const saveService=(s:ServicePrice)=>void run(async()=>{const d=serviceDrafts[s.id]||s;await call('/api/admin/store-pricing/services/'+s.id,'PATCH',{price:Number(d.price),isActive:d.isActive,serviceName:d.serviceName,category:d.category,deviceModel:d.deviceModel,variant:d.variant});setNotice('Tarifa de servicio actualizada.');await refresh();});
 const addService=()=>void run(async()=>{await call('/api/admin/store-pricing/services','POST',{...newService,price:Number(newService.price)});setNewService({category:'screen_installation',deviceModel:'',variant:'',serviceName:'',price:'',isActive:true});setNotice('Nueva tarifa registrada en Neon.');await refresh();});
 return <section className="rounded-2xl border border-[#E5E5EA] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.025)]">
  <div className="mb-4"><h2 className="text-lg font-semibold text-[#1D1D1F]">Centro de precios</h2><p className="text-sm text-[#6E6E73]">Control comercial centralizado. Cambiar aquí el precio público no modifica el costo del proveedor ni los pedidos ya creados.</p></div>
  {error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="mb-3 rounded-lg bg-[#F4F8FD] p-3 text-sm text-[#174A7A]">{notice}</p>}
  <section className="mb-6 rounded-xl border border-[#E5E5EA] bg-[#F8F8FA] p-4">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="max-w-xl"><h3 className="font-semibold text-[#1D1D1F]">Ahorro real · Pantalla + tapa trasera</h3><p className="mt-1 text-xs leading-5 text-[#6E6E73]">Define cuánto ahorra el cliente al consultar ambas refacciones juntas para el mismo modelo. Solo se mostrará cuando las dos piezas tengan precio publicado y existencias confirmadas.</p></div>
    <span className={'rounded-full px-3 py-1 text-[10px] font-semibold '+(bundleOffer.active?'bg-[#EAF5EF] text-[#18734F]':'bg-[#ECECF0] text-[#66666D]')}>{bundleOffer.active?'Activa':'Desactivada'}</span>
   </div>
   <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
    <label className={label+' flex-1'}>Ahorro en MXN<input className={field} type="number" min="0" max="10000" step="0.01" value={bundleOffer.discountMxn} onChange={event=>setBundleOffer(current=>({...current,discountMxn:event.target.value===''?0:Number(event.target.value)}))}/></label>
    <label className="flex min-h-10 items-center gap-2 text-sm font-medium text-[#414149]"><input type="checkbox" checked={bundleOffer.active} onChange={event=>setBundleOffer(current=>({...current,active:event.target.checked}))}/> Mostrar oferta combinada</label>
    <button className={button} disabled={busy|| (bundleOffer.active&&(!Number.isFinite(bundleOffer.discountMxn)||bundleOffer.discountMxn<=0))} onClick={saveBundleOffer}>Guardar oferta</button>
   </div>
   <p className="mt-2 text-[10px] leading-4 text-[#777780]">El sitio no inventa precios tachados ni descuentos. Este importe se toma de esta configuración y queda guardado en Neon.</p>
  </section>
  <div className="mb-6 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Precios de refacciones</h3><span className="text-xs text-[#6E6E73]">{products.length} variantes de catálogo</span></div>
  <div className="grid gap-3 md:grid-cols-2">
   {products.map(p=>{const key=p.productType+':'+p.id;const d=drafts[key]||{price:p.salePrice===null?'':String(p.salePrice)};return <article key={key} className="rounded-xl border border-[#E5E5EA] p-4">
    <div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{p.deviceModel}</p><p className="text-sm text-[#6E6E73]">{p.variant} · {p.productType==='screen'?'Pantalla':p.productType==='battery'?'Batería':'Tapa trasera'}</p><p className="mt-1 text-xs text-[#777780]">{p.published?'Publicada':'Borrador / no publicada'}</p></div><strong className="tabular-nums">{money(p.salePrice)}</strong></div>
    <div className="my-3 rounded-lg bg-[#F5F5F7] p-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73]">Abastecimiento privado</p>{p.offers.length?p.offers.map((o,i)=><div key={i} className="flex justify-between gap-2 py-1 text-xs"><span>{o.supplierName} · {o.quantity} pzas.</span><span>{money(o.supplierCost)}</span></div>):<p className="text-xs text-[#777780]">Sin proveedor registrado</p>}</div>
    <label className={label}>Precio de venta al público (MXN)<input className={field} type="number" min="0.01" step="0.01" value={d.price} onChange={e=>setDrafts(v=>({...v,[key]:{price:e.target.value}}))}/></label>
    <div className="mt-3 flex justify-end"><button className={button} disabled={busy||!d.price||!Number.isFinite(Number(d.price))||Number(d.price)<=0} onClick={()=>saveProduct(p)}>Guardar precio</button></div>
   </article>})}
  </div>
  <div className="my-6 border-t border-[#E5E5EA] pt-5"><h3 className="font-semibold">Instalaciones y servicios</h3><p className="mb-4 text-sm text-[#6E6E73]">Crea tarifas distintas por modelo y variante. Puedes subirlas, bajarlas o desactivarlas cuando cambie el mercado.</p>
   <div className="grid gap-3 rounded-xl border border-[#E5E5EA] p-4 md:grid-cols-2">
    <label className={label}>Tipo de tarifa<select className={field} value={newService.category} onChange={e=>setNewService(v=>({...v,category:e.target.value}))}>{categories.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    <label className={label}>Nombre del servicio<input className={field} value={newService.serviceName} onChange={e=>setNewService(v=>({...v,serviceName:e.target.value}))} placeholder="Ej. Instalación OLED"/></label>
    <label className={label}>Modelo (opcional)<input className={field} value={newService.deviceModel} onChange={e=>setNewService(v=>({...v,deviceModel:e.target.value}))} placeholder="Ej. iPhone 17 Pro Max"/></label>
    <label className={label}>Variante (opcional)<input className={field} value={newService.variant} onChange={e=>setNewService(v=>({...v,variant:e.target.value}))} placeholder="Ej. OLED / Original nueva"/></label>
    <label className={label}>Precio (MXN)<input className={field} type="number" min="0" step="0.01" value={newService.price} onChange={e=>setNewService(v=>({...v,price:e.target.value}))}/></label>
    <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={newService.isActive} onChange={e=>setNewService(v=>({...v,isActive:e.target.checked}))}/> Activa</label>
    <div className="md:col-span-2 flex justify-end"><button className={button} disabled={busy||!newService.serviceName.trim()||newService.price===''||!Number.isFinite(Number(newService.price))||Number(newService.price)<0} onClick={addService}>Crear tarifa</button></div>
   </div>
   <div className="mt-4 grid gap-3 md:grid-cols-2">{services.map(s=>{const d=serviceDrafts[s.id]||s;return <article key={s.id} className="rounded-xl border border-[#E5E5EA] p-4"><p className="mb-2 text-xs text-[#6E6E73]">{categories.find(x=>x[0]===d.category)?.[1]||d.category}</p><div className="grid gap-2"><label className={label}>Servicio<input className={field} value={d.serviceName} onChange={e=>setServiceDrafts(v=>({...v,[s.id]:{...d,serviceName:e.target.value}}))}/></label><div className="grid grid-cols-2 gap-2"><label className={label}>Modelo<input className={field} value={d.deviceModel} onChange={e=>setServiceDrafts(v=>({...v,[s.id]:{...d,deviceModel:e.target.value}}))}/></label><label className={label}>Variante<input className={field} value={d.variant} onChange={e=>setServiceDrafts(v=>({...v,[s.id]:{...d,variant:e.target.value}}))}/></label></div><label className={label}>Precio MXN<input className={field} type="number" min="0" step="0.01" value={d.price} onChange={e=>setServiceDrafts(v=>({...v,[s.id]:{...d,price:Number(e.target.value)}}))}/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.isActive} onChange={e=>setServiceDrafts(v=>({...v,[s.id]:{...d,isActive:e.target.checked}}))}/> Activa para nuevas cotizaciones</label><div className="flex justify-end"><button className={secondary} disabled={busy} onClick={()=>saveService(d)}>Guardar tarifa</button></div></div></article>})}</div>
  </div>
  <p className="mt-4 text-xs text-[#777780]">Los precios se guardan en Neon. El costo del proveedor es privado. Cada cambio queda registrado en el historial administrativo.</p>
 </section>;
}
