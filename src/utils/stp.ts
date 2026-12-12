import { StpPaymentDetails } from '../types';

const STP_BANK_CODE = '646';
const STP_PLAZA_CODE = '180';
const STP_MERCHANT_PREFIX = '11048';

export function computeClabeCheckDigit(first17Digits: string): string {
  const weights = [3, 7, 1];
  let sum = 0;

  for (let i = 0; i < 17; i += 1) {
    const digit = parseInt(first17Digits[i] ?? '0', 10);
    const weight = weights[i % 3];
    sum += (digit * weight) % 10;
  }

  return String((10 - (sum % 10)) % 10);
}

export function generateStpClabe(orderNumericId: number): string {
  const paddedOrder = String(orderNumericId).padStart(6, '0').slice(-6);
  const first17 = `${STP_BANK_CODE}${STP_PLAZA_CODE}${STP_MERCHANT_PREFIX}${paddedOrder}`;
  const checkDigit = computeClabeCheckDigit(first17);
  return `${first17}${checkDigit}`;
}

export function formatClabeGroups(clabe: string): string {
  return clabe.replace(/(\d{3})(\d{3})(\d{4})(\d{4})(\d{4})/, '$1 $2 $3 $4 $5');
}

export function generateStpReference(orderNumericId: number): string {
  return String(orderNumericId).padStart(7, '0');
}

export function generateStpTrackingKey(orderId: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const cleanOrder = orderId.replace(/[^A-Z0-9]/gi, '');
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `STP${y}${m}${d}${cleanOrder}${suffix}`;
}

export function createInitialStpDetails(
  orderId: string,
  orderNumericId: number
): StpPaymentDetails {
  const expiresAt = Date.now() + 30 * 60 * 1000;
  return {
    clabe: generateStpClabe(orderNumericId),
    beneficiary: 'BENEFICIARIO DE PRUEBA — NO TRANSFERIR',
    bankName: 'STP simulado — entorno de desarrollo',
    reference: generateStpReference(orderNumericId),
    concept: `Pago ${orderId}`,
    paymentStatus: 'pending',
    expiresAt,
  };
}

export function formatCountdown(msRemaining: number): string {
  const safeMs = Math.max(0, msRemaining);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
