import React, { useEffect, useMemo, useState } from 'react';
import {
  BellPlus,
  CheckCircle2,
  Phone,
  Smartphone,
  User,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DemandCategoryOption } from '../types/inventory';
import { DEMAND_CATEGORY_LABELS } from '../utils/demandMatchingHelpers';
import { CustomerHistoryCard } from './CustomerHistoryCard';
import { buildCustomerHistorySummary } from '../utils/imeiAndCustomerHistoryHelpers';

interface QuickDemandModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRequestedItem?: string;
  initialCategory?: DemandCategoryOption;
  initialBrand?: string;
}

export const QuickDemandModal: React.FC<QuickDemandModalProps> = ({
  isOpen,
  onClose,
  initialRequestedItem = '',
  initialCategory = 'mobile_phone',
  initialBrand = ''
}) => {
  const {
    addDemandEntry,
    customers,
    suppliers,
    invoices,
    devices,
    accessories,
    demandEntries,
    customBrands,
    hasPermission,
    shopSettings
  } = useInventory();
  const cur = shopSettings.currencySymbol;

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [requestedItem, setRequestedItem] = useState<string>(initialRequestedItem);
  const [brand, setBrand] = useState<string>(initialBrand);
  const [category, setCategory] = useState<DemandCategoryOption>(initialCategory);
  const [quantity, setQuantity] = useState<number>(1);
  const [expectedPrice, setExpectedPrice] = useState<string>('');
  const [dateRecorded, setDateRecorded] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savedBanner, setSavedBanner] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setRequestedItem(initialRequestedItem || '');
    setBrand(initialBrand || '');
    setCategory(initialCategory || 'mobile_phone');
    setQuantity(1);
    setExpectedPrice('');
    setDateRecorded(new Date().toISOString().split('T')[0]);
    setNotes('');
    setErrorMsg('');
    setSavedBanner('');
  }, [isOpen, initialRequestedItem, initialCategory, initialBrand]);

  const customerHistorySummary = useMemo(
    () =>
      buildCustomerHistorySummary({
        selectedParty: selectedCustomerId
          ? { type: 'customer', id: selectedCustomerId }
          : { type: 'walkin' },
        walkinName: customerName,
        walkinPhone: customerPhone,
        customers,
        suppliers,
        invoices,
        devices,
        accessories,
        demandEntries
      }),
    [
      selectedCustomerId,
      customerName,
      customerPhone,
      customers,
      suppliers,
      invoices,
      devices,
      accessories,
      demandEntries
    ]
  );

  if (!isOpen) return null;

  const handleSelectExistingCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = addDemandEntry({
      customerName,
      customerPhone,
      requestedItem,
      brand,
      category,
      quantity,
      expectedPrice: expectedPrice ? Number(expectedPrice) : undefined,
      dateRecorded,
      notes,
      status: 'Pending / Waiting'
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Please fill in all required fields.');
      return;
    }
    setSavedBanner(`Saved demand for ${customerName.trim()} (${requestedItem.trim()}).`);
    window.setTimeout(() => {
      onClose();
    }, 650);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <BellPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Log Customer Demand (Out-of-Stock Request)
              </h3>
              <p className="text-[11px] text-[#475569] truncate">
                Staff will get an automatic alert as soon as matching stock arrives.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-[#475569]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          {savedBanner && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedBanner}</span>
            </div>
          )}

          {customers.length > 0 && (
            <div>
              <label className="block text-[11px] font-bold text-[#475569] uppercase tracking-wider mb-1">
                Quick-Fill Existing Customer (Optional)
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              >
                <option value="">— Walk-in / New Customer —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Bilal Ahmed"
                  className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Mobile / WhatsApp Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          <CustomerHistoryCard
            summary={customerHistorySummary}
            currencySymbol={cur}
            canViewKhata={hasPermission('viewKhata')}
            canViewSales={hasPermission('viewSales')}
            onQuickSelectParty={(party) => {
              if (party.type === 'customer') {
                handleSelectExistingCustomer(party.id);
              }
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DemandCategoryOption)}
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              >
                {(Object.keys(DEMAND_CATEGORY_LABELS) as DemandCategoryOption[]).map((catKey) => (
                  <option key={catKey} value={catKey}>
                    {DEMAND_CATEGORY_LABELS[catKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Brand (Optional)
              </label>
              <input
                type="text"
                list="demand-quick-brand-options"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Apple, Samsung, Oppo..."
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
              <datalist id="demand-quick-brand-options">
                {customBrands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
              Requested Item / Model / Specs <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Smartphone className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={requestedItem}
                onChange={(e) => setRequestedItem(e.target.value)}
                placeholder="e.g. iPhone 15 Pro Max 256GB, Anker 65W Charger, Itel A70..."
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Qty Needed
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Budget / Target ({cur})
              </label>
              <input
                type="number"
                min={0}
                value={expectedPrice}
                onChange={(e) => setExpectedPrice(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Date Recorded
              </label>
              <input
                type="date"
                value={dateRecorded}
                onChange={(e) => setDateRecorded(e.target.value)}
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
              Notes (Color, Storage, PTA/Non-PTA, Advance, etc.)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional customer preference..."
              className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-1.5"
            >
              <BellPlus className="w-4 h-4" />
              <span>Save Demand Request</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
