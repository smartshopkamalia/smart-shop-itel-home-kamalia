import React, { useState } from 'react';
import {
  X,
  Printer,
  Share2,
  Copy,
  Check,
  ArrowRightCircle,
  ClipboardList
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PurchaseOrder } from '../types/inventory';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface PurchaseOrderModalProps {
  order: PurchaseOrder | null;
  onClose: () => void;
  onConvertToBill: (order: PurchaseOrder) => void;
}

export const PurchaseOrderModal: React.FC<PurchaseOrderModalProps> = ({
  order,
  onClose,
  onConvertToBill
}) => {
  const { shopSettings } = useInventory();
  const [copied, setCopied] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  if (!order) return null;

  const cur = shopSettings.currencySymbol;
  const storeContact = resolveStoreWhatsAppContact(shopSettings);

  const whatsappBody = [
    `*PURCHASE ORDER #${order.poNumber}*`,
    `From: *${storeContact.storeName}*`,
    storeContact.storePhone ? `Contact: ${storeContact.storePhone}` : '',
    `To: *${order.supplierName}*`,
    `Order Date: ${order.date}${order.expectedDate ? ` | Expected: ${order.expectedDate}` : ''}`,
    `--------------------------------`,
    ...order.items.map(
      (it, idx) =>
        `${idx + 1}. ${it.brand} ${it.modelName}${it.variant ? ` (${it.variant})` : ''} — *Qty: ${
          it.orderedQty
        }*${it.estimatedUnitCost > 0 ? ` @ ${cur}${it.estimatedUnitCost.toLocaleString()}` : ''}`
    ),
    `--------------------------------`,
    `Total Qty: *${order.totalOrderedQty} units*`,
    order.estimatedSubtotal > 0
      ? `Est. Subtotal: *${cur}${order.estimatedSubtotal.toLocaleString()}*`
      : '',
    order.notes ? `Notes: ${order.notes}` : '',
    `Please confirm availability & dispatch timeline.`
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappLines = appendWhatsAppStoreFooter(whatsappBody, shopSettings);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappLines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const canConvert = order.status === 'Ordered' || order.status === 'Partially Received';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden sm:my-auto pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Action Bar (hidden on print) */}
        <div className="p-3 sm:p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2 flex-wrap">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <span className="text-sm font-bold text-[#0F172A]">
              Purchase Order #{order.poNumber}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                order.status === 'Received'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : order.status === 'Partially Received'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : order.status === 'Cancelled'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {order.status === 'Ordered' ? 'Ordered / Pending Delivery' : order.status}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canConvert && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onConvertToBill(order);
                }}
                className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowRightCircle className="w-3.5 h-3.5" />
                <span>Convert to Bill</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsWhatsAppOpen(true)}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print PO</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg"
              aria-label="Close purchase order"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="p-4 sm:p-6 space-y-5 text-xs text-[#0F172A] overflow-y-auto flex-1">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              {shopSettings.headerText?.trim() && (
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 mb-0.5">
                  {shopSettings.headerText.trim()}
                </div>
              )}
              <h1 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                <span>{shopSettings.shopName}</span>
                {shopSettings.branchCode?.trim() && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#475569] border border-[#E2E8F0]">
                    {shopSettings.branchCode.trim()}
                  </span>
                )}
              </h1>
              <p className="text-[#475569]">{shopSettings.address}</p>
              <p className="text-[#475569] font-mono">
                {shopSettings.phone} {shopSettings.email ? `· ${shopSettings.email}` : ''}
              </p>
            </div>
            <div className="sm:text-right">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Purchase Order (Pre-Delivery)
              </div>
              <div className="text-base font-mono font-extrabold text-[#0F172A]">
                #{order.poNumber}
              </div>
              <div className="text-[11px] text-[#475569] font-mono">
                Order Date: {order.date}
                {order.expectedDate ? ` · Expected: ${order.expectedDate}` : ''}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0]">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#475569]">Supplier / Vendor</div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">{order.supplierName}</div>
              {order.supplierPhone && (
                <div className="font-mono text-[#475569]">{order.supplierPhone}</div>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-[10px] font-bold uppercase text-[#475569]">Order Status</div>
              <div className="font-bold text-[#0F172A] mt-0.5">
                {order.status === 'Ordered' ? 'Ordered / Pending Delivery' : order.status}
              </div>
              <div className="text-[11px] font-mono text-[#475569]">
                Received {order.totalReceivedQty} / {order.totalOrderedQty} units
              </div>
            </div>
          </div>

          <div className="border border-[#E2E8F0] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Item &amp; Specifications</th>
                  <th className="py-2.5 px-3 text-center">Ordered</th>
                  <th className="py-2.5 px-3 text-center">Received</th>
                  <th className="py-2.5 px-3 text-right">Est. Cost</th>
                  <th className="py-2.5 px-3 text-right">Est. Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {order.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="py-2.5 px-3 font-mono text-[#475569]">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#0F172A]">
                        {it.brand} {it.modelName}
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        {it.variant}
                        {it.color ? ` · ${it.color}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums">
                      {it.orderedQty}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[#475569] tabular-nums">
                      {it.receivedQty}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {cur}
                      {it.estimatedUnitCost.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {cur}
                      {it.lineTotal.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">
              {order.notes ? (
                <span>
                  <strong>Notes:</strong> {order.notes}
                </span>
              ) : (
                <span>Pre-delivery Purchase Order — No Ledger or Stock entry posted yet.</span>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-[11px] text-[#475569]">Estimated Total Order Value</div>
              <div className="text-lg font-mono font-extrabold text-indigo-700 tabular-nums">
                {cur}
                {order.estimatedSubtotal.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title={`WhatsApp Purchase Order — #${order.poNumber}`}
        subtitle={`Supplier: ${order.supplierName}${order.supplierPhone ? ` · ${order.supplierPhone}` : ''}`}
        initialPhone={order.supplierPhone || ''}
        initialMessage={whatsappLines}
        shopSettings={shopSettings}
      />
    </div>
  );
};
