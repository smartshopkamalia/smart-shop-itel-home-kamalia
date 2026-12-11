import React, { useMemo, useState } from 'react';
import {
  BellPlus,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Edit3,
  MessageCircle,
  PackageCheck,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DemandCategoryOption, DemandEntry, DemandStatus } from '../types/inventory';
import { buildWhatsAppShareUrl } from '../utils/businessHelpers';
import {
  buildDemandArrivalWhatsAppMessage,
  DEMAND_CATEGORY_LABELS,
  findInStockMatchesForDemand
} from '../utils/demandMatchingHelpers';
import { CustomerHistoryCard } from './CustomerHistoryCard';
import { buildCustomerHistorySummary } from '../utils/imeiAndCustomerHistoryHelpers';

const DEMAND_STATUSES: DemandStatus[] = [
  'Pending / Waiting',
  'Notified / Contacted',
  'Fulfilled / Sold',
  'Cancelled'
];

const STATUS_BADGE_CLASS: Record<DemandStatus, string> = {
  'Pending / Waiting': 'bg-amber-50 text-amber-800 border border-amber-200',
  'Notified / Contacted': 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  'Fulfilled / Sold': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Cancelled: 'bg-slate-100 text-slate-600 border border-slate-200'
};

interface DemandListViewProps {
  onOpenNewPurchase?: () => void;
}

export const DemandListView: React.FC<DemandListViewProps> = ({ onOpenNewPurchase }) => {
  const {
    demandEntries,
    stockArrivalAlerts,
    openArrivalAlertModal,
    addDemandEntry,
    updateDemandEntry,
    updateDemandStatus,
    deleteDemandEntry,
    devices,
    accessories,
    customers,
    suppliers,
    invoices,
    customBrands,
    shopSettings,
    hasPermission
  } = useInventory();

  const cur = shopSettings.currencySymbol;
  const canCreatePurchases = hasPermission('createPurchases');

  // Form State (Create or Edit)
  const [showForm, setShowForm] = useState<boolean>(true);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [requestedItem, setRequestedItem] = useState<string>('');
  const [brand, setBrand] = useState<string>('');
  const [category, setCategory] = useState<DemandCategoryOption>('mobile_phone');
  const [quantity, setQuantity] = useState<number>(1);
  const [expectedPrice, setExpectedPrice] = useState<string>('');
  const [dateRecorded, setDateRecorded] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [status, setStatus] = useState<DemandStatus>('Pending / Waiting');
  const [notes, setNotes] = useState<string>('');
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Stock Matched' | DemandStatus
  >('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DemandCategoryOption>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Live in-stock match calculation for every demand entry
  const inStockMatchById = useMemo(() => {
    const map = new Map<
      string,
      { totalQty: number; sampleNames: string[]; latestUnitPrice?: number }
    >();
    demandEntries.forEach((d) => {
      if (d.status === 'Pending / Waiting' || d.status === 'Notified / Contacted') {
        map.set(d.id, findInStockMatchesForDemand(d, devices, accessories));
      } else {
        map.set(d.id, { totalQty: 0, sampleNames: [] });
      }
    });
    return map;
  }, [demandEntries, devices, accessories]);

  const counts = useMemo(() => {
    let pending = 0;
    let notified = 0;
    let fulfilled = 0;
    let cancelled = 0;
    let matchedReady = 0;

    demandEntries.forEach((d) => {
      if (d.status === 'Pending / Waiting') {
        pending += 1;
        const m = inStockMatchById.get(d.id);
        if (m && m.totalQty > 0) matchedReady += 1;
      } else if (d.status === 'Notified / Contacted') {
        notified += 1;
      } else if (d.status === 'Fulfilled / Sold') {
        fulfilled += 1;
      } else {
        cancelled += 1;
      }
    });

    return {
      total: demandEntries.length,
      pending,
      notified,
      fulfilled,
      cancelled,
      matchedReady
    };
  }, [demandEntries, inStockMatchById]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demandEntries.filter((d) => {
      const match = inStockMatchById.get(d.id);
      const isStockMatched =
        d.status === 'Pending / Waiting' && Boolean(match && match.totalQty > 0);

      if (statusFilter === 'Stock Matched') {
        if (!isStockMatched) return false;
      } else if (statusFilter !== 'All' && d.status !== statusFilter) {
        return false;
      }

      if (categoryFilter !== 'All' && (d.category || 'mobile_phone') !== categoryFilter) {
        return false;
      }

      if (!q) return true;
      return (
        d.customerName.toLowerCase().includes(q) ||
        d.customerPhone.toLowerCase().includes(q) ||
        d.requestedItem.toLowerCase().includes(q) ||
        (d.brand || '').toLowerCase().includes(q) ||
        (d.notes || '').toLowerCase().includes(q)
      );
    });
  }, [demandEntries, inStockMatchById, statusFilter, categoryFilter, searchQuery]);

  const resetForm = () => {
    setEditingEntryId(null);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setRequestedItem('');
    setBrand('');
    setCategory('mobile_phone');
    setQuantity(1);
    setExpectedPrice('');
    setDateRecorded(new Date().toISOString().split('T')[0]);
    setStatus('Pending / Waiting');
    setNotes('');
  };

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

  const handleSelectExistingCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
    }
  };

  const handleEditEntry = (entry: DemandEntry) => {
    setShowForm(true);
    setEditingEntryId(entry.id);
    setSelectedCustomerId('');
    setCustomerName(entry.customerName);
    setCustomerPhone(entry.customerPhone);
    setRequestedItem(entry.requestedItem);
    setBrand(entry.brand || '');
    setCategory(entry.category || 'mobile_phone');
    setQuantity(entry.quantity || 1);
    setExpectedPrice(entry.expectedPrice ? String(entry.expectedPrice) : '');
    setDateRecorded(entry.dateRecorded || new Date().toISOString().split('T')[0]);
    setStatus(entry.status);
    setNotes(entry.notes || '');
    setFormFeedback(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    if (editingEntryId) {
      if (!customerName.trim() || !customerPhone.trim() || !requestedItem.trim()) {
        setFormFeedback({
          type: 'error',
          message: 'Customer name, mobile/WhatsApp number, and requested item are required.'
        });
        return;
      }
      updateDemandEntry(editingEntryId, {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        requestedItem: requestedItem.trim(),
        brand: brand.trim() || undefined,
        category,
        quantity: Math.max(1, Math.round(quantity || 1)),
        expectedPrice: expectedPrice ? Number(expectedPrice) : undefined,
        dateRecorded,
        status,
        notes: notes.trim() || undefined
      });
      setFormFeedback({
        type: 'success',
        message: `Updated demand request for ${customerName.trim()}.`
      });
      resetForm();
      return;
    }

    const res = addDemandEntry({
      customerName,
      customerPhone,
      requestedItem,
      brand,
      category,
      quantity,
      expectedPrice: expectedPrice ? Number(expectedPrice) : undefined,
      dateRecorded,
      status,
      notes
    });

    if (!res.ok) {
      setFormFeedback({
        type: 'error',
        message: res.error || 'Please fill in all required fields.'
      });
      return;
    }

    setFormFeedback({
      type: 'success',
      message: `Added demand request for ${customerName.trim()} (${requestedItem.trim()}).`
    });
    resetForm();
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>Customer Demand List &amp; Stock Arrival Alerts</span>
          </h2>
          <p className="text-xs text-[#475569] mt-1">
            Record out-of-stock customer requests and receive automatic notifications as soon as matching stock arrives in Purchase Bill or Inventory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {stockArrivalAlerts.length > 0 && (
            <button
              type="button"
              onClick={openArrivalAlertModal}
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <BellRing className="w-4 h-4 animate-pulse" />
              <span>Arrival Alerts ({stockArrivalAlerts.length})</span>
            </button>
          )}

          {canCreatePurchases && onOpenNewPurchase && (
            <button
              type="button"
              onClick={onOpenNewPurchase}
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" />
              <span>Purchase Stock</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (editingEntryId) {
                resetForm();
                setShowForm(true);
              } else {
                setShowForm((prev) => !prev);
              }
            }}
            className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm && !editingEntryId ? 'Hide Entry Form' : 'New Demand Request'}</span>
          </button>
        </div>
      </div>

      {/* Active Stock Match Highlight Banner */}
      {(stockArrivalAlerts.length > 0 || counts.matchedReady > 0) && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-emerald-950">
                {counts.matchedReady} Pending Customer Request{counts.matchedReady === 1 ? '' : 's'} Now Matched With Available Stock!
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                Matching units are currently in stock. Contact waiting customers via Call or WhatsApp and mark them notified.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('Stock Matched')}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold"
            >
              Show Matched ({counts.matchedReady})
            </button>
            {stockArrivalAlerts.length > 0 && (
              <button
                type="button"
                onClick={openArrivalAlertModal}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Open Arrival Alert Modal</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('Pending / Waiting')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-amber-300 rounded-xl p-3.5 shadow-xs transition-colors"
        >
          <div className="text-[11px] font-semibold text-amber-700">Pending / Waiting</div>
          <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
            {counts.pending}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Waiting for stock arrival</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Stock Matched')}
          className="text-left bg-white border border-emerald-200 hover:border-emerald-400 rounded-xl p-3.5 shadow-xs transition-colors"
        >
          <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
            <PackageCheck className="w-3.5 h-3.5" />
            <span>Stock Ready to Notify</span>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
            {counts.matchedReady}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">Matched with current stock</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Notified / Contacted')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-indigo-300 rounded-xl p-3.5 shadow-xs transition-colors"
        >
          <div className="text-[11px] font-semibold text-indigo-700">Notified / Contacted</div>
          <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
            {counts.notified}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Customer informed</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Fulfilled / Sold')}
          className="text-left bg-white border border-[#E2E8F0] hover:border-emerald-300 rounded-xl p-3.5 shadow-xs transition-colors"
        >
          <div className="text-[11px] font-semibold text-emerald-600">Fulfilled / Sold</div>
          <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
            {counts.fulfilled}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Completed sales</div>
        </button>
      </div>

      {/* Add / Edit Demand Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitForm}
          className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <BellPlus className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                {editingEntryId ? 'Edit Customer Demand Entry' : 'Record New Customer Demand'}
              </h3>
            </div>
            {editingEntryId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormFeedback(null);
                }}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          {formFeedback && (
            <div
              className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
                formFeedback.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formFeedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {customers.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Quick-Fill From Customer Khata
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                  className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="">— Select existing or type below —</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}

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
                  placeholder="Customer full name"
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
                  placeholder="03XX-XXXXXXX"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Requested Item / Model <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={requestedItem}
                onChange={(e) => setRequestedItem(e.target.value)}
                placeholder="e.g. Samsung S24 Ultra 512GB, Itel Power 55, 65W Charger"
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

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
                list="demand-list-brand-options"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Apple, Oppo"
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
              <datalist id="demand-list-brand-options">
                {customBrands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Quantity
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
                Expected Price ({cur})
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

            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DemandStatus)}
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              >
                {DEMAND_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-1.5"
              >
                <BellPlus className="w-4 h-4" />
                <span>{editingEntryId ? 'Update Demand' : 'Add to Demand List'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
              Notes / Specifications (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Color preference, PTA status, storage size, urgency, advance commitment..."
              className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer name, mobile number, requested model, or notes..."
              className="w-full min-h-[44px] md:min-h-[38px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | DemandCategoryOption)}
            className="min-h-[44px] md:min-h-[38px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          >
            <option value="All">All Categories</option>
            {(Object.keys(DEMAND_CATEGORY_LABELS) as DemandCategoryOption[]).map((catKey) => (
              <option key={catKey} value={catKey}>
                {DEMAND_CATEGORY_LABELS[catKey]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'All', label: `All (${counts.total})` },
              { id: 'Pending / Waiting', label: `Pending / Waiting (${counts.pending})` },
              { id: 'Stock Matched', label: `Stock Available (${counts.matchedReady})` },
              { id: 'Notified / Contacted', label: `Notified / Contacted (${counts.notified})` },
              { id: 'Fulfilled / Sold', label: `Fulfilled / Sold (${counts.fulfilled})` },
              { id: 'Cancelled', label: `Cancelled (${counts.cancelled})` }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] md:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? tab.id === 'Stock Matched'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Entries List (Mobile Cards + Desktop Table) */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white border border-dashed border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-[#0F172A]">
            No customer demand entries match this filter
          </div>
          <p className="text-xs text-[#475569]">
            Use the form above or log a demand directly from POS whenever an item is out of stock.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card Layout (< 768px) */}
          <div className="space-y-3 md:hidden">
            {filteredEntries.map((entry) => {
              const liveMatch = inStockMatchById.get(entry.id);
              const isMatchedNow =
                entry.status === 'Pending / Waiting' && Boolean(liveMatch && liveMatch.totalQty > 0);
              const waMessage = buildDemandArrivalWhatsAppMessage({
                shopName: shopSettings.shopName,
                shopAddress: shopSettings.address,
                shopPhone: shopSettings.phone,
                customerName: entry.customerName,
                itemLabel:
                  (liveMatch && liveMatch.sampleNames[0]) ||
                  entry.lastMatchedItemName ||
                  entry.requestedItem,
                unitPrice: liveMatch?.latestUnitPrice || entry.expectedPrice,
                currencySymbol: cur
              });
              const waUrl = buildWhatsAppShareUrl(entry.customerPhone, waMessage);

              return (
                <div
                  key={entry.id}
                  className={`bg-white rounded-xl p-4 shadow-xs space-y-3 border ${
                    isMatchedNow ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#0F172A] truncate">
                        {entry.customerName}
                      </div>
                      <div className="text-xs font-mono text-indigo-700 mt-0.5">
                        {entry.customerPhone}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                        STATUS_BADGE_CLASS[entry.status]
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1">
                    <div className="text-xs font-bold text-[#0F172A]">
                      {entry.quantity}x {entry.requestedItem}
                    </div>
                    <div className="text-[11px] text-[#475569] flex flex-wrap gap-2">
                      <span>{DEMAND_CATEGORY_LABELS[entry.category || 'mobile_phone']}</span>
                      {entry.brand && <span>· {entry.brand}</span>}
                      {entry.expectedPrice && (
                        <span>
                          · Budget: {cur}
                          {entry.expectedPrice.toLocaleString()}
                        </span>
                      )}
                      <span>· {entry.dateRecorded}</span>
                    </div>
                    {entry.notes && (
                      <div className="text-[11px] text-[#475569] pt-1">Note: {entry.notes}</div>
                    )}
                  </div>

                  {isMatchedNow && liveMatch && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold flex items-center gap-1">
                          <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Stock Available Now! ({liveMatch.totalQty} units)</span>
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          {liveMatch.sampleNames.join(', ')}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={`tel:${entry.customerPhone.replace(/\s+/g, '')}`}
                      className="min-h-[42px] px-3 py-1.5 rounded-lg bg-slate-100 text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Call</span>
                    </a>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (entry.status === 'Pending / Waiting') {
                          updateDemandStatus(entry.id, 'Notified / Contacted');
                        }
                      }}
                      className="min-h-[42px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <select
                      value={entry.status}
                      onChange={(e) =>
                        updateDemandStatus(entry.id, e.target.value as DemandStatus)
                      }
                      className="min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] flex-1"
                    >
                      {DEMAND_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-2">
                    <button
                      type="button"
                      onClick={() => handleEditEntry(entry)}
                      className="min-h-[40px] px-3 py-1 rounded-lg bg-slate-100 text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteDemandEntry(entry.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="min-h-[40px] px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table Layout (>= 768px) */}
          <div className="hidden md:block bg-white border border-[#E2E8F0] rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Customer &amp; Contact</th>
                    <th className="py-3 px-4">Requested Item / Model</th>
                    <th className="py-3 px-4">Stock Match</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredEntries.map((entry) => {
                    const liveMatch = inStockMatchById.get(entry.id);
                    const isMatchedNow =
                      entry.status === 'Pending / Waiting' &&
                      Boolean(liveMatch && liveMatch.totalQty > 0);
                    const waMessage = buildDemandArrivalWhatsAppMessage({
                      shopName: shopSettings.shopName,
                      shopAddress: shopSettings.address,
                      shopPhone: shopSettings.phone,
                      customerName: entry.customerName,
                      itemLabel:
                        (liveMatch && liveMatch.sampleNames[0]) ||
                        entry.lastMatchedItemName ||
                        entry.requestedItem,
                      unitPrice: liveMatch?.latestUnitPrice || entry.expectedPrice,
                      currencySymbol: cur
                    });
                    const waUrl = buildWhatsAppShareUrl(entry.customerPhone, waMessage);

                    return (
                      <tr
                        key={entry.id}
                        className={
                          isMatchedNow
                            ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                            : 'hover:bg-slate-50/80'
                        }
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-[#475569] whitespace-nowrap align-top">
                          <div>{entry.dateRecorded}</div>
                          {entry.createdByName && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              By {entry.createdByName}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          <div className="font-bold text-[#0F172A]">{entry.customerName}</div>
                          <div className="font-mono text-[11px] text-indigo-700 mt-0.5">
                            {entry.customerPhone}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <div className="font-bold text-[#0F172A]">
                            {entry.quantity}x {entry.requestedItem}
                          </div>
                          <div className="text-[11px] text-[#475569] mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#475569]">
                              {DEMAND_CATEGORY_LABELS[entry.category || 'mobile_phone']}
                            </span>
                            {entry.brand && (
                              <span className="font-medium text-[#0F172A]">
                                {entry.brand}
                              </span>
                            )}
                            {entry.expectedPrice && (
                              <span className="font-mono text-indigo-700">
                                Budget: {cur}
                                {entry.expectedPrice.toLocaleString()}
                              </span>
                            )}
                          </div>
                          {entry.notes && (
                            <div className="text-[11px] text-[#475569] mt-1">
                              Note: {entry.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          {isMatchedNow && liveMatch ? (
                            <div className="inline-flex flex-col gap-0.5 px-2.5 py-1.5 rounded-lg bg-emerald-100/80 border border-emerald-300 text-emerald-900">
                              <span className="font-bold inline-flex items-center gap-1 text-[11px]">
                                <PackageCheck className="w-3.5 h-3.5 text-emerald-700" />
                                In Stock ({liveMatch.totalQty})
                              </span>
                              <span className="text-[10px] text-emerald-800 max-w-[180px] truncate">
                                {liveMatch.sampleNames.join(', ')}
                              </span>
                            </div>
                          ) : entry.lastMatchedItemName && entry.status === 'Pending / Waiting' ? (
                            <span className="text-[11px] text-amber-700 font-medium">
                              Matched: {entry.lastMatchedItemName}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Waiting for stock</span>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          <select
                            value={entry.status}
                            onChange={(e) =>
                              updateDemandStatus(entry.id, e.target.value as DemandStatus)
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold focus:outline-none cursor-pointer ${
                              STATUS_BADGE_CLASS[entry.status]
                            }`}
                          >
                            {DEMAND_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <a
                              href={`tel:${entry.customerPhone.replace(/\s+/g, '')}`}
                              title="Call Customer"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5 text-indigo-600" />
                            </a>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Notify via WhatsApp"
                              onClick={() => {
                                if (entry.status === 'Pending / Waiting') {
                                  updateDemandStatus(entry.id, 'Notified / Contacted');
                                }
                              }}
                              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleEditEntry(entry)}
                              title="Edit Entry"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === entry.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteDemandEntry(entry.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                title="Delete Entry"
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
