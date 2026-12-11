import React from 'react';
import { X, Printer, RotateCcw, Smartphone } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PurchaseReturn, SaleReturn } from '../types/inventory';
import { formatSettlementModeLabel } from '../utils/partyLedgerHelpers';

interface ReturnSlipModalProps {
  saleReturn?: SaleReturn | null;
  purchaseReturn?: PurchaseReturn | null;
  onClose: () => void;
}

export const ReturnSlipModal: React.FC<ReturnSlipModalProps> = ({
  saleReturn,
  purchaseReturn,
  onClose
}) => {
  const { shopSettings } = useInventory();

  if (!saleReturn && !purchaseReturn) return null;

  const isSale = Boolean(saleReturn);
  const slipNumber = isSale
    ? saleReturn?.returnNumber || saleReturn?.id
    : purchaseReturn?.returnNumber || purchaseReturn?.id;
  const slipDate = isSale ? saleReturn?.date : purchaseReturn?.date;
  const partyLabel = isSale ? 'Customer / Party' : 'Supplier / Distributor';
  const partyName = isSale ? saleReturn?.customerName : purchaseReturn?.supplierName;
  const partyPhone = isSale ? saleReturn?.customerPhone : purchaseReturn?.supplierPhone;
  const refLabel = isSale
    ? saleReturn?.invoiceNumber
      ? `Original Invoice: ${saleReturn.invoiceNumber}`
      : 'Direct IMEI Sale Return'
    : purchaseReturn?.purchaseBillNumber
    ? `Original Purchase Bill: #${purchaseReturn.purchaseBillNumber}`
    : 'Direct Stock Return';

  const items = isSale
    ? saleReturn?.items && saleReturn.items.length > 0
      ? saleReturn.items
      : [
          {
            itemType: saleReturn?.itemType || 'device',
            itemId: saleReturn?.id || '',
            name: saleReturn?.itemName || '',
            imei: saleReturn?.imei,
            quantity: saleReturn?.quantity || 1,
            unitPrice: saleReturn?.refundAmount || 0,
            returnAmount: saleReturn?.refundAmount || 0
          }
        ]
    : purchaseReturn?.items && purchaseReturn.items.length > 0
    ? purchaseReturn.items
    : [
        {
          itemType: purchaseReturn?.itemType || 'device',
          itemId: purchaseReturn?.id || '',
          name: purchaseReturn?.itemName || '',
          imei: purchaseReturn?.imei,
          quantity: purchaseReturn?.quantity || 1,
          unitPrice: purchaseReturn?.returnAmount || 0,
          returnAmount: purchaseReturn?.returnAmount || 0
        }
      ];

  const totalAmount = isSale
    ? saleReturn?.refundAmount || 0
    : purchaseReturn?.returnAmount || 0;

  const settlementText = isSale
    ? `${formatSettlementModeLabel(saleReturn?.refundMode)}${saleReturn?.bankName ? ` (${saleReturn.bankName})` : ''}`
    : `${formatSettlementModeLabel(purchaseReturn?.settlementMode || purchaseReturn?.refundStatus)}${
        purchaseReturn?.bankName ? ` (${purchaseReturn.bankName})` : ''
      }`;

  const reasonText = isSale ? saleReturn?.reason : purchaseReturn?.reason;
  const notesText = isSale ? saleReturn?.notes : purchaseReturn?.notes;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Top Control Bar (hidden on print) */}
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <RotateCcw
              className={`w-4 h-4 shrink-0 ${isSale ? 'text-amber-600' : 'text-rose-600'}`}
            />
            <span className="text-xs font-bold text-[#0F172A] truncate">
              {isSale ? 'Sale Return Credit Note' : 'Purchase Return Debit Note'} — {slipNumber}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Slip</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
              aria-label="Close return slip"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-4 sm:p-6 space-y-5 text-[#0F172A] overflow-y-auto flex-1">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              {shopSettings.headerText?.trim() && (
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 mb-0.5">
                  {shopSettings.headerText.trim()}
                </div>
              )}
              <h1 className="text-lg font-bold flex items-center gap-2">
                <span>{shopSettings.shopName}</span>
                {shopSettings.branchCode?.trim() && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#475569] border border-[#E2E8F0]">
                    {shopSettings.branchCode.trim()}
                  </span>
                )}
              </h1>
              <p className="text-xs text-[#475569]">{shopSettings.tagline}</p>
              <p className="text-[11px] text-[#475569] mt-1">
                {shopSettings.address} · {shopSettings.phone}
              </p>
            </div>
            <div className="sm:text-right">
              <span
                className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold border ${
                  isSale
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {isSale ? 'SALE RETURN / CREDIT NOTE' : 'PURCHASE RETURN / DEBIT NOTE'}
              </span>
              <div className="text-sm font-mono font-bold mt-1.5">{slipNumber}</div>
              <div className="text-xs text-[#475569] font-mono">Date: {slipDate}</div>
            </div>
          </div>

          {/* Party & Ref Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                {partyLabel}
              </div>
              <div className="font-bold text-sm mt-0.5">{partyName}</div>
              {partyPhone && (
                <div className="text-[#475569] font-mono mt-0.5">{partyPhone}</div>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                Reference &amp; Settlement
              </div>
              <div className="font-semibold mt-0.5">{refLabel}</div>
              <div className="text-indigo-600 font-semibold mt-0.5">
                Mode: {settlementText}
              </div>
            </div>
          </div>

          {/* Returned Items Table */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <tr>
                  <th className="py-2.5 px-3.5">Returned Item</th>
                  <th className="py-2.5 px-3.5">IMEI / Serial</th>
                  <th className="py-2.5 px-3.5 text-center">Qty</th>
                  <th className="py-2.5 px-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3.5 font-semibold">
                      <div className="flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                        <span>{item.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-indigo-600">
                      {item.imei || '—'}
                    </td>
                    <td className="py-2.5 px-3.5 text-center font-mono">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono font-bold tabular-nums">
                      {shopSettings.currencySymbol}
                      {item.returnAmount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Reason & Total Summary */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2 border-t border-[#E2E8F0]">
            <div className="text-xs space-y-1">
              <div>
                <span className="text-[#475569] font-semibold">Return Reason:</span>{' '}
                <span className="font-medium">{reasonText}</span>
              </div>
              {notesText && (
                <div className="text-[#475569]">
                  <span className="font-semibold">Notes:</span> {notesText}
                </div>
              )}
              <div className="text-[11px] text-emerald-700 font-medium pt-1">
                {isSale
                  ? '✓ Returned IMEI(s) restocked to In Stock inventory'
                  : '✓ Returned IMEI(s) marked Returned to Supplier'}
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-right min-w-[200px]">
              <div className="text-[11px] text-[#475569] font-semibold">
                {isSale ? 'Total Refund / Credit Value' : 'Total Supplier Return Value'}
              </div>
              <div className="text-xl font-bold font-mono tabular-nums mt-0.5">
                {shopSettings.currencySymbol}
                {totalAmount.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
