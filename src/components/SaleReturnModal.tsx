import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  X,
  Search,
  Barcode,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Headphones,
  Wallet,
  Building2,
  BookOpen,
  FileText,
  Plus,
  Trash2
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { ProductCategory, ReturnLineItem, SaleInvoice, SaleReturn } from '../types/inventory';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  getSaleItemIdentifierLines
} from '../utils/categoryHelpers';
import { formatPeriodMonthLabel } from '../utils/businessHelpers';

interface SaleReturnModalProps {
  isOpen: boolean;
  preselectedInvoiceId?: string | null;
  onClose: () => void;
  onReturnSaved?: (saleReturn: SaleReturn) => void;
}

interface SelectableReturnRow {
  rowKey: string;
  itemType: 'device' | 'accessory';
  itemId: string;
  productCategory?: ProductCategory;
  name: string;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  maxQty: number;
  returnQty: number;
  unitPrice: number;
  returnAmount: number;
  selected: boolean;
  disabledReason?: string;
}

const SALE_RETURN_REASONS = [
  'Defective / Hardware Issue',
  'Customer Changed Mind',
  'Wrong Model / Color / Variant',
  'Network / PTA / Software Issue',
  'Dealer Wholesale Return'
];

export const SaleReturnModal: React.FC<SaleReturnModalProps> = ({
  isOpen,
  preselectedInvoiceId,
  onClose,
  onReturnSaved
}) => {
  const {
    invoices,
    devices,
    customers,
    suppliers,
    bankAccounts,
    addSaleReturn,
    getLockedPeriodForDate,
    shopSettings
  } = useInventory();

  const [returnDate, setReturnDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [imeiInput, setImeiInput] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [rows, setRows] = useState<SelectableReturnRow[]>([]);

  // Party resolution (auto-filled from invoice or IMEI lookup, editable for direct IMEI returns)
  const [partyType, setPartyType] = useState<'walkin' | 'customer' | 'supplier'>('walkin');
  const [partyId, setPartyId] = useState<string>('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');

  // Settlement & Notes
  const [refundMode, setRefundMode] = useState<'Store Credit / Khata' | 'Cash' | 'Bank'>('Cash');
  const [bankName, setBankName] = useState<string>('');
  const [reason, setReason] = useState<string>(SALE_RETURN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Sync default bank account
  useEffect(() => {
    if (bankAccounts.length > 0 && !bankName) {
      setBankName(bankAccounts[0].accountName);
    }
  }, [bankAccounts, bankName]);

  // Helper to build selectable rows from an invoice
  const loadInvoice = (inv: SaleInvoice, preselectImei?: string) => {
    setSelectedInvoiceId(inv.id);
    setErrorMsg(null);

    const pType = inv.partyType || 'walkin';
    setPartyType(pType);
    setPartyId(inv.partyId || '');
    setCustomerName(inv.customerName);
    setCustomerPhone(inv.customerPhone === 'N/A' ? '' : inv.customerPhone);

    // Default settlement mode: Khata if saved party, Cash if walkin
    setRefundMode(pType === 'walkin' ? 'Cash' : 'Store Credit / Khata');

    const builtRows: SelectableReturnRow[] = inv.items
      .filter((it) => it.type === 'device' || it.type === 'accessory')
      .map((it, idx) => {
        if (it.type === 'device') {
          const liveDev = devices.find(
            (d) =>
              d.id === it.itemId ||
              (it.imei && d.imei1 === it.imei) ||
              (it.chassisNumber && d.chassisNumber === it.chassisNumber) ||
              (it.serialNumber && d.serialNumber === it.serialNumber)
          );
          const isCurrentlySold = liveDev ? liveDev.status === 'Sold' : true;
          const disabledReason =
            liveDev && !isCurrentlySold
              ? `Already ${liveDev.status} (Cannot return again)`
              : undefined;

          const netUnitValue = it.quantity > 0 ? +(it.total / it.quantity).toFixed(2) : it.unitPrice;
          const cleanPre = preselectImei?.toLowerCase();
          const shouldSelect =
            !disabledReason &&
            (cleanPre
              ? it.imei?.toLowerCase() === cleanPre ||
                it.chassisNumber?.toLowerCase() === cleanPre ||
                it.serialNumber?.toLowerCase() === cleanPre ||
                liveDev?.imei1.toLowerCase() === cleanPre ||
                liveDev?.chassisNumber?.toLowerCase() === cleanPre ||
                liveDev?.serialNumber?.toLowerCase() === cleanPre
              : inv.items.length === 1);

          const cat = it.productCategory || (liveDev ? resolveDeviceCategory(liveDev) : 'mobile_phone');

          return {
            rowKey: `inv-${inv.id}-${idx}-${it.itemId}`,
            itemType: 'device',
            itemId: liveDev?.id || it.itemId,
            productCategory: cat,
            name: it.name,
            imei: it.imei || (cat === 'mobile_phone' ? liveDev?.imei1 : undefined),
            chassisNumber: it.chassisNumber || liveDev?.chassisNumber,
            motorOrBatterySerial: it.motorOrBatterySerial || liveDev?.motorOrBatterySerial,
            serialNumber: it.serialNumber || liveDev?.serialNumber,
            maxQty: 1,
            returnQty: 1,
            unitPrice: netUnitValue,
            returnAmount: netUnitValue,
            selected: Boolean(shouldSelect),
            disabledReason
          };
        } else {
          const netUnitValue = it.quantity > 0 ? +(it.total / it.quantity).toFixed(2) : it.unitPrice;
          return {
            rowKey: `inv-${inv.id}-${idx}-${it.itemId}`,
            itemType: 'accessory',
            itemId: it.itemId,
            productCategory: it.productCategory || 'accessory',
            name: it.name,
            maxQty: it.quantity,
            returnQty: it.quantity,
            unitPrice: netUnitValue,
            returnAmount: it.total,
            selected: inv.items.length === 1 && !preselectImei
          };
        }
      });

    setRows(builtRows);
  };

  // Initialize / reset when opened
  useEffect(() => {
    if (!isOpen) return;
    setReturnDate(new Date().toISOString().split('T')[0]);
    setImeiInput('');
    setInvoiceSearch('');
    setErrorMsg(null);
    setInfoMsg(null);
    setReason(SALE_RETURN_REASONS[0]);
    setNotes('');
    if (bankAccounts.length > 0) {
      setBankName(bankAccounts[0].accountName);
    }

    if (preselectedInvoiceId) {
      const found = invoices.find((i) => i.id === preselectedInvoiceId);
      if (found) {
        loadInvoice(found);
        return;
      }
    }

    setSelectedInvoiceId('');
    setRows([]);
    setPartyType('walkin');
    setPartyId('');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setRefundMode('Cash');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedInvoiceId]);

  // Esc key closes workspace
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return invoices.slice(0, 30);
    return invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerPhone.toLowerCase().includes(q) ||
        inv.items.some(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            (it.imei && it.imei.toLowerCase().includes(q)) ||
            (it.chassisNumber && it.chassisNumber.toLowerCase().includes(q)) ||
            (it.serialNumber && it.serialNumber.toLowerCase().includes(q))
        )
    );
  }, [invoices, invoiceSearch]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  // Instant Scan / Search Sold IMEI, Chassis # or Serial #
  const handleLookupSoldImei = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const code = imeiInput.trim();
    const clean = code.toLowerCase();
    if (!code) {
      setErrorMsg('Enter or scan a sold IMEI, Chassis #, Serial #, or barcode.');
      return;
    }

    const matchedDev = devices.find(
      (d) =>
        d.imei1.toLowerCase() === clean ||
        (d.imei2 && d.imei2.toLowerCase() === clean) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === clean) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === clean) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === clean) ||
        d.barcode.toLowerCase() === clean
    );

    if (!matchedDev) {
      // Fallback: check invoice items in case device record was manually removed
      const invWithImei = invoices.find((inv) =>
        inv.items.some(
          (it) =>
            it.imei?.toLowerCase() === clean ||
            it.chassisNumber?.toLowerCase() === clean ||
            it.serialNumber?.toLowerCase() === clean
        )
      );
      if (invWithImei) {
        loadInvoice(invWithImei, code);
        setInfoMsg(`Loaded Invoice #${invWithImei.invoiceNumber} for identifier ${code}.`);
        setImeiInput('');
        return;
      }
      setErrorMsg(`No unit or sale record found for "${code}".`);
      return;
    }

    if (matchedDev.status !== 'Sold') {
      setErrorMsg(
        `${matchedDev.imei1} (${matchedDev.brand} ${matchedDev.modelName}) is currently "${matchedDev.status}". Only Sold units can be processed in Sale Return.`
      );
      return;
    }

    // Try finding the original Sale Invoice
    const linkedInvoice =
      (matchedDev.soldInvoiceId &&
        invoices.find((inv) => inv.id === matchedDev.soldInvoiceId || inv.invoiceNumber === matchedDev.soldInvoiceId)) ||
      invoices.find((inv) =>
        inv.items.some(
          (it) =>
            it.itemId === matchedDev.id ||
            it.imei === matchedDev.imei1 ||
            (matchedDev.chassisNumber && it.chassisNumber === matchedDev.chassisNumber) ||
            (matchedDev.serialNumber && it.serialNumber === matchedDev.serialNumber)
        )
      );

    if (linkedInvoice) {
      loadInvoice(linkedInvoice, matchedDev.imei1);
      setInfoMsg(
        `Matched Sold Unit ${matchedDev.imei1} to Invoice #${linkedInvoice.invoiceNumber} (${linkedInvoice.customerName}).`
      );
      setImeiInput('');
      return;
    }

    const cat = resolveDeviceCategory(matchedDev);
    // Direct sold device without linked invoice
    setSelectedInvoiceId('');
    setRows((prev) => {
      if (prev.some((r) => r.itemId === matchedDev.id || r.imei === matchedDev.imei1)) {
        return prev.map((r) =>
          r.itemId === matchedDev.id ? { ...r, selected: true } : r
        );
      }
      const newRow: SelectableReturnRow = {
        rowKey: `direct-${matchedDev.id}`,
        itemType: 'device',
        itemId: matchedDev.id,
        productCategory: cat,
        name: `${matchedDev.brand} ${matchedDev.modelName} (${matchedDev.variant} · ${matchedDev.color})`,
        imei: cat === 'mobile_phone' ? matchedDev.imei1 : undefined,
        chassisNumber: matchedDev.chassisNumber,
        motorOrBatterySerial: matchedDev.motorOrBatterySerial,
        serialNumber: matchedDev.serialNumber,
        maxQty: 1,
        returnQty: 1,
        unitPrice: matchedDev.sellingPrice,
        returnAmount: matchedDev.sellingPrice,
        selected: true
      };
      return [...prev, newRow];
    });
    setInfoMsg(`Added Sold Unit ${matchedDev.imei1} (${matchedDev.brand} ${matchedDev.modelName}) for return.`);
    setImeiInput('');
  };

  const toggleRowSelection = (rowKey: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey && !r.disabledReason
          ? { ...r, selected: !r.selected }
          : r
      )
    );
  };

  const updateRowQty = (rowKey: string, qty: number) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const clamped = Math.max(1, Math.min(r.maxQty, Math.floor(qty) || 1));
        return {
          ...r,
          returnQty: clamped,
          returnAmount: +(r.unitPrice * clamped).toFixed(2)
        };
      })
    );
  };

  const updateRowAmount = (rowKey: string, amt: number) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey ? { ...r, returnAmount: Math.max(0, amt) } : r
      )
    );
  };

  const removeDirectRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected && !r.disabledReason),
    [rows]
  );

  const totalRefundAmount = useMemo(
    () =>
      +selectedRows
        .reduce((sum, r) => sum + Math.max(0, r.returnAmount), 0)
        .toFixed(2),
    [selectedRows]
  );

  const selectedPartyStatus = useMemo(() => {
    if (partyType === 'customer' && partyId) {
      const c = customers.find((x) => x.id === partyId);
      if (c) {
        const meta = getUnifiedBalanceMeta(c.currentBalance);
        return {
          text: `${c.name} · Current Balance: ${shopSettings.currencySymbol}${Math.abs(c.currentBalance).toLocaleString()} (${meta.label})`,
          colorClass: meta.textClass
        };
      }
    }
    if (partyType === 'supplier' && partyId) {
      const s = suppliers.find((x) => x.id === partyId);
      if (s) {
        const meta = getUnifiedBalanceMeta(s.pendingBalance);
        return {
          text: `${s.name} [${s.partyRole === 'dual' ? 'Dual Party' : 'Supplier'}] · Balance: ${shopSettings.currencySymbol}${Math.abs(s.pendingBalance).toLocaleString()} (${meta.label})`,
          colorClass: meta.textClass
        };
      }
    }
    return { text: 'Walk-in / Cash Customer', colorClass: 'text-[#0F172A]' };
  }, [partyType, partyId, customers, suppliers, shopSettings.currencySymbol]);

  const handlePartyChange = (val: string) => {
    if (val === 'walkin') {
      setPartyType('walkin');
      setPartyId('');
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      if (refundMode === 'Store Credit / Khata') {
        setRefundMode('Cash');
      }
      return;
    }
    if (val.startsWith('customer:')) {
      const id = val.replace('customer:', '');
      const cust = customers.find((c) => c.id === id);
      if (cust) {
        setPartyType('customer');
        setPartyId(cust.id);
        setCustomerName(cust.name);
        setCustomerPhone(cust.phone);
      }
      return;
    }
    if (val.startsWith('supplier:')) {
      const id = val.replace('supplier:', '');
      const sup = suppliers.find((s) => s.id === id);
      if (sup) {
        setPartyType('supplier');
        setPartyId(sup.id);
        setCustomerName(sup.name);
        setCustomerPhone(sup.phone);
      }
    }
  };

  const handleConfirmReturn = () => {
    setErrorMsg(null);
    const periodLock = getLockedPeriodForDate(returnDate);
    if (periodLock) {
      setErrorMsg(
        `${formatPeriodMonthLabel(periodLock.month)} is locked. Choose another return date or unlock the month in Settings.`
      );
      return;
    }

    if (selectedRows.length === 0) {
      setErrorMsg('Please select at least one sold item or IMEI to process Sale Return.');
      return;
    }

    if (refundMode === 'Store Credit / Khata' && partyType === 'walkin') {
      setErrorMsg(
        'Store Credit / Ledger adjustment requires selecting a saved Customer or Supplier. Select a party above or choose Cash / Bank refund.'
      );
      return;
    }

    const lineItems: ReturnLineItem[] = selectedRows.map((r) => ({
      itemType: r.itemType,
      itemId: r.itemId,
      productCategory: r.productCategory,
      name: r.name,
      imei: r.imei,
      chassisNumber: r.chassisNumber,
      motorOrBatterySerial: r.motorOrBatterySerial,
      serialNumber: r.serialNumber,
      quantity: r.returnQty,
      unitPrice: r.unitPrice,
      returnAmount: +r.returnAmount.toFixed(2)
    }));

    const created = addSaleReturn({
      date: returnDate,
      invoiceId: selectedInvoice?.id,
      invoiceNumber: selectedInvoice?.invoiceNumber,
      partyType,
      partyId: partyId || undefined,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim() || undefined,
      items: lineItems,
      refundMode,
      bankName: refundMode === 'Bank' ? bankName : undefined,
      reason: reason.trim() || 'Customer Sale Return',
      notes: notes.trim() || undefined
    });

    if (!created) {
      setErrorMsg('Selected return date is in a locked fiscal period.');
      return;
    }

    if (onReturnSaved) {
      onReturnSaved(created);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Dedicated Workspace Top Bar */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            Sale Return &amp; Restock
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close & Return to Dashboard (Esc)"
          className="min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3 py-2 sm:py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close / Dashboard</span>
          <span className="sm:hidden">Close</span>
        </button>
      </header>

      {/* Scrollable Middle Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* Feedback Banners */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {infoMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Lookup Bar: Sold IMEI Scanner + Invoice Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Scan Sold IMEI */}
            <form
              onSubmit={handleLookupSoldImei}
              className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-2.5"
            >
              <label className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <Barcode className="w-4 h-4 text-indigo-600" />
                <span>Option 1: Scan or Enter Sold IMEI / Chassis / Serial</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imeiInput}
                  onChange={(e) => setImeiInput(e.target.value)}
                  placeholder="Scan sold IMEI, Chassis #, or Serial #..."
                  className="flex-1 min-w-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Find Unit</span>
                </button>
              </div>
              <p className="text-[11px] text-[#475569]">
                Auto-detects the original Sale Invoice, customer, and net sold price.
              </p>
            </form>

            {/* Search & Pick Invoice */}
            <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Option 2: Select from Sale Invoices</span>
                </label>
                {selectedInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInvoiceId('');
                      setRows([]);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Clear Invoice
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
                  <input
                    type="text"
                    value={invoiceSearch}
                    onChange={(e) => setInvoiceSearch(e.target.value)}
                    placeholder="Filter by INV #, Customer, Phone..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <select
                  value={selectedInvoiceId}
                  onChange={(e) => {
                    const inv = invoices.find((i) => i.id === e.target.value);
                    if (inv) loadInvoice(inv);
                    else {
                      setSelectedInvoiceId('');
                      setRows([]);
                    }
                  }}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="">-- Select Sale Invoice ({filteredInvoices.length}) --</option>
                  {filteredInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · {inv.customerName} · {shopSettings.currencySymbol}
                      {inv.grandTotal.toLocaleString()} ({inv.date})
                    </option>
                  ))}
                </select>
              </div>

              {selectedInvoice && (
                <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono font-bold text-indigo-600">
                    {selectedInvoice.invoiceNumber}
                  </span>
                  <span>·</span>
                  <span>Date: {selectedInvoice.date}</span>
                  <span>·</span>
                  <span>Paid via {selectedInvoice.paymentMethod}</span>
                  <span>·</span>
                  <span className="font-semibold text-[#0F172A]">
                    Bill Total: {shopSettings.currencySymbol}
                    {selectedInvoice.grandTotal.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Party / Customer Details Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Customer / Dealer Party (Ledger Account)
                </label>
                <select
                  value={
                    partyType === 'walkin'
                      ? 'walkin'
                      : `${partyType}:${partyId}`
                  }
                  onChange={(e) => handlePartyChange(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="walkin">Walk-in Customer (No Ledger Account)</option>
                  {customers.length > 0 && (
                    <optgroup label="Customer Ledgers">
                      {customers.map((c) => (
                        <option key={c.id} value={`customer:${c.id}`}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {suppliers.length > 0 && (
                    <optgroup label="Suppliers / Dealers (Dual Party)">
                      {suppliers.map((s) => (
                        <option key={s.id} value={`supplier:${s.id}`}>
                          {s.name} [Supplier] ({s.phone})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Party / Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="mt-2 text-[11px] text-[#475569] font-medium">
              Active Party Status:{' '}
              <span className={`font-semibold ${selectedPartyStatus.colorClass}`}>
                {selectedPartyStatus.text}
              </span>
            </div>
          </div>

          {/* Items Selection Grid */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#0F172A]">
                Select Items / IMEIs to Return (Supports Partial or Full Invoice Return)
              </h3>
              <span className="text-[11px] font-mono text-[#475569]">
                {selectedRows.length} of {rows.length} selected
              </span>
            </div>

            {rows.length === 0 ? (
              <div className="p-10 text-center">
                <RotateCcw className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                <p className="text-xs font-semibold text-[#0F172A]">
                  No items loaded yet
                </p>
                <p className="text-[11px] text-[#475569] mt-1 max-w-md mx-auto">
                  Scan a sold IMEI above or choose an existing Sale Invoice to pick the specific device(s) or accessories being returned.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Return Item Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {rows.map((row) => {
                    const isDisabled = Boolean(row.disabledReason);
                    return (
                      <div
                        key={row.rowKey}
                        className={`p-3.5 space-y-2.5 ${
                          isDisabled
                            ? 'bg-slate-50 opacity-60'
                            : row.selected
                            ? 'bg-amber-50/40'
                            : 'bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={isDisabled}
                              onChange={() => toggleRowSelection(row.rowKey)}
                              className="w-5 h-5 mt-0.5 accent-indigo-600 rounded shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-sm text-[#0F172A]">{row.name}</span>
                                {row.productCategory && (
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                      PRODUCT_CATEGORY_META[row.productCategory].badgeClass
                                    }`}
                                  >
                                    {PRODUCT_CATEGORY_META[row.productCategory].shortLabel}
                                  </span>
                                )}
                              </div>
                              {getSaleItemIdentifierLines(row).map((line, lIdx) => (
                                <div key={lIdx} className="text-[11px] font-mono text-indigo-600 mt-0.5 break-all">
                                  {line.label}: {line.value}
                                </div>
                              ))}
                              {row.disabledReason && (
                                <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                                  {row.disabledReason}
                                </div>
                              )}
                            </div>
                          </label>
                          {row.rowKey.startsWith('direct-') && (
                            <button
                              type="button"
                              onClick={() => removeDirectRow(row.rowKey)}
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#475569] hover:text-rose-600 rounded-lg border border-[#E2E8F0]"
                              title="Remove row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-xs items-end">
                          <div>
                            <div className="text-[10px] text-[#475569] mb-0.5">Qty</div>
                            {row.itemType === 'accessory' && row.maxQty > 1 ? (
                              <input
                                type="number"
                                min={1}
                                max={row.maxQty}
                                value={row.returnQty}
                                disabled={!row.selected}
                                onChange={(e) => updateRowQty(row.rowKey, parseInt(e.target.value, 10))}
                                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1.5 font-mono text-xs"
                              />
                            ) : (
                              <div className="font-mono font-semibold text-[#0F172A] pt-1">{row.returnQty}</div>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475569]">Billed Price</div>
                            <div className="font-mono text-[#475569] tabular-nums pt-1">
                              {shopSettings.currencySymbol}
                              {row.unitPrice.toLocaleString()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475569] mb-0.5">Refund ({shopSettings.currencySymbol})</div>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              disabled={isDisabled || !row.selected}
                              value={row.returnAmount}
                              onChange={(e) =>
                                updateRowAmount(row.rowKey, parseFloat(e.target.value) || 0)
                              }
                              className="w-full text-right bg-white border border-[#E2E8F0] rounded-lg px-2 py-1.5 font-mono font-bold text-xs tabular-nums disabled:bg-slate-100"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-2.5 px-4 w-10 text-center">Return</th>
                      <th className="py-2.5 px-4">Item &amp; IMEI</th>
                      <th className="py-2.5 px-4 text-center">Qty</th>
                      <th className="py-2.5 px-4 text-right">Billed Unit Price</th>
                      <th className="py-2.5 px-4 text-right w-44">Refund / Credit Amount</th>
                      <th className="py-2.5 px-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {rows.map((row) => {
                      const isDisabled = Boolean(row.disabledReason);
                      return (
                        <tr
                          key={row.rowKey}
                          className={`transition-colors ${
                            isDisabled
                              ? 'bg-slate-50 opacity-60'
                              : row.selected
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={isDisabled}
                              onChange={() => toggleRowSelection(row.rowKey)}
                              className="w-4 h-4 accent-indigo-600 rounded cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              {row.itemType === 'device' ? (
                                <Smartphone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              ) : (
                                <Headphones className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                              )}
                              <span className="font-semibold text-[#0F172A]">{row.name}</span>
                              {row.productCategory && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                    PRODUCT_CATEGORY_META[row.productCategory].badgeClass
                                  }`}
                                >
                                  {PRODUCT_CATEGORY_META[row.productCategory].shortLabel}
                                </span>
                              )}
                            </div>
                            {getSaleItemIdentifierLines(row).map((line, lIdx) => (
                              <div
                                key={lIdx}
                                className="text-[11px] font-mono text-indigo-600 mt-0.5 pl-5"
                              >
                                {line.label}: {line.value}
                              </div>
                            ))}
                            {row.disabledReason && (
                              <div className="text-[11px] font-semibold text-amber-700 mt-0.5 pl-5">
                                {row.disabledReason}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            {row.itemType === 'accessory' && row.maxQty > 1 ? (
                              <input
                                type="number"
                                min={1}
                                max={row.maxQty}
                                value={row.returnQty}
                                disabled={!row.selected}
                                onChange={(e) =>
                                  updateRowQty(row.rowKey, parseInt(e.target.value, 10))
                                }
                                className="w-16 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono text-xs text-[#0F172A]"
                              />
                            ) : (
                              <span className="font-mono font-semibold text-[#0F172A]">
                                {row.returnQty}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#475569]">
                            {shopSettings.currencySymbol}
                            {row.unitPrice.toLocaleString()}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-[#475569] font-mono text-[11px]">
                                {shopSettings.currencySymbol}
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={isDisabled || !row.selected}
                                value={row.returnAmount}
                                onChange={(e) =>
                                  updateRowAmount(
                                    row.rowKey,
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="w-28 text-right bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono font-bold text-xs text-[#0F172A] tabular-nums focus:outline-none focus:border-indigo-500 disabled:bg-slate-100"
                              />
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            {row.rowKey.startsWith('direct-') && (
                              <button
                                type="button"
                                onClick={() => removeDirectRow(row.rowKey)}
                                className="p-1 text-[#475569] hover:text-rose-600 rounded"
                                title="Remove row"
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

          {/* Reason & Notes */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                Return Reason
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SALE_RETURN_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      reason === r
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter return reason..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                Internal Notes / Condition on Return
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Box & charger returned intact, restocked at original cost..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 resize-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pinned Bottom Settlement Footer */}
      <footer className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-3 pb-safe shadow-[0_-2px_10px_rgba(15,23,42,0.04)]">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Settlement Controls */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                Return Date
              </label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 sm:py-1.5 text-xs font-mono text-[#0F172A]"
              />
            </div>

            <div className="w-full sm:w-auto">
              <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                Refund / Settlement Mode
              </label>
              <div className="grid grid-cols-3 sm:inline-flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setRefundMode('Store Credit / Khata')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    refundMode === 'Store Credit / Khata'
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundMode('Cash')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    refundMode === 'Cash'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundMode('Bank')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    refundMode === 'Bank'
                      ? 'bg-blue-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Bank</span>
                </button>
              </div>
            </div>

            {refundMode === 'Bank' && (
              <div>
                <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                  Bank Account
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 sm:py-1.5 text-xs text-[#0F172A]"
                >
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.accountName}>
                      {b.accountName}
                    </option>
                  ))}
                  {bankAccounts.length === 0 && (
                    <option value="Bank Transfer">Bank Transfer</option>
                  )}
                </select>
              </div>
            )}
          </div>

          {/* Total & Confirm */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-4">
            <div className="text-left sm:text-right">
              <div className="text-[11px] text-[#475569]">
                Total Refund / Credit ({selectedRows.length} item{selectedRows.length === 1 ? '' : 's'})
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-[#0F172A] tabular-nums">
                {shopSettings.currencySymbol}
                {totalRefundAmount.toLocaleString()}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-3.5 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReturn}
                disabled={selectedRows.length === 0}
                className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Confirm Sale Return &amp; Restock</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
