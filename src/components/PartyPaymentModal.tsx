import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Building2,
  Smartphone,
  FileText,
  Calendar,
  CheckCircle2,
  Printer,
  MessageCircle,
  Copy,
  Check,
  AlertCircle
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { LedgerEntry } from '../types/inventory';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';
import { buildWhatsAppPaymentUrl } from './PaymentReceiptModal';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { formatPeriodMonthLabel } from '../utils/businessHelpers';

export type PaymentMethodOption =
  | 'Cash in Hand'
  | 'Bank Transfer'
  | 'EasyPaisa'
  | 'JazzCash'
  | 'Cheque';

interface PartyPaymentModalProps {
  isOpen: boolean;
  partyType: 'customer' | 'supplier';
  party: {
    id: string;
    name: string;
    phone?: string;
    balance: number; // Unified: + = You Will Get (Receivable), - = You Will Give (Payable)
  } | null;
  initialDirection: 'in' | 'out';
  onClose: () => void;
  onPaymentSaved?: (entry: LedgerEntry) => void;
}

export const PartyPaymentModal: React.FC<PartyPaymentModalProps> = ({
  isOpen,
  partyType,
  party,
  initialDirection,
  onClose,
  onPaymentSaved
}) => {
  const {
    bankAccounts,
    addCustomerLedgerEntry,
    addSupplierLedgerEntry,
    getLockedPeriodForDate,
    shopSettings
  } = useInventory();

  const [direction, setDirection] = useState<'in' | 'out'>(initialDirection);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('Cash in Hand');
  const [selectedBankName, setSelectedBankName] = useState('');
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDate, setChequeDate] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [savedEntry, setSavedEntry] = useState<LedgerEntry | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDirection(initialDirection);
    setAmount('');
    setPaymentMethod('Cash in Hand');
    setSelectedBankName(bankAccounts[0]?.accountName || '');
    setChequeNumber('');
    setChequeDate('');
    setDate(new Date().toISOString().split('T')[0]);
    setNotes('');
    setSavedEntry(null);
    setCopiedMsg(false);
    setErrorMsg(null);
  }, [isOpen, initialDirection, party?.id, bankAccounts]);

  // Esc key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  const parsedAmount = parseFloat(amount) || 0;

  // Unified Net Balance preview: Payment In reduces receivable / increases payable (-amount); Payment Out increases receivable / reduces payable (+amount)
  const previewBalanceAfter = useMemo(() => {
    if (!party) return 0;
    return direction === 'in'
      ? party.balance - parsedAmount
      : party.balance + parsedAmount;
  }, [party, direction, parsedAmount]);

  if (!isOpen || !party) return null;

  const formatPartyBalance = (bal: number) => {
    const meta = getUnifiedBalanceMeta(bal);
    return { text: meta.label, color: meta.textClass };
  };

  const currentBalMeta = formatPartyBalance(party.balance);
  const previewBalMeta = formatPartyBalance(previewBalanceAfter);

  const paymentOptions: Array<{
    id: PaymentMethodOption;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'Cash in Hand', label: 'Cash in Hand', icon: Wallet },
    { id: 'Bank Transfer', label: 'Bank Transfer', icon: Building2 },
    { id: 'EasyPaisa', label: 'EasyPaisa', icon: Smartphone },
    { id: 'JazzCash', label: 'JazzCash', icon: Smartphone },
    { id: 'Cheque', label: 'Cheque', icon: FileText }
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (parsedAmount <= 0) return;

    const lock = getLockedPeriodForDate(date);
    if (lock) {
      setErrorMsg(
        `${formatPeriodMonthLabel(lock.month)} is locked. Choose an open date or unlock the month in Settings.`
      );
      return;
    }

    const entryType: 'payment_in' | 'payment_out' =
      direction === 'in' ? 'payment_in' : 'payment_out';

    let displayMode: string = paymentMethod;
    let resolvedBankName: string | undefined;

    if (paymentMethod === 'Bank Transfer') {
      resolvedBankName = selectedBankName.trim() || 'Bank Transfer';
      displayMode =
        selectedBankName.trim() && selectedBankName.trim() !== 'Bank Transfer'
          ? `Bank - ${selectedBankName.trim()}`
          : 'Bank Transfer';
    } else if (paymentMethod === 'EasyPaisa') {
      resolvedBankName = 'EasyPaisa';
    } else if (paymentMethod === 'JazzCash') {
      resolvedBankName = 'JazzCash';
    } else if (paymentMethod === 'Cheque') {
      resolvedBankName = 'Cheque';
      if (chequeNumber.trim()) {
        displayMode = `Cheque #${chequeNumber.trim()}`;
      }
    }

    const prefixLabel =
      direction === 'in'
        ? `Payment In - ${paymentMethod}`
        : `Payment Out - ${paymentMethod}`;

    const detailParts = [prefixLabel];
    if (paymentMethod === 'Cheque' && chequeDate) {
      detailParts.push(`Chq Date: ${chequeDate}`);
    }
    if (notes.trim()) {
      detailParts.push(notes.trim());
    }
    const finalDescription = detailParts.join(' · ');

    const refNumber =
      paymentMethod === 'Cheque' && chequeNumber.trim()
        ? `CHQ-${chequeNumber.trim()}`
        : undefined;

    const entryPayload: Omit<LedgerEntry, 'id'> = {
      partyType,
      partyId: party.id,
      partyName: party.name,
      date,
      type: entryType,
      amount: +parsedAmount.toFixed(2),
      balanceAfter: 0,
      description: finalDescription,
      referenceNumber: refNumber,
      paymentMode: displayMode
    };

    const created =
      partyType === 'customer'
        ? addCustomerLedgerEntry(party.id, entryPayload, { bankName: resolvedBankName })
        : addSupplierLedgerEntry(party.id, entryPayload, { bankName: resolvedBankName });

    if (created) {
      setSavedEntry(created);
      if (onPaymentSaved) {
        onPaymentSaved(created);
      }
    } else {
      setErrorMsg('Payment could not be saved because the selected accounting period is locked.');
    }
  };

  const [isWhatsAppPreviewOpen, setIsWhatsAppPreviewOpen] = useState(false);

  const whatsappShare = savedEntry
    ? buildWhatsAppPaymentUrl(
        shopSettings.shopName,
        shopSettings.currencySymbol,
        savedEntry,
        party.phone,
        shopSettings
      )
    : null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            {direction === 'in' ? (
              <>
                <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <ArrowDownLeft className="w-4 h-4" />
                </span>
                <span>Payment In (+ Receive)</span>
              </>
            ) : (
              <>
                <span className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
                <span>Payment Out (- Pay)</span>
              </>
            )}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedEntry ? (
          /* Post-Save Receipt & WhatsApp Actions */
          <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm text-emerald-900">
                  {savedEntry.type === 'payment_in'
                    ? 'Payment Received & Synced!'
                    : 'Payment Paid & Synced!'}
                </div>
                <p className="text-emerald-800 mt-0.5">
                  Recorded in {party.name}&apos;s Party Ledger and Cash &amp; Bank Book (
                  <strong>{savedEntry.paymentMode}</strong>).
                </p>
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-[#475569]">Receipt #</span>
                <span className="font-mono font-bold text-[#0F172A]">{savedEntry.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Party</span>
                <span className="font-semibold text-[#0F172A]">{savedEntry.partyName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Date</span>
                <span className="font-mono text-[#0F172A]">{savedEntry.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Method / Account</span>
                <span className="font-semibold text-indigo-600">{savedEntry.paymentMode}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E2E8F0]">
                <span className="font-semibold text-[#0F172A]">Amount</span>
                <span
                  className={`font-mono font-bold text-base tabular-nums ${
                    savedEntry.type === 'payment_in' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {shopSettings.currencySymbol}
                  {savedEntry.amount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">New Closing Balance</span>
                <span className={`font-mono font-bold ${formatPartyBalance(savedEntry.balanceAfter).color}`}>
                  {shopSettings.currencySymbol}
                  {Math.abs(savedEntry.balanceAfter).toLocaleString()} (
                  {formatPartyBalance(savedEntry.balanceAfter).text})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>

              {whatsappShare && (
                <button
                  type="button"
                  onClick={() => setIsWhatsAppPreviewOpen(true)}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              )}

              {whatsappShare && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(whatsappShare.message);
                    setCopiedMsg(true);
                    setTimeout(() => setCopiedMsg(false), 1800);
                  }}
                  className="py-2.5 px-3 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-xl font-semibold flex items-center justify-center gap-1.5"
                >
                  {copiedMsg ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedMsg ? 'Copied!' : 'Copy Text'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs"
            >
              Done &amp; Return to Ledger
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {/* Party Current Balance Summary */}
            <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase text-[#475569]">
                  {partyType === 'customer' ? 'Customer' : 'Supplier / Dual Party'}
                </div>
                <div className="font-bold text-sm text-[#0F172A] truncate">{party.name}</div>
                {party.phone && (
                  <div className="text-[11px] font-mono text-[#475569]">{party.phone}</div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-semibold text-[#475569]">Current Balance</div>
                <div className={`font-mono font-bold text-base tabular-nums ${currentBalMeta.color}`}>
                  {shopSettings.currencySymbol}
                  {Math.abs(party.balance).toLocaleString()}
                </div>
                <div className={`text-[10px] font-bold ${currentBalMeta.color}`}>
                  {currentBalMeta.text}
                </div>
              </div>
            </div>

            {/* Direction Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <button
                type="button"
                onClick={() => setDirection('in')}
                className={`min-h-[44px] sm:min-h-0 py-2 px-2 sm:px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  direction === 'in'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4 shrink-0" />
                <span className="truncate">Payment In (+)</span>
              </button>
              <button
                type="button"
                onClick={() => setDirection('out')}
                className={`min-h-[44px] sm:min-h-0 py-2 px-2 sm:px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  direction === 'out'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <ArrowUpRight className="w-4 h-4 shrink-0" />
                <span className="truncate">Payment Out (-)</span>
              </button>
            </div>

            {/* Amount & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[#475569] font-semibold">Amount *</label>
                  {party.balance !== 0 && (
                    <button
                      type="button"
                      onClick={() => setAmount(Math.abs(party.balance).toString())}
                      className="text-[10px] font-bold text-indigo-600 hover:underline"
                    >
                      Settle Full ({shopSettings.currencySymbol}
                      {Math.abs(party.balance).toLocaleString()})
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] font-mono font-bold">
                    {shopSettings.currencySymbol}
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    autoFocus
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-3 py-2 text-[#0F172A] font-mono font-bold text-sm focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[#475569] font-semibold mb-1">Date</label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-2.5 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Payment Method / Account Selector */}
            <div>
              <label className="block text-[#475569] font-semibold mb-1.5">
                Payment Method / Account (Syncs to Cash &amp; Bank Book)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {paymentOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`py-2 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border-[#E2E8F0]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Bank Account / Reference */}
            {paymentMethod === 'Bank Transfer' && (
              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  Bank Account / Name (Optional)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  {bankAccounts.length > 0 && (
                    <select
                      value={selectedBankName}
                      onChange={(e) => setSelectedBankName(e.target.value)}
                      className="flex-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    >
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.accountName}>
                          {b.accountName}
                        </option>
                      ))}
                      <option value="Bank Transfer">Other Bank Transfer</option>
                    </select>
                  )}
                  <input
                    type="text"
                    value={selectedBankName}
                    onChange={(e) => setSelectedBankName(e.target.value)}
                    placeholder="e.g. Meezan Bank, HBL, IBFT Ref..."
                    className="flex-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Optional Cheque Details */}
            {paymentMethod === 'Cheque' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Cheque Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="e.g. 4829103"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Cheque Date / Bank Note
                  </label>
                  <input
                    type="text"
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                    placeholder="e.g. 30-Nov-2026 (HBL)"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Notes / Reference */}
            <div>
              <label className="block text-[#475569] font-semibold mb-1">
                Notes / Reference (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  direction === 'in'
                    ? 'e.g. Partial payment against pending balance'
                    : 'e.g. Refund / Advance / Dual ledger settlement'
                }
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            {/* Balance Preview */}
            {parsedAmount > 0 && (
              <div className="px-3.5 py-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between">
                <span className="text-[11px] font-semibold text-indigo-900">
                  Balance After Payment:
                </span>
                <span className={`font-mono font-bold text-xs ${previewBalMeta.color}`}>
                  {shopSettings.currencySymbol}
                  {Math.abs(previewBalanceAfter).toLocaleString()} ({previewBalMeta.text})
                </span>
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-4 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={parsedAmount <= 0}
                className={`min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl text-white font-bold shadow-sm transition-colors disabled:bg-slate-200 disabled:text-slate-400 ${
                  direction === 'in'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {direction === 'in' ? 'Save Payment In' : 'Save Payment Out'}
              </button>
            </div>
          </form>
        )}
      </div>
      {whatsappShare && savedEntry && (
        <WhatsAppShareModal
          isOpen={isWhatsAppPreviewOpen}
          onClose={() => setIsWhatsAppPreviewOpen(false)}
          title={`WhatsApp Payment Receipt — ${savedEntry.id}`}
          subtitle={`${party.name}${party.phone ? ` · ${party.phone}` : ''}`}
          initialPhone={party.phone || ''}
          initialMessage={whatsappShare.message}
          shopSettings={shopSettings}
        />
      )}
    </div>
  );
};
