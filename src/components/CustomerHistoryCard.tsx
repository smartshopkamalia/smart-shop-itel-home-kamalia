import React, { useState } from 'react';
import {
  BellRing,
  ChevronDown,
  ChevronUp,
  History,
  PackageCheck,
  Receipt,
  Repeat,
  UserCheck,
  Wallet
} from 'lucide-react';
import { CustomerHistorySummary } from '../utils/imeiAndCustomerHistoryHelpers';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';

interface CustomerHistoryCardProps {
  summary: CustomerHistorySummary;
  currencySymbol: string;
  canViewKhata?: boolean;
  canViewSales?: boolean;
  defaultExpanded?: boolean;
  onQuickSelectParty?: (party: { type: 'customer' | 'supplier'; id: string }) => void;
}

export const CustomerHistoryCard: React.FC<CustomerHistoryCardProps> = ({
  summary,
  currencySymbol,
  canViewKhata = true,
  canViewSales = true,
  defaultExpanded = false,
  onQuickSelectParty
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!summary.hasContext) return null;

  const balanceMeta =
    summary.ledgerBalance !== null ? getUnifiedBalanceMeta(summary.ledgerBalance) : null;

  const readyDemandCount = summary.openDemands.filter((d) => d.availableStockQty > 0).length;

  return (
    <div className="bg-[#F8FAFC] border border-indigo-200/80 rounded-xl overflow-hidden text-xs">
      {/* Compact Header / Quick Summary Strip */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-50/40 transition-colors"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <History className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="font-bold text-[#0F172A] truncate">
              Customer History{summary.displayName ? ` · ${summary.displayName}` : ''}
            </span>
            {summary.sourceKind === 'walkin_matched_party' && (
              <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 text-[9px] font-bold">
                Saved Ledger Match
              </span>
            )}
            {readyDemandCount > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9px] font-bold inline-flex items-center gap-1">
                <PackageCheck className="w-2.5 h-2.5" />
                {readyDemandCount} Demand Ready
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#475569]">
            {canViewSales && (
              <span className="inline-flex items-center gap-1 font-medium text-[#0F172A]">
                <Receipt className="w-3 h-3 text-indigo-600 shrink-0" />
                <strong className="font-mono">{summary.visitCount}</strong>{' '}
                {summary.visitCount === 1 ? 'bill' : 'bills'}
                {summary.totalSpent > 0 && (
                  <span className="font-mono text-indigo-700 font-bold">
                    ({currencySymbol}
                    {summary.totalSpent.toLocaleString()})
                  </span>
                )}
              </span>
            )}

            {canViewKhata && balanceMeta && summary.ledgerBalance !== null && (
              <span className={`inline-flex items-center gap-1 font-mono font-bold ${balanceMeta.textClass}`}>
                <Wallet className="w-3 h-3 shrink-0" />
                {balanceMeta.direction === 'settled'
                  ? 'Khata: Settled (0)'
                  : `${balanceMeta.label}: ${currencySymbol}${Math.abs(
                      summary.ledgerBalance
                    ).toLocaleString()}`}
              </span>
            )}

            {summary.tradeInHistory.length > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                <Repeat className="w-3 h-3 shrink-0" />
                {summary.tradeInHistory.length} Trade-In
                {summary.tradeInHistory.length > 1 ? 's' : ''}
              </span>
            )}

            {summary.openDemands.length > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                <BellRing className="w-3 h-3 shrink-0" />
                {summary.openDemands.length} Open Demand
                {summary.openDemands.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 text-[10px] font-semibold text-indigo-600 shrink-0">
          <span className="hidden sm:inline">{expanded ? 'Hide' : 'Details'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Optional 1-tap Link Saved Ledger prompt when Walk-in phone/name matched */}
      {summary.sourceKind === 'walkin_matched_party' &&
        onQuickSelectParty &&
        (summary.matchedCustomer || summary.matchedSupplier) && (
          <div className="px-3 py-1.5 bg-indigo-50 border-t border-indigo-200 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-indigo-900 font-medium truncate">
              Matches saved{' '}
              {summary.matchedCustomer ? 'Customer' : 'Supplier/Dual Party'}:{' '}
              <strong>
                {summary.matchedCustomer?.name || summary.matchedSupplier?.name}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                if (summary.matchedCustomer) {
                  onQuickSelectParty({ type: 'customer', id: summary.matchedCustomer.id });
                } else if (summary.matchedSupplier) {
                  onQuickSelectParty({ type: 'supplier', id: summary.matchedSupplier.id });
                }
              }}
              className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
            >
              <UserCheck className="w-3 h-3" />
              <span>Link Party</span>
            </button>
          </div>
        )}

      {/* Expanded Details */}
      {expanded && (
        <div className="px-3 pb-3 pt-2 border-t border-[#E2E8F0] bg-white space-y-3">
          {/* Open Demand List Items */}
          {summary.openDemands.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                <BellRing className="w-3 h-3" />
                <span>Open Demand Requests ({summary.openDemands.length})</span>
              </div>
              <div className="space-y-1">
                {summary.openDemands.map(({ entry, availableStockQty }) => (
                  <div
                    key={entry.id}
                    className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                      availableStockQty > 0
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] truncate">
                        {entry.brand ? `${entry.brand} · ` : ''}
                        {entry.requestedItem} (Qty: {entry.quantity})
                      </div>
                      <div className="text-[10px] text-[#475569]">
                        Logged {entry.dateRecorded} · {entry.status}
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </div>
                    </div>
                    {availableStockQty > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                        {availableStockQty} In Stock Now
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold shrink-0">
                        Waiting
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Purchases */}
          {canViewSales && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                <span className="flex items-center gap-1">
                  <Receipt className="w-3 h-3 text-indigo-600" />
                  <span>Recent Purchased Items ({summary.recentItems.length})</span>
                </span>
                {summary.lastVisitDate && (
                  <span className="font-mono normal-case text-[#475569]">
                    Last visit: {summary.lastVisitDate}
                  </span>
                )}
              </div>

              {summary.recentItems.length === 0 ? (
                <div className="text-[11px] text-[#475569] italic py-1">
                  No past sale invoices recorded for this party yet.
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                  {summary.recentItems.map((it, idx) => (
                    <div
                      key={`${it.invoiceId}-${idx}`}
                      className="px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A] truncate">
                          {it.quantity}× {it.name}
                        </div>
                        <div className="text-[10px] text-[#475569] font-mono truncate">
                          {it.date} · #{it.invoiceNumber}
                          {it.identifier ? ` · ${it.identifier}` : ''}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#0F172A] tabular-nums shrink-0">
                        {currencySymbol}
                        {it.total.toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Prior Trade-In History */}
          {summary.tradeInHistory.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                <Repeat className="w-3 h-3" />
                <span>Prior Trade-In / Used Phone History ({summary.tradeInHistory.length})</span>
              </div>
              <div className="space-y-1">
                {summary.tradeInHistory.map((ti) => (
                  <div
                    key={ti.key}
                    className="px-2.5 py-1.5 bg-amber-50/50 border border-amber-200 rounded-lg flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] truncate">
                        {ti.brand} {ti.modelName}
                      </div>
                      <div className="text-[10px] text-[#475569] font-mono truncate">
                        {ti.date} · {ti.imei}
                        {ti.invoiceNumber ? ` · #${ti.invoiceNumber}` : ''} · {ti.currentStatus}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-amber-800 tabular-nums shrink-0">
                      {currencySymbol}
                      {ti.tradeInValue.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
