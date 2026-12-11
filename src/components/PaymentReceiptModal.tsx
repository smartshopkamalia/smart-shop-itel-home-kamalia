import React, { useState } from 'react';
import {
  X,
  Printer,
  MessageCircle,
  Copy,
  Check,
  ArrowDownLeft,
  ArrowUpRight
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { LedgerEntry, ShopSettings } from '../types/inventory';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface PaymentReceiptModalProps {
  entry: LedgerEntry | null;
  partyPhone?: string;
  onClose: () => void;
}

export function buildWhatsAppPaymentUrl(
  shopName: string,
  currencySymbol: string,
  entry: LedgerEntry,
  partyPhone?: string,
  shopSettings?: Partial<ShopSettings> | null
): { message: string; url: string } {
  const isPaymentIn = entry.type === 'payment_in';
  const dirLabel = isPaymentIn ? 'Payment Received (In)' : 'Payment Paid (Out)';

  let balanceStatus = 'Settled (0)';
  if (entry.partyType === 'customer') {
    if (entry.balanceAfter > 0) {
      balanceStatus = `You Will Get / Due: ${currencySymbol}${entry.balanceAfter.toLocaleString()}`;
    } else if (entry.balanceAfter < 0) {
      balanceStatus = `Advance Credit: ${currencySymbol}${Math.abs(entry.balanceAfter).toLocaleString()}`;
    }
  } else {
    if (entry.balanceAfter > 0) {
      balanceStatus = `Balance Payable: ${currencySymbol}${entry.balanceAfter.toLocaleString()}`;
    } else if (entry.balanceAfter < 0) {
      balanceStatus = `Receivable from Party: ${currencySymbol}${Math.abs(entry.balanceAfter).toLocaleString()}`;
    }
  }

  const resolvedContact = resolveStoreWhatsAppContact({
    ...(shopSettings || {}),
    shopName: shopSettings?.shopName?.trim() || shopName,
    currencySymbol: shopSettings?.currencySymbol?.trim() || currencySymbol
  });

  const lines = [
    `*${resolvedContact.storeName}*`,
    `*${dirLabel} Receipt*`,
    `Receipt #: ${entry.id}`,
    `Date: ${entry.date}`,
    `Party: ${entry.partyName}`,
    `Amount: *${resolvedContact.currencySymbol}${entry.amount.toLocaleString()}*`,
    `Method: ${entry.paymentMode || 'Cash in Hand'}`,
    entry.referenceNumber ? `Ref #: ${entry.referenceNumber}` : '',
    entry.description ? `Note: ${entry.description}` : '',
    `Updated Balance: ${balanceStatus}`,
    `Thank you for your business!`
  ].filter(Boolean);

  const message = appendWhatsAppStoreFooter(lines.join('\n'), resolvedContact ? {
    shopName: resolvedContact.storeName,
    address: resolvedContact.storeAddress,
    phone: resolvedContact.storePhone
  } : shopSettings);
  const cleanDigits = (partyPhone || '').replace(/[^\d]/g, '');
  const formattedPhone =
    cleanDigits.startsWith('0') && cleanDigits.length === 11
      ? `92${cleanDigits.slice(1)}`
      : cleanDigits;

  const url = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { message, url };
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  entry,
  partyPhone,
  onClose
}) => {
  const { shopSettings } = useInventory();
  const [copied, setCopied] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  if (!entry) return null;

  const isPaymentIn = entry.type === 'payment_in';
  const { message } = buildWhatsAppPaymentUrl(
    shopSettings.shopName,
    shopSettings.currencySymbol,
    entry,
    partyPhone,
    shopSettings
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const getBalanceText = () => {
    if (entry.balanceAfter === 0) return 'Settled (0)';
    if (entry.partyType === 'customer') {
      return entry.balanceAfter > 0
        ? `Receivable (You Will Get): ${shopSettings.currencySymbol}${entry.balanceAfter.toLocaleString()}`
        : `Payable / Credit (You Will Give): ${shopSettings.currencySymbol}${Math.abs(entry.balanceAfter).toLocaleString()}`;
    }
    return entry.balanceAfter > 0
      ? `Payable (You Will Give): ${shopSettings.currencySymbol}${entry.balanceAfter.toLocaleString()}`
      : `Receivable (You Will Get): ${shopSettings.currencySymbol}${Math.abs(entry.balanceAfter).toLocaleString()}`;
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Top Control Bar */}
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            {isPaymentIn ? (
              <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
            ) : (
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            )}
            <span className="text-xs font-bold text-[#0F172A]">
              {isPaymentIn ? 'Payment In Receipt' : 'Payment Out Voucher'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsWhatsAppOpen(true)}
              className="px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
              aria-label="Close payment receipt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-4 sm:p-6 space-y-5 text-[#0F172A] overflow-y-auto flex-1">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="text-base font-bold">{shopSettings.shopName}</h2>
              <p className="text-xs text-[#475569]">{shopSettings.tagline}</p>
              <p className="text-[11px] text-[#475569] mt-1">
                {shopSettings.address} · {shopSettings.phone}
              </p>
            </div>
            <div className="sm:text-right">
              <span
                className={`inline-block px-2.5 py-1 rounded text-[11px] font-bold border ${
                  isPaymentIn
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {isPaymentIn ? 'PAYMENT RECEIVED (IN)' : 'PAYMENT PAID (OUT)'}
              </span>
              <div className="text-xs font-mono font-bold mt-1.5">{entry.id}</div>
              <div className="text-[11px] text-[#475569] font-mono">Date: {entry.date}</div>
            </div>
          </div>

          {/* Party & Amount Box */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                {entry.partyType === 'customer' ? 'Customer / Party' : 'Supplier / Dealer'}
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">{entry.partyName}</div>
              {partyPhone && (
                <div className="text-xs font-mono text-[#475569] mt-0.5">{partyPhone}</div>
              )}
            </div>

            <div className="sm:text-right">
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                {isPaymentIn ? 'Amount Received' : 'Amount Paid'}
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                  isPaymentIn ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {shopSettings.currencySymbol}
                {entry.amount.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Payment Details */}
          <div className="space-y-2 text-xs border border-[#E2E8F0] rounded-xl p-4">
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Payment Method / Account</span>
              <span className="font-semibold text-[#0F172A]">
                {entry.paymentMode || 'Cash in Hand'}
              </span>
            </div>
            {entry.referenceNumber && (
              <div className="flex justify-between gap-2">
                <span className="text-[#475569]">Reference / Cheque #</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {entry.referenceNumber}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Description / Notes</span>
              <span className="font-medium text-right text-[#0F172A] max-w-[65%]">
                {entry.description}
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <span className="text-[#475569] font-semibold">Closing Balance After Entry</span>
              <span className="font-mono font-bold text-[#0F172A]">{getBalanceText()}</span>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title={`WhatsApp Payment Receipt — ${entry.id}`}
        subtitle={`${entry.partyName}${partyPhone ? ` · ${partyPhone}` : ''}`}
        initialPhone={partyPhone || ''}
        initialMessage={message}
        shopSettings={shopSettings}
      />
    </div>
  );
};
