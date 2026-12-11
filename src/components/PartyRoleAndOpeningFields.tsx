import React from 'react';
import { Check, User, Truck, ArrowLeftRight } from 'lucide-react';
import { PartyRole } from '../types/inventory';

interface PartyRoleSelectorProps {
  value: PartyRole;
  onChange: (role: PartyRole) => void;
  compact?: boolean;
}

export const PartyRoleSelector: React.FC<PartyRoleSelectorProps> = ({
  value,
  onChange,
  compact = false
}) => {
  const options: Array<{
    role: PartyRole;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    activeBorder: string;
    activeBg: string;
    activeText: string;
    tickBg: string;
  }> = [
    {
      role: 'customer',
      title: 'Customer',
      subtitle: 'Buys phones / repairs from us',
      icon: User,
      activeBorder: 'border-indigo-500',
      activeBg: 'bg-indigo-50/70',
      activeText: 'text-indigo-900',
      tickBg: 'bg-indigo-600 border-indigo-600'
    },
    {
      role: 'supplier',
      title: 'Supplier',
      subtitle: 'Supplies stock / bills to us',
      icon: Truck,
      activeBorder: 'border-indigo-500',
      activeBg: 'bg-indigo-50/70',
      activeText: 'text-indigo-900',
      tickBg: 'bg-indigo-600 border-indigo-600'
    },
    {
      role: 'dual',
      title: 'Dual Party — Supplier & Customer (Buy & Sell)',
      subtitle: 'Supplies stock to us AND buys from us in one unified Ledger',
      icon: ArrowLeftRight,
      activeBorder: 'border-emerald-500',
      activeBg: 'bg-emerald-50/70',
      activeText: 'text-emerald-950',
      tickBg: 'bg-emerald-600 border-emerald-600'
    }
  ];

  return (
    <div>
      <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
        Party Type / Role (Tick One) *
      </label>
      <div className={`grid grid-cols-1 ${compact ? 'gap-1.5' : 'sm:grid-cols-2 gap-2'}`}>
        {options.map((opt) => {
          const Icon = opt.icon;
          const isChecked = value === opt.role;
          const spanFull = !compact && opt.role === 'dual';
          return (
            <button
              key={opt.role}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              onClick={() => onChange(opt.role)}
              className={`${spanFull ? 'sm:col-span-2' : ''} text-left rounded-xl border p-2.5 transition-all flex items-start gap-2.5 ${
                isChecked
                  ? `${opt.activeBorder} ${opt.activeBg} shadow-xs`
                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-slate-300'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                  isChecked
                    ? `${opt.tickBg} text-white`
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>

              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isChecked ? opt.activeText : 'text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="leading-snug">{opt.title}</span>
                </div>
                <div className="text-[10px] text-[#475569] mt-0.5 leading-snug">
                  {opt.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OpeningBalanceDirectionInputProps {
  amount: string;
  onAmountChange: (val: string) => void;
  direction: 'get' | 'give';
  onDirectionChange: (dir: 'get' | 'give') => void;
  currencySymbol: string;
  label?: string;
}

export const OpeningBalanceDirectionInput: React.FC<OpeningBalanceDirectionInputProps> = ({
  amount,
  onAmountChange,
  direction,
  onDirectionChange,
  currencySymbol,
  label = 'Opening Balance'
}) => {
  const numericAmount = Math.abs(parseFloat(amount) || 0);

  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-semibold text-[#475569]">
        {label}
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
        <div className="sm:col-span-5 relative">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-[#475569]">
            {currencySymbol}
          </span>
          <input
            type="number"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="0"
            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-2.5 py-2 text-xs font-mono font-bold text-[#0F172A] tabular-nums focus:outline-none focus:bg-white focus:border-indigo-500"
          />
        </div>

        <div className="sm:col-span-7 grid grid-cols-2 gap-1.5 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
          <button
            type="button"
            onClick={() => onDirectionChange('get')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
              direction === 'get'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            You Will Get
          </button>
          <button
            type="button"
            onClick={() => onDirectionChange('give')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
              direction === 'give'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-rose-700 hover:bg-rose-50'
            }`}
          >
            You Will Give
          </button>
        </div>
      </div>

      {numericAmount > 0 && (
        <div
          className={`text-[10px] font-semibold ${
            direction === 'get' ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {direction === 'get'
            ? `Initial Balance: Party owes you ${currencySymbol}${numericAmount.toLocaleString()} (Green · Receivable)`
            : `Initial Balance: You owe party ${currencySymbol}${numericAmount.toLocaleString()} (Red · Payable)`}
        </div>
      )}
    </div>
  );
};

export function toSignedOpeningBalance(
  amountStr: string,
  direction: 'get' | 'give'
): number {
  const abs = Math.abs(parseFloat(amountStr) || 0);
  if (abs === 0) return 0;
  return direction === 'get' ? +abs.toFixed(2) : -+abs.toFixed(2);
}

export function fromSignedOpeningBalance(signedValue?: number): {
  amount: string;
  direction: 'get' | 'give';
} {
  const val = signedValue || 0;
  return {
    amount: val === 0 ? '0' : String(Math.abs(val)),
    direction: val < 0 ? 'give' : 'get'
  };
}
