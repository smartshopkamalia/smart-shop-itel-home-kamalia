import React, { useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  ShoppingCart,
  Printer,
  Trash2,
  Edit3,
  MessageCircle,
  CheckCircle2,
  Clock,
  X,
  PackagePlus,
  Smartphone,
  Headphones,
  FileSpreadsheet
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  ProductCategory,
  Quotation,
  QuotationItem,
  QuotationStatus
} from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { PRODUCT_CATEGORY_META, resolveModelCategory } from '../utils/categoryHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface QuotationsViewProps {
  onConvertToPos: (quotation: Quotation) => void;
  onOpenWholesaleCatalog?: () => void;
}

export const QuotationsView: React.FC<QuotationsViewProps> = ({
  onConvertToPos,
  onOpenWholesaleCatalog
}) => {
  const {
    quotations,
    addQuotation,
    updateQuotation,
    updateQuotationStatus,
    deleteQuotation,
    customers,
    suppliers,
    productModels,
    devices,
    accessories,
    shopSettings,
    hasPermission
  } = useInventory();

  const canCreateSales = hasPermission('createSales');
  const canDelete = hasPermission('editDeleteSales') && hasPermission('editDeleteRecords');
  const cur = shopSettings.currencySymbol;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QuotationStatus>('ALL');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quotation | null>(null);
  const [previewQuote, setPreviewQuote] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);
  const [whatsAppTargetQuote, setWhatsAppTargetQuote] = useState<Quotation | null>(null);

  // Editor state
  const today = new Date().toISOString().split('T')[0];
  const defaultValidUntil = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);

  const [partySelection, setPartySelection] = useState<string>('walkin');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [quoteDate, setQuoteDate] = useState(today);
  const [validUntil, setValidUntil] = useState(defaultValidUntil);
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>('retail');
  const [quoteStatus, setQuoteStatus] = useState<QuotationStatus>('Draft');
  const [applyTax, setApplyTax] = useState<boolean>(shopSettings.taxRatePercent > 0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [itemPickerSearch, setItemPickerSearch] = useState('');
  const [pickerSource, setPickerSource] = useState<'models' | 'devices' | 'accessories' | 'custom'>(
    'models'
  );
  const [customItemName, setCustomItemName] = useState('');
  const [customCategory, setCustomCategory] = useState<ProductCategory>('mobile_phone');
  const [customQty, setCustomQty] = useState('1');
  const [customPrice, setCustomPrice] = useState('');
  const [customWarranty, setCustomWarranty] = useState('12');
  const [formError, setFormError] = useState<string | null>(null);

  const openNewEditor = () => {
    setEditingQuote(null);
    setPartySelection('walkin');
    setCustomerName('');
    setCustomerPhone('');
    setQuoteDate(today);
    setValidUntil(defaultValidUntil);
    setPriceMode('retail');
    setQuoteStatus('Draft');
    setApplyTax(shopSettings.taxRatePercent > 0);
    setNotes('');
    setItems([]);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditEditor = (q: Quotation) => {
    setEditingQuote(q);
    if (q.partyType === 'customer' && q.partyId) {
      setPartySelection(`customer:${q.partyId}`);
    } else if (q.partyType === 'supplier' && q.partyId) {
      setPartySelection(`supplier:${q.partyId}`);
    } else {
      setPartySelection('walkin');
    }
    setCustomerName(q.customerName);
    setCustomerPhone(q.customerPhone);
    setQuoteDate(q.date);
    setValidUntil(q.validUntil);
    setPriceMode(q.priceMode);
    setQuoteStatus(q.status);
    setApplyTax(q.taxRatePercent > 0);
    setNotes(q.notes || '');
    setItems(q.items.map((it) => ({ ...it })));
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handlePartyChange = (val: string) => {
    setPartySelection(val);
    if (val === 'walkin') {
      return;
    }
    const [type, id] = val.split(':');
    if (type === 'customer') {
      const cust = customers.find((c) => c.id === id);
      if (cust) {
        setCustomerName(cust.name);
        setCustomerPhone(cust.phone);
        if (cust.customerType === 'wholesale') {
          setPriceMode('wholesale');
        }
      }
    } else if (type === 'supplier') {
      const sup = suppliers.find((s) => s.id === id);
      if (sup) {
        setCustomerName(sup.name);
        setCustomerPhone(sup.phone);
        setPriceMode('wholesale');
      }
    }
  };

  const handleAddModelItem = (modelId: string) => {
    const m = productModels.find((pm) => pm.id === modelId);
    if (!m) return;
    const cat = resolveModelCategory(m);
    const unitPrice =
      priceMode === 'wholesale'
        ? m.defaultWholesalePrice ?? m.defaultSellingPrice ?? 0
        : m.defaultSellingPrice ?? 0;
    const newItem: QuotationItem = {
      id: `QI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: 'model',
      itemId: m.id,
      productModelId: m.id,
      name: `${m.brand} ${m.modelName}${m.variant ? ` (${m.variant})` : ''}`,
      productCategory: cat,
      quantity: 1,
      unitPrice,
      costPrice: m.defaultPurchaseCost ?? 0,
      discount: 0,
      total: unitPrice,
      warrantyMonths: m.defaultWarrantyMonths ?? 12
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleAddDeviceItem = (deviceId: string) => {
    const d = devices.find((dev) => dev.id === deviceId);
    if (!d) return;
    if (items.some((it) => it.type === 'device' && it.itemId === d.id)) return;
    const unitPrice =
      priceMode === 'wholesale' ? d.wholesalePrice ?? d.sellingPrice : d.sellingPrice;
    const newItem: QuotationItem = {
      id: `QI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: 'device',
      itemId: d.id,
      productModelId: d.productModelId,
      name: `${d.brand} ${d.modelName}${d.variant ? ` (${d.variant})` : ''}`,
      productCategory: d.productCategory || 'mobile_phone',
      imei: d.imei1,
      chassisNumber: d.chassisNumber,
      motorOrBatterySerial: d.motorOrBatterySerial,
      serialNumber: d.serialNumber,
      quantity: 1,
      unitPrice,
      costPrice: d.purchaseCost,
      discount: 0,
      total: unitPrice,
      warrantyMonths: d.warrantyMonths
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleAddAccessoryItem = (accId: string) => {
    const a = accessories.find((acc) => acc.id === accId);
    if (!a) return;
    const existingIdx = items.findIndex((it) => it.type === 'accessory' && it.itemId === a.id);
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((it, idx) =>
          idx === existingIdx
            ? {
                ...it,
                quantity: it.quantity + 1,
                total: Math.max(0, (it.quantity + 1) * it.unitPrice - it.discount)
              }
            : it
        )
      );
      return;
    }
    const unitPrice =
      priceMode === 'wholesale' ? a.wholesalePrice ?? a.retailPrice : a.retailPrice;
    const newItem: QuotationItem = {
      id: `QI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: 'accessory',
      itemId: a.id,
      name: `${a.brand} ${a.name}`,
      productCategory: a.productCategory || 'accessory',
      quantity: 1,
      unitPrice,
      costPrice: a.costPrice,
      discount: 0,
      total: unitPrice,
      warrantyMonths: a.warrantyMonths ?? 0
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleAddCustomItem = () => {
    if (!customItemName.trim()) {
      setFormError('Enter an item name or description for custom quote line.');
      return;
    }
    const qty = Math.max(1, parseInt(customQty, 10) || 1);
    const rate = Math.max(0, parseFloat(customPrice) || 0);
    const warranty = Math.max(0, parseInt(customWarranty, 10) || 0);
    const newItem: QuotationItem = {
      id: `QI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: 'custom',
      itemId: `CUST-${Date.now()}`,
      name: customItemName.trim(),
      productCategory: customCategory,
      quantity: qty,
      unitPrice: rate,
      costPrice: 0,
      discount: 0,
      total: qty * rate,
      warrantyMonths: warranty
    };
    setItems((prev) => [...prev, newItem]);
    setCustomItemName('');
    setCustomPrice('');
    setCustomQty('1');
    setFormError(null);
  };

  const updateQuoteLine = (id: string, field: 'quantity' | 'unitPrice' | 'discount', val: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const nextQty = field === 'quantity' ? Math.max(1, val) : it.quantity;
        const nextPrice = field === 'unitPrice' ? Math.max(0, val) : it.unitPrice;
        const nextDisc = field === 'discount' ? Math.max(0, val) : it.discount;
        return {
          ...it,
          quantity: nextQty,
          unitPrice: nextPrice,
          discount: nextDisc,
          total: Math.max(0, nextQty * nextPrice - nextDisc)
        };
      })
    );
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    const discountAmount = items.reduce((s, it) => s + it.discount, 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxRatePercent = applyTax ? shopSettings.taxRatePercent : 0;
    const taxAmount = +(taxable * (taxRatePercent / 100)).toFixed(2);
    const grandTotal = +(taxable + taxAmount).toFixed(2);
    return { subtotal, discountAmount, taxRatePercent, taxAmount, grandTotal };
  }, [items, applyTax, shopSettings.taxRatePercent]);

  const handleSaveQuotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setFormError('Add at least one item to the quotation.');
      return;
    }
    const cleanName = customerName.trim() || 'Walk-in Customer';
    const [pType, pId] =
      partySelection === 'walkin'
        ? (['walkin', undefined] as const)
        : (partySelection.split(':') as ['customer' | 'supplier', string]);

    const payload = {
      date: quoteDate,
      validUntil: validUntil || quoteDate,
      status: quoteStatus,
      partyType: pType,
      partyId: pId,
      customerName: cleanName,
      customerPhone: customerPhone.trim() || '—',
      priceMode,
      items,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxRatePercent: totals.taxRatePercent,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      notes: notes.trim() || undefined
    };

    if (editingQuote) {
      updateQuotation(editingQuote.id, payload);
    } else {
      addQuotation(payload);
    }
    setIsEditorOpen(false);
  };

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter((qt) => {
      const effectiveStatus =
        qt.status !== 'Converted' && qt.validUntil < today ? 'Expired' : qt.status;
      if (statusFilter !== 'ALL' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        qt.quoteNumber.toLowerCase().includes(q) ||
        qt.customerName.toLowerCase().includes(q) ||
        qt.customerPhone.toLowerCase().includes(q) ||
        qt.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [quotations, searchQuery, statusFilter, today]);

  const openCount = quotations.filter((q) => q.status === 'Draft' || q.status === 'Sent').length;
  const convertedCount = quotations.filter((q) => q.status === 'Converted').length;
  const openValue = quotations
    .filter((q) => q.status === 'Draft' || q.status === 'Sent')
    .reduce((s, q) => s + q.grandTotal, 0);

  const pickerQuery = itemPickerSearch.trim().toLowerCase();
  const inStockDevices = useMemo(
    () =>
      devices.filter(
        (d) =>
          d.status === 'In Stock' &&
          (!pickerQuery ||
            `${d.brand} ${d.modelName} ${d.variant} ${d.imei1} ${d.chassisNumber || ''} ${d.serialNumber || ''}`
              .toLowerCase()
              .includes(pickerQuery))
      ),
    [devices, pickerQuery]
  );

  const filteredPickerModels = useMemo(
    () =>
      productModels.filter(
        (m) =>
          !pickerQuery ||
          `${m.brand} ${m.modelName} ${m.variant} ${m.color}`
            .toLowerCase()
            .includes(pickerQuery)
      ),
    [productModels, pickerQuery]
  );

  const filteredPickerAccessories = useMemo(
    () =>
      accessories.filter(
        (a) =>
          !pickerQuery ||
          `${a.brand} ${a.name} ${a.sku} ${a.barcode}`.toLowerCase().includes(pickerQuery)
      ),
    [accessories, pickerQuery]
  );

  const buildQuoteWhatsAppMessage = (qt: Quotation) => {
    const storeContact = resolveStoreWhatsAppContact(shopSettings);
    const lines = [
      `*QUOTATION / ESTIMATE - ${storeContact.storeName}*`,
      `Quote #: ${qt.quoteNumber}`,
      `Date: ${qt.date} | Valid Until: ${qt.validUntil}`,
      `Customer: ${qt.customerName}`,
      `--- Items (${qt.priceMode.toUpperCase()} Rate) ---`,
      ...qt.items.map(
        (it, idx) =>
          `${idx + 1}. ${it.name} x${it.quantity} = ${cur}${it.total.toLocaleString()}`
      ),
      `---`,
      `Estimated Total: *${cur}${qt.grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}*`,
      qt.notes ? `Note: ${qt.notes}` : '',
      `Prices subject to availability until ${qt.validUntil}.`
    ].filter(Boolean);
    return appendWhatsAppStoreFooter(lines.join('\n'), shopSettings);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <span>Quotations &amp; Estimates</span>
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Create price quotes without touching stock or Ledgers. Print, share on WhatsApp, or convert to POS Sale in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenWholesaleCatalog && (
            <button
              type="button"
              onClick={onOpenWholesaleCatalog}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] sm:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Wholesale Catalog PDF</span>
            </button>
          )}
          {canCreateSales && (
            <button
              type="button"
              onClick={openNewEditor}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-colors whitespace-nowrap self-stretch sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>New Quotation / Estimate</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-[#475569]">Total Quotations</div>
          <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
            {quotations.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-[#475569]">Open / Pending</div>
          <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1">
            {openCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-[#475569]">Open Estimate Value</div>
          <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
            {cur}
            {openValue.toLocaleString('en-US', { minimumFractionDigits: 0 })}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-[#475569]">Converted to POS Sale</div>
          <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
            {convertedCount}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 flex flex-col sm:flex-row gap-3 justify-between shadow-sm">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search quote #, customer name, phone or item..."
            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'Draft', 'Sent', 'Converted', 'Expired'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {st === 'ALL' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Quotations Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
        {filteredQuotes.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#475569]">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-[#0F172A]">No Quotations Found</p>
            <p className="mt-1">
              Create a quotation or price estimate to share with customers without affecting stock.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Quotation Cards (< 768px) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filteredQuotes.map((qt) => {
                const effectiveStatus: QuotationStatus =
                  qt.status !== 'Converted' && qt.validUntil < today ? 'Expired' : qt.status;
                return (
                  <div key={qt.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-indigo-700 text-sm">
                            {qt.quoteNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              effectiveStatus === 'Converted'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : effectiveStatus === 'Sent'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : effectiveStatus === 'Expired'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-100 text-[#475569] border-slate-200'
                            }`}
                          >
                            {effectiveStatus}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {qt.customerName}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569]">
                          {qt.date} · Valid: {qt.validUntil}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {cur}
                          {qt.grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] uppercase font-semibold text-[#475569]">
                          {qt.priceMode}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-[#0F172A]">
                      {qt.items.map((it) => `${it.name} (x${it.quantity})`).join(', ')}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canCreateSales && qt.status !== 'Converted' && (
                        <button
                          type="button"
                          onClick={() => onConvertToPos(qt)}
                          className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Convert to Sale</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewQuote(qt)}
                        aria-label="Print Estimate"
                        className="min-h-[44px] min-w-[44px] px-3 py-2 bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0] rounded-lg inline-flex items-center justify-center"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (qt.status === 'Draft') updateQuotationStatus(qt.id, 'Sent');
                          setWhatsAppTargetQuote(qt);
                        }}
                        aria-label="Share via WhatsApp"
                        className="min-h-[44px] min-w-[44px] px-3 py-2 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-lg inline-flex items-center justify-center"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                      {canCreateSales && qt.status !== 'Converted' && (
                        <button
                          type="button"
                          onClick={() => openEditEditor(qt)}
                          aria-label="Edit Quotation"
                          className="min-h-[44px] min-w-[44px] px-3 py-2 bg-white text-indigo-600 border border-[#E2E8F0] rounded-lg inline-flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(qt)}
                          aria-label="Delete Quotation"
                          className="min-h-[44px] min-w-[44px] px-3 py-2 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">Quote # &amp; Date</th>
                    <th className="py-3 px-4 whitespace-nowrap">Customer / Party</th>
                    <th className="py-3 px-4 whitespace-nowrap">Items &amp; Rate Mode</th>
                    <th className="py-3 px-4 whitespace-nowrap">Valid Until</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredQuotes.map((qt) => {
                    const effectiveStatus: QuotationStatus =
                      qt.status !== 'Converted' && qt.validUntil < today ? 'Expired' : qt.status;
                    return (
                      <tr key={qt.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-indigo-700">{qt.quoteNumber}</div>
                          <div className="text-[11px] font-mono text-[#475569]">{qt.date}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{qt.customerName}</div>
                          <div className="text-[11px] font-mono text-[#475569]">
                            {qt.customerPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#0F172A] truncate max-w-[240px]">
                            {qt.items.map((it) => `${it.name} (x${it.quantity})`).join(', ')}
                          </div>
                          <div className="text-[10px] font-semibold uppercase text-[#475569] mt-0.5">
                            {qt.priceMode} pricing · {qt.items.length} line
                            {qt.items.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#475569] whitespace-nowrap">
                          {qt.validUntil}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                          {cur}
                          {qt.grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              effectiveStatus === 'Converted'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : effectiveStatus === 'Sent'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : effectiveStatus === 'Expired'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-100 text-[#475569] border-slate-200'
                            }`}
                          >
                            {effectiveStatus === 'Converted' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            <span>{effectiveStatus}</span>
                          </span>
                          {qt.convertedInvoiceNumber && (
                            <div className="text-[10px] font-mono text-emerald-700 mt-0.5">
                              {qt.convertedInvoiceNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          {canCreateSales && qt.status !== 'Converted' && (
                            <button
                              type="button"
                              onClick={() => onConvertToPos(qt)}
                              title="Convert to POS Sale"
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              <span>Convert to Sale</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewQuote(qt)}
                            title="Print / View Estimate"
                            className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-md inline-flex"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (qt.status === 'Draft') updateQuotationStatus(qt.id, 'Sent');
                              setWhatsAppTargetQuote(qt);
                            }}
                            title="Share via WhatsApp"
                            className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md inline-flex"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>
                          {canCreateSales && qt.status !== 'Converted' && (
                            <button
                              type="button"
                              onClick={() => openEditEditor(qt)}
                              title="Edit Quotation"
                              className="p-1.5 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded-md inline-flex"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(qt)}
                              title="Delete Quotation"
                              className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded-md inline-flex"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Quotation Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {editingQuote ? `Edit Estimate ${editingQuote.quoteNumber}` : 'New Quotation / Estimate'}
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Estimates do not reserve stock or change Ledger balances.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuotation} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              {/* Party & Quote Meta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#475569] mb-1">Party / Customer</label>
                  <select
                    value={partySelection}
                    onChange={(e) => handlePartyChange(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="walkin">Walk-in / New Prospect</option>
                    {customers.map((c) => (
                      <option key={c.id} value={`customer:${c.id}`}>
                        {c.name} ({c.customerType === 'wholesale' ? 'Wholesale' : 'Customer'})
                      </option>
                    ))}
                    {suppliers.map((s) => (
                      <option key={s.id} value={`supplier:${s.id}`}>
                        {s.name} (Supplier / Dual)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer or Dealer Name"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">Phone / WhatsApp</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="03XX-XXXXXXX"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">Quote Date</label>
                  <input
                    type="date"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">Valid Until</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Pricing Mode</label>
                    <select
                      value={priceMode}
                      onChange={(e) => setPriceMode(e.target.value as 'retail' | 'wholesale')}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 text-[#0F172A] font-semibold"
                    >
                      <option value="retail">Retail</option>
                      <option value="wholesale">Wholesale</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Status</label>
                    <select
                      value={quoteStatus}
                      onChange={(e) => setQuoteStatus(e.target.value as QuotationStatus)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 text-[#0F172A]"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Sent">Sent</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Add Item Picker */}
              <div className="border border-[#E2E8F0] rounded-xl p-3 bg-[#F8FAFC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'models', label: 'Catalog Models', icon: Smartphone },
                        { id: 'devices', label: 'In-Stock Units', icon: CheckCircle2 },
                        { id: 'accessories', label: 'Accessories & Batch', icon: Headphones },
                        { id: 'custom', label: 'Custom Item', icon: PackagePlus }
                      ] as const
                    ).map((src) => {
                      const Icon = src.icon;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => setPickerSource(src.id)}
                          className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            pickerSource === src.id
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white text-[#475569] border border-[#E2E8F0]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{src.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {pickerSource !== 'custom' && (
                    <input
                      type="text"
                      value={itemPickerSearch}
                      onChange={(e) => setItemPickerSearch(e.target.value)}
                      placeholder="Filter items..."
                      className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs w-full sm:w-56"
                    />
                  )}
                </div>

                {pickerSource === 'custom' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Item Description
                      </label>
                      <input
                        type="text"
                        value={customItemName}
                        onChange={(e) => setCustomItemName(e.target.value)}
                        placeholder="e.g. Itel Home 43-inch 4K Smart TV"
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Category
                      </label>
                      <select
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value as ProductCategory)}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5"
                      >
                        <option value="mobile_phone">Mobile Phone</option>
                        <option value="accessory">Accessory</option>
                        <option value="home_appliance">Home Appliance</option>
                        <option value="ev_bike">EV Bike</option>
                      </select>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={customQty}
                        onChange={(e) => setCustomQty(e.target.value)}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2 py-1.5 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Rate ({cur})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                        placeholder="0"
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddCustomItem}
                        className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg"
                      >
                        + Add Line
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {pickerSource === 'models' &&
                      filteredPickerModels.slice(0, 24).map((m) => {
                        const rate =
                          priceMode === 'wholesale'
                            ? m.defaultWholesalePrice ?? m.defaultSellingPrice ?? 0
                            : m.defaultSellingPrice ?? 0;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleAddModelItem(m.id)}
                            className="p-2 bg-white hover:bg-indigo-50 border border-[#E2E8F0] rounded-lg text-left flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate">
                                {m.brand} {m.modelName}
                              </div>
                              <div className="text-[10px] text-[#475569] truncate">
                                {m.variant} · {PRODUCT_CATEGORY_META[resolveModelCategory(m)].shortLabel}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-indigo-700 shrink-0">
                              {cur}
                              {rate.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}

                    {pickerSource === 'devices' &&
                      inStockDevices.slice(0, 24).map((d) => {
                        const rate =
                          priceMode === 'wholesale'
                            ? d.wholesalePrice ?? d.sellingPrice
                            : d.sellingPrice;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleAddDeviceItem(d.id)}
                            className="p-2 bg-white hover:bg-indigo-50 border border-[#E2E8F0] rounded-lg text-left flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate">
                                {d.brand} {d.modelName}
                              </div>
                              <div className="text-[10px] font-mono text-[#475569] truncate">
                                {d.chassisNumber || d.imei1}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-indigo-700 shrink-0">
                              {cur}
                              {rate.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}

                    {pickerSource === 'accessories' &&
                      filteredPickerAccessories.slice(0, 24).map((a) => {
                        const rate =
                          priceMode === 'wholesale'
                            ? a.wholesalePrice ?? a.retailPrice
                            : a.retailPrice;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => handleAddAccessoryItem(a.id)}
                            className="p-2 bg-white hover:bg-indigo-50 border border-[#E2E8F0] rounded-lg text-left flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate">
                                {a.brand} {a.name}
                              </div>
                              <div className="text-[10px] text-[#475569] truncate">
                                Stock: {a.stockQuantity} · {a.sku}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-indigo-700 shrink-0">
                              {cur}
                              {rate.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Line Items Table */}
              <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <tr>
                        <th className="py-2 px-3">Item</th>
                        <th className="py-2 px-3 w-20">Qty</th>
                        <th className="py-2 px-3 w-28">Rate ({cur})</th>
                        <th className="py-2 px-3 w-24">Disc ({cur})</th>
                        <th className="py-2 px-3 text-right">Line Total</th>
                        <th className="py-2 px-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-[#475569]">
                            No items added yet. Pick models, stock units, accessories, or add a custom item above.
                          </td>
                        </tr>
                      ) : (
                        items.map((it) => (
                          <tr key={it.id}>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-[#0F172A]">{it.name}</div>
                              {(it.imei || it.chassisNumber) && (
                                <div className="text-[10px] font-mono text-indigo-700">
                                  {it.chassisNumber || it.imei}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="1"
                                disabled={it.type === 'device'}
                                value={it.quantity}
                                onChange={(e) =>
                                  updateQuoteLine(it.id, 'quantity', parseInt(e.target.value, 10) || 1)
                                }
                                className="w-16 bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono disabled:opacity-60"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.unitPrice}
                                onChange={(e) =>
                                  updateQuoteLine(it.id, 'unitPrice', parseFloat(e.target.value) || 0)
                                }
                                className="w-24 bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.discount}
                                onChange={(e) =>
                                  updateQuoteLine(it.id, 'discount', parseFloat(e.target.value) || 0)
                                }
                                className="w-20 bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono"
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                              {cur}
                              {it.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Notes & Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block font-semibold text-[#475569] mb-1">
                    Notes / Quotation Terms
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Delivery lead time, validity condition, warranty notes..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs"
                  />
                  {shopSettings.taxRatePercent > 0 && (
                    <label className="inline-flex items-center gap-2 mt-2 text-xs text-[#0F172A] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyTax}
                        onChange={(e) => setApplyTax(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Include store tax ({shopSettings.taxRatePercent}%)</span>
                    </label>
                  )}
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-1.5">
                  <div className="flex justify-between text-[#475569]">
                    <span>Subtotal:</span>
                    <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                      {cur}
                      {totals.subtotal.toFixed(2)}
                    </span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-amber-700">
                      <span>Discount:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        -{cur}
                        {totals.discountAmount.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {totals.taxAmount > 0 && (
                    <div className="flex justify-between text-[#475569]">
                      <span>Tax ({totals.taxRatePercent}%):</span>
                      <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                        {cur}
                        {totals.taxAmount.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-[#0F172A] pt-2 border-t border-[#E2E8F0]">
                    <span>Estimated Grand Total:</span>
                    <span className="font-mono text-indigo-700 tabular-nums">
                      {cur}
                      {totals.grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 rounded-lg border border-[#E2E8F0] text-[#475569] font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[44px] sm:min-h-0 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
                >
                  {editingQuote ? 'Save Quotation Changes' : 'Save Quotation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Quotation Preview Modal */}
      {previewQuote && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col pb-safe">
            <div className="no-print px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">
                Quotation Preview · {previewQuote.quoteNumber}
              </span>
              <div className="flex items-center gap-2">
                {canCreateSales && previewQuote.status !== 'Converted' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewQuote;
                      setPreviewQuote(null);
                      onConvertToPos(target);
                    }}
                    className="px-3 py-2 min-h-[40px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Convert to Sale</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 min-h-[40px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewQuote(null)}
                  className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-1.5 text-[#475569] hover:text-[#0F172A] rounded-lg inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-[#F8FAFC]">
              <div className="printable-area bg-white p-6 rounded-xl border border-slate-200 text-slate-900 space-y-5">
                <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                  <div>
                    <div className="font-extrabold text-lg text-indigo-700">
                      {shopSettings.shopName}
                    </div>
                    <div className="text-xs text-slate-500">{shopSettings.tagline}</div>
                    <div className="text-xs text-slate-600 mt-1">{shopSettings.address}</div>
                    <div className="text-xs text-slate-600">Phone: {shopSettings.phone}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black tracking-wide">QUOTATION</div>
                    <div className="font-mono font-bold text-indigo-600 text-sm">
                      {previewQuote.quoteNumber}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      Date: <strong className="font-mono">{previewQuote.date}</strong>
                    </div>
                    <div className="text-xs text-slate-600">
                      Valid Until: <strong className="font-mono">{previewQuote.validUntil}</strong>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex justify-between">
                  <div>
                    <div className="text-[10px] uppercase font-bold text-slate-500">Prepared For</div>
                    <div className="font-bold text-sm">{previewQuote.customerName}</div>
                    <div className="font-mono text-slate-600">{previewQuote.customerPhone}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase font-bold text-slate-500">Price Tier</div>
                    <div className="font-bold uppercase">{previewQuote.priceMode}</div>
                  </div>
                </div>

                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-300 text-slate-600 uppercase text-[11px]">
                      <th className="py-2">Item Description</th>
                      <th className="py-2 text-center">Qty</th>
                      <th className="py-2 text-right">Rate</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewQuote.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2">
                          <div className="font-bold">{it.name}</div>
                          {it.warrantyMonths > 0 && (
                            <div className="text-[10px] text-slate-500">
                              Warranty: {it.warrantyMonths} Months
                            </div>
                          )}
                        </td>
                        <td className="py-2 text-center font-mono">{it.quantity}</td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {cur}
                          {it.unitPrice.toFixed(2)}
                        </td>
                        <td className="py-2 text-right font-mono font-bold tabular-nums">
                          {cur}
                          {it.total.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex justify-end pt-3 border-t border-slate-200">
                  <div className="w-60 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {cur}
                        {previewQuote.subtotal.toFixed(2)}
                      </span>
                    </div>
                    {previewQuote.discountAmount > 0 && (
                      <div className="flex justify-between text-amber-700">
                        <span>Discount:</span>
                        <span className="font-mono tabular-nums">
                          -{cur}
                          {previewQuote.discountAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {previewQuote.taxAmount > 0 && (
                      <div className="flex justify-between">
                        <span>Tax ({previewQuote.taxRatePercent}%):</span>
                        <span className="font-mono tabular-nums">
                          {cur}
                          {previewQuote.taxAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-bold pt-2 border-t-2 border-slate-800">
                      <span>Estimated Total:</span>
                      <span className="font-mono text-indigo-700 tabular-nums">
                        {cur}
                        {previewQuote.grandTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {previewQuote.notes && (
                  <div className="text-[11px] text-slate-600 pt-2 border-t border-slate-200">
                    <strong>Note:</strong> {previewQuote.notes}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Quotation / Estimate"
        itemLabel={deleteTarget ? `${deleteTarget.quoteNumber} · ${deleteTarget.customerName}` : ''}
        warningText="Permanently deletes this saved quotation."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteQuotation(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
      <WhatsAppShareModal
        isOpen={Boolean(whatsAppTargetQuote)}
        onClose={() => setWhatsAppTargetQuote(null)}
        title={whatsAppTargetQuote ? `WhatsApp Quotation — ${whatsAppTargetQuote.quoteNumber}` : 'WhatsApp Quotation'}
        subtitle={whatsAppTargetQuote ? `Customer: ${whatsAppTargetQuote.customerName}` : undefined}
        initialPhone={whatsAppTargetQuote?.customerPhone || ''}
        initialMessage={whatsAppTargetQuote ? buildQuoteWhatsAppMessage(whatsAppTargetQuote) : ''}
        shopSettings={shopSettings}
      />
    </div>
  );
};
