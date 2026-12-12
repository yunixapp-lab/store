import { CardPaymentDetails, CardPaymentInput } from '../types';

export function stripDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function detectCardBrand(
  digits: string
): 'Visa' | 'Mastercard' | 'Amex' | 'Tarjeta' {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) {
    return 'Mastercard';
  }
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Tarjeta';
}

export function formatCardNumber(raw: string): string {
  const digits = stripDigits(raw).slice(0, 16);
  const brand = detectCardBrand(digits);

  if (brand === 'Amex') {
    const part1 = digits.slice(0, 4);
    const part2 = digits.slice(4, 10);
    const part3 = digits.slice(10, 15);
    return [part1, part2, part3].filter(Boolean).join(' ');
  }

  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatCardExpiry(raw: string): string {
  const digits = stripDigits(raw).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}`;
}

export function isValidLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 16) return false;
  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = parseInt(digits[i] ?? '0', 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

export function isValidExpiry(expiry: string): boolean {
  const match = /^(\d{2})\/(\d{2})$/.exec(expiry.trim());
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const year = 2000 + parseInt(match[2], 10);
  if (month < 1 || month > 12) return false;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  return year > currentYear || (year === currentYear && month >= currentMonth);
}

export function validateCardInput(input: CardPaymentInput): string | null {
  const digits = stripDigits(input.cardNumber);
  const brand = detectCardBrand(digits);
  const expectedLength = brand === 'Amex' ? 15 : 16;

  if (digits.length !== expectedLength || !isValidLuhn(digits)) {
    return 'Ingresa un número de tarjeta válido.';
  }

  if (input.cardholderName.trim().length < 3) {
    return 'Ingresa el nombre del titular tal como aparece en la tarjeta.';
  }

  if (!isValidExpiry(input.expiry)) {
    return 'Ingresa una fecha de vencimiento válida (MM/AA) que no esté expirada.';
  }

  const cvvDigits = stripDigits(input.cvv);
  const expectedCvv = brand === 'Amex' ? 4 : 3;
  if (cvvDigits.length !== expectedCvv) {
    return `El código de seguridad (CVV) debe tener ${expectedCvv} dígitos.`;
  }

  return null;
}

export function buildCardPaymentDetails(
  input: CardPaymentInput
): CardPaymentDetails {
  const digits = stripDigits(input.cardNumber);
  const brand = detectCardBrand(digits);
  const last4 = digits.slice(-4);
  const authNum = Math.floor(100000 + Math.random() * 900000);

  return {
    brand,
    last4,
    authorizationCode: `AUTH-${authNum}`,
    cardholderName: input.cardholderName.trim().toUpperCase(),
    paidAt: Date.now(),
  };
}
