import React from 'react';
import { Smartphone, Headphones, RotateCcw } from 'lucide-react';
import { ResolvedLedgerBreakdown } from '../utils/partyLedgerHelpers';

interface LedgerItemizedBreakdownProps {
  breakdown: ResolvedLedgerBreakdown;
  currencySymbol: string;
  searchHighlight?: string;
}

export const LedgerItemizedBreakdown: React.FC<LedgerItemizedBreakdownProps> = ({
  breakdown,
  currencySymbol,
  searchHighlight = ''
}) => {
  if (!breakdown || breakdown.items.length === 0) return null;

  const q = searchHighlight.trim().toLowerCase();

  return (
    <div className="mt-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 space-y-2">
      {breakdown.items.map((item) => {
        const isReturnSource =
          breakdown.sourceType === 'purchase_return' ||
          breakdown.sourceType === 'sale_return';

        return (
          <div
            key={item.key}
            className="text-[11px] border-b last:border-b-0 border-slate-200/80 pb-1.5 last:pb-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {isReturnSource ? (
                  <RotateCcw className="w-3 h-3 text-amber-600 shrink-0" />
                ) : item.itemType === 'device' ? (
                  <Smartphone className="w-3 h-3 text-indigo-600 shrink-0" />
                ) : (
                  <Headphones className="w-3 h-3 text-[#475569] shrink-0" />
                )}
                <span className="font-bold text-[#0F172A]">{item.title}</span>
                {item.color && (
                  <span className="px-1.5 py-0.2 rounded bg-white border border-[#E2E8F0] text-[10px] font-medium text-[#475569]">
                    {item.color}
                  </span>
                )}
              </div>

              <div className="font-mono text-[11px] text-[#0F172A] tabular-nums whitespace-nowrap">
                <span className="text-[#475569]">
                  {item.quantity} × {currencySymbol}
                  {item.unitPrice.toLocaleString()}
                </span>
                {item.discount !== undefined && item.discount > 0 && (
                  <span className="text-emerald-600 ml-1">
                    (-{currencySymbol}
                    {item.discount.toLocaleString()})
                  </span>
                )}
                <span className="mx-1 text-slate-400">=</span>
                <strong className="text-[#0F172A]">
                  {currencySymbol}
                  {item.lineTotal.toLocaleString()}
                </strong>
              </div>
            </div>

            {item.imeis.length > 0 && (
              <div className="mt-1 pl-4 flex flex-wrap gap-1.5">
                {item.imeis.map((im) => {
                  const primaryImei = im.split('/')[0].trim();
                  const isReturnedToSup =
                    breakdown.sourceType === 'purchase' &&
                    item.returnedImeis?.has(primaryImei);
                  const isMatched = q !== '' && im.toLowerCase().includes(q);

                  return (
                    <span
                      key={im}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                        isMatched
                          ? 'bg-amber-100 text-amber-900 border-amber-400 font-bold ring-1 ring-amber-300'
                          : isReturnedToSup
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-white text-indigo-700 border-slate-200'
                      }`}
                    >
                      <span>IMEI: {im}</span>
                      {isReturnedToSup && (
                        <span className="font-sans font-bold text-[9px] uppercase text-rose-700 bg-rose-100 px-1 rounded">
                          Returned to Supplier
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {breakdown.billDiscount !== undefined && breakdown.billDiscount > 0 && (
        <div className="text-[10px] font-mono text-emerald-700 font-semibold text-right pt-0.5">
          Bill Discount: -{currencySymbol}
          {breakdown.billDiscount.toLocaleString()}
        </div>
      )}
    </div>
  );
};
