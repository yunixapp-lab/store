import React, { useCallback, useEffect, useState } from 'react';
import { AuthSession } from '../types';
import { AccountHistoryPanel } from './AccountHistoryPanel';
import { BackglassInventoryPanel } from './BackglassInventoryPanel';
import { StorePricingPanel } from './StorePricingPanel';
import { StoreOrderReviewPanel } from './StoreOrderReviewPanel';
import { AdminSecurityPanel } from './AdminSecurityPanel';
import { SupportCenter } from './SupportCenter';
import { DeliveryEvidenceGallery } from './DeliveryEvidenceGallery';
import { uploadDeliveryEvidence } from '../utils/deliveryEvidence';

type StaffMember = {
  id: string; email: string; full_name: string; phone?: string;
  role: 'technician' | 'supplier'; business_name?: string;
  specialties?: string[]; is_active: boolean; rating_count?: number; average_rating?: string | number | null; workmanship_rating?: string | number | null; cleanliness_rating?: string | number | null; presentation_rating?: string | number | null; communication_rating?: string | number | null;
};
type RepairOrder = {
  id: string; order_number: string; device_model: string; reported_issue: string;
  service_description: string; part_quality: string; parts_amount: string | number;
  labor_amount: string | number; total_amount: string | number;
  status: string; payment_status: string; payment_mode?: string; customer_approved_at?: string | null; created_at: string;
  customer_name: string; customer_email: string; technician_name?: string;
  technician_amount?: string | number; delivery_driver_amount?: string | number;
  supplier_amount?: string | number; gross_margin?: string | number | null; net_margin?: string | number | null;
  supplier_cost_recorded?: boolean; supplier_name?: string; part_status?: string;
  delivery_assignment_id?: string | null; delivery_status?: string | null; advance_amount_mxn?: string | number;
  advance_submitted_amount_mxn?: string | number; advance_reference?: string | null; advance_payment_method?: string | null; advance_notes?: string | null; advance_verified_at?: string | null; whatsapp_posted_at?: string | null; courier_accepted_at?: string | null;
  store_settlement_amount_mxn?: string | number | null; settlement_reference?: string | null; settlement_method?: string | null;
  courier_name?: string | null; courier_phone?: string | null; pickup_zone?: string | null; pickup_address?: string | null;
  delivery_customer_phone?: string | null; pickup_city?: string | null; collected_amount_mxn?: string | number | null; collection_method?: string | null; collection_reference?: string | null; customer_phone?: string | null;
  courier_paid_total?: string | number; courier_payments?: { id:string; courierName:string; amount:string | number; method:string; reference?:string | null; paidAt:string; notes?:string | null }[];
};
type Obligation = {
  id: string; repair_order_id: string; order_number: string;
  payee_role: string; amount: string | number; status: string;
  payee_name: string; business_name?: string; part_status?: string;
};
type ScreenInventoryItem = {
  id: string;
  supplier_user_id?: string;
  store_product_id?: string;
  supplier_name?: string;
  device_model: string;
  screen_type: 'incell' | 'oled' | 'soft_oled' | 'remanufactured';
  supplier_sku?: string | null;
  supplier_cost: string | number;
  quantity: number;
  is_active?: boolean;
  store_title?: string;
  sales_description?: string;
  image_url?: string;
  sale_price?: string | number;
  published?: boolean;
};
type BatteryInventoryItem = {
  id: string; device_model: string; battery_type: 'generic' | 'original_new' | 'remanufactured';
  supplier_sku?: string | null; supplier_cost: string | number; quantity: number; is_active?: boolean; published?: boolean;
};
type BatteryCatalogItem = {
  id: string; device_model: string; battery_type: 'generic' | 'original_new' | 'remanufactured';
  store_title: string; sales_description: string; image_url: string; sale_price: string | number | null; published: boolean;
  offers: { id: string; supplierName: string; supplierSku?: string | null; supplierCost: string | number; quantity: number; isActive: boolean; supplierAccountActive?: boolean }[];
};
type StoreOrderSummary = {
  id: string; order_number: string; customer_name: string; total_amount: string | number;
  subtotal: string | number; repair_total: string | number; shipping_cost: string | number;
  payment_status: string; order_status: string; created_at: string;
  supplier_cost: string | number; supplier_cost_recorded: boolean;
  gross_margin: string | number | null;
  items: { name: string; quantity: number; lineTotal: string | number; screenProductId?: string | null }[];
};
type SupplierInventoryDraft = { supplierSku: string; supplierCost: string; quantity: string };
type StoreListingDraft = { storeTitle: string; salesDescription: string; imageUrl: string; salePrice: string; published: boolean };
type AssignmentDraft = { technicianId: string; technicianAmount: string; supplierId: string; supplierAmount: string; deliveryDriverAmount: string; partDescription: string; pickupAddress: string; pickupZone: string; pickupPhone: string; pickupCity: string; pickupPostalCode: string };
type Workspace = {
  role: string; staff?: StaffMember[]; orders?: RepairOrder[];
  obligations?: Obligation[]; requests?: any[]; screenInventory?: ScreenInventoryItem[]; screenCatalog?: (ScreenInventoryItem & { offers: ScreenInventoryItem[] })[]; batteryInventory?: BatteryInventoryItem[]; batteryCatalog?: BatteryCatalogItem[];
  appleModels?: { id: string; display_name: string; sort_order: number }[];
  storeOrders?: StoreOrderSummary[];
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
    quote_pending: 'Cotización pendiente', awaiting_payment: 'Pendiente de pago', customer_approved: 'Cotización autorizada', awaiting_delivery_advance: 'Adelanto pendiente',
    paid: 'Pagada', assigned: 'Asignada', repairing: 'En reparación',
    awaiting_advance: 'Esperando aceptación y adelanto', advance_submitted: 'Adelanto registrado · por verificar',
    pickup_pending: 'Listo para recoger', picked_up: 'Equipo recogido', awaiting_technician_receipt: 'En traslado al técnico',
    at_technician: 'Recibido por el técnico', ready_for_return: 'Listo para devolución', returning: 'En camino al cliente',
    delivered_pending_customer: 'Entregado · falta confirmación', awaiting_settlement: 'Liquidación pendiente',
    settlement_submitted: 'Liquidación por verificar', settled: 'Logística liquidada',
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
  const [assignments, setAssignments] = useState<Record<string, AssignmentDraft>>({});
  const [supplierInventoryDrafts, setSupplierInventoryDrafts] = useState<Record<string, SupplierInventoryDraft>>({});
  const [storeListingDrafts, setStoreListingDrafts] = useState<Record<string, StoreListingDraft>>({});
  const [supplierBatteryModel, setSupplierBatteryModel] = useState('');

  const request = useCallback(async (path: string, method = 'GET', payload?: unknown) => {
    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
    return data;
  }, []);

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

  const setStaffActive = async (staff: StaffMember) => {
    await run(async () => {
      const nextActive = !staff.is_active;
      await request('/api/admin/staff/' + staff.id + '/status', 'PATCH', { isActive: nextActive });
      setNotice(nextActive
        ? 'Acceso reactivado. Se conservaron todos sus registros.'
        : 'Acceso suspendido. Se conservaron todos sus registros.');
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
        paymentMode: form.get('paymentMode'),
        partsAmount: Number(form.get('partsAmount')),
        laborAmount: Number(form.get('laborAmount')),
      });
      formElement.reset();
      setNotice(form.get('paymentMode') === 'cash_on_delivery' ? 'Cotización creada. El cliente debe autorizar el pago al recibir desde su cuenta.' : 'Cotización creada. El técnico y el proveedor se asignarán después de confirmar el pago.');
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

  const defaultAssignmentDraft = (order: RepairOrder): AssignmentDraft => ({
    technicianId: '', technicianAmount: '0', supplierId: '', supplierAmount: '0',
    deliveryDriverAmount: '0', partDescription: order.service_description,
    pickupAddress: '', pickupZone: '', pickupPhone: order.customer_phone || '',
    pickupCity: 'Tapachula', pickupPostalCode: '',
  });

  const updateAssignmentDraft = (order: RepairOrder, patch: Partial<AssignmentDraft>) => {
    setAssignments(current => ({
      ...current,
      [order.id]: { ...defaultAssignmentDraft(order), ...current[order.id], ...patch },
    }));
  };

  const assignOrder = async (order: RepairOrder) => {
    await run(async () => {
      const draft = { ...defaultAssignmentDraft(order), ...assignments[order.id] };
      if (!draft.technicianId) throw new Error('Selecciona al técnico que realizará la reparación.');
      const data = await request('/api/admin/repair-orders/' + order.id + '/assign', 'POST', {
        technicianId: draft.technicianId,
        technicianAmount: Number(draft.technicianAmount || 0),
        deliveryDriverAmount: Number(draft.deliveryDriverAmount || 0),
        supplierId: draft.supplierId || null,
        supplierAmount: Number(draft.supplierAmount || 0),
        partDescription: draft.partDescription,
        pickupAddress: draft.pickupAddress,
        pickupZone: draft.pickupZone,
        pickupPhone: draft.pickupPhone,
        pickupCity: draft.pickupCity,
        pickupPostalCode: draft.pickupPostalCode,
      });
      if (data.customerCodeA) setOwnerCodes(prev => ({ ...prev, [order.id]: data.customerCodeA }));
      setNotice(data.advanceRequired ? 'Orden preparada. Publica la solicitud en el grupo de WhatsApp; después registra al mandadito que acepte y su adelanto.' : 'Orden asignada. Comparte el código A con el cliente para que lo presente al técnico.');
      await refresh();
    });
  };

  const verifyDeliveryAdvance = async (order: RepairOrder) => {
    await run(async () => {
      if (!order.delivery_assignment_id) throw new Error('No encontramos la asignación del repartidor.');
      const data = await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/verify-advance', 'POST', {});
      setOwnerCodes(prev => ({ ...prev, [order.id]: data.customerCodeA }));
      setNotice('Adelanto confirmado. La dirección exacta ya puede compartirse en privado con el mandadito; el código A está listo para el cliente.');
      await refresh();
    });
  };

  const verifyDeliverySettlement = async (order: RepairOrder) => {
    await run(async () => {
      if (!order.delivery_assignment_id) throw new Error('No encontramos la asignación del repartidor.');
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/verify-settlement', 'POST', {});
      setNotice('Liquidación del repartidor verificada y operación cerrada.');
      await refresh();
    });
  };

  const openWhatsAppCourierRequest = (order: RepairOrder) => {
    if (!order.delivery_assignment_id) return;
    const message = [
      'TAPACHULA STORE · SOLICITUD DE MANDADITO',
      'Orden: ' + order.order_number,
      'Equipo: ' + order.device_model,
      'Trabajo: ' + order.service_description,
      'Zona general: ' + (order.pickup_zone || order.pickup_city || 'Tapachula'),
      'Adelanto que debe entregar a Tapachula Store: ' + mxn(order.advance_amount_mxn || 0),
      'Ganancia por el servicio: ' + mxn(order.delivery_driver_amount || 0),
      'Si aceptas, responde ACEPTO. La dirección exacta y los datos de contacto se comparten directamente después de confirmar el adelanto.'
    ].join('\\n');
    window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  };

  const markWhatsAppRequestPosted = async (order: RepairOrder) => {
    await run(async () => {
      if (!order.delivery_assignment_id) throw new Error('No encontramos la solicitud logística.');
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/whatsapp-posted','POST',{});
      setNotice('Publicación en WhatsApp registrada. Ahora captura los datos del mandadito que acepte.');
      await refresh();
    });
  };

  const registerExternalCourier = async (order: RepairOrder, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order.delivery_assignment_id) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/external-courier','POST',{
        courierName: form.get('courierName'), courierPhone: form.get('courierPhone')
      });
      setNotice('Mandadito externo registrado. El domicilio exacto continúa oculto hasta confirmar el adelanto.');
      await refresh();
    });
  };

  const recordExternalAdvance = async (order: RepairOrder, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order.delivery_assignment_id) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/record-advance','POST',{
        amountMxn: Number(form.get('amountMxn')), paymentMethod: form.get('paymentMethod'),
        paymentReference: form.get('paymentReference'), notes: form.get('notes')
      });
      setNotice('Adelanto registrado. Verifica que el dinero realmente haya sido recibido antes de liberar la ubicación.');
      await refresh();
    });
  };

  const updateExternalCourierStage = async (order: RepairOrder, stage: string) => {
    await run(async () => {
      if (!order.delivery_assignment_id) throw new Error('No encontramos la asignación logística.');
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/stage','POST',{stage});
      setNotice('Etapa de logística actualizada.');
      await refresh();
    });
  };

  const recordExternalCollection = async (order: RepairOrder, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order.delivery_assignment_id) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/record-collection','POST',{
        collectedAmountMxn: Number(form.get('collectedAmountMxn')), collectionMethod: form.get('collectionMethod'),
        collectionReference: form.get('collectionReference')
      });
      setNotice('Cobro al cliente registrado. La orden queda esperando que el cliente confirme la recepción.');
      await refresh();
    });
  };

  const recordExternalSettlement = async (order: RepairOrder, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order.delivery_assignment_id) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/record-settlement','POST',{
        amountMxn: Number(form.get('amountMxn')), paymentMethod: form.get('paymentMethod'),
        paymentReference: form.get('paymentReference')
      });
      setNotice('Liquidación del mandadito registrada para revisión final.');
      await refresh();
    });
  };

  const recordCourierPayment = async (order: RepairOrder, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order.delivery_assignment_id) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const amountMxn = Number(form.get('amountMxn'));
      const courierName = String(form.get('courierName') || '').trim();
      const paymentMethod = String(form.get('paymentMethod') || '');
      const paymentReference = String(form.get('paymentReference') || '').trim();
      if (!courierName || !Number.isFinite(amountMxn) || amountMxn <= 0) throw new Error('Indica el nombre del mandadito y un importe válido.');
      if (paymentMethod === 'transfer' && !paymentReference) throw new Error('La transferencia requiere una referencia.');
      await request('/api/admin/delivery/assignments/' + order.delivery_assignment_id + '/courier-payments','POST',{
        courierName,courierPhone:form.get('courierPhone'),amountMxn,paymentMethod,paymentReference,notes:form.get('notes')
      });
      setNotice('Pago al mandadito guardado en el historial financiero.');
      await refresh();
    });
  };

  const confirmTechnicianReceipt = async (order: RepairOrder) => {
    await run(async () => {
      await request('/api/technician/orders/' + order.id + '/confirm-receipt', 'POST', {});
      setNotice('Recepción del equipo documentada. Ya puedes validar el código A.');
      await refresh();
    });
  };

  const uploadTechnicianEvidence = async (order: RepairOrder, evidenceType: string, file?: File) => {
    const assignmentId = order.delivery_assignment_id;
    if (!file || !assignmentId) return;
    await run(async () => {
      await uploadDeliveryEvidence(assignmentId, evidenceType, file);
      setNotice('Fotografía guardada de forma privada.');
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

  const createSupplierScreenInventory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await request('/api/supplier/screen-inventory', 'POST', {
        deviceModel: form.get('deviceModel'),
        screenType: form.get('screenType'),
        supplierSku: form.get('supplierSku'),
        supplierCost: Number(form.get('supplierCost')),
        quantity: Number(form.get('quantity')),
      });
      formElement.reset();
      setNotice('Modelo y costo enviados al inventario de Tapachula Store.');
      await refresh();
    });
  };

  const saveSupplierScreenInventory = async (item: ScreenInventoryItem) => {
    await run(async () => {
      const draft = supplierInventoryDrafts[item.id] || {
        supplierSku: item.supplier_sku || '',
        supplierCost: String(item.supplier_cost),
        quantity: String(item.quantity),
      };
      await request('/api/supplier/screen-inventory/' + item.id, 'PATCH', {
        supplierSku: draft.supplierSku,
        supplierCost: Number(draft.supplierCost),
        quantity: Number(draft.quantity),
      });
      setNotice('Costo de compra y existencias actualizados.');
      await refresh();
    });
  };

  const createSupplierBatteryInventory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await request('/api/supplier/battery-inventory', 'POST', {
        deviceModel: form.get('deviceModel'), batteryType: form.get('batteryType'),
        supplierSku: form.get('supplierSku'), supplierCost: Number(form.get('supplierCost')),
        quantity: Number(form.get('quantity')),
      });
      formElement.reset();
      setSupplierBatteryModel('');
      setNotice('Oferta de batería registrada o actualizada en tu inventario.');
      await refresh();
    });
  };

  const saveSupplierBatteryInventory = async (item: BatteryInventoryItem) => {
    await run(async () => {
      const draft = supplierInventoryDrafts[item.id] || {
        supplierSku: item.supplier_sku || '', supplierCost: String(item.supplier_cost), quantity: String(item.quantity),
      };
      await request('/api/supplier/battery-inventory/' + item.id, 'PATCH', {
        supplierSku: draft.supplierSku, supplierCost: Number(draft.supplierCost), quantity: Number(draft.quantity),
      });
      setNotice('Costo y existencias de batería actualizados.');
      await refresh();
    });
  };

  const saveStoreBatteryListing = async (item: BatteryCatalogItem) => {
    await run(async () => {
      const draft = storeListingDrafts[item.id] || {
        storeTitle: item.store_title || '', salesDescription: item.sales_description || '',
        imageUrl: item.image_url || '', salePrice: item.sale_price === null ? '' : String(item.sale_price || ''),
        published: Boolean(item.published),
      };
      await request('/api/admin/battery-products/' + item.id + '/listing', 'POST', {
        ...draft, salePrice: draft.salePrice.trim() ? Number(draft.salePrice) : null,
      });
      setNotice(draft.published ? 'La batería quedó publicada para el cliente.' : 'Ficha de batería guardada como borrador.');
      await refresh();
    });
  };

  const saveStoreScreenListing = async (item: ScreenInventoryItem) => {
    await run(async () => {
      const draft = storeListingDrafts[item.id] || {
        storeTitle: item.store_title || '',
        salesDescription: item.sales_description || '',
        imageUrl: item.image_url || '',
        salePrice: String(item.sale_price || ''),
        published: Boolean(item.published),
      };
      await request('/api/admin/screen-products/' + item.store_product_id + '/listing', 'POST', {
        ...draft,
        salePrice: Number(draft.salePrice || 0),
      });
      setNotice(draft.published ? 'La variante ya aparece en las opciones comerciales de la tienda.' : 'Ficha comercial guardada como borrador.');
      await refresh();
    });
  };

  const adminScreenProducts = (workspace?.screenCatalog || []).map(item => ({ item, offers: item.offers || [] }));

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

      {session.role === 'admin' && <AdminSecurityPanel session={session} onSignOut={onSignOut} />}
      {session.role === 'admin' && <StorePricingPanel />}
      {session.role === 'admin' && <StoreOrderReviewPanel session={session} />}
      {session.role === 'admin' && <SupportCenter session={session} />}
            <AccountHistoryPanel session={session} admin={session.role === 'admin'} />
      {(session.role === 'admin' || session.role === 'supplier') && (
        <BackglassInventoryPanel
          session={session}
          models={workspace?.appleModels || []}
          catalog={(workspace as any)?.backglassCatalog || []}
          inventory={(workspace as any)?.backglassInventory || []}
          onRefresh={refresh}
        />
      )}

      {session.role === 'admin' && (
        <>
          <section className={card}>
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-[#1D1D1F]">Catálogo maestro de modelos Apple</h2>
              <p className="text-sm text-[#6E6E73]">Catálogo permanente consultado desde Neon. Los modelos existen aunque ningún proveedor tenga existencias; el cliente consulta este mismo catálogo.</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {(workspace?.appleModels || []).map(({ display_name: model }) => {
                  const variants = (workspace?.screenCatalog || []).filter(item => item.device_model === model);
                  const available = variants.some(item => item.published && item.offers.some(offer => offer.quantity > 0 && offer.is_active !== false));
                  return <div key={model} className="rounded-lg border border-[#E5E5EA] px-3 py-2">
                    <p className="text-sm font-medium text-[#1D1D1F]">{model}</p>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">{available ? 'Publicado y disponible' : variants.length ? variants.length + ' variantes en catálogo' : 'Sin variantes configuradas'}</p>
                  </div>;
                })}
              </div>
            </div>
            <div className="mb-4">
              <p className="text-sm text-[#6E6E73]">Aquí ves los costos privados de cada proveedor. Tú preparas la ficha comercial, defines el precio de venta y decides qué variante se publica.</p>
            </div>
            <div className="flex flex-col gap-4">
              {adminScreenProducts.map(({ item, offers }) => {
                const draft = storeListingDrafts[item.id] || {
                  storeTitle: item.store_title || '',
                  salesDescription: item.sales_description || '',
                  imageUrl: item.image_url || '',
                  salePrice: String(item.sale_price || ''),
                  published: Boolean(item.published),
                };
                const technologyLabel = item.screen_type === 'soft_oled' ? 'Soft OLED'
                  : item.screen_type === 'remanufactured' ? 'Remanufacturada'
                  : item.screen_type === 'incell' ? 'Incell' : 'OLED';
                return (
                  <article key={item.id} className="rounded-xl border border-[#E5E5EA] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#1D1D1F]">{item.device_model} · {technologyLabel}</p>
                        <p className="mt-1 text-xs text-[#6E6E73]">Un producto comercial · {offers.length} {offers.length === 1 ? 'proveedor' : 'proveedores'}</p>
                      </div>
                    </div>
                    <div className="mt-3 rounded-lg bg-[#F5F5F7] p-3">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73]">Ofertas privadas de abastecimiento</p>
                      <div className="space-y-2">
                        {offers.map(offer => (
                          <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="font-medium text-[#303038]">{offer.supplier_name || 'Proveedor'}{offer.supplier_sku ? ' · ' + offer.supplier_sku : ''}</span>
                            <span className="tabular-nums text-[#55555D]">{mxn(offer.supplier_cost)} · {offer.quantity} piezas</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={event => { event.preventDefault(); void saveStoreScreenListing(item); }}>
                      <label className={label + ' md:col-span-2'}>Nombre comercial de la tienda
                        <input className={field} value={draft.storeTitle} onChange={event => setStoreListingDrafts(current => ({ ...current, [item.id]: { ...draft, storeTitle: event.target.value } }))} placeholder="Ej. Pantalla OLED para iPhone 15 Pro" />
                      </label>
                      <label className={label + ' md:col-span-2'}>Descripción que verá el cliente
                        <textarea className={field + ' min-h-20 py-3'} value={draft.salesDescription} onChange={event => setStoreListingDrafts(current => ({ ...current, [item.id]: { ...draft, salesDescription: event.target.value } }))} placeholder="Describe la pantalla y sus ventajas de manera clara." />
                      </label>
                      <label className={label}>Fotografía (URL de imagen)
                        <input className={field} type="url" value={draft.imageUrl} onChange={event => setStoreListingDrafts(current => ({ ...current, [item.id]: { ...draft, imageUrl: event.target.value } }))} placeholder="https://..." />
                      </label>
                      {draft.imageUrl && (
                        <div className="flex items-center gap-3 md:col-span-2">
                          <img src={draft.imageUrl} alt={draft.storeTitle || item.device_model} className="h-20 w-20 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] object-contain p-1" />
                          <p className="text-xs text-[#6E6E73]">Vista previa de la imagen comercial.</p>
                        </div>
                      )}
                      <label className={label}>Precio de venta al cliente (MXN)
                        <input className={field} type="number" min="1" step="0.01" value={draft.salePrice} onChange={event => setStoreListingDrafts(current => ({ ...current, [item.id]: { ...draft, salePrice: event.target.value } }))} />
                      </label>
                      <label className="flex items-center gap-2 text-sm font-medium text-[#40444C] md:col-span-2">
                        <input type="checkbox" checked={draft.published} onChange={event => setStoreListingDrafts(current => ({ ...current, [item.id]: { ...draft, published: event.target.checked } }))} className="h-4 w-4 accent-[#1D1D1F]" />
                        Publicar esta variante cuando sus datos estén completos
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
                        <span className="text-xs text-[#6E6E73]">{item.published ? 'Actualmente visible en la tienda' : 'Aún no publicada'}</span>
                        <button type="submit" className={button} disabled={busy}>Guardar ficha comercial</button>
                      </div>
                    </form>
                  </article>
                );
              })}
              {adminScreenProducts.length === 0 && (
                <p className="rounded-xl bg-[#F5F5F7] px-4 py-5 text-sm text-[#6E6E73]">Aún no hay pantallas registradas por proveedores. Cuando un proveedor las cargue, podrás fijar su precio de venta y preparar su publicación.</p>
              )}
            </div>
          </section>

          <section className={card}>
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-[#1D1D1F]">Catálogo maestro de baterías</h2>
              <p className="text-sm text-[#6E6E73]">Modelos y tipos permanentes en Neon. Cada proveedor conserva su propio costo y existencia; tú controlas la ficha y el precio público.</p>
            </div>
            <div className="flex flex-col gap-4">
              {(workspace?.batteryCatalog || []).map(item => {
                const draft = storeListingDrafts[item.id] || {
                  storeTitle: item.store_title || '', salesDescription: item.sales_description || '',
                  imageUrl: item.image_url || '', salePrice: item.sale_price === null ? '' : String(item.sale_price || ''),
                  published: Boolean(item.published),
                };
                const typeLabel = item.battery_type === 'generic' ? 'Genérica' : item.battery_type === 'original_new' ? 'Original nueva' : 'Remanufacturada';
                return <article key={item.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-semibold text-[#1D1D1F]">{item.device_model} · {typeLabel}</p><p className="mt-1 text-xs text-[#6E6E73]">{item.offers.length} {item.offers.length === 1 ? 'proveedor' : 'proveedores'} · {item.published ? 'Publicada' : 'Sin publicar'}</p></div>
                    <span className="text-sm font-semibold tabular-nums">{item.sale_price === null ? 'Precio por definir' : mxn(item.sale_price)}</span>
                  </div>
                  <div className="mt-3 rounded-lg bg-[#F5F5F7] p-3">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73]">Costos privados de abastecimiento</p>
                    {item.offers.length ? item.offers.map(offer => <div key={offer.id} className="flex flex-wrap justify-between gap-2 py-1 text-sm"><span>{offer.supplierName}{offer.supplierSku ? ' · ' + offer.supplierSku : ''}{offer.supplierAccountActive === false ? ' · Cuenta suspendida' : ''}</span><span className="text-right tabular-nums">{mxn(offer.supplierCost)} · {offer.quantity} piezas{item.sale_price !== null && <span className="block text-xs text-[#6E6E73]">Margen bruto potencial: {mxn(Number(item.sale_price) - Number(offer.supplierCost))}</span>}</span></div>) : <p className="text-xs text-[#777780]">Sin ofertas de proveedores.</p>}
                  </div>
                  <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={event => { event.preventDefault(); void saveStoreBatteryListing(item); }}>
                    <label className={label + ' md:col-span-2'}>Nombre comercial<input className={field} value={draft.storeTitle} onChange={event => setStoreListingDrafts(current => ({...current,[item.id]:{...draft,storeTitle:event.target.value}}))} placeholder={'Batería ' + typeLabel + ' para ' + item.device_model}/></label>
                    <label className={label + ' md:col-span-2'}>Descripción para el cliente<textarea className={field + ' min-h-20 py-3'} value={draft.salesDescription} onChange={event => setStoreListingDrafts(current => ({...current,[item.id]:{...draft,salesDescription:event.target.value}}))}/></label>
                    <label className={label}>Imagen (URL)<input type="url" className={field} value={draft.imageUrl} onChange={event => setStoreListingDrafts(current => ({...current,[item.id]:{...draft,imageUrl:event.target.value}}))}/></label>
                    <label className={label}>Precio de venta (MXN)<input type="number" min="0" step="0.01" className={field} value={draft.salePrice} onChange={event => setStoreListingDrafts(current => ({...current,[item.id]:{...draft,salePrice:event.target.value}}))} placeholder="Déjalo vacío si falta definir"/></label>
                    {draft.imageUrl && <div className="flex items-center gap-3 md:col-span-2"><img src={draft.imageUrl} alt={draft.storeTitle || item.device_model} className="h-16 w-16 rounded-lg border object-contain"/><span className="text-xs text-[#6E6E73]">Vista previa</span></div>}
                    <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={draft.published} onChange={event => setStoreListingDrafts(current => ({...current,[item.id]:{...draft,published:event.target.checked}}))}/>Publicar cuando los datos estén completos</label>
                    <div className="flex justify-end md:col-span-2"><button type="submit" className={button} disabled={busy}>Guardar ficha de batería</button></div>
                  </form>
                </article>;
              })}
              {(workspace?.batteryCatalog || []).length === 0 && <p className="text-sm text-[#6E6E73]">No hay baterías registradas en el catálogo maestro.</p>}
            </div>
          </section>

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
              <label className={label}>Forma de pago
                <select name="paymentMode" className={field} defaultValue="prepaid">
                  <option value="prepaid">Prepago · confirmar transferencia antes de asignar</option>
                  <option value="cash_on_delivery">Pago al recibir · repartidor adelanta costos</option>
                </select>
              </label>
              <p className="md:col-span-2 rounded-xl bg-[#F5F5F7] px-3.5 py-3 text-sm text-[#55555D]">
                En pago al recibir, el cliente autoriza la cotización desde su cuenta; después se asigna un repartidor con capital suficiente. La recolección se libera al verificar el adelanto.
              </p>
              <div className="md:col-span-2">
                <button className={button} type="submit" disabled={busy}>Guardar cotización</button>
              </div>
            </form>
          </section>

          <section className={card}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-semibold text-[#1D1D1F]">Personal y proveedores</h2><p className="text-sm text-[#6E6E73]">Solo tú creas y suspendes cuentas. Suspender bloquea el acceso sin borrar órdenes, inventario ni historial.</p></div>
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
                  {s.role === 'technician' && (
                    <div className="mt-3 rounded-xl bg-[#F5F7FA] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73]">Reputación de servicio</p>
                      {Number(s.rating_count || 0) > 0 ? (
                        <div>
                          <div className="mt-1 flex items-baseline gap-2">
                            <strong className="text-xl tabular-nums text-[#1D1D1F]">{Number(s.average_rating).toFixed(2)} / 5</strong>
                            <span className="text-xs text-[#6E6E73]">{s.rating_count} evaluaciones</span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-[#55555D]">
                            <span>Calidad: {Number(s.workmanship_rating || 0).toFixed(1)}/5</span>
                            <span>Limpieza: {Number(s.cleanliness_rating || 0).toFixed(1)}/5</span>
                            <span>Presentación: {Number(s.presentation_rating || 0).toFixed(1)}/5</span>
                            <span>Comunicación: {Number(s.communication_rating || 0).toFixed(1)}/5</span>
                          </div>
                        </div>
                      ) : <p className="mt-1 text-sm text-[#6E6E73]">Aún sin evaluaciones de clientes</p>}
                    </div>
                  )}

                  {s.phone && <p className="text-sm text-[#6E6E73]">{s.phone}</p>}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3">
                    <span className={s.is_active ? 'text-xs font-medium text-emerald-700' : 'text-xs font-medium text-[#777780]'}>
                      {s.is_active ? 'Acceso activo' : 'Acceso suspendido'}
                    </span>
                    <button type="button" className={secondary} disabled={busy} onClick={() => void setStaffActive(s)}>
                      {s.is_active ? 'Suspender acceso' : 'Reactivar acceso'}
                    </button>
                  </div>
                </article>
              ))}
              {(workspace?.staff || []).length === 0 && <p className="text-sm text-[#6E6E73]">Todavía no hay personal registrado.</p>}
            </div>
          </section>

          <section className={card}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1D1D1F]">Ventas de tienda y margen bruto</h2>
                <p className="text-sm text-[#6E6E73]">El costo proveedor se toma de la fotografía de cada pedido. Si falta asignación de proveedor, el margen queda pendiente y no se presenta como ganancia.</p>
              </div>
              <span className="text-sm tabular-nums text-[#6E6E73]">{(workspace?.storeOrders || []).length} pedidos</span>
            </div>
            <div className="flex flex-col gap-3">
              {(workspace?.storeOrders || []).map(order => (
                <article key={order.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#1D1D1F]">{order.order_number}</p>
                      <p className="mt-1 text-sm font-medium text-[#1D1D1F]">{order.customer_name}</p>
                      <p className="mt-1 text-xs text-[#777780]">{new Date(order.created_at).toLocaleString('es-MX')} · {prettyStatus(order.order_status)}</p>
                    </div>
                    <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs text-[#55555D]">{order.payment_status === 'paid' ? 'Pagado' : 'Pago pendiente'}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                    <div><p className="text-xs text-[#777780]">Venta de productos</p><p className="font-semibold">{mxn(order.subtotal)}</p></div>
                    <div><p className="text-xs text-[#777780]">Servicio de reparación</p><p className="font-semibold">{mxn(order.repair_total)}</p></div>
                    <div><p className="text-xs text-[#777780]">Costo proveedor</p><p className="font-semibold">{order.supplier_cost_recorded ? mxn(order.supplier_cost) : 'Pendiente'}</p></div>
                    <div><p className="text-xs text-[#777780]">Margen bruto</p><p className="font-semibold">{order.supplier_cost_recorded && order.gross_margin !== null ? mxn(order.gross_margin) : 'Pendiente de proveedor'}</p></div>
                  </div>
                  <div className="mt-3 border-t border-[#E5E5EA] pt-3">
                    {(order.items || []).map((item, index) => (
                      <div key={order.id + '-' + index} className="flex items-center justify-between gap-3 py-1 text-xs text-[#55555D]">
                        <span>{item.name} · {item.quantity} pza.</span><span className="tabular-nums">{mxn(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-[#777780]">Entrega cobrada al cliente: {mxn(order.shipping_cost)} · Total: {mxn(order.total_amount)}</p>
                </article>
              ))}
              {(workspace?.storeOrders || []).length === 0 && <p className="text-sm text-[#6E6E73]">Todavía no hay pedidos de tienda registrados.</p>}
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
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4 xl:grid-cols-4">
                    <div><p className="text-xs text-[#777780]">Pieza cliente</p><p className="font-semibold">{mxn(order.parts_amount)}</p></div>
                    <div><p className="text-xs text-[#777780]">Mano de obra cliente</p><p className="font-semibold">{mxn(order.labor_amount)}</p></div>
                    <div><p className="text-xs text-[#777780]">Costo técnico</p><p className="font-semibold">{mxn(order.technician_amount || 0)}</p></div>
                    <div><p className="text-xs text-[#777780]">Costo proveedor</p><p className="font-semibold">{mxn(order.supplier_amount || 0)}</p></div>
                    <div><p className="text-xs text-[#777780]">Margen bruto</p><p className="font-semibold">{order.supplier_cost_recorded ? mxn(order.gross_margin || 0) : 'Pendiente'}</p></div>
                    <div><p className="text-xs text-[#777780]">Costo repartidor</p><p className="font-semibold">{mxn(order.delivery_driver_amount || 0)}</p></div>
                    <div><p className="text-xs text-[#777780]">Margen neto operativo</p><p className="font-semibold">{order.supplier_cost_recorded ? mxn(order.net_margin || 0) : 'Pendiente'}</p></div>
                    <div><p className="text-xs text-[#777780]">Total cliente</p><p className="font-semibold">{mxn(order.total_amount)}</p></div>
                  </div>
                  <p className="mt-1 text-xs text-[#6E6E73]">Pago del cliente: {order.payment_status === 'paid' ? 'Confirmado' : 'Pendiente'}</p>
                  <p className="mt-2 text-xs text-[#6E6E73]">Técnico: {order.technician_name || 'Sin asignar'} · Proveedor: {order.supplier_name || 'Sin asignar'} · Pieza: {prettyStatus(order.part_status || 'not_requested')}</p>
                  {order.status === 'awaiting_payment' && order.payment_status === 'unpaid' && order.payment_mode !== 'cash_on_delivery' && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-[#E5E5EA] pt-3 sm:flex-row">
                      <input className={field} placeholder="Referencia del cobro del cliente verificado" value={paymentRefs[order.id] || ''} onChange={e => setPaymentRefs(p => ({ ...p, [order.id]: e.target.value }))} />
                      <button className={button} type="button" disabled={busy} onClick={() => void confirmCustomerPayment(order)}>Confirmar pago y generar código A</button>
                    </div>
                  )}
                  {((order.status === 'paid' && order.payment_status === 'paid' && order.payment_mode !== 'cash_on_delivery') || (order.status === 'customer_approved' && order.payment_mode === 'cash_on_delivery')) && !order.technician_name && (
                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E5E5EA] pt-3 md:grid-cols-2">
                      <label className={label}>Técnico
                        <select className={field} value={assignments[order.id]?.technicianId || ''} onChange={e => updateAssignmentDraft(order,{technicianId:e.target.value})}>
                          <option value="">Seleccionar técnico</option>
                          {(workspace?.staff || []).filter(s => s.role === 'technician' && s.is_active).slice().sort((a,b) => Number(b.average_rating || 0) - Number(a.average_rating || 0) || Number(b.rating_count || 0) - Number(a.rating_count || 0)).map(s => <option key={s.id} value={s.id}>{s.full_name}{Number(s.rating_count || 0) ? ` · ${Number(s.average_rating).toFixed(1)}/5 (${s.rating_count})` : ' · Sin evaluaciones'}</option>)}
                        </select>
                      </label>
                      <label className={label}>Proveedor
                        <select className={field} value={assignments[order.id]?.supplierId || ''} onChange={e => updateAssignmentDraft(order,{supplierId:e.target.value})}>
                          <option value="">Sin proveedor (pieza propia)</option>
                          {(workspace?.staff || []).filter(s => s.role === 'supplier' && s.is_active).map(s => <option key={s.id} value={s.id}>{s.business_name || s.full_name}</option>)}
                        </select>
                      </label>
                      <label className={label}>Pago al técnico (MXN)
                        <input type="number" min="0" step="0.01" className={field} value={assignments[order.id]?.technicianAmount ?? '0'} onChange={e => updateAssignmentDraft(order,{technicianAmount:e.target.value})} />
                      </label>
                      <label className={label}>Costo de compra al proveedor (MXN)
                        <input type="number" min="0" step="0.01" className={field} value={assignments[order.id]?.supplierAmount ?? '0'} onChange={e => updateAssignmentDraft(order,{supplierAmount:e.target.value})} />
                      </label>
                      <label className={label}>Compensación del repartidor (MXN)
                        <input type="number" min="0" step="0.01" className={field} value={assignments[order.id]?.deliveryDriverAmount ?? '0'} onChange={e => updateAssignmentDraft(order,{deliveryDriverAmount:e.target.value})} />
                      </label>
                      <label className={label}>Pieza solicitada
                        <input className={field} value={assignments[order.id]?.partDescription ?? order.service_description} onChange={e => updateAssignmentDraft(order,{partDescription:e.target.value})} />
                      </label>
                      {order.payment_mode === 'cash_on_delivery' && (
                        <div className="md:col-span-2 grid grid-cols-1 gap-3 rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] p-3 md:grid-cols-2">
                          <p className="md:col-span-2 text-sm font-semibold text-[#1D1D1F]">Logística externa · grupo de WhatsApp</p>
                          <label className={label}>Zona general para publicar en el grupo
                            <input className={field} value={assignments[order.id]?.pickupZone || ''} onChange={e=>updateAssignmentDraft(order,{pickupZone:e.target.value})} placeholder="Colonia o zona, sin dirección exacta" />
                          </label>
                          <label className={label}>Teléfono del cliente
                            <input className={field} value={assignments[order.id]?.pickupPhone || ''} onChange={e=>updateAssignmentDraft(order,{pickupPhone:e.target.value})} required />
                          </label>
                          <label className={label + ' md:col-span-2'}>Dirección exacta de recolección
                            <input className={field} value={assignments[order.id]?.pickupAddress || ''} onChange={e=>updateAssignmentDraft(order,{pickupAddress:e.target.value})} placeholder="Calle, número, colonia y referencias" required />
                          </label>
                          <label className={label}>Ciudad
                            <input className={field} value={assignments[order.id]?.pickupCity || 'Tapachula'} onChange={e=>updateAssignmentDraft(order,{pickupCity:e.target.value})} required />
                          </label>
                          <label className={label}>Código postal
                            <input className={field} value={assignments[order.id]?.pickupPostalCode || ''} onChange={e=>updateAssignmentDraft(order,{pickupPostalCode:e.target.value})} />
                          </label>
                          <p className="md:col-span-2 text-xs leading-5 text-[#55555D]">La solicitud de WhatsApp muestra solo la zona general, el adelanto y la ganancia. El domicilio exacto y teléfono se comparten en privado únicamente después de verificar el adelanto.</p>
                        </div>
                      )}
                      <div className="md:col-span-2">
                        <button type="button" className={button} disabled={busy} onClick={() => void assignOrder(order)}>{order.payment_mode === 'cash_on_delivery' ? 'Preparar orden y solicitud de mandadito' : 'Asignar y generar código A'}</button>
                      </div>
                    </div>
                  )}
                  {order.delivery_assignment_id && (
                    <div className="mt-3 rounded-xl border border-[#D5E5F8] bg-[#F8FAFD] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#1D1D1F]">Coordinación del mandadito por WhatsApp</p>
                        <span className="text-xs text-[#6E6E73]">{prettyStatus(order.delivery_status || '')}</span>
                      </div>
                      <p className="mt-1 text-sm text-[#55555D]">Mandadito: {order.courier_name || 'Aún no acepta'}{order.courier_phone ? ' · ' + order.courier_phone : ''}</p>
                      {order.delivery_status === 'awaiting_advance' && !order.whatsapp_posted_at && (
                        <div className="mt-3 space-y-2">
                          <p className="text-xs leading-5 text-[#6E6E73]">La publicación no contiene nombre, teléfono ni domicilio exacto del cliente. Abre WhatsApp, selecciona manualmente el grupo y envía la solicitud.</p>
                          <button type="button" className={button+' w-full'} onClick={()=>openWhatsAppCourierRequest(order)}>Preparar solicitud y abrir WhatsApp</button>
                        </div>
                      )}
                      {order.delivery_status === 'awaiting_advance' && !order.whatsapp_posted_at && (
                        <button type="button" className={secondary+' mt-2 w-full'} disabled={busy} onClick={()=>void markWhatsAppRequestPosted(order)}>Ya publiqué la solicitud en el grupo</button>
                      )}
                      {order.delivery_status === 'awaiting_advance' && order.whatsapp_posted_at && !order.courier_name && (
                        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={e=>void registerExternalCourier(order,e)}>
                          <p className="sm:col-span-2 text-xs text-[#6E6E73]">Registra solo al primero cuya aceptación hayas comprobado en el grupo.</p>
                          <label className={label}>Nombre del mandadito<input className={field} name="courierName" minLength={2} maxLength={120} required /></label>
                          <label className={label}>Teléfono del mandadito<input className={field} name="courierPhone" maxLength={30} required /></label>
                          <button className={button+' sm:col-span-2'} type="submit" disabled={busy}>Registrar mandadito que aceptó</button>
                        </form>
                      )}
                      {order.delivery_status === 'awaiting_advance' && order.courier_name && (
                        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={e=>void recordExternalAdvance(order,e)}>
                          <p className="sm:col-span-2 text-xs text-[#6E6E73]">Adelanto esperado: <strong>{mxn(order.advance_amount_mxn || 0)}</strong>. Captura el pago después de recibirlo realmente.</p>
                          <label className={label}>Importe recibido (MXN)<input className={field} name="amountMxn" type="number" min="0.01" step="0.01" defaultValue={Number(order.advance_amount_mxn || 0).toFixed(2)} required /></label>
                          <label className={label}>Método<select className={field} name="paymentMethod" defaultValue="transfer"><option value="transfer">Transferencia</option><option value="cash">Efectivo</option></select></label>
                          <label className={label+' sm:col-span-2'}>Referencia (obligatoria en transferencia)<input className={field} name="paymentReference" maxLength={120}/></label>
                          <label className={label+' sm:col-span-2'}>Notas o comprobante de referencia<input className={field} name="notes" maxLength={500}/></label>
                          <button className={button+' sm:col-span-2'} type="submit" disabled={busy}>Registrar adelanto recibido</button>
                        </form>
                      )}
                      {order.delivery_status === 'advance_submitted' && (
                        <div className="mt-3 space-y-2">
                          <p className="text-sm text-[#55555D]">Adelanto registrado: {mxn(order.advance_submitted_amount_mxn || 0)} · {order.advance_payment_method === 'cash' ? 'Efectivo' : 'Transferencia'}</p>
                          <button type="button" className={button+' w-full'} disabled={busy} onClick={()=>void verifyDeliveryAdvance(order)}>Confirmar adelanto y liberar domicilio exacto</button>
                        </div>
                      )}
                      {order.advance_verified_at && order.pickup_address && (
                        <div className="mt-3 rounded-xl border border-[#B8C8DC] bg-white p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#315477]">Dirección liberada · compartir en privado</p>
                          <p className="mt-2 text-sm font-semibold text-[#1D1D1F]">{order.pickup_address}</p>
                          <p className="mt-1 text-sm text-[#55555D]">{order.delivery_customer_phone || order.customer_phone} · {order.pickup_city}</p>
                          <button type="button" className={secondary+' mt-2 w-full'} onClick={()=>void clipboard([order.pickup_address || '',order.delivery_customer_phone || order.customer_phone || '',order.pickup_city || 'Tapachula'].join(' · '))}>Copiar dirección y contacto</button>
                          {order.delivery_status === 'pickup_pending' && <button type="button" className={button+' mt-2 w-full'} disabled={busy} onClick={()=>void updateExternalCourierStage(order,'pickup')}>Confirmar que recogió el equipo</button>}
                          {order.delivery_status === 'picked_up' && <button type="button" className={button+' mt-2 w-full'} disabled={busy} onClick={()=>void updateExternalCourierStage(order,'handover')}>Confirmar entrega al técnico</button>}
                          {order.delivery_status === 'ready_for_return' && <button type="button" className={button+' mt-2 w-full'} disabled={busy} onClick={()=>void updateExternalCourierStage(order,'collect-ready')}>Confirmar que recibió el equipo reparado</button>}
                        </div>
                      )}
                      {order.delivery_status === 'awaiting_technician_receipt' && <p className="mt-3 text-xs text-[#6E6E73]">El equipo está en traslado al técnico. El técnico debe confirmar la recepción desde su cuenta.</p>}
                      {order.delivery_status === 'at_technician' && <p className="mt-3 text-xs text-[#6E6E73]">Equipo recibido por el técnico. La validación del código A habilita el inicio de reparación.</p>}
                      {order.delivery_status === 'repairing' && <p className="mt-3 text-xs text-[#6E6E73]">Reparación en curso. El técnico debe subir evidencia del equipo reparado y marcarlo listo antes del regreso.</p>}
                      {order.delivery_status === 'returning' && (
                        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={e=>void recordExternalCollection(order,e)}>
                          <p className="sm:col-span-2 text-sm font-semibold text-[#1D1D1F]">Registrar el cobro que el mandadito recibió del cliente</p>
                          <label className={label}>Importe cobrado (MXN)<input className={field} name="collectedAmountMxn" type="number" min="0.01" step="0.01" defaultValue={Number(order.total_amount || 0).toFixed(2)} required /></label>
                          <label className={label}>Método<select className={field} name="collectionMethod" defaultValue="cash"><option value="cash">Efectivo</option><option value="transfer">Transferencia</option></select></label>
                          <label className={label+' sm:col-span-2'}>Referencia (obligatoria en transferencia)<input className={field} name="collectionReference" maxLength={120}/></label>
                          <button className={button+' sm:col-span-2'} type="submit" disabled={busy}>Registrar cobro al cliente</button>
                        </form>
                      )}
                      {order.delivery_status === 'delivered_pending_customer' && <p className="mt-3 text-xs text-[#6E6E73]">Cobro registrado. Falta que el cliente confirme la recepción desde su cuenta.</p>}
                      {order.delivery_status === 'awaiting_settlement' && (
                        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={e=>void recordExternalSettlement(order,e)}>
                          <p className="sm:col-span-2 text-sm font-semibold text-[#1D1D1F]">Liquidación pendiente para Tapachula Store: {mxn(order.store_settlement_amount_mxn || 0)}</p>
                          <label className={label}>Importe entregado a la tienda (MXN)<input className={field} name="amountMxn" type="number" min="0" step="0.01" defaultValue={Number(order.store_settlement_amount_mxn || 0).toFixed(2)} required /></label>
                          <label className={label}>Método<select className={field} name="paymentMethod" defaultValue="transfer"><option value="transfer">Transferencia</option><option value="cash">Efectivo</option></select></label>
                          <label className={label+' sm:col-span-2'}>Referencia (obligatoria si es transferencia)<input className={field} name="paymentReference" maxLength={120}/></label>
                          <button className={button+' sm:col-span-2'} type="submit" disabled={busy}>Registrar liquidación recibida</button>
                        </form>
                      )}
                      {order.delivery_status === 'settlement_submitted' && <button type="button" className={button+' mt-3 w-full'} disabled={busy} onClick={()=>void verifyDeliverySettlement(order)}>Verificar liquidación y cerrar servicio</button>}
                      {order.delivery_status === 'settled' && <p className="mt-3 text-sm font-semibold text-[#16733B]">Logística y liquidación cerradas.</p>}
                    </div>
                  )}
                  {order.delivery_assignment_id && (
                    <div className="mt-3 rounded-xl border border-[#E5E5EA] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#1D1D1F]">Pagos que Tapachula Store entrega al mandadito</p>
                        <p className="text-sm font-semibold tabular-nums">{mxn(order.courier_paid_total || 0)} registrados</p>
                      </div>
                      <p className="mt-1 text-xs text-[#6E6E73]">Este registro corresponde a pagos salientes de la tienda; es independiente del adelanto, el cobro al cliente y la liquidación final.</p>
                      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={e=>void recordCourierPayment(order,e)}>
                        <label className={label}>Nombre del mandadito<input className={field} name="courierName" required minLength={2} maxLength={120} placeholder="Nombre de quien realizó el servicio"/></label>
                        <label className={label}>Teléfono (opcional)<input className={field} name="courierPhone" maxLength={30} placeholder="Número de contacto"/></label>
                        <label className={label}>Importe pagado (MXN)<input className={field} name="amountMxn" type="number" min="0.01" step="0.01" required/></label>
                        <label className={label}>Método de pago<select className={field} name="paymentMethod" defaultValue="transfer"><option value="transfer">Transferencia</option><option value="cash">Efectivo</option></select></label>
                        <label className={label + ' sm:col-span-2'}>Referencia (obligatoria para transferencia)<input className={field} name="paymentReference" maxLength={120} placeholder="Folio o referencia"/></label>
                        <label className={label + ' sm:col-span-2'}>Notas<input className={field} name="notes" maxLength={500} placeholder="Concepto, viaje o aclaración"/></label>
                        <button className={button + ' sm:col-span-2'} type="submit" disabled={busy}>Registrar pago al mandadito</button>
                      </form>
                      {(order.courier_payments || []).length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-[#E5E5EA] pt-3">
                          {(order.courier_payments || []).map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#55555D]">
                            <span>{p.courierName} · {p.method === 'transfer' ? 'Transferencia' : 'Efectivo'}{p.reference ? ' · ' + p.reference : ''}</span>
                            <strong className="tabular-nums text-[#1D1D1F]">{mxn(p.amount)}</strong>
                          </div>)}
                        </div>
                      )}
                    </div>
                  )}

                  {order.delivery_assignment_id && <DeliveryEvidenceGallery assignmentId={order.delivery_assignment_id} />}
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
                {order.status === 'assigned' && (order.payment_mode !== 'cash_on_delivery' || order.delivery_status === 'at_technician') && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input className={field} inputMode="numeric" maxLength={6} placeholder="Código A del cliente" value={techCodes[order.id] || ''} onChange={e => setTechCodes(p => ({ ...p, [order.id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
                    <button type="button" className={button} disabled={busy} onClick={() => void verifyCustomerCode(order)}>Validar código A</button>
                  </div>
                )}
                {order.delivery_status === 'awaiting_technician_receipt' && order.delivery_assignment_id && (
                  <div className="mt-3 space-y-2">
                    <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#B8B8C0] px-3 text-sm font-semibold text-[#45454D]">Fotografiar recepción del equipo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];void uploadTechnicianEvidence(order,'technician_receipt',file);e.currentTarget.value='';}}/></label>
                    <button type="button" className={button+' w-full'} disabled={busy} onClick={()=>void confirmTechnicianReceipt(order)}>Confirmar recepción del equipo</button>
                  </div>
                )}
                {supplierCodes[order.id] && (
                  <div className="mt-3 rounded-xl border border-[#D5E5F8] bg-[#F4F8FD] p-3">
                    <p className="text-xs font-semibold text-[#174A7A]">Código B · entrégalo al área de suministro</p>
                    <div className="mt-1 flex items-center justify-between gap-3"><strong className="font-mono text-2xl tracking-[0.2em]">{supplierCodes[order.id]}</strong><button type="button" className={secondary} onClick={() => void clipboard(supplierCodes[order.id])}>Copiar</button></div>
                    <p className="mt-1 text-xs text-[#6E6E73]">No muestra la identidad del proveedor ni información del cliente.</p>
                  </div>
                )}
                {order.status === 'repairing' && (
                  <div className="mt-3 space-y-2">
                    {order.payment_mode === 'cash_on_delivery' && order.delivery_assignment_id && (
                      <>
                        <p className="text-xs leading-5 text-[#6E6E73]">Antes de devolver el equipo, documenta su estado final y las pruebas realizadas. Esta evidencia queda asociada a la orden.</p>
                        <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#B8B8C0] px-3 text-sm font-semibold text-[#45454D]">Fotografiar equipo reparado y pruebas<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];void uploadTechnicianEvidence(order,'ready_device_pickup',file);e.currentTarget.value='';}}/></label>
                      </>
                    )}
                    <button type="button" className={button} disabled={busy} onClick={() => void updateTechStatus(order.id, 'ready')}>Marcar equipo listo para entrega</button>
                  </div>
                )}
              </article>
            ))}
            {(workspace?.orders || []).length === 0 && <p className="text-sm text-[#6E6E73]">No tienes órdenes asignadas.</p>}
          </div>
        </section>
      )}

      {session.role === 'supplier' && (
        <>
        <section className={card}>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-[#1D1D1F]">Mi inventario de pantallas</h2>
            <p className="text-sm text-[#6E6E73]">Registra cada modelo, tecnología, costo de compra y existencias. El costo solo lo ve tu cuenta y el propietario de Tapachula Store.</p>
          </div>
          <form onSubmit={createSupplierScreenInventory} className="grid gap-3 md:grid-cols-2">
            <label className={label}>Modelo compatible
              <select name="deviceModel" className={field} required defaultValue=""><option value="" disabled>Selecciona el modelo</option>{(workspace?.appleModels || []).map(model => <option key={model.id} value={model.display_name}>{model.display_name}</option>)}</select>
            </label>
            <label className={label}>Tipo de pantalla
              <select name="screenType" className={field} required defaultValue="incell">
                <option value="incell">Incell</option>
                <option value="oled">OLED</option>
                <option value="soft_oled">Soft OLED</option>
                <option value="remanufactured">Remanufacturada</option>
              </select>
            </label>
            <label className={label}>SKU o referencia (opcional)
              <input name="supplierSku" className={field} />
            </label>
            <label className={label}>Tu costo de compra para Tapachula Store (MXN)
              <input name="supplierCost" type="number" min="0" step="0.01" className={field} required />
            </label>
            <label className={label}>Existencias disponibles
              <input name="quantity" type="number" min="0" step="1" defaultValue="1" className={field} required />
            </label>
            <div className="md:col-span-2">
              <button className={button} type="submit" disabled={busy}>Registrar pantalla</button>
            </div>
          </form>

          <div className="mt-5 flex flex-col gap-3">
            {(workspace?.screenInventory || []).map(item => {
              const draft = supplierInventoryDrafts[item.id] || {
                supplierSku: item.supplier_sku || '',
                supplierCost: String(item.supplier_cost),
                quantity: String(item.quantity),
              };
              const technologyLabel = item.screen_type === 'soft_oled' ? 'Soft OLED'
                : item.screen_type === 'remanufactured' ? 'Remanufacturada'
                : item.screen_type === 'incell' ? 'Incell' : 'OLED';
              return (
                <article key={item.id} className="rounded-xl border border-[#E5E5EA] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1D1D1F]">{item.device_model} · {technologyLabel}</p>
                      <p className="mt-1 text-xs text-[#6E6E73]">{item.published ? 'La ficha ya está publicada por Tapachula Store' : 'Pendiente de revisión y publicación por Tapachula Store'}</p>
                    </div>
                    <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs text-[#55555D]">Costo visible solo para ti y el propietario</span>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-3">
                    <label className={label}>SKU o referencia
                      <input className={field} value={draft.supplierSku} onChange={event => setSupplierInventoryDrafts(current => ({ ...current, [item.id]: { ...draft, supplierSku: event.target.value } }))} />
                    </label>
                    <label className={label}>Tu costo de compra (MXN)
                      <input className={field} type="number" min="0" step="0.01" value={draft.supplierCost} onChange={event => setSupplierInventoryDrafts(current => ({ ...current, [item.id]: { ...draft, supplierCost: event.target.value } }))} />
                    </label>
                    <label className={label}>Existencias
                      <input className={field} type="number" min="0" step="1" value={draft.quantity} onChange={event => setSupplierInventoryDrafts(current => ({ ...current, [item.id]: { ...draft, quantity: event.target.value } }))} />
                    </label>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button type="button" className={secondary} disabled={busy} onClick={() => void saveSupplierScreenInventory(item)}>Actualizar mi inventario</button>
                  </div>
                </article>
              );
            })}
            {(workspace?.screenInventory || []).length === 0 && <p className="text-sm text-[#6E6E73]">Aún no has registrado pantallas para Tapachula Store.</p>}
          </div>
        </section>

        <section className={card}>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-[#1D1D1F]">Mi inventario de baterías</h2>
            <p className="text-sm text-[#6E6E73]">Registra o actualiza tus costos y existencias. No verás precios de venta ni información de otros proveedores.</p>
          </div>
          <form onSubmit={createSupplierBatteryInventory} className="grid gap-3 md:grid-cols-2">
            <label className={label}>Modelo<select name="deviceModel" className={field} required value={supplierBatteryModel} onChange={event => setSupplierBatteryModel(event.target.value)}><option value="" disabled>Selecciona modelo</option>{(workspace?.appleModels || []).map(model => <option key={model.id} value={model.display_name}>{model.display_name}</option>)}</select></label>
            <label className={label}>Tipo de batería<select name="batteryType" className={field} required defaultValue="generic"><option value="generic">Genérica</option><option value="original_new">Original nueva</option>{!/^iPhone (11|12)( |$)/.test(supplierBatteryModel) && <option value="remanufactured">Remanufacturada</option>}</select></label>
            <label className={label}>SKU o referencia<input name="supplierSku" className={field}/></label>
            <label className={label}>Tu costo de compra (MXN)<input name="supplierCost" type="number" min="0" step="0.01" className={field} required/></label>
            <label className={label}>Existencias<input name="quantity" type="number" min="0" step="1" defaultValue="1" className={field} required/></label>
            <div className="md:col-span-2"><button type="submit" className={button} disabled={busy}>Registrar o actualizar batería</button></div>
          </form>
          <div className="mt-5 flex flex-col gap-3">
            {(workspace?.batteryInventory || []).map(item => {
              const draft = supplierInventoryDrafts[item.id] || {supplierSku:item.supplier_sku || '',supplierCost:String(item.supplier_cost),quantity:String(item.quantity)};
              const typeLabel = item.battery_type === 'generic' ? 'Genérica' : item.battery_type === 'original_new' ? 'Original nueva' : 'Remanufacturada';
              return <article key={item.id} className="rounded-xl border border-[#E5E5EA] p-4">
                <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{item.device_model} · {typeLabel}</p><span className="text-xs text-[#6E6E73]">{item.published ? 'Ficha publicada' : 'Pendiente de publicación'}</span></div>
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <label className={label}>SKU<input className={field} value={draft.supplierSku} onChange={event => setSupplierInventoryDrafts(current => ({...current,[item.id]:{...draft,supplierSku:event.target.value}}))}/></label>
                  <label className={label}>Costo (MXN)<input type="number" min="0" step="0.01" className={field} value={draft.supplierCost} onChange={event => setSupplierInventoryDrafts(current => ({...current,[item.id]:{...draft,supplierCost:event.target.value}}))}/></label>
                  <label className={label}>Existencias<input type="number" min="0" step="1" className={field} value={draft.quantity} onChange={event => setSupplierInventoryDrafts(current => ({...current,[item.id]:{...draft,quantity:event.target.value}}))}/></label>
                </div>
                <div className="mt-3 flex justify-end"><button type="button" className={secondary} disabled={busy} onClick={() => void saveSupplierBatteryInventory(item)}>Actualizar mi batería</button></div>
              </article>;
            })}
            {(workspace?.batteryInventory || []).length === 0 && <p className="text-sm text-[#6E6E73]">Todavía no has registrado baterías.</p>}
          </div>
        </section>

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
        </>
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
