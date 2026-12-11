import React, { useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  Search,
  Phone,
  ArrowDownLeft,
  ArrowUpRight,
  ShoppingBag,
  Trash2,
  X,
  Maximize2,
  Printer,
  Download,
  FileSpreadsheet,
  Package,
  Pencil,
  AlertCircle,
  CalendarClock,
  MessageCircle,
  Copy,
  Check,
  ArrowLeft
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { LedgerEntry, PartyRole, Supplier } from '../types/inventory';
import { PartyPaymentModal } from './PartyPaymentModal';
import { PaymentReceiptModal } from './PaymentReceiptModal';
import { PartyDetailWorkspace } from './PartyDetailWorkspace';
import { PartyStatementModal } from './PartyStatementModal';
import { LedgerItemizedBreakdown } from './LedgerItemizedBreakdown';
import { DateRangeFilterBar } from './DateRangeFilterBar';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { PartyEditModal } from './PartyEditModal';
import { EditLedgerEntryModal } from './EditLedgerEntryModal';
import {
  OpeningBalanceDirectionInput,
  PartyRoleSelector,
  toSignedOpeningBalance
} from './PartyRoleAndOpeningFields';
import {
  computeFilteredPartyStatement,
  downloadPartyStatementHtml,
  formatLocalDate,
  formatSettlementModeLabel,
  getBalanceDirectionLabel,
  getUnifiedBalanceMeta,
  resolveLedgerBreakdown
} from '../utils/partyLedgerHelpers';
import {
  buildRecoveryDueList,
  buildWhatsAppShareUrl,
  formatPeriodMonthLabel
} from '../utils/businessHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';

interface SuppliersViewProps {
  onOpenNewPurchase: () => void;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({ onOpenNewPurchase }) => {
  const {
    suppliers,
    addCustomer,
    addSupplier,
    deleteSupplier,
    supplierLedgers,
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    devices,
    addSupplierLedgerEntry,
    deleteSupplierLedgerEntry,
    customers,
    setPartyDueDate,
    getLockedPeriodForDate,
    hasPermission,
    shopSettings
  } = useInventory();

  const canCreatePurchases = hasPermission('createPurchases');
  const canEditKhata = hasPermission('editKhata');
  const canDeleteKhata = hasPermission('editKhata') && hasPermission('editDeleteRecords');

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyDueFilter, setOnlyDueFilter] = useState(false);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [ledgerSubTab, setLedgerSubTab] = useState<'ledger' | 'bills'>('ledger');
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(
    suppliers.length > 0 ? suppliers[0].id : null
  );

  // Add Supplier / Party Modal
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);
  const [newPartyRole, setNewPartyRole] = useState<PartyRole>('supplier');
  const [supName, setSupName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supOpeningBalance, setSupOpeningBalance] = useState('0');
  const [supOpeningDirection, setSupOpeningDirection] = useState<'get' | 'give'>('give');
  const [roleNotice, setRoleNotice] = useState<string | null>(null);

  // Add Ledger Entry Modal (Manual Stock Purchase)
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<'payment_out' | 'payment_in' | 'purchase'>('purchase');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryMode, setEntryMode] = useState('Bank Transfer');

  // Dedicated Payment In / Payment Out Modal, Receipt Modal, Statement Modal & Full-Screen Workspace
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    direction: 'in' | 'out';
  }>({ isOpen: false, direction: 'out' });
  const [receiptEntry, setReceiptEntry] = useState<LedgerEntry | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);

  // Edit & Code-Protected Delete States
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'supplier'; supplier: Supplier }
    | { kind: 'entry'; supplierId: string; entry: LedgerEntry }
    | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isDueEditorOpen, setIsDueEditorOpen] = useState(false);
  const [dueDateInput, setDueDateInput] = useState('');
  const [promiseNoteInput, setPromiseNoteInput] = useState('');
  const [copiedReminder, setCopiedReminder] = useState(false);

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

  const todayStr = formatLocalDate(new Date());

  const recoveryBySupplierId = useMemo(() => {
    const list = buildRecoveryDueList({
      customers,
      suppliers,
      invoices,
      today: todayStr
    }).filter((r) => r.partyType === 'supplier');
    return new Map(list.map((r) => [r.partyId, r]));
  }, [customers, suppliers, invoices, todayStr]);

  // Filtered suppliers (matches name, phone, contactPerson, OR IMEI/model/bill# from supplier's purchases/devices)
  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (onlyDueFilter && !recoveryBySupplierId.has(s.id) && s.pendingBalance <= 0) {
        return false;
      }
      if (!q) return true;
      if (
        s.name.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.phone.includes(searchQuery.trim())
      ) {
        return true;
      }
      const matchesBill = purchaseBills.some(
        (b) =>
          b.supplierId === s.id &&
          (b.billNumber.toLowerCase().includes(q) ||
            b.items.some(
              (it) =>
                `${it.brand} ${it.modelName} ${it.variant} ${it.color}`.toLowerCase().includes(q) ||
                it.imeis.some((im) => im.toLowerCase().includes(q)) ||
                (it.imeiEntries || []).some(
                  (ie) => ie.imei1.toLowerCase().includes(q) || (ie.imei2 || '').toLowerCase().includes(q)
                )
            ))
      );
      if (matchesBill) return true;
      return devices.some(
        (d) =>
          d.supplierId === s.id &&
          (d.imei1.toLowerCase().includes(q) ||
            (d.imei2 || '').toLowerCase().includes(q) ||
            `${d.brand} ${d.modelName} ${d.color}`.toLowerCase().includes(q))
      );
    });
  }, [suppliers, searchQuery, purchaseBills, devices, onlyDueFilter, recoveryBySupplierId]);

  const selectedSupplier =
    suppliers.find((s) => s.id === selectedSupplierId) ||
    (filteredSuppliers.length > 0 ? filteredSuppliers[0] : null);

  const selectedSupplierEntries = useMemo(
    () =>
      selectedSupplier
        ? supplierLedgers.filter((l) => l.partyId === selectedSupplier.id)
        : [],
    [selectedSupplier, supplierLedgers]
  );

  const statementData = useMemo(
    () =>
      computeFilteredPartyStatement({
        partyType: 'supplier',
        rawEntries: selectedSupplierEntries,
        currentPartyBalance: selectedSupplier?.pendingBalance || 0,
        fromDate,
        toDate
      }),
    [selectedSupplierEntries, selectedSupplier, fromDate, toDate]
  );

  const entriesWithBreakdowns = useMemo(
    () =>
      statementData.inRangeEntries.map(({ entry, runningBalance }) => ({
        entry,
        runningBalance,
        breakdown: resolveLedgerBreakdown(entry, lookupData)
      })),
    [statementData.inRangeEntries, lookupData]
  );

  const filteredSupplierEntries = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return entriesWithBreakdowns;
    return entriesWithBreakdowns.filter(
      ({ entry, breakdown }) =>
        entry.description.toLowerCase().includes(q) ||
        (entry.referenceNumber || '').toLowerCase().includes(q) ||
        (entry.paymentMode || '').toLowerCase().includes(q) ||
        entry.date.includes(q) ||
        breakdown.searchableText.includes(q)
    );
  }, [entriesWithBreakdowns, ledgerSearch]);

  const supplierBillsAndReturns = useMemo(() => {
    if (!selectedSupplier) return [];
    const q = ledgerSearch.trim().toLowerCase();

    type BillRecord = {
      id: string;
      kind: 'Purchase Bill' | 'Purchase Return' | 'Sale Invoice' | 'Sale Return';
      refNumber: string;
      date: string;
      total: number;
      discount?: number;
      paidOrSettled?: string;
      items: ReturnType<typeof resolveLedgerBreakdown>['items'];
      searchableText: string;
    };

    const records: BillRecord[] = [];

    purchaseBills
      .filter((b) => b.supplierId === selectedSupplier.id)
      .forEach((b) => {
        const bd = resolveLedgerBreakdown(
          {
            id: b.id,
            partyType: 'supplier',
            partyId: selectedSupplier.id,
            partyName: selectedSupplier.name,
            date: b.date,
            type: 'purchase',
            amount: b.grandTotal,
            balanceAfter: 0,
            description: '',
            referenceNumber: b.billNumber
          },
          lookupData
        );
        records.push({
          id: `PB-${b.id}`,
          kind: 'Purchase Bill',
          refNumber: `#${b.billNumber}`,
          date: b.date,
          total: b.grandTotal,
          discount: b.discountReceived,
          paidOrSettled:
            b.remainingBalance > 0
              ? `Paid ${shopSettings.currencySymbol}${b.paidAmount.toLocaleString()} · Due ${shopSettings.currencySymbol}${b.remainingBalance.toLocaleString()}`
              : 'Fully Paid',
          items: bd.items,
          searchableText: bd.searchableText
        });
      });

    purchaseReturns
      .filter((pr) => pr.supplierId === selectedSupplier.id)
      .forEach((pr) => {
        const bd = resolveLedgerBreakdown(
          {
            id: pr.id,
            partyType: 'supplier',
            partyId: selectedSupplier.id,
            partyName: selectedSupplier.name,
            date: pr.date,
            type: 'purchase_return',
            amount: pr.returnAmount,
            balanceAfter: 0,
            description: '',
            referenceNumber: pr.returnNumber || pr.id
          },
          lookupData
        );
        records.push({
          id: `PR-${pr.id}`,
          kind: 'Purchase Return',
          refNumber: pr.returnNumber || pr.id,
          date: pr.date,
          total: pr.returnAmount,
          paidOrSettled: formatSettlementModeLabel(pr.settlementMode || pr.refundStatus),
          items: bd.items,
          searchableText: bd.searchableText
        });
      });

    // Dual-party POS sales & returns linked to this supplier
    invoices
      .filter((inv) => inv.partyType === 'supplier' && inv.partyId === selectedSupplier.id)
      .forEach((inv) => {
        const bd = resolveLedgerBreakdown(
          {
            id: inv.id,
            partyType: 'supplier',
            partyId: selectedSupplier.id,
            partyName: selectedSupplier.name,
            date: inv.date,
            type: 'sale',
            amount: inv.grandTotal,
            balanceAfter: 0,
            description: '',
            referenceNumber: inv.invoiceNumber
          },
          lookupData
        );
        records.push({
          id: `INV-${inv.id}`,
          kind: 'Sale Invoice',
          refNumber: inv.invoiceNumber,
          date: inv.date,
          total: inv.grandTotal,
          discount: inv.discountAmount,
          paidOrSettled: inv.paymentMethod,
          items: bd.items,
          searchableText: bd.searchableText
        });
      });

    saleReturns
      .filter((sr) => sr.partyType === 'supplier' && sr.partyId === selectedSupplier.id)
      .forEach((sr) => {
        const bd = resolveLedgerBreakdown(
          {
            id: sr.id,
            partyType: 'supplier',
            partyId: selectedSupplier.id,
            partyName: selectedSupplier.name,
            date: sr.date,
            type: 'sale_return',
            amount: sr.refundAmount,
            balanceAfter: 0,
            description: '',
            referenceNumber: sr.returnNumber || sr.id
          },
          lookupData
        );
        records.push({
          id: `SR-${sr.id}`,
          kind: 'Sale Return',
          refNumber: sr.returnNumber || sr.id,
          date: sr.date,
          total: sr.refundAmount,
          paidOrSettled: formatSettlementModeLabel(sr.refundMode),
          items: bd.items,
          searchableText: bd.searchableText
        });
      });

    records.sort((a, b) => b.date.localeCompare(a.date));

    return records.filter((r) => {
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      if (!q) return true;
      return (
        r.refNumber.toLowerCase().includes(q) ||
        r.kind.toLowerCase().includes(q) ||
        r.searchableText.includes(q)
      );
    });
  }, [
    selectedSupplier,
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    lookupData,
    ledgerSearch,
    fromDate,
    toDate,
    shopSettings.currencySymbol
  ]);

  // Totals (Unified Sign Convention: > 0 = You Will Get [Green], < 0 = You Will Give [Red])
  const totalReceivableFromSuppliers = suppliers.reduce(
    (sum, s) => sum + Math.max(0, s.pendingBalance),
    0
  );
  const totalPayable = suppliers.reduce(
    (sum, s) => sum + Math.max(0, -s.pendingBalance),
    0
  );
  const totalPurchases = suppliers.reduce((sum, s) => sum + s.totalPurchases, 0);

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;

    const signedOpening = toSignedOpeningBalance(supOpeningBalance, supOpeningDirection);

    if (newPartyRole === 'customer') {
      addCustomer({
        name: supName.trim(),
        phone: supPhone.trim(),
        email: '',
        address: supAddress.trim(),
        openingBalance: signedOpening,
        currentBalance: signedOpening,
        totalSales: 0,
        createdAt: formatLocalDate(new Date()),
        partyRole: 'customer'
      });
      setRoleNotice(`"${supName.trim()}" was added as a Customer account in Customer Ledgers.`);
    } else {
      const newSup = addSupplier({
        name: supName.trim(),
        contactPerson: contactPerson.trim(),
        phone: supPhone.trim(),
        email: '',
        address: supAddress.trim(),
        openingBalance: signedOpening,
        pendingBalance: signedOpening,
        totalPurchases: 0,
        partyRole: newPartyRole
      });
      setSelectedSupplierId(newSup.id);
      setRoleNotice(null);
    }

    setNewPartyRole('supplier');
    setSupName('');
    setContactPerson('');
    setSupPhone('');
    setSupAddress('');
    setSupOpeningBalance('0');
    setSupOpeningDirection('give');
    setIsAddSupplierOpen(false);
  };

  const handleAddLedgerEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amt = parseFloat(entryAmount);
    if (!amt || amt <= 0) return;

    const entryDate = new Date().toISOString().split('T')[0];
    const lock = getLockedPeriodForDate(entryDate);
    if (lock) {
      setActionError(
        `${formatPeriodMonthLabel(lock.month)} is locked. Unlock the fiscal period in Settings to add entries for ${entryDate}.`
      );
      setIsEntryModalOpen(false);
      return;
    }

    const created = addSupplierLedgerEntry(selectedSupplier.id, {
      partyType: 'supplier',
      partyId: selectedSupplier.id,
      partyName: selectedSupplier.name,
      date: entryDate,
      type: entryType,
      amount: amt,
      balanceAfter: 0,
      description:
        entryDesc.trim() ||
        (entryType === 'payment_out'
          ? 'Paid to Supplier'
          : entryType === 'payment_in'
          ? 'Received from Supplier / Dealer'
          : 'Purchased Stock / Inward'),
      paymentMode: entryMode
    });

    if (!created) {
      setActionError('Could not add ledger entry because the fiscal period is locked.');
      setIsEntryModalOpen(false);
      return;
    }

    setActionError(null);
    setEntryAmount('');
    setEntryDesc('');
    setIsEntryModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Banner - Vyapar Style summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-[#475569] font-medium">Active Suppliers</div>
            <div className="text-xl font-bold text-[#0F172A] mt-1">{suppliers.length}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Truck className="w-5 h-5" />
          </div>
        </div>

        {/* Net Dual Party Balance (You Will Give vs You Will Get) */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-rose-600 font-semibold flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Payables (You Will Give)</span>
            </div>
            <div className="text-xl font-bold font-mono text-rose-600 mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalPayable.toLocaleString()}
            </div>
            {totalReceivableFromSuppliers > 0 && (
              <div className="text-[11px] font-semibold text-emerald-600 font-mono mt-0.5 tabular-nums">
                You Will Get: {shopSettings.currencySymbol}
                {totalReceivableFromSuppliers.toLocaleString()}
              </div>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <span className="font-bold text-base font-mono">↑</span>
          </div>
        </div>

        {/* Total Stock Purchased */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-[#475569] font-medium">Total Stock Procured</div>
            <div className="text-xl font-bold font-mono text-[#0F172A] mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalPurchases.toLocaleString()}
            </div>
          </div>
          {canCreatePurchases && (
            <button
              onClick={onOpenNewPurchase}
              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-sm whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Purchase Bill</span>
            </button>
          )}
        </div>
      </div>

      {roleNotice && (
        <div className="px-3.5 py-2.5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between gap-2 text-xs text-indigo-900">
          <span>{roleNotice}</span>
          <button
            type="button"
            onClick={() => setRoleNotice(null)}
            className="p-1 hover:bg-indigo-100 rounded text-indigo-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Two-Column View: Supplier List + Supplier Ledger Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Supplier Roster */}
        <div
          className={`${
            mobilePane === 'list' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl flex-col h-[calc(100dvh-16rem)] min-h-[440px] lg:h-[640px] overflow-hidden shadow-sm`}
        >
          <div className="p-3 border-b border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search supplier, phone, or IMEI..."
                  className="w-full min-h-[44px] md:min-h-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              {canEditKhata && (
                <button
                  onClick={() => setIsAddSupplierOpen(true)}
                  className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shrink-0"
                  title="Add New Supplier / Party"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOnlyDueFilter(false)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  !onlyDueFilter
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:text-[#0F172A]'
                }`}
              >
                All ({suppliers.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyDueFilter(true)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 transition-colors ${
                  onlyDueFilter
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <CalendarClock className="w-3 h-3" />
                <span>
                  Receivable / Due (
                  {
                    suppliers.filter(
                      (s) => recoveryBySupplierId.has(s.id) || s.pendingBalance > 0
                    ).length
                  }
                  )
                </span>
              </button>
            </div>
          </div>

          {/* List of Suppliers */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
            {filteredSuppliers.length === 0 ? (
              <div className="p-8 text-center text-[#475569] text-xs">
                <Truck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p>No suppliers recorded.</p>
                {canEditKhata && (
                  <button
                    onClick={() => setIsAddSupplierOpen(true)}
                    className="mt-3 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium"
                  >
                    Add First Supplier
                  </button>
                )}
              </div>
            ) : (
              filteredSuppliers.map((sup) => {
                const isSelected = selectedSupplier?.id === sup.id;
                const balMeta = getUnifiedBalanceMeta(sup.pendingBalance);
                return (
                  <div
                    key={sup.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedSupplierId(sup.id);
                      setActionError(null);
                      setMobilePane('detail');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSupplierId(sup.id);
                        setActionError(null);
                        setMobilePane('detail');
                      }
                    }}
                    onDoubleClick={() => {
                      setSelectedSupplierId(sup.id);
                      setIsWorkspaceOpen(true);
                    }}
                    className={`w-full min-h-[60px] p-3 text-left transition-colors flex items-center justify-between gap-2 group cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 border-l-4 border-indigo-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-[#0F172A] truncate">{sup.name}</span>
                        {sup.partyRole === 'dual' && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            Dual Party · Buy &amp; Sell
                          </span>
                        )}
                        {(() => {
                          const rec = recoveryBySupplierId.get(sup.id);
                          if (!rec) return null;
                          return (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold border shrink-0 ${
                                rec.status === 'overdue'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : rec.status === 'due_today'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {rec.status === 'overdue'
                                ? `${rec.overdueDays}d Overdue`
                                : rec.status === 'due_today'
                                ? 'Due Today'
                                : `Due ${rec.dueDate}`}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="text-[11px] text-[#475569] flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-[#475569] shrink-0" />
                        <span className="truncate">{sup.phone || sup.contactPerson || 'Dealer'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <div className={`text-xs font-bold font-mono tabular-nums ${balMeta.textClass}`}>
                          {shopSettings.currencySymbol}{Math.abs(sup.pendingBalance).toLocaleString()}
                        </div>
                        <div className={`text-[9px] uppercase font-semibold ${balMeta.darkTextClass}`}>
                          {balMeta.label}
                        </div>
                      </div>
                      {(canEditKhata || canDeleteKhata) && (
                        <div className="flex items-center gap-0.5 pl-1 border-l border-[#E2E8F0]">
                          {canEditKhata && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingSupplier(sup);
                              }}
                              title="Edit Supplier"
                              className="p-1.5 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteKhata && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget({ kind: 'supplier', supplier: sup });
                              }}
                              title="Delete Supplier"
                              className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Supplier Khata Ledger */}
        <div
          className={`${
            mobilePane === 'detail' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl flex-col min-h-[520px] lg:h-[640px] overflow-hidden shadow-sm`}
        >
          {/* Mobile Back to Suppliers Bar */}
          <div className="lg:hidden px-3 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-600" />
              <span>All Suppliers &amp; Parties</span>
            </button>
            {selectedSupplier && (
              <span className="text-xs font-bold text-[#475569] truncate">
                {selectedSupplier.name}
              </span>
            )}
          </div>

          {selectedSupplier ? (
            <>
              {/* Supplier Top Bar */}
              <div className="p-3 sm:p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[#0F172A]">{selectedSupplier.name}</h3>
                    {selectedSupplier.partyRole === 'dual' && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Dual Party · Buy &amp; Sell
                      </span>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569] font-mono">
                      ID: {selectedSupplier.id}
                    </span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center gap-3 mt-1 flex-wrap">
                    <span>Contact: <strong className="text-[#0F172A]">{selectedSupplier.contactPerson || 'N/A'}</strong></span>
                    <span>Phone: <strong className="text-[#0F172A]">{selectedSupplier.phone || 'N/A'}</strong></span>
                    {selectedSupplier.address && (
                      <span className="truncate max-w-xs">Address: <strong className="text-[#0F172A]">{selectedSupplier.address}</strong></span>
                    )}
                    {(() => {
                      const activeDue =
                        selectedSupplier.nextDueDate ||
                        recoveryBySupplierId.get(selectedSupplier.id)?.dueDate;
                      const activeNote = selectedSupplier.promiseNote;
                      return (
                        <>
                          {activeDue && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[11px] font-semibold">
                              <CalendarClock className="w-3 h-3" />
                              Due: {activeDue}
                              {activeNote ? ` · "${activeNote}"` : ''}
                            </span>
                          )}
                          {canEditKhata && (
                            <button
                              type="button"
                              onClick={() => {
                                setDueDateInput(activeDue || '');
                                setPromiseNoteInput(activeNote || '');
                                setIsDueEditorOpen((p) => !p);
                              }}
                              className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
                            >
                              <CalendarClock className="w-3 h-3" />
                              <span>{activeDue ? 'Edit Due Date' : 'Set Recovery Due Date'}</span>
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Balance Badge & Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const selectedBalMeta = getUnifiedBalanceMeta(selectedSupplier.pendingBalance);
                    return (
                      <div className="text-right bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-lg">
                        <div className={`text-[10px] uppercase font-bold ${selectedBalMeta.darkTextClass}`}>
                          {selectedBalMeta.label}
                        </div>
                        <div className={`text-base font-bold font-mono tabular-nums ${selectedBalMeta.textClass}`}>
                          {shopSettings.currencySymbol}{Math.abs(selectedSupplier.pendingBalance).toLocaleString()}
                        </div>
                      </div>
                    );
                  })()}

                  {canEditKhata && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPaymentModal({ isOpen: true, direction: 'in' })}
                        className="px-2.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm whitespace-nowrap"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>Payment In</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentModal({ isOpen: true, direction: 'out' })}
                        className="px-2.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm whitespace-nowrap"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Payment Out</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsStatementOpen(true)}
                    title="Print Itemized Statement"
                    className="px-2.5 py-2 bg-white hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Print</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadPartyStatementHtml({
                        partyType: 'supplier',
                        party: {
                          id: selectedSupplier.id,
                          name: selectedSupplier.name,
                          phone: selectedSupplier.phone,
                          address: selectedSupplier.address,
                          balance: selectedSupplier.pendingBalance
                        },
                        rawEntries: selectedSupplierEntries,
                        fromDate,
                        toDate,
                        shopSettings,
                        data: lookupData
                      })
                    }
                    title="Download Standalone HTML Statement"
                    className="px-2.5 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="hidden xl:inline">Download Statement</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsWorkspaceOpen(true)}
                    title="Open Full-Screen Party Detail Workspace"
                    className="px-2.5 py-2 bg-white hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Workspace</span>
                  </button>

                  {canEditKhata && (
                    <button
                      type="button"
                      onClick={() => setEditingSupplier(selectedSupplier)}
                      title="Edit Supplier Profile"
                      className="px-2.5 py-2 bg-white hover:bg-indigo-50 text-[#0F172A] hover:text-indigo-700 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5 text-indigo-600" />
                      <span className="hidden xl:inline">Edit</span>
                    </button>
                  )}

                  {selectedSupplier.pendingBalance > 0 && (() => {
                    const cur = shopSettings.currencySymbol;
                    const activeDue =
                      selectedSupplier.nextDueDate ||
                      recoveryBySupplierId.get(selectedSupplier.id)?.dueDate;
                    const storeContact = resolveStoreWhatsAppContact(shopSettings);
                    const msg = appendWhatsAppStoreFooter(
                      `Hello ${selectedSupplier.name}, friendly payment reminder from ${storeContact.storeName}: your current receivable balance is ${cur}${selectedSupplier.pendingBalance.toLocaleString()}${
                        activeDue ? ` (Due Date: ${activeDue})` : ''
                      }. Kindly arrange settlement when convenient. Thank you.`,
                      shopSettings
                    );
                    const waUrl = buildWhatsAppShareUrl(selectedSupplier.phone, msg);
                    return (
                      <>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Send WhatsApp Recovery Reminder"
                          className="px-2.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">Remind</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(msg);
                            setCopiedReminder(true);
                            setTimeout(() => setCopiedReminder(false), 1600);
                          }}
                          title="Copy Payment Reminder Text"
                          className="p-2 bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                        >
                          {copiedReminder ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    );
                  })()}

                  {canDeleteKhata && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'supplier', supplier: selectedSupplier })
                      }
                      title="Delete Supplier"
                      className="p-2 text-[#475569] hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {isDueEditorOpen && canEditKhata && (
                <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-end gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-semibold text-amber-900 mb-0.5">
                      Next Recovery Due Date
                    </label>
                    <input
                      type="date"
                      value={dueDateInput}
                      onChange={(e) => setDueDateInput(e.target.value)}
                      className="bg-white border border-amber-300 rounded-lg px-2.5 py-1 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-[10px] font-semibold text-amber-900 mb-0.5">
                      Follow-up / Promise Note
                    </label>
                    <input
                      type="text"
                      value={promiseNoteInput}
                      onChange={(e) => setPromiseNoteInput(e.target.value)}
                      placeholder="e.g. Dealer promised settlement next Monday"
                      className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-xs text-[#0F172A]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPartyDueDate('supplier', selectedSupplier.id, dueDateInput, promiseNoteInput);
                      setIsDueEditorOpen(false);
                    }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg"
                  >
                    Save Due Date
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPartyDueDate('supplier', selectedSupplier.id, '', '');
                      setIsDueEditorOpen(false);
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDueEditorOpen(false)}
                    className="p-1.5 text-[#475569] hover:text-[#0F172A]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {actionError && (
                <div className="mx-4 mt-3 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{actionError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    className="p-1 hover:bg-rose-100 rounded text-rose-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Sub-Tabs, Date Filter & IMEI/Model Search Bar */}
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center p-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('ledger')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        ledgerSubTab === 'ledger'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Ledger Statement ({statementData.inRangeEntries.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('bills')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        ledgerSubTab === 'bills'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Bills / Items ({supplierBillsAndReturns.length})</span>
                    </button>
                  </div>

                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Search / scan IMEI, model, color, bill #..."
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-7 py-1 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                    {ledgerSearch && (
                      <button
                        type="button"
                        onClick={() => setLedgerSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <DateRangeFilterBar
                    fromDate={fromDate}
                    toDate={toDate}
                    onChange={({ fromDate: f, toDate: t }) => {
                      setFromDate(f);
                      setToDate(t);
                    }}
                    compact
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {(() => {
                      const openMeta = getUnifiedBalanceMeta(statementData.openingBalance);
                      const closeMeta = getUnifiedBalanceMeta(statementData.closingBalance);
                      return (
                        <>
                          <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono">
                            Opening:{' '}
                            <strong className={openMeta.textClass}>
                              {shopSettings.currencySymbol}
                              {Math.abs(statementData.openingBalance).toLocaleString()}
                            </strong>{' '}
                            <span className={`font-sans text-[10px] ${openMeta.darkTextClass}`}>
                              ({openMeta.label})
                            </span>
                          </span>
                          <span className={`px-2 py-0.5 rounded border font-mono ${closeMeta.badgeClass}`}>
                            Closing:{' '}
                            <strong>
                              {shopSettings.currencySymbol}
                              {Math.abs(statementData.closingBalance).toLocaleString()}
                            </strong>{' '}
                            <span className="font-sans text-[10px] font-semibold">
                              ({closeMeta.label})
                            </span>
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Tab Content: Ledger Statement vs Bills / Items */}
              {ledgerSubTab === 'ledger' ? (
                <div className="flex-1 overflow-auto">
                  {/* Mobile Ledger Card View (< md) */}
                  <div className="md:hidden divide-y divide-[#E2E8F0]">
                    {(() => {
                      const openMeta = getUnifiedBalanceMeta(statementData.openingBalance);
                      return (
                        <div className="p-3 bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-semibold text-[#0F172A]">Opening Balance</div>
                            <div className="text-[11px] font-mono text-[#475569]">
                              {fromDate || statementData.earliestEntryDate || formatLocalDate(new Date())}
                            </div>
                          </div>
                          <div className="text-right font-mono font-bold tabular-nums">
                            <div className={openMeta.textClass}>
                              {shopSettings.currencySymbol}
                              {Math.abs(statementData.openingBalance).toFixed(2)}
                            </div>
                            <div className={`text-[10px] font-sans ${openMeta.darkTextClass}`}>
                              {openMeta.label}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {filteredSupplierEntries.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#475569]">
                        {ledgerSearch || fromDate || toDate
                          ? 'No ledger entries match that date range, IMEI, model, or bill number.'
                          : 'No ledger records yet for this party.'}
                      </div>
                    ) : (
                      filteredSupplierEntries.map(({ entry, runningBalance, breakdown }) => {
                        const isDebitOut =
                          entry.type === 'sale' ||
                          entry.type === 'payment_out' ||
                          entry.type === 'purchase_return' ||
                          entry.type === 'scheme_claim';
                        const runMeta = getUnifiedBalanceMeta(runningBalance);
                        return (
                          <div key={`mob-sup-${entry.id}`} className="p-3.5 space-y-2 bg-white">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-mono text-[#475569]">
                                    {entry.date}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {entry.type.replace('_', ' ')}
                                  </span>
                                  <span className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-[10px] text-[#475569]">
                                    {formatSettlementModeLabel(entry.paymentMode || 'Cash')}
                                  </span>
                                </div>
                                <div className="font-semibold text-xs text-[#0F172A]">
                                  {entry.description}
                                </div>
                                {entry.referenceNumber && (
                                  <div className="text-[10px] font-mono text-[#475569]">
                                    Ref#: {entry.referenceNumber}
                                  </div>
                                )}
                              </div>
                              <div className="text-right shrink-0">
                                <div
                                  className={`font-mono font-bold text-sm tabular-nums ${
                                    isDebitOut ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {isDebitOut ? '+' : '-'}
                                  {shopSettings.currencySymbol}
                                  {entry.amount.toFixed(2)}
                                </div>
                                <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                                  Bal:{' '}
                                  <strong className={runMeta.textClass}>
                                    {shopSettings.currencySymbol}
                                    {Math.abs(runningBalance).toFixed(2)}
                                  </strong>
                                </div>
                              </div>
                            </div>

                            <LedgerItemizedBreakdown
                              breakdown={breakdown}
                              currencySymbol={shopSettings.currencySymbol}
                              searchHighlight={ledgerSearch}
                            />

                            {(entry.type === 'payment_in' ||
                              entry.type === 'payment_out' ||
                              canEditKhata ||
                              canDeleteKhata) && (
                              <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                                {(entry.type === 'payment_in' || entry.type === 'payment_out') && (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptEntry(entry)}
                                    className="min-h-[40px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs font-semibold text-indigo-600 inline-flex items-center gap-1"
                                  >
                                    <Printer className="w-3.5 h-3.5" /> Receipt
                                  </button>
                                )}
                                {canEditKhata && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingEntry(entry)}
                                    className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569]"
                                    title="Edit Entry"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                )}
                                {canDeleteKhata && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'entry',
                                        supplierId: selectedSupplier.id,
                                        entry
                                      })
                                    }
                                    className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-rose-50 border border-rose-200 rounded-lg text-rose-600"
                                    title="Delete Entry"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Ledger Table (>= md) */}
                  <table className="hidden md:table w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Description &amp; Itemized Units</th>
                        <th className="py-2.5 px-3">Mode</th>
                        <th className="py-2.5 px-3 text-right text-emerald-600">
                          Sales / Paid Out
                        </th>
                        <th className="py-2.5 px-3 text-right text-rose-600">
                          Purchases / Recv
                        </th>
                        <th className="py-2.5 px-3 text-right">Net Balance</th>
                        <th className="py-2.5 px-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] font-mono">
                      {/* Opening / Brought-Forward Balance Row */}
                      {(() => {
                        const openMeta = getUnifiedBalanceMeta(statementData.openingBalance);
                        return (
                          <tr className="bg-[#F8FAFC] font-sans">
                            <td className="py-2 px-3 text-[#475569] font-mono whitespace-nowrap">
                              {fromDate || statementData.earliestEntryDate || formatLocalDate(new Date())}
                            </td>
                            <td colSpan={4} className="py-2 px-3 font-semibold text-[#0F172A]">
                              Opening / Brought-Forward Balance{' '}
                              <span className="font-normal text-[#475569]">
                                {fromDate ? `(before ${fromDate})` : '(Initial)'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              <span className={openMeta.textClass}>
                                {shopSettings.currencySymbol}
                                {Math.abs(statementData.openingBalance).toFixed(2)}
                              </span>{' '}
                              <span className={`text-[9px] font-sans font-semibold ${openMeta.darkTextClass}`}>
                                {openMeta.label}
                              </span>
                            </td>
                            <td />
                          </tr>
                        );
                      })()}

                      {filteredSupplierEntries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-12 text-[#475569] font-sans">
                            {ledgerSearch || fromDate || toDate
                              ? 'No ledger entries match that date range, IMEI, model, or bill number.'
                              : 'No ledger records yet for this party.'}
                            {!ledgerSearch && !fromDate && !toDate && (
                              <div className="mt-2 text-xs text-slate-400">
                                Purchases, POS wholesale sales, returns, and payments will appear here chronologically.
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredSupplierEntries.map(({ entry, runningBalance, breakdown }) => {
                          const isCreditIn =
                            entry.type === 'purchase' ||
                            entry.type === 'payment_in' ||
                            entry.type === 'sale_return';
                          const isDebitOut =
                            entry.type === 'sale' ||
                            entry.type === 'payment_out' ||
                            entry.type === 'purchase_return' ||
                            entry.type === 'scheme_claim';
                          const runMeta = getUnifiedBalanceMeta(runningBalance);

                          return (
                            <tr key={entry.id} className="hover:bg-slate-50 align-top">
                              <td className="py-2.5 px-3 text-[#475569] font-sans whitespace-nowrap">
                                {entry.date}
                              </td>
                              <td className="py-2.5 px-3 font-sans text-[#0F172A] min-w-[260px]">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                      entry.type === 'sale'
                                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                        : entry.type === 'purchase'
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : entry.type === 'payment_in' || entry.type === 'scheme_claim'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : entry.type === 'purchase_return'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : entry.type === 'sale_return'
                                        ? 'bg-violet-50 text-violet-700 border border-violet-200'
                                        : 'bg-sky-50 text-sky-700 border border-sky-200'
                                    }`}
                                  >
                                    {entry.type === 'sale'
                                      ? 'Sale'
                                      : entry.type === 'purchase'
                                      ? 'Purchase'
                                      : entry.type === 'payment_in'
                                      ? 'Recv'
                                      : entry.type === 'purchase_return'
                                      ? 'Pur. Return'
                                      : entry.type === 'sale_return'
                                      ? 'Sale Return'
                                      : entry.type === 'scheme_claim'
                                      ? 'Scheme Claim'
                                      : 'Paid'}
                                  </span>
                                  <span className="font-medium">{entry.description}</span>
                                </div>
                                {(entry.referenceNumber || entry.createdByName) && (
                                  <div className="text-[10px] text-[#475569] font-mono mt-0.5 flex flex-wrap items-center gap-2">
                                    {entry.referenceNumber && <span>Ref#: {entry.referenceNumber}</span>}
                                    {entry.createdByName && (
                                      <span className="font-sans text-slate-500">
                                        By: {entry.createdByName} ({entry.createdByRole || 'Staff'})
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Automatic Itemized Unit Breakdown */}
                                <LedgerItemizedBreakdown
                                  breakdown={breakdown}
                                  currencySymbol={shopSettings.currencySymbol}
                                  searchHighlight={ledgerSearch}
                                />
                              </td>
                              <td className="py-2.5 px-3 font-sans text-[#475569] whitespace-nowrap">
                                <span className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-[10px]">
                                  {formatSettlementModeLabel(entry.paymentMode || 'Cash')}
                                </span>
                              </td>

                              {/* Sales / Paid Out (Increases Receivable / Reduces Payable -> Green) */}
                              <td className="py-2.5 px-3 text-right text-emerald-600 font-bold tabular-nums whitespace-nowrap">
                                {isDebitOut
                                  ? `+${shopSettings.currencySymbol}${entry.amount.toFixed(2)}`
                                  : '-'}
                              </td>

                              {/* Purchases / Recv (Increases Payable / Reduces Receivable -> Red) */}
                              <td className="py-2.5 px-3 text-right text-rose-600 font-bold tabular-nums whitespace-nowrap">
                                {isCreditIn
                                  ? `-${shopSettings.currencySymbol}${entry.amount.toFixed(2)}`
                                  : '-'}
                              </td>

                              {/* Running Net Balance */}
                              <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap">
                                <span className={runMeta.textClass}>
                                  {shopSettings.currencySymbol}
                                  {Math.abs(runningBalance).toFixed(2)}
                                </span>
                                <span className={`text-[9px] ml-1 font-sans font-semibold ${runMeta.darkTextClass}`}>
                                  ({runMeta.direction === 'settled' ? 'Clear' : runMeta.label})
                                </span>
                              </td>

                              <td className="py-2.5 px-2 text-right whitespace-nowrap space-x-1">
                                {(entry.type === 'payment_in' || entry.type === 'payment_out') && (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptEntry(entry)}
                                    className="p-1 text-indigo-600 hover:bg-indigo-50 rounded inline-block"
                                    title="Print / WhatsApp Receipt"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canEditKhata && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingEntry(entry)}
                                    className="p-1 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded inline-block"
                                    title="Edit Entry"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canDeleteKhata && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'entry',
                                        supplierId: selectedSupplier.id,
                                        entry
                                      })
                                    }
                                    className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded inline-block"
                                    title="Delete Entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot>
                      {(() => {
                        const closeMeta = getUnifiedBalanceMeta(statementData.closingBalance);
                        return (
                          <tr className="bg-indigo-50/70 border-t-2 border-indigo-200 font-sans">
                            <td className="py-2 px-3 text-[#0F172A] font-mono whitespace-nowrap">
                              {toDate || formatLocalDate(new Date())}
                            </td>
                            <td colSpan={4} className="py-2 px-3 font-bold text-[#0F172A]">
                              Closing Net Balance {toDate ? `(as of ${toDate})` : '(Current)'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              <span className={closeMeta.textClass}>
                                {shopSettings.currencySymbol}
                                {Math.abs(statementData.closingBalance).toFixed(2)}
                              </span>{' '}
                              <span className={`text-[9px] font-sans font-semibold ${closeMeta.darkTextClass}`}>
                                {closeMeta.label}
                              </span>
                            </td>
                            <td />
                          </tr>
                        );
                      })()}
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#F8FAFC]">
                  {supplierBillsAndReturns.length === 0 ? (
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
                      <Package className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-[#0F172A]">
                        No itemized bills or returns found
                      </p>
                      <p className="text-[11px] text-[#475569] mt-1">
                        Purchase Bills, Sales Invoices, and Returns with {selectedSupplier.name} will display every model, color, IMEI, and price here.
                      </p>
                    </div>
                  ) : (
                    supplierBillsAndReturns.map((rec) => (
                      <div
                        key={rec.id}
                        className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-sm space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                rec.kind === 'Purchase Bill'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : rec.kind === 'Sale Invoice'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {rec.kind}
                            </span>
                            <span className="font-mono font-bold text-xs text-[#0F172A]">
                              {rec.refNumber}
                            </span>
                            <span className="text-xs text-[#475569] font-mono">{rec.date}</span>
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            {rec.paidOrSettled && (
                              <span className="text-[#475569]">{rec.paidOrSettled}</span>
                            )}
                            <span className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                              {shopSettings.currencySymbol}
                              {rec.total.toLocaleString()}
                            </span>
                          </div>
                        </div>

                        <LedgerItemizedBreakdown
                          breakdown={{
                            sourceType:
                              rec.kind === 'Purchase Bill'
                                ? 'purchase'
                                : rec.kind === 'Purchase Return'
                                ? 'purchase_return'
                                : rec.kind === 'Sale Invoice'
                                ? 'sale'
                                : 'sale_return',
                            refNumber: rec.refNumber,
                            billDiscount: rec.discount,
                            items: rec.items,
                            searchableText: rec.searchableText
                          }}
                          currencySymbol={shopSettings.currencySymbol}
                          searchHighlight={ledgerSearch}
                        />
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Bottom Quick Entry Actions (Dual Party Buttons) */}
              {canEditKhata && (
                <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ isOpen: true, direction: 'in' })}
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <ArrowDownLeft className="w-4 h-4 shrink-0" />
                    <span>Payment In (+ Receive)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentModal({ isOpen: true, direction: 'out' })}
                    className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>Payment Out (- Pay)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('purchase');
                      setIsEntryModalOpen(true);
                    }}
                    className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>Manual Stock Purchase</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#475569]">
              <Truck className="w-12 h-12 text-slate-300 mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">Select a Supplier</h4>
              <p className="text-xs text-[#475569] max-w-sm mt-1">
                Choose a distributor from the left list to review complete purchases and payment history.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Add Party / Supplier Modal */}
      {isAddSupplierOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto sm:my-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Truck className="w-4 h-4 text-indigo-600" />
                <span>Add New Party / Supplier</span>
              </h3>
              <button
                onClick={() => setIsAddSupplierOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
              <PartyRoleSelector
                value={newPartyRole}
                onChange={(role) => {
                  setNewPartyRole(role);
                  if (role === 'customer') setSupOpeningDirection('get');
                  else setSupOpeningDirection('give');
                }}
              />

              <div>
                <label className="block text-[#475569] mb-1 font-medium">
                  {newPartyRole === 'customer' ? 'Customer Full Name *' : 'Company / Wholesaler / Party Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="e.g. Al-Madina Cellular Wholesale"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              {newPartyRole !== 'customer' && (
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Contact Person Name</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. Haji Usman"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Phone Number</label>
                <input
                  type="text"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="0312-9876543"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Address / Market Location</label>
                <input
                  type="text"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder="e.g. Hafeez Centre, Lahore"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <OpeningBalanceDirectionInput
                amount={supOpeningBalance}
                onAmountChange={setSupOpeningBalance}
                direction={supOpeningDirection}
                onDirectionChange={setSupOpeningDirection}
                currencySymbol={shopSettings.currencySymbol}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsAddSupplierOpen(false)}
                  className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  {newPartyRole === 'dual'
                    ? 'Save Dual Party'
                    : newPartyRole === 'customer'
                    ? 'Save Customer'
                    : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Supplier Transaction Modal */}
      {isEntryModalOpen && selectedSupplier && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                {entryType === 'payment_out' ? (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-sky-600" />
                    <span>Pay Supplier</span>
                  </>
                ) : entryType === 'payment_in' ? (
                  <>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                    <span>Receive from Supplier / Dealer</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 text-rose-600" />
                    <span>Record Stock Purchase</span>
                  </>
                )}
              </h3>
              <button
                onClick={() => setIsEntryModalOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddLedgerEntry} className="space-y-3 text-xs">
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex justify-between items-center">
                <div>
                  <div className="text-xs text-[#475569]">Supplier / Dealer:</div>
                  <div className="font-bold text-sm text-[#0F172A]">{selectedSupplier.name}</div>
                </div>
                {(() => {
                  const modalBalMeta = getUnifiedBalanceMeta(selectedSupplier.pendingBalance);
                  return (
                    <div className="text-right">
                      <div className={`text-[10px] font-semibold ${modalBalMeta.darkTextClass}`}>
                        {modalBalMeta.label}:
                      </div>
                      <div className={`font-bold font-mono text-xs ${modalBalMeta.textClass}`}>
                        {shopSettings.currencySymbol}{Math.abs(selectedSupplier.pendingBalance).toLocaleString()}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Amount *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] font-mono font-bold">
                    {shopSettings.currencySymbol}
                  </span>
                  <input
                    type="number"
                    step="any"
                    required
                    autoFocus
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-3 py-2 text-[#0F172A] font-mono text-sm focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Payment Method</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {['Bank Transfer', 'Cash', 'Cheque', 'Online'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setEntryMode(mode)}
                      className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors truncate ${
                        entryMode === mode
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Bill / Reference / Details</label>
                <input
                  type="text"
                  value={entryDesc}
                  onChange={(e) => setEntryDesc(e.target.value)}
                  placeholder={
                    entryType === 'payment_out'
                      ? 'e.g. Paid via Habib Bank online transfer'
                      : entryType === 'payment_in'
                      ? 'e.g. Received cash against wholesale phone bill'
                      : 'e.g. Purchased 10x iPhone chargers & cables bill #441'
                  }
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsEntryModalOpen(false)}
                  className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-lg text-white font-bold shadow-sm transition-colors ${
                    entryType === 'payment_out'
                      ? 'bg-sky-600 hover:bg-sky-700'
                      : entryType === 'payment_in'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  Confirm Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full-Screen Supplier / Dual Party Detail Workspace */}
      <PartyDetailWorkspace
        isOpen={isWorkspaceOpen}
        partyType="supplier"
        partyId={selectedSupplier?.id || null}
        partyRole={selectedSupplier?.partyRole}
        onClose={() => setIsWorkspaceOpen(false)}
        onOpenCreditOrPurchaseModal={() => {
          setEntryType('purchase');
          setIsEntryModalOpen(true);
        }}
        onPartyUpdated={(newPartyType, newPartyId) => {
          if (newPartyType === 'supplier') {
            setSelectedSupplierId(newPartyId);
          } else {
            setIsWorkspaceOpen(false);
            setSelectedSupplierId(null);
            setRoleNotice('Party converted to Customer Ledger. Open Customer Ledgers to view.');
          }
        }}
      />

      {/* Payment In / Out Modal with Cash in Hand, Bank, EasyPaisa, JazzCash, Cheque */}
      <PartyPaymentModal
        isOpen={paymentModal.isOpen}
        partyType="supplier"
        party={
          selectedSupplier
            ? {
                id: selectedSupplier.id,
                name: selectedSupplier.name,
                phone: selectedSupplier.phone,
                balance: selectedSupplier.pendingBalance
              }
            : null
        }
        initialDirection={paymentModal.direction}
        onClose={() => setPaymentModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Printable / WhatsApp Receipt Modal */}
      <PaymentReceiptModal
        entry={receiptEntry}
        partyPhone={selectedSupplier?.phone}
        onClose={() => setReceiptEntry(null)}
      />

      {/* Printable / Downloadable Itemized Statement Modal */}
      <PartyStatementModal
        isOpen={isStatementOpen}
        partyType="supplier"
        party={
          selectedSupplier
            ? {
                id: selectedSupplier.id,
                name: selectedSupplier.name,
                phone: selectedSupplier.phone,
                address: selectedSupplier.address,
                balance: selectedSupplier.pendingBalance
              }
            : null
        }
        entries={selectedSupplierEntries}
        initialFromDate={fromDate}
        initialToDate={toDate}
        onClose={() => setIsStatementOpen(false)}
      />

      {/* Edit Supplier Profile Modal */}
      <PartyEditModal
        isOpen={Boolean(editingSupplier)}
        partyType="supplier"
        party={editingSupplier}
        onClose={() => setEditingSupplier(null)}
        onSaved={(newPartyType, newPartyId) => {
          if (newPartyType === 'supplier') {
            setSelectedSupplierId(newPartyId);
          } else {
            setIsWorkspaceOpen(false);
            setSelectedSupplierId(null);
            setRoleNotice('Party converted to Customer Ledger. Open Customer Ledgers to view.');
          }
        }}
      />

      {/* Edit Supplier Ledger Entry Modal */}
      <EditLedgerEntryModal
        isOpen={Boolean(editingEntry && selectedSupplier)}
        partyType="supplier"
        partyId={selectedSupplier?.id || ''}
        partyName={selectedSupplier?.name || ''}
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />

      {/* 4-Digit Code Protected Delete Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'supplier'
            ? 'Delete Supplier Profile'
            : 'Delete Ledger Entry'
        }
        itemLabel={
          deleteTarget?.kind === 'supplier'
            ? deleteTarget.supplier.name
            : deleteTarget?.kind === 'entry'
            ? deleteTarget.entry.description
            : ''
        }
        warningText={
          deleteTarget?.kind === 'supplier'
            ? 'This permanently removes the supplier profile and all supplier ledger history. Existing stock & invoice history remains safely intact.'
            : 'Deleting this ledger entry reverses linked Cash & Bank movements (or linked Purchase Bill / Sale Invoice) and recalculates running balances.'
        }
        details={
          deleteTarget?.kind === 'supplier'
            ? [
                { label: 'Phone', value: deleteTarget.supplier.phone || 'N/A' },
                {
                  label: 'Net Balance',
                  value: `${shopSettings.currencySymbol}${Math.abs(
                    deleteTarget.supplier.pendingBalance
                  ).toLocaleString()} (${getBalanceDirectionLabel(
                    deleteTarget.supplier.pendingBalance,
                    'supplier'
                  )})`
                }
              ]
            : deleteTarget?.kind === 'entry'
            ? [
                { label: 'Date', value: deleteTarget.entry.date },
                {
                  label: 'Amount',
                  value: `${shopSettings.currencySymbol}${deleteTarget.entry.amount.toLocaleString()}`
                },
                {
                  label: 'Mode',
                  value: deleteTarget.entry.paymentMode || 'Cash in Hand'
                }
              ]
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'supplier') {
            deleteSupplier(deleteTarget.supplier.id);
            if (selectedSupplierId === deleteTarget.supplier.id) {
              setSelectedSupplierId(null);
            }
            setActionError(null);
          } else {
            const res = deleteSupplierLedgerEntry(
              deleteTarget.supplierId,
              deleteTarget.entry.id
            );
            if (!res.ok) {
              setActionError(res.error || 'Could not delete ledger entry.');
            } else {
              setActionError(null);
            }
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
