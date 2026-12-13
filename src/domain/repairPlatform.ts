/**
 * Core domain rules for the Tapachula Store repair-service platform.
 *
 * This module deliberately contains no Stripe, Conekta, or bank SDK.
 * A provider is integrated later through PaymentProviderAdapter.
 */

export type Currency = 'MXN';

export interface Money {
  currency: Currency;
  /** Integer cents. Never store money as floating-point pesos. */
  amountMinor: number;
}

export type PaymentProvider = 'stripe' | 'conekta' | 'spei' | 'manual';
export type PaymentStatus =
  | 'created'
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'partially_refunded'
  | 'refunded'
  | 'disputed';

export interface PaymentRecord {
  provider: PaymentProvider;
  providerPaymentId?: string;
  status: PaymentStatus;
  amount: Money;
  /** Actual fee charged by the processor, not a customer surcharge. */
  processingFeeCharged?: Money;
  /** Amount of the original processing fee actually returned by the provider. */
  processingFeeReturned?: Money;
  confirmedAt?: string;
}

export type RepairOrderStatus =
  | 'draft'
  | 'awaiting_payment'
  | 'paid_pending_assignment'
  | 'assigned'
  | 'received_at_workshop'
  | 'diagnosis'
  | 'awaiting_customer_approval'
  | 'repairing'
  | 'quality_check'
  | 'ready_for_handoff'
  | 'delivered'
  | 'completed'
  | 'cancellation_requested'
  | 'cancelled'
  | 'refund_pending'
  | 'refunded'
  | 'exception';

export interface TechnicianPublicProfile {
  displayName: string;
  workshopName: string;
  /** Only include a coarse service-area label, never a private home address. */
  serviceArea: string;
}

export type AssignmentStatus =
  | 'not_started'
  | 'searching'
  | 'assigned'
  | 'accepted'
  | 'in_service'
  | 'completed'
  | 'failed';

export interface TechnicianAssignment {
  status: AssignmentStatus;
  technicianId?: string;
  /** Internal data; customer-facing access must use getCustomerVisibleTechnician. */
  publicProfile?: TechnicianPublicProfile;
  assignedAt?: string;
  acceptedAt?: string;
}

export interface RepairOrder {
  id: string;
  ticketCode: string;
  status: RepairOrderStatus;
  payment: PaymentRecord;
  assignment: TechnicianAssignment;
  customerId: string;
  serviceId: string;
  deviceModel: string;
  quotedTotal: Money;
  createdAt: string;
}

export interface CustomerVisibleTechnician {
  displayName: string;
  workshopName: string;
  serviceArea: string;
}

/**
 * The technician's identity is intentionally withheld until:
 * 1) payment has been confirmed by the provider/server, and
 * 2) an assignment has actually been made.
 *
 * Do not use client-side state to mark a payment as confirmed.
 */
export function getCustomerVisibleTechnician(
  order: RepairOrder
): CustomerVisibleTechnician | null {
  const hasConfirmedPayment = order.payment.status === 'confirmed';
  const hasValidAssignment =
    order.assignment.status === 'assigned' ||
    order.assignment.status === 'accepted' ||
    order.assignment.status === 'in_service' ||
    order.assignment.status === 'completed';

  if (!hasConfirmedPayment || !hasValidAssignment) return null;

  const profile = order.assignment.publicProfile;
  if (!profile) return null;

  return {
    displayName: profile.displayName,
    workshopName: profile.workshopName,
    serviceArea: profile.serviceArea,
  };
}

export function canStartTechnicianAssignment(order: RepairOrder): boolean {
  return (
    order.payment.status === 'confirmed' &&
    (order.status === 'paid_pending_assignment' ||
      order.status === 'assigned') &&
    (order.assignment.status === 'not_started' ||
      order.assignment.status === 'searching')
  );
}

const ALLOWED_TRANSITIONS: Record<RepairOrderStatus, RepairOrderStatus[]> = {
  draft: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['paid_pending_assignment', 'cancelled', 'exception'],
  paid_pending_assignment: [
    'assigned',
    'cancellation_requested',
    'exception',
  ],
  assigned: [
    'received_at_workshop',
    'cancellation_requested',
    'exception',
  ],
  received_at_workshop: ['diagnosis', 'cancellation_requested', 'exception'],
  diagnosis: [
    'awaiting_customer_approval',
    'repairing',
    'cancellation_requested',
    'exception',
  ],
  awaiting_customer_approval: [
    'repairing',
    'cancellation_requested',
    'exception',
  ],
  repairing: ['quality_check', 'exception'],
  quality_check: ['ready_for_handoff', 'repairing', 'exception'],
  ready_for_handoff: ['delivered', 'exception'],
  delivered: ['completed', 'exception'],
  completed: [],
  cancellation_requested: ['cancelled', 'refund_pending', 'exception'],
  cancelled: ['refund_pending'],
  refund_pending: ['refunded', 'exception'],
  refunded: [],
  exception: [
    'paid_pending_assignment',
    'assigned',
    'diagnosis',
    'awaiting_customer_approval',
    'repairing',
    'quality_check',
    'ready_for_handoff',
    'cancellation_requested',
    'refund_pending',
    'cancelled',
  ],
};

export function canTransitionRepairOrder(
  current: RepairOrderStatus,
  next: RepairOrderStatus
): boolean {
  return ALLOWED_TRANSITIONS[current].includes(next);
}

export type CancellationReason =
  | 'customer_changed_mind'
  | 'platform_unavailable'
  | 'supplier_unavailable'
  | 'technician_unavailable'
  | 'price_change_not_accepted'
  | 'repair_not_possible'
  | 'other';

export interface CancellationCostEvidence {
  /** The provider's actual original fee. */
  processingFeeCharged: Money;
  /** The portion of that original fee actually returned by the provider. */
  processingFeeReturned: Money;
  /** Supplier amount actually paid or contractually owed for this order. */
  supplierCostCommitted: Money;
  /** Amount recovered from the supplier after the cancellation. */
  supplierCostRecovered: Money;
  /** Technician compensation already earned or owed under the applicable agreement. */
  technicianCompensationDue: Money;
  /** Other direct, documented cost tied to this order. */
  otherDocumentedCost: Money;
}

export interface CancellationCostSummary {
  retainedProcessingFee: Money;
  unrecoveredSupplierCost: Money;
  technicianCompensationDue: Money;
  otherDocumentedCost: Money;
  totalPlatformCost: Money;
}

/**
 * Calculates Tapachula Store's evidenced cost exposure only.
 * It does NOT decide how much may legally be deducted from a customer's refund.
 * That decision requires a disclosed policy, the cancellation reason, applicable
 * consumer rights, and any required manual/legal review.
 */
export function summarizeCancellationCosts(
  evidence: CancellationCostEvidence
): CancellationCostSummary {
  const currency = evidence.processingFeeCharged.currency;
  const values = [
    evidence.processingFeeReturned,
    evidence.supplierCostCommitted,
    evidence.supplierCostRecovered,
    evidence.technicianCompensationDue,
    evidence.otherDocumentedCost,
  ];

  if (values.some((value) => value.currency !== currency)) {
    throw new Error('All cancellation cost amounts must use the same currency.');
  }

  const nonNegative = (value: number) =>
    Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;

  const retainedProcessingFee = nonNegative(
    evidence.processingFeeCharged.amountMinor -
      evidence.processingFeeReturned.amountMinor
  );
  const unrecoveredSupplierCost = nonNegative(
    evidence.supplierCostCommitted.amountMinor -
      evidence.supplierCostRecovered.amountMinor
  );
  const technicianCompensationDue = nonNegative(
    evidence.technicianCompensationDue.amountMinor
  );
  const otherDocumentedCost = nonNegative(
    evidence.otherDocumentedCost.amountMinor
  );

  return {
    retainedProcessingFee: { currency, amountMinor: retainedProcessingFee },
    unrecoveredSupplierCost: { currency, amountMinor: unrecoveredSupplierCost },
    technicianCompensationDue: { currency, amountMinor: technicianCompensationDue },
    otherDocumentedCost: { currency, amountMinor: otherDocumentedCost },
    totalPlatformCost: {
      currency,
      amountMinor:
        retainedProcessingFee +
        unrecoveredSupplierCost +
        technicianCompensationDue +
        otherDocumentedCost,
    },
  };
}

export interface RefundDecision {
  orderId: string;
  originalPayment: Money;
  customerRefund: Money;
  reason: CancellationReason;
  explanationShownToCustomer: string;
  policyVersion: string;
  approvedBy: string;
  approvedAt: string;
}

/**
 * Provider contract. Implementations must verify webhook signatures on the
 * server and must never trust a client redirect as proof of payment.
 */
export interface PaymentProviderAdapter {
  createCheckout(input: {
    orderId: string;
    amount: Money;
    customerEmail: string;
    returnUrl: string;
    cancelUrl: string;
    idempotencyKey: string;
  }): Promise<{ checkoutUrl: string; providerPaymentId: string }>;

  verifyWebhook(input: {
    rawBody: string | Uint8Array;
    signature: string;
  }): Promise<{
    providerPaymentId: string;
    orderId: string;
    status: 'confirmed' | 'failed' | 'refunded';
    amount: Money;
    occurredAt: string;
  }>;

  refund(input: {
    providerPaymentId: string;
    amount: Money;
    idempotencyKey: string;
  }): Promise<{
    providerRefundId: string;
    status: 'pending' | 'confirmed' | 'failed';
  }>;
}
