import React, { useEffect, useState } from 'react';
import {
  X,
  Pencil,
  Calendar,
  Wallet,
  Building2,
  Smartphone,
  FileText,
  Save,
  AlertCircle
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { LedgerEntry } from '../types/inventory';
import { PaymentMethodOption } from './PartyPaymentModal';

interface EditLedgerEntryModalProps {
  isOpen: boolean;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  entry: LedgerEntry | null;
  onClose: () => void;
}

export const EditLedgerEntryModal: React.FC<EditLedgerEntryModalProps> = ({
  isOpen,
  partyType,
  partyId,
  partyName,
  entry,
  onClose
}) => {
  const {
    bankAccounts,
    updateCustomerLedgerEntry,
    updateSupplierLedgerEntry,
    shopSettings
  } = useInventory();

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('Cash in Hand');
  const [selectedBankName, setSelectedBankName] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !entry) return;
    setAmount(String(entry.amount));
    setDate(entry.date);
    setReferenceNumber(entry.referenceNumber || '');
    setDescription(entry.description || '');
    setErrorMsg(null);

    const rawMode = (entry.paymentMode || 'Cash in Hand').trim();
    const lower = rawMode.toLowerCase();
    if (lower.includes('easypaisa')) {
      setPaymentMethod('EasyPaisa');
      setSelectedBankName('EasyPaisa');
    } else if (lower.includes('jazzcash')) {
      setPaymentMethod('JazzCash');
      setSelectedBankName('JazzCash');
    } else if (lower.includes('cheque')) {
      setPaymentMethod('Cheque');
      setSelectedBankName('Cheque');
    } else if (lower.includes('bank')) {
      setPaymentMethod('Bank Transfer');
      const stripped = rawMode.replace(/^bank\s*-\s*/i, '').trim();
      setSelectedBankName(
        stripped && stripped.toLowerCase() !== 'bank transfer'
          ? stripped
          : bankAccounts[0]?.accountName || 'Bank Transfer'
      );
    } else {
      setPaymentMethod('Cash in Hand');
      setSelectedBankName(bankAccounts[0]?.accountName || '');
    }
  }, [isOpen, entry, bankAccounts]);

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

  if (!isOpen || !entry) return null;

  const isOpening = entry.paymentMode === 'Opening';
  const isPaymentEntry = entry.type === 'payment_in' || entry.type === 'payment_out';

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
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setErrorMsg('Please enter a valid positive amount.');
      return;
    }
    if (!date) {
      setErrorMsg('Please select a valid date.');
      return;
    }

    let finalMode = entry.paymentMode || 'Cash in Hand';
    let resolvedBankName: string | undefined;

    if (!isOpening) {
      finalMode = paymentMethod;
      if (paymentMethod === 'Bank Transfer') {
        resolvedBankName = selectedBankName.trim() || 'Bank Transfer';
        finalMode =
          selectedBankName.trim() && selectedBankName.trim() !== 'Bank Transfer'
            ? `Bank - ${selectedBankName.trim()}`
            : 'Bank Transfer';
      } else if (paymentMethod === 'EasyPaisa') {
        resolvedBankName = 'EasyPaisa';
      } else if (paymentMethod === 'JazzCash') {
        resolvedBankName = 'JazzCash';
      } else if (paymentMethod === 'Cheque') {
        resolvedBankName = 'Cheque';
      }
    }

    const payload = {
      amount: +parsedAmount.toFixed(2),
      date,
      paymentMode: finalMode,
      description: description.trim() || entry.description,
      referenceNumber: referenceNumber.trim() || undefined
    };

    const result =
      partyType === 'customer'
        ? updateCustomerLedgerEntry(partyId, entry.id, payload, {
            bankName: resolvedBankName
          })
        : updateSupplierLedgerEntry(partyId, entry.id, payload, {
            bankName: resolvedBankName
          });

    if (!result.ok) {
      setErrorMsg(result.error || 'Unable to update entry.');
      return;
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Pencil className="w-4 h-4" />
            </span>
            <span>Edit Ledger Entry</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Context summary */}
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase text-[#475569]">
                {partyType === 'customer' ? 'Customer' : 'Supplier'} ·{' '}
                {entry.type.replace('_', ' ')}
              </div>
              <div className="font-bold text-sm text-[#0F172A] truncate">{partyName}</div>
            </div>
            <span className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono text-[10px] text-[#475569] shrink-0">
              {entry.id}
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Amount & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-[#475569] font-semibold mb-1">
                Amount ({shopSettings.currencySymbol}) *
              </label>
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
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-3 py-2 text-[#0F172A] font-mono font-bold text-sm focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[#475569] font-semibold mb-1">Date *</label>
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

          {/* Payment Method / Account */}
          {isOpening ? (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-[11px]">
              This is an <strong>Opening Balance</strong> entry. Editing the amount or date automatically updates the party&apos;s opening &amp; running balances.
            </div>
          ) : (
            <div>
              <label className="block text-[#475569] font-semibold mb-1.5">
                Payment Mode / Account{' '}
                {isPaymentEntry && '(Re-syncs Cash & Bank Book)'}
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

              {paymentMethod === 'Bank Transfer' && (
                <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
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
                    placeholder="Bank name (e.g. Meezan Bank)"
                    className="flex-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Reference Number */}
          <div>
            <label className="block text-[#475569] font-semibold mb-1">
              Reference / Bill # (Optional)
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. CHQ-4410 or INV-1024"
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          {/* Narration / Description */}
          <div>
            <label className="block text-[#475569] font-semibold mb-1">
              Description / Narration *
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Entry description or remarks..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Entry Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
