import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Phone,
  ArrowDownLeft,
  ArrowUpRight,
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
import { Customer, LedgerEntry, PartyRole, Supplier } from '../types/inventory';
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

type CustomerRosterItem = {
  id: string;
  storageType: 'customer' | 'supplier';
  partyRole: PartyRole;
  name: string;
  phone: string;
  address?: string;
  balance: number;
  totalVolume: number;
  rawCustomer?: Customer;
  rawSupplier?: Supplier;
};

export const CustomersView: React.FC = () => {
  const {
    customers,
    suppliers,
    addCustomer,
    addSupplier,
    deleteCustomer,
    deleteSupplier,
    customerLedgers,
    supplierLedgers,
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    devices,
    addCustomerLedgerEntry,
    addSupplierLedgerEntry,
    deleteCustomerLedgerEntry,
    deleteSupplierLedgerEntry,
    setPartyDueDate,
    getLockedPeriodForDate,
    hasPermission,
    shopSettings
  } = useInventory();

  const canEditKhata = hasPermission('editKhata');
  const canDeleteKhata = hasPermission('editKhata') && hasPermission('editDeleteRecords');

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyDueFilter, setOnlyDueFilter] = useState(false);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [ledgerSubTab, setLedgerSubTab] = useState<'ledger' | 'bills'>('ledger');
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list');
  const [selectedPartyRef, setSelectedPartyRef] = useState<{
    storageType: 'customer' | 'supplier';
    id: string;
  } | null>(() =>
    customers.length > 0 ? { storageType: 'customer', id: customers[0].id } : null
  );

  // Add Party Modal
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [newPartyRole, setNewPartyRole] = useState<PartyRole>('customer');
  const [custName, setCustName] = useState('');
  const [custContactPerson, setCustContactPerson] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custOpeningAmt, setCustOpeningAmt] = useState('0');
  const [custOpeningDir, setCustOpeningDir] = useState<'get' | 'give'>('get');
  const [custType, setCustType] = useState<'retail' | 'wholesale'>('retail');

  // Add Ledger Transaction Modal (Credit Sale / Udhar)
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<'payment_in' | 'sale' | 'payment_out'>('sale');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryMode, setEntryMode] = useState('Cash in Hand');

  // Dedicated Payment In / Payment Out Modal, Receipt Modal, Statement Modal & Full-Screen Workspace
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    direction: 'in' | 'out';
  }>({ isOpen: false, direction: 'in' });
  const [receiptEntry, setReceiptEntry] = useState<LedgerEntry | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);

  // Edit & Code-Protected Delete States
  const [editingParty, setEditingParty] = useState<CustomerRosterItem | null>(null);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'party'; party: CustomerRosterItem }
    | { kind: 'entry'; storageType: 'customer' | 'supplier'; partyId: string; entry: LedgerEntry }
    | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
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

  // Unified Customer Roster: Customers + Dual Parties (no duplicate records)
  const customerRoster = useMemo<CustomerRosterItem[]>(() => {
    const custItems: CustomerRosterItem[] = customers.map((c) => ({
      id: c.id,
      storageType: 'customer',
      partyRole: c.partyRole || 'customer',
      name: c.name,
      phone: c.phone,
      address: c.address,
      balance: c.currentBalance,
      totalVolume: c.totalSales,
      rawCustomer: c
    }));

    const dualItems: CustomerRosterItem[] = suppliers
      .filter((s) => s.partyRole === 'dual')
      .map((s) => ({
        id: s.id,
        storageType: 'supplier',
        partyRole: 'dual',
        name: s.name,
        phone: s.phone,
        address: s.address,
        balance: s.pendingBalance,
        totalVolume: s.totalPurchases,
        rawSupplier: s
      }));

    return [...custItems, ...dualItems];
  }, [customers, suppliers]);

  const todayStr = formatLocalDate(new Date());

  const recoveryByKey = useMemo(() => {
    const list = buildRecoveryDueList({
      customers,
      suppliers,
      invoices,
      today: todayStr
    });
    return new Map(list.map((r) => [r.key, r]));
  }, [customers, suppliers, invoices, todayStr]);

  // Filtered customers & dual parties
  const filteredCustomers = useMemo(
    () =>
      customerRoster.filter((c) => {
        const matchesSearch =
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.phone.includes(searchQuery);
        if (!matchesSearch) return false;
        if (!onlyDueFilter) return true;
        const rec = recoveryByKey.get(`${c.storageType}:${c.id}`);
        return Boolean(rec) || c.balance > 0;
      }),
    [customerRoster, searchQuery, onlyDueFilter, recoveryByKey]
  );

  const selectedCustomer = useMemo(
    () =>
      (selectedPartyRef
        ? customerRoster.find(
            (c) => c.id === selectedPartyRef.id && c.storageType === selectedPartyRef.storageType
          )
        : null) ||
      (filteredCustomers.length > 0 ? filteredCustomers[0] : null),
    [customerRoster, selectedPartyRef, filteredCustomers]
  );

  const selectedCustomerEntries = useMemo(() => {
    if (!selectedCustomer) return [];
    return selectedCustomer.storageType === 'customer'
      ? customerLedgers.filter((l) => l.partyId === selectedCustomer.id)
      : supplierLedgers.filter((l) => l.partyId === selectedCustomer.id);
  }, [selectedCustomer, customerLedgers, supplierLedgers]);

  const statementData = useMemo(
    () =>
      computeFilteredPartyStatement({
        partyType: selectedCustomer?.storageType || 'customer',
        rawEntries: selectedCustomerEntries,
        currentPartyBalance: selectedCustomer?.balance || 0,
        fromDate,
        toDate
      }),
    [selectedCustomerEntries, selectedCustomer, fromDate, toDate]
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

  const filteredCustomerEntries = useMemo(() => {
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

  const customerBillsAndReturns = useMemo(() => {
    if (!selectedCustomer) return [];
    const q = ledgerSearch.trim().toLowerCase();

    type BillRecord = {
      id: string;
      kind: 'Sale Invoice' | 'Sale Return' | 'Purchase Bill' | 'Purchase Return';
      refNumber: string;
      date: string;
      total: number;
      discount?: number;
      paidOrSettled?: string;
      items: ReturnType<typeof resolveLedgerBreakdown>['items'];
      searchableText: string;
    };

    const records: BillRecord[] = [];

    if (selectedCustomer.storageType === 'supplier') {
      purchaseBills
        .filter((b) => b.supplierId === selectedCustomer.id)
        .forEach((b) => {
          const bd = resolveLedgerBreakdown(
            {
              id: b.id,
              partyType: 'supplier',
              partyId: selectedCustomer.id,
              partyName: selectedCustomer.name,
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
        .filter((pr) => pr.supplierId === selectedCustomer.id)
        .forEach((pr) => {
          const bd = resolveLedgerBreakdown(
            {
              id: pr.id,
              partyType: 'supplier',
              partyId: selectedCustomer.id,
              partyName: selectedCustomer.name,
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
    }

    invoices
      .filter(
        (inv) =>
          (inv.partyType === selectedCustomer.storageType &&
            inv.partyId === selectedCustomer.id) ||
          (selectedCustomer.storageType === 'customer' &&
            !inv.partyType &&
            selectedCustomer.phone &&
            inv.customerPhone === selectedCustomer.phone)
      )
      .forEach((inv) => {
        const bd = resolveLedgerBreakdown(
          {
            id: inv.id,
            partyType: selectedCustomer.storageType,
            partyId: selectedCustomer.id,
            partyName: selectedCustomer.name,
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
      .filter(
        (sr) =>
          sr.partyType === selectedCustomer.storageType && sr.partyId === selectedCustomer.id
      )
      .forEach((sr) => {
        const bd = resolveLedgerBreakdown(
          {
            id: sr.id,
            partyType: selectedCustomer.storageType,
            partyId: selectedCustomer.id,
            partyName: selectedCustomer.name,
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
    selectedCustomer,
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

  // Totals Vyapar style (Unified across Customers + Dual Parties):
  const totalReceivable = customerRoster
    .filter((c) => c.balance > 0)
    .reduce((sum, c) => sum + c.balance, 0);

  const totalPayable = customerRoster
    .filter((c) => c.balance < 0)
    .reduce((sum, c) => sum + Math.abs(c.balance), 0);

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;

    const signedOpening = toSignedOpeningBalance(custOpeningAmt, custOpeningDir);

    if (newPartyRole === 'customer') {
      const newCust = addCustomer({
        name: custName.trim(),
        phone: custPhone.trim(),
        address: custAddress.trim(),
        openingBalance: signedOpening,
        currentBalance: signedOpening,
        totalSales: 0,
        createdAt: new Date().toISOString().split('T')[0],
        partyRole: 'customer',
        customerType: custType
      });
      setSelectedPartyRef({ storageType: 'customer', id: newCust.id });
      setActionNotice(null);
    } else {
      const newSup = addSupplier({
        name: custName.trim(),
        contactPerson: custContactPerson.trim() || custName.trim(),
        phone: custPhone.trim(),
        email: '',
        address: custAddress.trim(),
        openingBalance: signedOpening,
        pendingBalance: signedOpening,
        totalPurchases: 0,
        partyRole: newPartyRole
      });
      if (newPartyRole === 'dual') {
        setSelectedPartyRef({ storageType: 'supplier', id: newSup.id });
        setActionNotice(null);
      } else {
        setActionNotice(
          `Supplier "${newSup.name}" added to Suppliers & Distributors Ledger.`
        );
      }
    }

    setNewPartyRole('customer');
    setCustName('');
    setCustContactPerson('');
    setCustPhone('');
    setCustAddress('');
    setCustOpeningAmt('0');
    setCustOpeningDir('get');
    setIsAddCustomerOpen(false);
  };

  const handleAddLedgerEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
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

    const payload = {
      partyType: selectedCustomer.storageType,
      partyId: selectedCustomer.id,
      partyName: selectedCustomer.name,
      date: entryDate,
      type: entryType,
      amount: amt,
      balanceAfter: 0,
      description:
        entryDesc.trim() ||
        (entryType === 'payment_in'
          ? 'Payment Received (You Got)'
          : entryType === 'sale'
          ? 'Credit Sale (You Gave)'
          : 'Payment Refund'),
      paymentMode: entryMode
    };

    const created =
      selectedCustomer.storageType === 'customer'
        ? addCustomerLedgerEntry(selectedCustomer.id, payload)
        : addSupplierLedgerEntry(selectedCustomer.id, payload);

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

  const selectedBalMeta = selectedCustomer
    ? getUnifiedBalanceMeta(selectedCustomer.balance)
    : null;

  return (
    <div className="space-y-4">
      {actionNotice && (
        <div className="px-4 py-2.5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between gap-2 text-xs text-indigo-800">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 hover:bg-indigo-100 rounded text-indigo-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Banner - Vyapar Style summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-[#475569] font-medium">
              Total Customers &amp; Dual Parties
            </div>
            <div className="text-xl font-bold text-[#0F172A] mt-1">{customerRoster.length}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* You Will Get (Receivables) */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Receivables (You Will Get)</span>
            </div>
            <div className="text-xl font-bold font-mono text-emerald-600 mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalReceivable.toLocaleString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <span className="font-bold text-base font-mono">↓</span>
          </div>
        </div>

        {/* You Will Give (Advance received / Payables) */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-rose-600 font-semibold flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Payables (You Will Give)</span>
            </div>
            <div className="text-xl font-bold font-mono text-rose-600 mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalPayable.toLocaleString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <span className="font-bold text-base font-mono">↑</span>
          </div>
        </div>
      </div>

      {/* Main Two-Column View: Customer List + Customer Ledger Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Customer Roster (Vyapar party list) */}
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
                  placeholder="Search customer or phone..."
                  className="w-full min-h-[44px] md:min-h-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              {canEditKhata && (
                <button
                  onClick={() => setIsAddCustomerOpen(true)}
                  className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shrink-0"
                  title="Add New Party"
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
                All ({customerRoster.length})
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
                  Due / Recovery (
                  {
                    customerRoster.filter(
                      (c) => recoveryByKey.has(`${c.storageType}:${c.id}`) || c.balance > 0
                    ).length
                  }
                  )
                </span>
              </button>
            </div>
          </div>

          {/* List of Customers & Dual Parties */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-[#475569] text-xs">
                <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p>No customers found.</p>
                {canEditKhata && (
                  <button
                    onClick={() => setIsAddCustomerOpen(true)}
                    className="mt-3 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium"
                  >
                    Add First Party
                  </button>
                )}
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected =
                  selectedCustomer?.id === cust.id &&
                  selectedCustomer?.storageType === cust.storageType;
                const balMeta = getUnifiedBalanceMeta(cust.balance);
                return (
                  <div
                    key={`${cust.storageType}-${cust.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedPartyRef({ storageType: cust.storageType, id: cust.id });
                      setActionError(null);
                      setMobilePane('detail');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedPartyRef({ storageType: cust.storageType, id: cust.id });
                        setActionError(null);
                        setMobilePane('detail');
                      }
                    }}
                    onDoubleClick={() => {
                      setSelectedPartyRef({ storageType: cust.storageType, id: cust.id });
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
                        <span className="font-bold text-xs text-[#0F172A] truncate">
                          {cust.name}
                        </span>
                        {cust.partyRole === 'dual' && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            Dual Party
                          </span>
                        )}
                        {(() => {
                          const rec = recoveryByKey.get(`${cust.storageType}:${cust.id}`);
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
                        <span className="truncate">{cust.phone || 'No Phone'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <div className={`text-xs font-bold font-mono tabular-nums ${balMeta.textClass}`}>
                          {shopSettings.currencySymbol}{Math.abs(cust.balance).toLocaleString()}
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
                                setEditingParty(cust);
                              }}
                              title="Edit Party"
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
                                setDeleteTarget({ kind: 'party', party: cust });
                              }}
                              title="Delete Party"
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

        {/* Right Column: Active Customer Khata Ledger */}
        <div
          className={`${
            mobilePane === 'detail' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl flex-col min-h-[520px] lg:h-[640px] overflow-hidden shadow-sm`}
        >
          {/* Mobile Back to Party Roster Bar */}
          <div className="lg:hidden px-3 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-600" />
              <span>All Customers &amp; Parties</span>
            </button>
            {selectedCustomer && (
              <span className="text-xs font-bold text-[#475569] truncate">
                {selectedCustomer.name}
              </span>
            )}
          </div>

          {selectedCustomer && selectedBalMeta ? (
            <>
              {/* Customer Top Bar */}
              <div className="p-3 sm:p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[#0F172A]">{selectedCustomer.name}</h3>
                    {selectedCustomer.partyRole === 'dual' && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                        Dual Party · Buy &amp; Sell
                      </span>
                    )}
                    {selectedCustomer.rawCustomer?.customerType === 'wholesale' && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold">
                        Wholesale Dealer
                      </span>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569] font-mono">
                      ID: {selectedCustomer.id}
                    </span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center gap-3 mt-1 flex-wrap">
                    <span>Phone: <strong className="text-[#0F172A]">{selectedCustomer.phone || 'N/A'}</strong></span>
                    {selectedCustomer.address && (
                      <span>Address: <strong className="text-[#0F172A]">{selectedCustomer.address}</strong></span>
                    )}
                    {(() => {
                      const activeDue =
                        selectedCustomer.rawCustomer?.nextDueDate ||
                        selectedCustomer.rawSupplier?.nextDueDate ||
                        recoveryByKey.get(`${selectedCustomer.storageType}:${selectedCustomer.id}`)?.dueDate;
                      const activeNote =
                        selectedCustomer.rawCustomer?.promiseNote ||
                        selectedCustomer.rawSupplier?.promiseNote;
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

                {/* Balance badge & quick actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-right bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-lg">
                    <div className={`text-[10px] uppercase font-bold ${selectedBalMeta.darkTextClass}`}>
                      {selectedBalMeta.label}
                    </div>
                    <div className={`text-base font-bold font-mono tabular-nums ${selectedBalMeta.textClass}`}>
                      {shopSettings.currencySymbol}{Math.abs(selectedCustomer.balance).toLocaleString()}
                    </div>
                  </div>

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
                        partyType: selectedCustomer.storageType,
                        party: {
                          id: selectedCustomer.id,
                          name: selectedCustomer.name,
                          phone: selectedCustomer.phone,
                          address: selectedCustomer.address,
                          balance: selectedCustomer.balance
                        },
                        rawEntries: selectedCustomerEntries,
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
                      onClick={() => setEditingParty(selectedCustomer)}
                      title="Edit Party Details"
                      className="px-2.5 py-2 bg-white hover:bg-indigo-50 text-[#0F172A] hover:text-indigo-700 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5 text-indigo-600" />
                      <span className="hidden xl:inline">Edit</span>
                    </button>
                  )}

                  {selectedCustomer.balance > 0 && (() => {
                    const cur = shopSettings.currencySymbol;
                    const activeDue =
                      selectedCustomer.rawCustomer?.nextDueDate ||
                      selectedCustomer.rawSupplier?.nextDueDate ||
                      recoveryByKey.get(`${selectedCustomer.storageType}:${selectedCustomer.id}`)?.dueDate;
                    const storeContact = resolveStoreWhatsAppContact(shopSettings);
                    const msg = appendWhatsAppStoreFooter(
                      `Hello ${selectedCustomer.name}, friendly payment reminder from ${storeContact.storeName}: your current pending balance is ${cur}${selectedCustomer.balance.toLocaleString()}${
                        activeDue ? ` (Due Date: ${activeDue})` : ''
                      }. Kindly arrange payment when convenient. Thank you.`,
                      shopSettings
                    );
                    const waUrl = buildWhatsAppShareUrl(selectedCustomer.phone, msg);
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
                        setDeleteTarget({ kind: 'party', party: selectedCustomer })
                      }
                      title="Delete Party Ledger"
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
                      placeholder="e.g. Promised payment on Friday after 5pm"
                      className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-xs text-[#0F172A]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPartyDueDate(
                        selectedCustomer.storageType,
                        selectedCustomer.id,
                        dueDateInput,
                        promiseNoteInput
                      );
                      setIsDueEditorOpen(false);
                    }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg"
                  >
                    Save Due Date
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPartyDueDate(selectedCustomer.storageType, selectedCustomer.id, '', '');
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
                      <span>Bills / Items ({customerBillsAndReturns.length})</span>
                    </button>
                  </div>

                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Search / scan IMEI, model, bill #..."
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
                  {(() => {
                    const openMeta = getUnifiedBalanceMeta(statementData.openingBalance);
                    const closeMeta = getUnifiedBalanceMeta(statementData.closingBalance);
                    return (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono">
                          Opening:{' '}
                          <strong className={openMeta.textClass}>
                            {shopSettings.currencySymbol}
                            {Math.abs(statementData.openingBalance).toLocaleString()}
                          </strong>
                        </span>
                        <span className={`px-2 py-0.5 rounded border font-mono ${closeMeta.badgeClass}`}>
                          Closing:{' '}
                          <strong>
                            {shopSettings.currencySymbol}
                            {Math.abs(statementData.closingBalance).toLocaleString()} ({closeMeta.label})
                          </strong>
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Transactions Ledger Table vs Bills / Items */}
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

                    {filteredCustomerEntries.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#475569]">
                        {ledgerSearch || fromDate || toDate
                          ? 'No transactions match this date range, IMEI, or bill search.'
                          : 'No transactions yet for this party.'}
                      </div>
                    ) : (
                      filteredCustomerEntries.map(({ entry, runningBalance, breakdown }) => {
                        const isDualSup = selectedCustomer.storageType === 'supplier';
                        const isGreenCol = isDualSup
                          ? entry.type === 'sale' ||
                            entry.type === 'payment_out' ||
                            entry.type === 'purchase_return' ||
                            entry.type === 'scheme_claim'
                          : entry.type === 'payment_in' ||
                            entry.type === 'sale_return' ||
                            entry.type === 'scheme_claim';
                        const runMeta = getUnifiedBalanceMeta(runningBalance);
                        return (
                          <div key={`mob-${entry.id}`} className="p-3.5 space-y-2 bg-white">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-mono text-[#475569]">
                                    {entry.date}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {entry.type === 'scheme_claim'
                                      ? 'Scheme Claim'
                                      : entry.type.replace('_', ' ')}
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
                                    Ref: {entry.referenceNumber}
                                  </div>
                                )}
                              </div>

                              <div className="text-right shrink-0">
                                <div
                                  className={`font-mono font-bold text-sm tabular-nums ${
                                    isGreenCol ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {isGreenCol ? '+' : '-'}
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
                                        storageType: selectedCustomer.storageType,
                                        partyId: selectedCustomer.id,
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
                          {selectedCustomer.storageType === 'supplier'
                            ? 'Sales / Paid Out'
                            : 'Received (Credit)'}
                        </th>
                        <th className="py-2.5 px-3 text-right text-rose-600">
                          {selectedCustomer.storageType === 'supplier'
                            ? 'Purchases / Recv'
                            : 'Credit Given (Debit)'}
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
                                ({openMeta.label})
                              </span>
                            </td>
                            <td />
                          </tr>
                        );
                      })()}

                      {filteredCustomerEntries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-12 text-[#475569] font-sans">
                            {ledgerSearch || fromDate || toDate
                              ? 'No transactions match this date range, IMEI, or bill search.'
                              : 'No transactions yet for this party.'}
                            {!ledgerSearch && !fromDate && !toDate && (
                              <div className="mt-2 text-xs text-slate-400">
                                Use the buttons below to record payments or credit entries.
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredCustomerEntries.map(({ entry, runningBalance, breakdown }) => {
                          const isDualSup = selectedCustomer.storageType === 'supplier';
                          const isGreenCol = isDualSup
                            ? entry.type === 'sale' ||
                              entry.type === 'payment_out' ||
                              entry.type === 'purchase_return' ||
                              entry.type === 'scheme_claim'
                            : entry.type === 'payment_in' ||
                              entry.type === 'sale_return' ||
                              entry.type === 'scheme_claim';
                          const isRedCol = isDualSup
                            ? entry.type === 'purchase' ||
                              entry.type === 'payment_in' ||
                              entry.type === 'sale_return'
                            : entry.type === 'sale' || entry.type === 'payment_out';
                          const runMeta = getUnifiedBalanceMeta(runningBalance);

                          return (
                            <tr key={entry.id} className="hover:bg-slate-50 align-top">
                              <td className="py-2.5 px-3 text-[#475569] font-sans whitespace-nowrap">
                                {entry.date}
                              </td>
                              <td className="py-2.5 px-3 font-sans text-[#0F172A] min-w-[260px]">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {(entry.type === 'sale_return' ||
                                    entry.type === 'purchase_return' ||
                                    entry.type === 'scheme_claim' ||
                                    isDualSup) && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                        entry.type === 'sale_return' || entry.type === 'purchase_return'
                                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                                          : entry.type === 'purchase'
                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                          : entry.type === 'payment_in' || entry.type === 'scheme_claim'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      }`}
                                    >
                                      {entry.type === 'scheme_claim'
                                        ? 'Scheme Claim'
                                        : entry.type.replace('_', ' ')}
                                    </span>
                                  )}
                                  <span className="font-medium">{entry.description}</span>
                                </div>
                                {entry.referenceNumber && (
                                  <div className="text-[10px] text-[#475569] font-mono">
                                    Ref: {entry.referenceNumber}
                                  </div>
                                )}
                                {entry.createdByName && (
                                  <div className="text-[10px] text-[#475569]">
                                    By: <strong className="text-[#0F172A]">{entry.createdByName}</strong>
                                    {entry.createdByRole ? ` (${entry.createdByRole})` : ''}
                                  </div>
                                )}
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

                              {/* Green Column */}
                              <td className="py-2.5 px-3 text-right text-emerald-600 font-bold tabular-nums whitespace-nowrap">
                                {isGreenCol ? `+${shopSettings.currencySymbol}${entry.amount.toFixed(2)}` : '-'}
                              </td>

                              {/* Red Column */}
                              <td className="py-2.5 px-3 text-right text-rose-600 font-bold tabular-nums whitespace-nowrap">
                                {isRedCol ? `-${shopSettings.currencySymbol}${entry.amount.toFixed(2)}` : '-'}
                              </td>

                              {/* Running Balance */}
                              <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap">
                                <span className={runMeta.textClass}>
                                  {shopSettings.currencySymbol}{Math.abs(runningBalance).toFixed(2)}
                                </span>
                                <span className={`text-[9px] ml-1 font-sans font-semibold ${runMeta.darkTextClass}`}>
                                  {runMeta.label}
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
                                        storageType: selectedCustomer.storageType,
                                        partyId: selectedCustomer.id,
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
                                ({closeMeta.label})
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
                  {customerBillsAndReturns.length === 0 ? (
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
                      <Package className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-[#0F172A]">
                        No itemized bills or returns found
                      </p>
                      <p className="text-[11px] text-[#475569] mt-1">
                        Sales Invoices and Sale Returns for {selectedCustomer.name} will display every model, color, IMEI, and price here.
                      </p>
                    </div>
                  ) : (
                    customerBillsAndReturns.map((rec) => (
                      <div
                        key={rec.id}
                        className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-sm space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                rec.kind === 'Sale Invoice'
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

              {/* Bottom Quick Entry Actions */}
              {canEditKhata && (
                <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ isOpen: true, direction: 'in' })}
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <ArrowDownLeft className="w-4 h-4" />
                    <span>Payment In (+ Receive)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentModal({ isOpen: true, direction: 'out' })}
                    className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    <span>Payment Out (- Pay)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('sale');
                      setIsEntryModalOpen(true);
                    }}
                    className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Credit Sale</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#475569]">
              <Users className="w-12 h-12 text-slate-300 mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">Select a Customer</h4>
              <p className="text-xs text-[#475569] max-w-sm mt-1">
                Choose a customer or dual party from the left list to view their complete Ledger statements, or create a new party.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Add Party Modal (Tick Role + Opening Balance Direction) */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto sm:my-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Add Party to Ledger</span>
              </h3>
              <button
                onClick={() => setIsAddCustomerOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <PartyRoleSelector value={newPartyRole} onChange={setNewPartyRole} />

              {newPartyRole === 'customer' && (
                <label className="flex items-start gap-2.5 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={custType === 'wholesale'}
                    onChange={(e) => setCustType(e.target.checked ? 'wholesale' : 'retail')}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      Wholesale / Dealer Customer
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      Automatically selects Wholesale Rate in POS checkout for this party.
                    </div>
                  </div>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={newPartyRole === 'customer' ? 'sm:col-span-2' : ''}>
                  <label className="block text-[#475569] mb-1 font-medium">
                    {newPartyRole === 'customer' ? 'Customer Full Name *' : 'Party / Company Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="e.g. Muhammad Ali / Al-Madina Telecom"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                {newPartyRole !== 'customer' && (
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      value={custContactPerson}
                      onChange={(e) => setCustContactPerson(e.target.value)}
                      placeholder="e.g. Haji Usman"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Mobile Phone Number</label>
                  <input
                    type="text"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Address / Area</label>
                  <input
                    type="text"
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                    placeholder="e.g. Shop 4, Main Bazar"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <OpeningBalanceDirectionInput
                amount={custOpeningAmt}
                onAmountChange={setCustOpeningAmt}
                direction={custOpeningDir}
                onDirectionChange={setCustOpeningDir}
                currencySymbol={shopSettings.currencySymbol}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerOpen(false)}
                  className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  Save Party
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Transaction Entry Modal (Vyapar Style) */}
      {isEntryModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                {entryType === 'payment_in' ? (
                  <>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                    <span>Receive Payment</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-rose-600" />
                    <span>Give Credit / Sale on Account</span>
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
                  <div className="text-xs text-[#475569]">Party Name:</div>
                  <div className="font-bold text-sm text-[#0F172A]">{selectedCustomer.name}</div>
                </div>
                {(() => {
                  const balMeta = getUnifiedBalanceMeta(selectedCustomer.balance);
                  return (
                    <div className="text-right">
                      <div className={`text-[10px] font-semibold ${balMeta.darkTextClass}`}>
                        {balMeta.label}:
                      </div>
                      <div className={`font-bold font-mono text-xs ${balMeta.textClass}`}>
                        {shopSettings.currencySymbol}{Math.abs(selectedCustomer.balance).toLocaleString()}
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
                <label className="block text-[#475569] mb-1 font-medium">Payment Mode</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {['Cash', 'EasyPaisa/JazzCash', 'Bank Transfer', 'Card'].map((mode) => (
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
                <label className="block text-[#475569] mb-1 font-medium">Details / Note</label>
                <input
                  type="text"
                  value={entryDesc}
                  onChange={(e) => setEntryDesc(e.target.value)}
                  placeholder={
                    entryType === 'payment_in'
                      ? 'e.g. Received partial cash against bill'
                      : 'e.g. Bought tempered glass and charger on credit'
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
                    entryType === 'payment_in'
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

      {/* Full-Screen Customer / Dual Party Detail Workspace */}
      <PartyDetailWorkspace
        isOpen={isWorkspaceOpen}
        partyType={selectedCustomer?.storageType || 'customer'}
        partyId={selectedCustomer?.id || null}
        partyRole={selectedCustomer?.partyRole}
        onClose={() => setIsWorkspaceOpen(false)}
        onOpenCreditOrPurchaseModal={() => {
          setEntryType('sale');
          setIsEntryModalOpen(true);
        }}
        onPartyUpdated={(newType, newId) => {
          setSelectedPartyRef({ storageType: newType, id: newId });
        }}
      />

      {/* Payment In / Out Modal with Cash in Hand, Bank, EasyPaisa, JazzCash, Cheque */}
      <PartyPaymentModal
        isOpen={paymentModal.isOpen}
        partyType={selectedCustomer?.storageType || 'customer'}
        party={
          selectedCustomer
            ? {
                id: selectedCustomer.id,
                name: selectedCustomer.name,
                phone: selectedCustomer.phone,
                balance: selectedCustomer.balance
              }
            : null
        }
        initialDirection={paymentModal.direction}
        onClose={() => setPaymentModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Printable / WhatsApp Receipt Modal */}
      <PaymentReceiptModal
        entry={receiptEntry}
        partyPhone={selectedCustomer?.phone}
        onClose={() => setReceiptEntry(null)}
      />

      {/* Printable / Downloadable Itemized Statement Modal */}
      <PartyStatementModal
        isOpen={isStatementOpen}
        partyType={selectedCustomer?.storageType || 'customer'}
        party={
          selectedCustomer
            ? {
                id: selectedCustomer.id,
                name: selectedCustomer.name,
                phone: selectedCustomer.phone,
                address: selectedCustomer.address,
                balance: selectedCustomer.balance
              }
            : null
        }
        entries={selectedCustomerEntries}
        initialFromDate={fromDate}
        initialToDate={toDate}
        onClose={() => setIsStatementOpen(false)}
      />

      {/* Edit Party Profile Modal */}
      <PartyEditModal
        isOpen={Boolean(editingParty)}
        partyType={editingParty?.storageType || 'customer'}
        party={editingParty ? (editingParty.rawCustomer || editingParty.rawSupplier || null) : null}
        onClose={() => setEditingParty(null)}
        onSaved={(newType, newId) => {
          setSelectedPartyRef({ storageType: newType, id: newId });
        }}
      />

      {/* Edit Ledger Entry Modal */}
      <EditLedgerEntryModal
        isOpen={Boolean(editingEntry && selectedCustomer)}
        partyType={selectedCustomer?.storageType || 'customer'}
        partyId={selectedCustomer?.id || ''}
        partyName={selectedCustomer?.name || ''}
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />

      {/* 4-Digit Code Protected Delete Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'party'
            ? `Delete ${deleteTarget.party.partyRole === 'dual' ? 'Dual Party' : 'Customer'} Profile`
            : 'Delete Ledger Entry'
        }
        itemLabel={
          deleteTarget?.kind === 'party'
            ? deleteTarget.party.name
            : deleteTarget?.kind === 'entry'
            ? deleteTarget.entry.description
            : ''
        }
        warningText={
          deleteTarget?.kind === 'party'
            ? 'This permanently removes this party profile and their ledger history. Linked historical invoices will be preserved cleanly.'
            : 'Deleting this ledger entry reverses any linked payment in Cash & Bank Book or linked sale invoice and recalculates all running balances.'
        }
        details={
          deleteTarget?.kind === 'party'
            ? [
                { label: 'Phone', value: deleteTarget.party.phone || 'N/A' },
                {
                  label: 'Current Balance',
                  value: `${shopSettings.currencySymbol}${Math.abs(
                    deleteTarget.party.balance
                  ).toLocaleString()} (${getBalanceDirectionLabel(
                    deleteTarget.party.balance,
                    deleteTarget.party.storageType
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
          if (deleteTarget.kind === 'party') {
            if (deleteTarget.party.storageType === 'customer') {
              deleteCustomer(deleteTarget.party.id);
            } else {
              deleteSupplier(deleteTarget.party.id);
            }
            if (
              selectedPartyRef?.id === deleteTarget.party.id &&
              selectedPartyRef?.storageType === deleteTarget.party.storageType
            ) {
              setSelectedPartyRef(null);
            }
            setActionError(null);
          } else {
            const res =
              deleteTarget.storageType === 'customer'
                ? deleteCustomerLedgerEntry(deleteTarget.partyId, deleteTarget.entry.id)
                : deleteSupplierLedgerEntry(deleteTarget.partyId, deleteTarget.entry.id);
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
