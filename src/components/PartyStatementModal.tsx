import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, Download } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { LedgerEntry } from '../types/inventory';
import {
  computeFilteredPartyStatement,
  downloadPartyStatementHtml,
  formatLocalDate,
  formatSettlementModeLabel,
  getBalanceDirectionLabel,
  getUnifiedBalanceMeta,
  resolveLedgerBreakdown
} from '../utils/partyLedgerHelpers';
import { DateRangeFilterBar } from './DateRangeFilterBar';

interface PartyStatementModalProps {
  isOpen: boolean;
  partyType: 'customer' | 'supplier';
  party: {
    id: string;
    name: string;
    phone?: string;
    address?: string;
    balance: number;
  } | null;
  entries: LedgerEntry[];
  initialFromDate?: string;
  initialToDate?: string;
  onClose: () => void;
}

export const PartyStatementModal: React.FC<PartyStatementModalProps> = ({
  isOpen,
  partyType,
  party,
  entries,
  initialFromDate = '',
  initialToDate = '',
  onClose
}) => {
  const {
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    devices,
    shopSettings
  } = useInventory();

  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);

  useEffect(() => {
    if (isOpen) {
      setFromDate(initialFromDate);
      setToDate(initialToDate);
    }
  }, [isOpen, initialFromDate, initialToDate]);

  const lookupData = useMemo(
    () => ({
      purchaseBills,
      purchaseReturns,
      invoices,
      saleReturns,
      devices
    }),
    [purchaseBills, purchaseReturns, invoices, saleReturns, devices]
  );

  const computed = useMemo(() => {
    if (!party) {
      return null;
    }
    return computeFilteredPartyStatement({
      partyType,
      rawEntries: entries,
      currentPartyBalance: party.balance,
      fromDate,
      toDate
    });
  }, [party, partyType, entries, fromDate, toDate]);

  if (!isOpen || !party || !computed) return null;

  const today = formatLocalDate(new Date());
  const cur = shopSettings.currencySymbol || 'Rs.';

  const handleDownloadHtml = () => {
    downloadPartyStatementHtml({
      partyType,
      party,
      rawEntries: entries,
      fromDate,
      toDate,
      shopSettings,
      data: lookupData
    });
  };

  const openingDir = getBalanceDirectionLabel(computed.openingBalance, partyType);
  const closingDir = getBalanceDirectionLabel(computed.closingBalance, partyType);
  const openingMeta = getUnifiedBalanceMeta(computed.openingBalance);
  const closingMeta = getUnifiedBalanceMeta(computed.closingBalance);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden print:shadow-none print:border-0 print:rounded-none max-h-[94dvh] sm:max-h-[92dvh] flex flex-col pb-safe print:max-h-none">
        {/* Top Action Bar */}
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            <span className="text-xs font-bold text-[#0F172A] truncate">
              Statement — {party.name}
            </span>
            <DateRangeFilterBar
              fromDate={fromDate}
              toDate={toDate}
              onChange={({ fromDate: f, toDate: t }) => {
                setFromDate(f);
                setToDate(t);
              }}
              compact
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Download Statement (.html)</span>
              <span className="sm:hidden">Download</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
              aria-label="Close statement"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Statement Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 text-[#0F172A] print:overflow-visible print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <h1 className="text-lg font-bold">{shopSettings.shopName}</h1>
              <p className="text-xs text-[#475569]">{shopSettings.tagline}</p>
              <p className="text-[11px] text-[#475569] mt-1">
                {shopSettings.address} · {shopSettings.phone}
              </p>
            </div>
            <div className="sm:text-right">
              <span className="inline-block px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                {partyType === 'supplier'
                  ? 'SUPPLIER / DUAL PARTY STATEMENT'
                  : 'CUSTOMER LEDGER STATEMENT'}
              </span>
              <div className="text-xs font-semibold text-[#0F172A] mt-1.5 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded inline-block">
                Period: {computed.periodLabel}
              </div>
              <div className="text-[11px] text-[#475569] font-mono mt-1">
                Generated: {today}
              </div>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                {partyType === 'supplier' ? 'Supplier / Dual Party' : 'Customer'}
              </div>
              <div className="text-sm font-bold mt-0.5">{party.name}</div>
              <div className="text-[#475569] font-mono mt-0.5">
                ID: {party.id} · {party.phone || 'N/A'}{' '}
                {party.address ? `· ${party.address}` : ''}
              </div>
            </div>

            <div className="sm:text-right">
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                Opening / Brought-Forward ({openingDir})
              </div>
              <div className={`text-base font-bold font-mono tabular-nums mt-0.5 ${openingMeta.textClass}`}>
                {cur}
                {Math.abs(computed.openingBalance).toLocaleString()}
              </div>
            </div>
          </div>

          {/* 4 Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-3">
              <div className="text-[10px] uppercase font-bold text-[#475569]">
                {partyType === 'customer'
                  ? 'Total Billed / You Gave'
                  : 'Total Billed / Purchased'}
              </div>
              <div className="text-base font-bold font-mono text-rose-600 tabular-nums mt-1">
                {cur}
                {computed.totalBilledOrIn.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-3">
              <div className="text-[10px] uppercase font-bold text-[#475569]">
                {partyType === 'customer'
                  ? 'Total Paid / Received'
                  : 'Total Paid / Out & Sales'}
              </div>
              <div className="text-base font-bold font-mono text-emerald-600 tabular-nums mt-1">
                {cur}
                {computed.totalPaidOrOut.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-3">
              <div className="text-[10px] uppercase font-bold text-[#475569]">
                Total Returned
              </div>
              <div className="text-base font-bold font-mono text-amber-700 tabular-nums mt-1">
                {cur}
                {computed.totalReturned.toLocaleString()}
              </div>
            </div>
            <div className={`bg-[#F8FAFC] border rounded-xl p-3 ${closingMeta.cardBorderClass}`}>
              <div className="text-[10px] uppercase font-bold text-[#475569]">
                Closing Net Balance ({closingDir})
              </div>
              <div className={`text-base font-bold font-mono tabular-nums mt-1 ${closingMeta.textClass}`}>
                {cur}
                {Math.abs(computed.closingBalance).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="border border-[#E2E8F0] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Transaction &amp; Itemized Breakdown</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">
                    {partyType === 'customer'
                      ? 'Paid / Returned'
                      : 'Sales / Paid Out'}
                  </th>
                  <th className="py-2.5 px-3 text-right text-rose-700">
                    {partyType === 'customer'
                      ? 'Billed / Gave'
                      : 'Purchases / Recv'}
                  </th>
                  <th className="py-2.5 px-3 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {/* Opening / Brought-Forward Balance Row */}
                <tr className="bg-[#F8FAFC] font-semibold">
                  <td className="py-2.5 px-3 font-mono text-[#475569] whitespace-nowrap">
                    {fromDate || computed.earliestEntryDate || today}
                  </td>
                  <td colSpan={4} className="py-2.5 px-3 text-[#0F172A]">
                    Opening / Brought-Forward Balance{' '}
                    <span className="text-[#475569] font-normal">
                      {fromDate ? `(before ${fromDate})` : '(Initial)'}
                    </span>
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${openingMeta.textClass}`}>
                    {cur}
                    {Math.abs(computed.openingBalance).toLocaleString()} ({openingDir})
                  </td>
                </tr>

                {computed.inRangeEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#475569]">
                      No transactions recorded within {computed.periodLabel}.
                    </td>
                  </tr>
                ) : (
                  computed.inRangeEntries.map(({ entry, runningBalance }) => {
                    const breakdown = resolveLedgerBreakdown(entry, lookupData);
                    const isGreenCol =
                      partyType === 'customer'
                        ? entry.type === 'payment_in' || entry.type === 'sale_return'
                        : entry.type === 'sale' ||
                          entry.type === 'payment_out' ||
                          entry.type === 'purchase_return';
                    const isRedCol =
                      partyType === 'customer'
                        ? entry.type === 'sale' || entry.type === 'payment_out'
                        : entry.type === 'purchase' ||
                          entry.type === 'payment_in' ||
                          entry.type === 'sale_return';

                    return (
                      <tr key={entry.id} className="align-top">
                        <td className="py-2.5 px-3 font-mono text-[#475569] whitespace-nowrap">
                          {entry.date}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#0F172A]">
                            {entry.description}
                            {entry.referenceNumber && (
                              <span className="ml-1.5 text-[10px] font-mono text-indigo-600">
                                [{entry.referenceNumber}]
                              </span>
                            )}
                          </div>

                          {breakdown.items.length > 0 && (
                            <div className="mt-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2 space-y-1.5">
                              {breakdown.items.map((item) => (
                                <div
                                  key={item.key}
                                  className="text-[11px] border-b last:border-b-0 border-slate-200 pb-1 last:pb-0"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-[#0F172A]">
                                      {item.title}
                                      {item.color ? ` (${item.color})` : ''}
                                    </span>
                                    <span className="font-mono text-[#0F172A] tabular-nums whitespace-nowrap">
                                      {item.quantity} × {cur}
                                      {item.unitPrice.toLocaleString()} ={' '}
                                      <strong>
                                        {cur}
                                        {item.lineTotal.toLocaleString()}
                                      </strong>
                                    </span>
                                  </div>
                                  {item.imeis.length > 0 && (
                                    <div className="font-mono text-[10px] text-[#475569] mt-0.5 flex flex-wrap gap-1.5">
                                      {item.imeis.map((im) => {
                                        const primaryImei = im.split('/')[0].trim();
                                        const isRet =
                                          breakdown.sourceType === 'purchase' &&
                                          item.returnedImeis?.has(primaryImei);
                                        return (
                                          <span
                                            key={im}
                                            className={`px-1.5 py-0.5 rounded border ${
                                              isRet
                                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                : 'bg-white text-indigo-700 border-slate-200'
                                            }`}
                                          >
                                            IMEI: {im}
                                            {isRet ? ' (Returned to Supplier)' : ''}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ))}
                              {breakdown.billDiscount !== undefined &&
                                breakdown.billDiscount > 0 && (
                                  <div className="text-[10px] font-mono text-emerald-700 text-right">
                                    Bill Discount: -{cur}
                                    {breakdown.billDiscount.toLocaleString()}
                                  </div>
                                )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#475569] whitespace-nowrap">
                          {formatSettlementModeLabel(entry.paymentMode || 'Cash')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                          {isGreenCol ? `+${cur}${entry.amount.toLocaleString()}` : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 tabular-nums whitespace-nowrap">
                          {isRedCol ? `-${cur}${entry.amount.toLocaleString()}` : '-'}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${getUnifiedBalanceMeta(runningBalance).textClass}`}>
                          {cur}
                          {Math.abs(runningBalance).toLocaleString()} (
                          {getBalanceDirectionLabel(runningBalance, partyType)})
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-indigo-50/70 border-t-2 border-indigo-200 font-bold">
                  <td className="py-2.5 px-3 font-mono text-[#0F172A] whitespace-nowrap">
                    {toDate || today}
                  </td>
                  <td colSpan={4} className="py-2.5 px-3 text-[#0F172A]">
                    Closing Net Balance {toDate ? `(as of ${toDate})` : '(Current)'}
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${closingMeta.textClass}`}>
                    {cur}
                    {Math.abs(computed.closingBalance).toLocaleString()} ({closingDir})
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
