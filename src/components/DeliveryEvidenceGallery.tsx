import React, { useEffect, useState } from 'react';

type EvidenceItem = {
  id: string;
  evidence_type: string;
  actor_role: string;
  file_name: string;
  mime_type: string;
  byte_size: number;
  note?: string | null;
  created_at: string;
  imageUrl?: string;
};
const labels: Record<string,string> = {
  advance_transfer:'Adelanto del repartidor',
  device_pickup:'Estado del equipo al recoger',
  technician_handover:'Entrega del repartidor al técnico',
  technician_receipt:'Recepción confirmada por el técnico',
  ready_device_pickup:'Equipo reparado y pruebas finales',
  customer_delivery:'Entrega del equipo al cliente',
  customer_payment:'Transferencia recibida del cliente',
  store_settlement:'Liquidación a Tapachula Store',
};
const roleNames: Record<string,string> = {admin:'Administración',delivery_partner:'Repartidor',technician:'Técnico'};

export function DeliveryEvidenceGallery({assignmentId}:{assignmentId:string}) {
  const [items,setItems]=useState<EvidenceItem[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    let cancelled=false;
    const urls:string[]=[];
    setLoading(true);setError('');
    void (async()=>{
      try{
        const response=await fetch('/api/delivery/assignments/'+assignmentId+'/evidence',{credentials:'same-origin'});
        const data=await response.json();
        if(!response.ok)throw new Error(data.error||'No se pudieron consultar las evidencias.');
        const records:EvidenceItem[]=Array.isArray(data.evidence)?data.evidence:[];
        const enriched=await Promise.all(records.map(async item=>{
          const image=await fetch('/api/delivery/assignments/'+assignmentId+'/evidence/'+item.id,{credentials:'same-origin'});
          if(!image.ok)return item;
          const url=URL.createObjectURL(await image.blob());
          urls.push(url);
          return {...item,imageUrl:url};
        }));
        if(!cancelled)setItems(enriched);
      }catch(e){
        if(!cancelled)setError(e instanceof Error?e.message:'No se pudieron cargar las evidencias.');
      }finally{
        if(!cancelled)setLoading(false);
      }
    })();
    return ()=>{cancelled=true;urls.forEach(url=>URL.revokeObjectURL(url));};
  },[assignmentId,open]);
  return(
    <div className="mt-3 border-t border-[#E5E5EA] pt-3">
      <button type="button" className="text-sm font-semibold text-[#0066CC] underline-offset-4 hover:underline" onClick={()=>setOpen(v=>!v)}>
        {open?'Ocultar documentación':'Revisar documentación fotográfica'}
      </button>
      {open&&(
        <div className="mt-3 space-y-3">
          {loading&&<p className="text-xs text-[#6E6E73]">Cargando evidencias privadas…</p>}
          {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
          {!loading&&items.length===0&&!error&&<p className="text-xs text-[#6E6E73]">Todavía no se han cargado fotografías.</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map(item=>(
              <article key={item.id} className="overflow-hidden rounded-xl border border-[#E5E5EA]">
                {item.imageUrl?<img src={item.imageUrl} alt={labels[item.evidence_type]||'Evidencia de entrega'} className="aspect-[4/3] w-full bg-[#F5F5F7] object-cover"/>:<div className="flex aspect-[4/3] items-center justify-center bg-[#F5F5F7] text-xs text-[#6E6E73]">Imagen no disponible</div>}
                <div className="p-3">
                  <p className="text-sm font-semibold text-[#1D1D1F]">{labels[item.evidence_type]||item.evidence_type}</p>
                  <p className="mt-1 text-xs text-[#6E6E73]">{roleNames[item.actor_role]||item.actor_role} · {new Date(item.created_at).toLocaleString('es-MX')}</p>
                  {item.note&&<p className="mt-1 text-xs text-[#55555D]">{item.note}</p>}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
