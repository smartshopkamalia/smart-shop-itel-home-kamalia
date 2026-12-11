import React from 'react';
import {
  ExternalLink,
  History,
  Package,
  Receipt,
  Repeat,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Wrench
} from 'lucide-react';
import {
  PurchaseBill,
  PurchaseReturn,
  SaleInvoice,
  SaleReturn
} from '../types/inventory';
import {
  ImeiLifecycleEvent,
  ImeiLifecycleResult
} from '../utils/imeiAndCustomerHistoryHelpers';

interface ImeiLifecycleTimelineProps {
  lifecycle: ImeiLifecycleResult;
  currencySymbol: string;
  canViewCost: boolean;
  onViewInvoice?: (invoice: SaleInvoice) => void;
  onViewPurchaseBill?: (bill: PurchaseBill) => void;
  onViewSaleReturn?: (saleReturn: SaleReturn) => void;
  onViewPurchaseReturn?: (purchaseReturn: PurchaseReturn) => void;
}

const EVENT_ACCENT_CLASS: Record<
  ImeiLifecycleEvent['type'],
  { iconBg: string; badgeText: string }
> = {
  purchase: {
    iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    badgeText: 'text-indigo-700'
  },
  initial_stock: {
    iconBg: 'bg-slate-100 text-slate-700 border-slate-200',
    badgeText: 'text-slate-700'
  },
  trade_in: {
    iconBg: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeText: 'text-amber-800'
  },
  sale: {
    iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    badgeText: 'text-emerald-700'
  },
  sale_return: {
    iconBg: 'bg-rose-50 text-rose-700 border-rose-200',
    badgeText: 'text-rose-700'
  },
  purchase_return: {
    iconBg: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeText: 'text-amber-800'
  },
  warranty_claim: {
    iconBg: 'bg-violet-50 text-violet-700 border-violet-200',
    badgeText: 'text-violet-700'
  },
  repair: {
    iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
    badgeText: 'text-sky-700'
  }
};

function renderEventIcon(type: ImeiLifecycleEvent['type']) {
  switch (type) {
    case 'purchase':
      return <ShoppingBag className="w-3.5 h-3.5" />;
    case 'trade_in':
      return <Repeat className="w-3.5 h-3.5" />;
    case 'initial_stock':
      return <Package className="w-3.5 h-3.5" />;
    case 'sale':
      return <Receipt className="w-3.5 h-3.5" />;
    case 'sale_return':
    case 'purchase_return':
      return <RotateCcw className="w-3.5 h-3.5" />;
    case 'warranty_claim':
      return <ShieldAlert className="w-3.5 h-3.5" />;
    case 'repair':
      return <Wrench className="w-3.5 h-3.5" />;
  }
}

export const ImeiLifecycleTimeline: React.FC<ImeiLifecycleTimelineProps> = ({
  lifecycle,
  currencySymbol,
  canViewCost,
  onViewInvoice,
  onViewPurchaseBill,
  onViewSaleReturn,
  onViewPurchaseReturn
}) => {
  if (!lifecycle || lifecycle.events.length === 0) return null;

  const { summary, events } = lifecycle;
  const statsParts: string[] = [
    `${summary.totalEvents} event${summary.totalEvents === 1 ? '' : 's'}`
  ];
  if (summary.purchaseCount > 0) statsParts.push(`${summary.purchaseCount} purchase`);
  if (summary.tradeInCount > 0) statsParts.push(`${summary.tradeInCount} trade-in`);
  if (summary.saleCount > 0)
    statsParts.push(`${summary.saleCount} sale${summary.saleCount === 1 ? '' : 's'}`);
  if (summary.saleReturnCount > 0)
    statsParts.push(
      `${summary.saleReturnCount} customer return${summary.saleReturnCount === 1 ? '' : 's'}`
    );
  if (summary.purchaseReturnCount > 0)
    statsParts.push(`${summary.purchaseReturnCount} supplier return`);
  if (summary.warrantyClaimCount > 0)
    statsParts.push(`${summary.warrantyClaimCount} warranty claim`);
  if (summary.repairCount > 0) statsParts.push(`${summary.repairCount} repair`);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>Complete Multi-Cycle History Timeline</span>
        </div>
        <div className="text-[11px] text-[#475569] tabular-nums">
          {statsParts.join(' · ')}
        </div>
      </div>

      <div className="relative space-y-2.5">
        {events.map((ev, index) => {
          const style = EVENT_ACCENT_CLASS[ev.type];
          const showAmount =
            ev.amount !== undefined &&
            !Number.isNaN(ev.amount) &&
            (!ev.isCostSensitive || canViewCost);

          return (
            <div
              key={ev.id}
              className="p-3 sm:p-3.5 bg-white border border-[#E2E8F0] rounded-xl flex items-start gap-3"
            >
              {/* Chronological Step Icon */}
              <div className="flex flex-col items-center shrink-0 pt-0.5">
                <div
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center ${style.iconBg}`}
                >
                  {renderEventIcon(ev.type)}
                </div>
                <span className="text-[10px] font-mono text-[#64748B] tabular-nums mt-1">
                  #{index + 1}
                </span>
              </div>

              {/* Event Content */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A] break-words">
                      {ev.title}
                    </div>
                    <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <span className={`font-semibold ${style.badgeText}`}>
                        {ev.badgeLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ev.date || 'No date'}</span>
                      {ev.partyLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0F172A]">{ev.partyLabel}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {showAmount && (
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
                        {currencySymbol}
                        {ev.amount!.toLocaleString()}
                      </div>
                      {ev.amountLabel && (
                        <div className="text-[10px] text-[#475569]">{ev.amountLabel}</div>
                      )}
                    </div>
                  )}
                </div>

                {ev.detailLines.length > 0 && (
                  <div className="text-[11px] text-[#475569] space-y-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2">
                    {ev.detailLines.map((line, lIdx) => (
                      <div key={lIdx} className="break-words">
                        {line}
                      </div>
                    ))}
                  </div>
                )}

                {/* Record Quick Links */}
                {(ev.invoice && onViewInvoice) ||
                (ev.purchaseBill && onViewPurchaseBill) ||
                (ev.saleReturn && onViewSaleReturn) ||
                (ev.purchaseReturn && onViewPurchaseReturn) ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {ev.invoice && onViewInvoice && (
                      <button
                        type="button"
                        onClick={() => onViewInvoice(ev.invoice!)}
                        className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>View Invoice #{ev.invoice.invoiceNumber}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}

                    {ev.purchaseBill && onViewPurchaseBill && (
                      <button
                        type="button"
                        onClick={() => onViewPurchaseBill(ev.purchaseBill!)}
                        className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>View Purchase Bill #{ev.purchaseBill.billNumber}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}

                    {ev.saleReturn && onViewSaleReturn && (
                      <button
                        type="button"
                        onClick={() => onViewSaleReturn(ev.saleReturn!)}
                        className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>
                          View Return Slip ({ev.saleReturn.returnNumber || ev.saleReturn.id})
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}

                    {ev.purchaseReturn && onViewPurchaseReturn && (
                      <button
                        type="button"
                        onClick={() => onViewPurchaseReturn(ev.purchaseReturn!)}
                        className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>
                          View Supplier Return ({ev.purchaseReturn.returnNumber || ev.purchaseReturn.id})
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
