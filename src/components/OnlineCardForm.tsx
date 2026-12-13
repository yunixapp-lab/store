import { CreditCard, Lock } from 'lucide-react';
import { CardPaymentInput } from '../types';
import {
  detectCardBrand,
  formatCardExpiry,
  formatCardNumber,
  stripDigits,
} from '../utils/card';

interface OnlineCardFormProps {
  value: CardPaymentInput;
  onChange: (next: CardPaymentInput) => void;
  defaultHolderName?: string;
}

export function OnlineCardForm({
  value,
  onChange,
  defaultHolderName = 'Carlos Mendoza',
}: OnlineCardFormProps) {
  const digits = stripDigits(value.cardNumber);
  const brand = detectCardBrand(digits);

  const fillTestCard = () => {
    onChange({
      cardNumber: '4532 0151 1283 0366',
      cardholderName: value.cardholderName.trim() || defaultHolderName,
      expiry: '12/28',
      cvv: '412',
    });
  };

  return (
    <div className="pt-4 mt-2 border-t border-[#E5E5EA] flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6E6E73]">
          <Lock className="w-3.5 h-3.5 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
          <span>Formulario de tarjeta en modo de prueba</span>
        </span>
        <button
          type="button"
          onClick={fillTestCard}
          className="inline-flex items-center min-h-[44px] px-2 -my-2 text-[12px] font-medium text-[#0066CC] hover:underline cursor-pointer"
        >
          Autocompletar tarjeta de prueba
        </button>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[#6E6E73]">
          Número de tarjeta
        </span>
        <div className="relative flex items-center">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            value={value.cardNumber}
            onChange={(e) =>
              onChange({
                ...value,
                cardNumber: formatCardNumber(e.target.value),
              })
            }
            placeholder="0000 0000 0000 0000"
            className="w-full min-h-[48px] pl-4 pr-24 rounded-[12px] bg-white border border-[#D2D2D7] font-mono text-[15px] text-[#1D1D1F] tabular-nums placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
          />
          <span className="absolute right-3 inline-flex items-center gap-1 text-[12px] font-medium text-[#6E6E73]">
            <CreditCard className="w-4 h-4 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
            <span>{digits.length > 0 ? brand : 'Tarjeta'}</span>
          </span>
        </div>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[#6E6E73]">
          Nombre en la tarjeta
        </span>
        <input
          type="text"
          autoComplete="cc-name"
          value={value.cardholderName}
          onChange={(e) =>
            onChange({ ...value, cardholderName: e.target.value })
          }
          placeholder="Nombre y apellido del titular"
          className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-[#6E6E73]">
            Vencimiento (MM/AA)
          </span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-exp"
            value={value.expiry}
            onChange={(e) =>
              onChange({ ...value, expiry: formatCardExpiry(e.target.value) })
            }
            placeholder="12/28"
            className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] font-mono text-[15px] text-[#1D1D1F] tabular-nums placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-[#6E6E73]">CVV</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="cc-csc"
            maxLength={4}
            value={value.cvv}
            onChange={(e) =>
              onChange({
                ...value,
                cvv: stripDigits(e.target.value).slice(0, 4),
              })
            }
            placeholder="123"
            className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] font-mono text-[15px] text-[#1D1D1F] tabular-nums placeholder:text-[#86868B] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20 transition-colors"
          />
        </label>
      </div>
    </div>
  );
}
