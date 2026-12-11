import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  MapPin,
  Search,
  Printer,
  Download,
  Trash2,
  User,
  Truck,
  Plus,
  ShoppingBag,
  FileSpreadsheet,
  Package,
  Pencil,
  AlertCircle
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { Customer, LedgerEntry, PartyRole, Supplier } from '../types/inventory';
import { PartyPaymentModal } from './PartyPaymentModal';
import { PaymentReceiptModal } from './PaymentReceiptModal';
import { PartyStatementModal } from './PartyStatementModal';
import { LedgerItemizedBreakdown } from './LedgerItemizedBreakdown';
import { DateRangeFilterBar } from './DateRangeFilterBar';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { PartyEditModal } from './PartyEditModal';
import { EditLedgerEntryModal } from './EditLedgerEntryModal';
import {
  computeFilteredPartyStatement,
  downloadPartyStatementHtml,
  formatLocalDate,
  formatSettlementModeLabel,
  getBalanceDirectionLabel,
  getUnifiedBalanceMeta,
  resolveLedgerBreakdown
} from '../utils/partyLedgerHelpers';

interface PartyDetailWorkspaceProps {
  isOpen: boolean;
  partyType: 'customer' | 'supplier';
  partyId: string | null;
  partyRole?: PartyRole;
  onClose: () => void;
  onOpenCreditOrPurchaseModal?: () => void;
  onPartyUpdated?: (newPartyType: 'customer' | 'supplier', newPartyId: string) => void;
}

export const PartyDetailWorkspace: React.FC<PartyDetailWorkspaceProps> = ({
  isOpen,
  partyType,
  partyId,
  partyRole,
  onClose,
  onOpenCreditOrPurchaseModal,
  onPartyUpdated
}) => {
  const {
    customers,
    suppliers,
    customerLedgers,
    supplierLedgers,
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    devices,
    deleteCustomer,
    deleteSupplier,
    deleteCustomerLedgerEntry,
    deleteSupplierLedgerEntry,
    hasPermission,
    shopSettings
  } = useInventory();

  const canEditKhata = hasPermission('editKhata');
  const canDeleteKhata = hasPermission('editKhata') && hasPermission('editDeleteRecords');

  const [activeSubTab, setActiveSubTab] = useState<'ledger' | 'bills'>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'payments' | 'bills'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [paymentModalState, setPaymentModalState] = useState<{
    isOpen: boolean;
    direction: 'in' | 'out';
  }>({ isOpen: false, direction: 'in' });
  const [receiptEntry, setReceiptEntry] = useState<LedgerEntry | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isEditPartyOpen, setIsEditPartyOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'party' } | { kind: 'entry'; entry: LedgerEntry } | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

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

  const partyObj = useMemo(() => {
    if (!partyId) return null;
    if (partyType === 'customer') {
      return customers.find((c) => c.id === partyId) || null;
    }
    return suppliers.find((s) => s.id === partyId) || null;
  }, [partyType, partyId, customers, suppliers]);

  const rawPartyEntries = useMemo(() => {
    if (!partyObj) return [];
    return partyType === 'customer'
      ? customerLedgers.filter((l) => l.partyId === partyObj.id)
      : supplierLedgers.filter((l) => l.partyId === partyObj.id);
  }, [partyObj, partyType, customerLedgers, supplierLedgers]);

  const currentPartyBalance = partyObj
    ? partyType === 'customer'
      ? (partyObj as Customer).currentBalance
      : (partyObj as Supplier).pendingBalance
    : 0;

  const statementData = useMemo(
    () =>
      computeFilteredPartyStatement({
        partyType,
        rawEntries: rawPartyEntries,
        currentPartyBalance,
        fromDate,
        toDate
      }),
    [partyType, rawPartyEntries, currentPartyBalance, fromDate, toDate]
  );

  // Pre-resolve breakdowns for fast rendering & IMEI/model search
  const entriesWithBreakdowns = useMemo(
    () =>
      statementData.inRangeEntries.map(({ entry, runningBalance }) => ({
        entry,
        runningBalance,
        breakdown: resolveLedgerBreakdown(entry, lookupData)
      })),
    [statementData.inRangeEntries, lookupData]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entriesWithBreakdowns.filter(({ entry, breakdown }) => {
      const matchesSearch =
        q === '' ||
        entry.description.toLowerCase().includes(q) ||
        (entry.paymentMode && entry.paymentMode.toLowerCase().includes(q)) ||
        (entry.referenceNumber && entry.referenceNumber.toLowerCase().includes(q)) ||
        entry.date.includes(q) ||
        breakdown.searchableText.includes(q);
      const isPay = entry.type === 'payment_in' || entry.type === 'payment_out';
      const matchesFilter =
        filterType === 'all' ||
        (filterType === 'payments' && isPay) ||
        (filterType === 'bills' && !isPay);
      return matchesSearch && matchesFilter;
    });
  }, [entriesWithBreakdowns, searchQuery, filterType]);

  // Bills / Items list for this party (Purchase Bills, Purchase Returns, Sale Invoices, Sale Returns)
  const partyBillsAndReturns = useMemo(() => {
    if (!partyObj) return [];
    const q = searchQuery.trim().toLowerCase();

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

    if (partyType === 'supplier') {
      purchaseBills
        .filter((b) => b.supplierId === partyObj.id)
        .forEach((b) => {
          const bd = resolveLedgerBreakdown(
            {
              id: b.id,
              partyType: 'supplier',
              partyId: partyObj.id,
              partyName: partyObj.name,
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
        .filter((pr) => pr.supplierId === partyObj.id)
        .forEach((pr) => {
          const bd = resolveLedgerBreakdown(
            {
              id: pr.id,
              partyType: 'supplier',
              partyId: partyObj.id,
              partyName: partyObj.name,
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

    // Sales & Sale Returns linked to this party
    invoices
      .filter(
        (inv) =>
          (inv.partyType === partyType && inv.partyId === partyObj.id) ||
          (partyType === 'customer' &&
            !inv.partyType &&
            partyObj.phone &&
            inv.customerPhone === partyObj.phone)
      )
      .forEach((inv) => {
        const bd = resolveLedgerBreakdown(
          {
            id: inv.id,
            partyType,
            partyId: partyObj.id,
            partyName: partyObj.name,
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
      .filter((sr) => sr.partyType === partyType && sr.partyId === partyObj.id)
      .forEach((sr) => {
        const bd = resolveLedgerBreakdown(
          {
            id: sr.id,
            partyType,
            partyId: partyObj.id,
            partyName: partyObj.name,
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
    partyObj,
    partyType,
    purchaseBills,
    purchaseReturns,
    invoices,
    saleReturns,
    lookupData,
    searchQuery,
    fromDate,
    toDate,
    shopSettings.currencySymbol
  ]);

  // Esc closes workspace only if no sub-modal is open
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !paymentModalState.isOpen &&
        !receiptEntry &&
        !isStatementOpen &&
        !isEditPartyOpen &&
        !editingEntry &&
        !deleteTarget
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    isOpen,
    paymentModalState.isOpen,
    receiptEntry,
    isStatementOpen,
    isEditPartyOpen,
    editingEntry,
    deleteTarget,
    onClose
  ]);

  if (!isOpen || !partyObj) return null;

  const currentBalance =
    partyType === 'customer'
      ? (partyObj as Customer).currentBalance
      : (partyObj as Supplier).pendingBalance;

  const totalVolume =
    partyType === 'customer'
      ? (partyObj as Customer).totalSales
      : (partyObj as Supplier).totalPurchases;

  const totalPaidIn = rawPartyEntries
    .filter((e) => e.type === 'payment_in')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalPaidOut = rawPartyEntries
    .filter((e) => e.type === 'payment_out')
    .reduce((sum, e) => sum + e.amount, 0);

  const resolvedRole: PartyRole =
    partyRole || (partyObj as Customer | Supplier).partyRole || partyType;
  const balMeta = getUnifiedBalanceMeta(currentBalance);
  const openingMeta = getUnifiedBalanceMeta(statementData.openingBalance);
  const closingMeta = getUnifiedBalanceMeta(statementData.closingBalance);
  const isReceivable = balMeta.direction === 'get';
  const isPayable = balMeta.direction === 'give';

  const handleDownloadStatement = () => {
    downloadPartyStatementHtml({
      partyType,
      party: {
        id: partyObj.id,
        name: partyObj.name,
        phone: partyObj.phone,
        address: partyObj.address,
        balance: currentBalance
      },
      rawEntries: rawPartyEntries,
      fromDate,
      toDate,
      shopSettings,
      data: lookupData
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col">
      {/* Slim Workspace Top Bar */}
      <header className="h-14 md:h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 flex items-center justify-between gap-2 pt-safe">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 md:w-7 md:h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            {partyType === 'customer' ? (
              <User className="w-4 h-4" />
            ) : (
              <Truck className="w-4 h-4" />
            )}
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
              {partyObj.name}
            </h2>
            <span
              className={`hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                resolvedRole === 'dual'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
              }`}
            >
              {resolvedRole === 'dual'
                ? 'Dual Party · Buy & Sell'
                : resolvedRole === 'supplier'
                ? 'Supplier Ledger'
                : 'Customer Ledger'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsStatementOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Statement</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStatement}
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span>Download Statement</span>
          </button>

          {canEditKhata && (
            <>
              <button
                type="button"
                onClick={() => setPaymentModalState({ isOpen: true, direction: 'in' })}
                className="min-h-[44px] md:min-h-0 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors whitespace-nowrap"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Payment In (+ Receive)</span>
                <span className="sm:hidden">+ In</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentModalState({ isOpen: true, direction: 'out' })}
                className="min-h-[44px] md:min-h-0 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors whitespace-nowrap"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Payment Out (- Pay)</span>
                <span className="sm:hidden">- Out</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEditPartyOpen(true)}
                title="Edit Party Profile"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-indigo-50 text-[#0F172A] hover:text-indigo-700 border border-[#E2E8F0] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden lg:inline">Edit</span>
              </button>
            </>
          )}

          {canDeleteKhata && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ kind: 'party' })}
              title="Delete Party"
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#475569] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Close Party Workspace (Esc)"
            className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close / Back</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Workspace Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Party Info & KPI Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Party Contact Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col justify-between">
              <div>
                <div className="text-[10px] font-mono text-[#475569]">ID: {partyObj.id}</div>
                <div className="text-sm font-bold text-[#0F172A] mt-0.5">{partyObj.name}</div>
              </div>
              <div className="mt-2 space-y-1 text-xs text-[#475569]">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  <span className="font-mono">{partyObj.phone || 'No Phone'}</span>
                </div>
                {partyObj.address && (
                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{partyObj.address}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Net Balance Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[#475569]">
                  {isReceivable
                    ? 'You Will Get'
                    : isPayable
                    ? 'You Will Give'
                    : 'Net Balance (Settled)'}
                </div>
                <div
                  className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                    isReceivable
                      ? 'text-emerald-600'
                      : isPayable
                      ? 'text-rose-600'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {shopSettings.currencySymbol}
                  {Math.abs(currentBalance).toLocaleString()}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center font-bold font-mono ${
                  isReceivable
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : isPayable
                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                    : 'bg-slate-50 border-[#E2E8F0] text-[#475569]'
                }`}
              >
                {isReceivable ? '↓' : isPayable ? '↑' : '='}
              </div>
            </div>

            {/* Total Payments In */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-emerald-600">Total Payment In</div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  {shopSettings.currencySymbol}
                  {totalPaidIn.toLocaleString()}
                </div>
                <div className="text-[10px] text-[#475569] mt-0.5">
                  Volume: {shopSettings.currencySymbol}
                  {totalVolume.toLocaleString()}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
            </div>

            {/* Total Payments Out */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-rose-600">Total Payment Out</div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  {shopSettings.currencySymbol}
                  {totalPaidOut.toLocaleString()}
                </div>
                <div className="text-[10px] text-[#475569] mt-0.5">
                  {rawPartyEntries.length} total ledger entries
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                <ArrowUpRight className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Action Bar, Tabs, Date Range Filter & IMEI/Model Search */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* View Sub-Tabs: Ledger Statement vs Bills & Items */}
                <div className="inline-flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('ledger')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      activeSubTab === 'ledger'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Ledger Statement ({statementData.inRangeEntries.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('bills')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      activeSubTab === 'bills'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Bills / Items ({partyBillsAndReturns.length})</span>
                  </button>
                </div>

                {canEditKhata && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPaymentModalState({ isOpen: true, direction: 'in' })}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                    >
                      <ArrowDownLeft className="w-4 h-4" />
                      <span>Payment In (+ Receive)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentModalState({ isOpen: true, direction: 'out' })}
                      className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                      <span>Payment Out (- Pay)</span>
                    </button>

                    {onOpenCreditOrPurchaseModal && (
                      <button
                        type="button"
                        onClick={onOpenCreditOrPurchaseModal}
                        className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {partyType === 'customer' ? (
                          <>
                            <Plus className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Credit Sale</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Manual Stock Entry</span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsStatementOpen(true)}
                  className="sm:hidden px-3 py-1.5 bg-[#F8FAFC] text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadStatement}
                  className="md:hidden px-3 py-1.5 bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>HTML</span>
                </button>
              </div>
            </div>

            {/* Date Range Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <DateRangeFilterBar
                fromDate={fromDate}
                toDate={toDate}
                onChange={({ fromDate: f, toDate: t }) => {
                  setFromDate(f);
                  setToDate(t);
                }}
              />

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
                  Period: <strong className="text-[#0F172A]">{statementData.periodLabel}</strong>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono tabular-nums">
                  Opening:{' '}
                  <strong className={openingMeta.textClass}>
                    {shopSettings.currencySymbol}
                    {Math.abs(statementData.openingBalance).toLocaleString()}
                  </strong>{' '}
                  <span className={`text-[10px] font-sans font-semibold ${openingMeta.darkTextClass}`}>
                    ({openingMeta.label})
                  </span>
                </div>
                <div className={`px-2.5 py-1 rounded-lg border font-mono tabular-nums ${closingMeta.badgeClass}`}>
                  Closing:{' '}
                  <strong>
                    {shopSettings.currencySymbol}
                    {Math.abs(statementData.closingBalance).toLocaleString()}
                  </strong>{' '}
                  <span className="text-[10px] font-sans font-semibold">
                    ({closingMeta.label})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search / scan 15-digit IMEI, model, color, or bill #..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-8 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {activeSubTab === 'ledger' && (
                <div className="inline-flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs">
                  {(['all', 'payments', 'bills'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilterType(t)}
                      className={`px-2.5 py-1 rounded font-semibold capitalize transition-colors ${
                        filterType === t
                          ? 'bg-indigo-600 text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {actionError && (
            <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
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

          {/* SubTab 1: Full Itemized Ledger Statement */}
          {activeSubTab === 'ledger' ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
              {/* Mobile Ledger Cards (< 768px) */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                <div className="p-3.5 bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#0F172A]">Opening Balance</div>
                    <div className="text-[11px] font-mono text-[#475569]">
                      {fromDate ? `Before ${fromDate}` : statementData.earliestEntryDate || formatLocalDate(new Date())}
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold tabular-nums">
                    <span className={openingMeta.textClass}>
                      {shopSettings.currencySymbol}
                      {Math.abs(statementData.openingBalance).toLocaleString()}
                    </span>
                    <div className={`text-[10px] font-sans font-semibold ${openingMeta.darkTextClass}`}>
                      {openingMeta.label}
                    </div>
                  </div>
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="p-10 text-center text-xs text-[#475569]">
                    No ledger transactions match this date range, filter, or IMEI search.
                  </div>
                ) : (
                  filteredEntries.map(({ entry, runningBalance, breakdown }) => {
                    const isGreenCol =
                      partyType === 'customer'
                        ? entry.type === 'payment_in' ||
                          entry.type === 'sale_return' ||
                          entry.type === 'scheme_claim'
                        : entry.type === 'sale' ||
                          entry.type === 'payment_out' ||
                          entry.type === 'purchase_return' ||
                          entry.type === 'scheme_claim';

                    const isRedCol =
                      partyType === 'customer'
                        ? entry.type === 'sale' || entry.type === 'payment_out'
                        : entry.type === 'purchase' ||
                          entry.type === 'payment_in' ||
                          entry.type === 'sale_return';

                    const isPaymentRow =
                      entry.type === 'payment_in' || entry.type === 'payment_out';
                    const runMeta = getUnifiedBalanceMeta(runningBalance);

                    return (
                      <div key={entry.id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                  entry.type === 'payment_in' || entry.type === 'scheme_claim'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : entry.type === 'payment_out'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : entry.type === 'sale_return' || entry.type === 'purchase_return'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                }`}
                              >
                                {entry.type === 'scheme_claim'
                                  ? 'Scheme Claim'
                                  : entry.type.replace('_', ' ')}
                              </span>
                              <span className="text-[11px] font-mono text-[#475569]">{entry.date}</span>
                            </div>
                            <div className="font-semibold text-[#0F172A]">{entry.description}</div>
                            <div className="text-[10px] text-[#475569] flex flex-wrap gap-2">
                              <span className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded">
                                {formatSettlementModeLabel(entry.paymentMode || 'Cash in Hand')}
                              </span>
                              {entry.referenceNumber && (
                                <span className="font-mono">Ref: {entry.referenceNumber}</span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <div
                              className={`text-sm font-bold ${
                                isGreenCol ? 'text-emerald-600' : isRedCol ? 'text-rose-600' : 'text-[#0F172A]'
                              }`}
                            >
                              {isGreenCol ? '+' : isRedCol ? '-' : ''}
                              {shopSettings.currencySymbol}
                              {entry.amount.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-[#475569] mt-0.5">
                              Bal:{' '}
                              <span className={`font-bold ${runMeta.textClass}`}>
                                {shopSettings.currencySymbol}
                                {Math.abs(runningBalance).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        <LedgerItemizedBreakdown
                          breakdown={breakdown}
                          currencySymbol={shopSettings.currencySymbol}
                          searchHighlight={searchQuery}
                        />

                        {(isPaymentRow || canEditKhata || canDeleteKhata) && (
                          <div className="flex items-center gap-2 pt-1">
                            {isPaymentRow && (
                              <button
                                type="button"
                                onClick={() => setReceiptEntry(entry)}
                                className="flex-1 min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Receipt</span>
                              </button>
                            )}
                            {canEditKhata && (
                              <button
                                type="button"
                                onClick={() => setEditingEntry(entry)}
                                aria-label="Edit Entry"
                                className="min-h-[44px] min-w-[44px] px-3 py-2 text-[#475569] bg-white border border-[#E2E8F0] hover:text-indigo-600 hover:bg-indigo-50 rounded-lg inline-flex items-center justify-center"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {canDeleteKhata && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'entry', entry })}
                                aria-label="Delete Entry"
                                className="min-h-[44px] min-w-[44px] px-3 py-2 text-rose-600 bg-rose-50 border border-rose-200 rounded-lg inline-flex items-center justify-center"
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

                <div className="p-3.5 bg-indigo-50/70 border-t-2 border-indigo-200 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#0F172A]">Closing Net Balance</div>
                    <div className="text-[11px] font-mono text-[#475569]">
                      {toDate ? `As of ${toDate}` : formatLocalDate(new Date())}
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold tabular-nums">
                    <span className={closingMeta.textClass}>
                      {shopSettings.currencySymbol}
                      {Math.abs(statementData.closingBalance).toLocaleString()}
                    </span>
                    <div className={`text-[10px] font-sans font-semibold ${closingMeta.darkTextClass}`}>
                      {closingMeta.label}
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop Ledger Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Type, Description &amp; Itemized Units</th>
                      <th className="py-3 px-4">Method / Account</th>
                      <th className="py-3 px-4 text-right text-emerald-600">
                        {partyType === 'customer' ? 'You Got / Credit' : 'Sales / Paid Out'}
                      </th>
                      <th className="py-3 px-4 text-right text-rose-600">
                        {partyType === 'customer' ? 'You Gave / Debit' : 'Purchases / Recv'}
                      </th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] font-mono">
                    {/* Opening / Brought-Forward Balance Row */}
                    <tr className="bg-[#F8FAFC] font-sans">
                      <td className="py-2.5 px-4 text-[#475569] font-mono whitespace-nowrap">
                        {fromDate || statementData.earliestEntryDate || formatLocalDate(new Date())}
                      </td>
                      <td colSpan={4} className="py-2.5 px-4 font-semibold text-[#0F172A]">
                        Opening / Brought-Forward Balance{' '}
                        <span className="font-normal text-[#475569]">
                          {fromDate ? `(before ${fromDate})` : '(Initial)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        <span className={openingMeta.textClass}>
                          {shopSettings.currencySymbol}
                          {Math.abs(statementData.openingBalance).toLocaleString()}
                        </span>{' '}
                        <span className={`text-[10px] font-sans font-semibold ${openingMeta.darkTextClass}`}>
                          ({openingMeta.label})
                        </span>
                      </td>
                      <td />
                    </tr>

                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-[#475569] font-sans">
                          No ledger transactions match this date range, filter, or IMEI search.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map(({ entry, runningBalance, breakdown }) => {
                        const isGreenCol =
                          partyType === 'customer'
                            ? entry.type === 'payment_in' ||
                              entry.type === 'sale_return' ||
                              entry.type === 'scheme_claim'
                            : entry.type === 'sale' ||
                              entry.type === 'payment_out' ||
                              entry.type === 'purchase_return' ||
                              entry.type === 'scheme_claim';

                        const isRedCol =
                          partyType === 'customer'
                            ? entry.type === 'sale' || entry.type === 'payment_out'
                            : entry.type === 'purchase' ||
                              entry.type === 'payment_in' ||
                              entry.type === 'sale_return';

                        const isPaymentRow =
                          entry.type === 'payment_in' || entry.type === 'payment_out';

                        return (
                          <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors align-top">
                            <td className="py-3 px-4 font-sans text-[#475569] whitespace-nowrap">
                              {entry.date}
                            </td>

                            <td className="py-3 px-4 font-sans text-[#0F172A] min-w-[320px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                    entry.type === 'payment_in' || entry.type === 'scheme_claim'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : entry.type === 'payment_out'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : entry.type === 'sale_return' || entry.type === 'purchase_return'
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  }`}
                                >
                                  {entry.type === 'scheme_claim'
                                    ? 'Scheme Claim'
                                    : entry.type.replace('_', ' ')}
                                </span>
                                <span className="font-semibold">{entry.description}</span>
                              </div>
                              {entry.referenceNumber && (
                                <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                  Ref#: {entry.referenceNumber}
                                </div>
                              )}
                              {entry.createdByName && (
                                <div className="text-[10px] text-[#475569] mt-0.5">
                                  By: <strong className="text-[#0F172A]">{entry.createdByName}</strong>
                                  {entry.createdByRole ? ` (${entry.createdByRole})` : ''}
                                </div>
                              )}

                              {/* Automatic Itemized Unit Breakdown */}
                              <LedgerItemizedBreakdown
                                breakdown={breakdown}
                                currencySymbol={shopSettings.currencySymbol}
                                searchHighlight={searchQuery}
                              />
                            </td>

                            <td className="py-3 px-4 font-sans whitespace-nowrap">
                              <span className="px-2 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-[10px] text-[#0F172A]">
                                {formatSettlementModeLabel(entry.paymentMode || 'Cash in Hand')}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-right text-emerald-600 font-bold tabular-nums whitespace-nowrap">
                              {isGreenCol
                                ? `+${shopSettings.currencySymbol}${entry.amount.toLocaleString()}`
                                : '-'}
                            </td>

                            <td className="py-3 px-4 text-right text-rose-600 font-bold tabular-nums whitespace-nowrap">
                              {isRedCol
                                ? `-${shopSettings.currencySymbol}${entry.amount.toLocaleString()}`
                                : '-'}
                            </td>

                            {(() => {
                              const runMeta = getUnifiedBalanceMeta(runningBalance);
                              return (
                                <td className="py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap">
                                  <span className={runMeta.textClass}>
                                    {shopSettings.currencySymbol}
                                    {Math.abs(runningBalance).toLocaleString()}
                                  </span>
                                  <span className={`text-[10px] font-sans font-semibold ml-1 ${runMeta.darkTextClass}`}>
                                    ({runMeta.label})
                                  </span>
                                </td>
                              );
                            })()}

                            <td className="py-3 px-4 text-right font-sans whitespace-nowrap space-x-1">
                              {isPaymentRow && (
                                <button
                                  type="button"
                                  onClick={() => setReceiptEntry(entry)}
                                  title="Print or Share Receipt via WhatsApp"
                                  className="px-2 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Receipt</span>
                                </button>
                              )}
                              {canEditKhata && (
                                <button
                                  type="button"
                                  onClick={() => setEditingEntry(entry)}
                                  className="p-1.5 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded inline-block"
                                  title="Edit Entry"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDeleteKhata && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ kind: 'entry', entry })}
                                  className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded inline-block"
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
                    <tr className="bg-indigo-50/70 border-t-2 border-indigo-200 font-sans">
                      <td className="py-2.5 px-4 text-[#0F172A] font-mono whitespace-nowrap">
                        {toDate || formatLocalDate(new Date())}
                      </td>
                      <td colSpan={4} className="py-2.5 px-4 font-bold text-[#0F172A]">
                        Closing Net Balance {toDate ? `(as of ${toDate})` : '(Current)'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        <span className={closingMeta.textClass}>
                          {shopSettings.currencySymbol}
                          {Math.abs(statementData.closingBalance).toLocaleString()}
                        </span>{' '}
                        <span className={`text-[10px] font-sans font-semibold ${closingMeta.darkTextClass}`}>
                          ({closingMeta.label})
                        </span>
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            /* SubTab 2: Bills / Items Detailed Breakdown */
            <div className="space-y-3">
              {partyBillsAndReturns.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center shadow-sm">
                  <Package className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
                  <p className="text-xs font-semibold text-[#0F172A]">
                    No itemized bills or returns found
                  </p>
                  <p className="text-[11px] text-[#475569] mt-1">
                    Purchase Bills, Sales Invoices, and Returns for {partyObj.name} will appear here with every IMEI and unit price.
                  </p>
                </div>
              ) : (
                partyBillsAndReturns.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-2.5"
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
                      searchHighlight={searchQuery}
                    />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Payment In / Out Modal */}
      <PartyPaymentModal
        isOpen={paymentModalState.isOpen}
        partyType={partyType}
        party={{
          id: partyObj.id,
          name: partyObj.name,
          phone: partyObj.phone,
          balance: currentBalance
        }}
        initialDirection={paymentModalState.direction}
        onClose={() => setPaymentModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Printable / WhatsApp Receipt Modal */}
      <PaymentReceiptModal
        entry={receiptEntry}
        partyPhone={partyObj.phone}
        onClose={() => setReceiptEntry(null)}
      />

      {/* Printable / Downloadable Itemized Statement Modal */}
      <PartyStatementModal
        isOpen={isStatementOpen}
        partyType={partyType}
        party={{
          id: partyObj.id,
          name: partyObj.name,
          phone: partyObj.phone,
          address: partyObj.address,
          balance: currentBalance
        }}
        entries={rawPartyEntries}
        initialFromDate={fromDate}
        initialToDate={toDate}
        onClose={() => setIsStatementOpen(false)}
      />

      {/* Edit Party Profile Modal */}
      <PartyEditModal
        isOpen={isEditPartyOpen}
        partyType={partyType}
        party={partyObj}
        onClose={() => setIsEditPartyOpen(false)}
        onSaved={(newType, newId) => {
          onPartyUpdated?.(newType, newId);
        }}
      />

      {/* Edit Ledger Entry Modal */}
      <EditLedgerEntryModal
        isOpen={Boolean(editingEntry)}
        partyType={partyType}
        partyId={partyObj.id}
        partyName={partyObj.name}
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />

      {/* 4-Digit Code Protected Delete Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'party'
            ? `Delete ${partyType === 'customer' ? 'Customer' : 'Supplier'} Profile`
            : 'Delete Ledger Entry'
        }
        itemLabel={
          deleteTarget?.kind === 'party'
            ? partyObj.name
            : deleteTarget?.kind === 'entry'
            ? deleteTarget.entry.description
            : ''
        }
        warningText={
          deleteTarget?.kind === 'party'
            ? 'This permanently removes this party and their ledger history. Linked historical invoices/stock records are safely preserved.'
            : 'Deleting this entry reverses linked Cash & Bank movements (or linked Bill / Invoice) and recalculates all chronological running balances.'
        }
        details={
          deleteTarget?.kind === 'party'
            ? [
                { label: 'Phone', value: partyObj.phone || 'N/A' },
                {
                  label: 'Net Balance',
                  value: `${shopSettings.currencySymbol}${Math.abs(
                    currentBalance
                  ).toLocaleString()} (${getBalanceDirectionLabel(
                    currentBalance,
                    partyType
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
            if (partyType === 'customer') {
              deleteCustomer(partyObj.id);
            } else {
              deleteSupplier(partyObj.id);
            }
            setDeleteTarget(null);
            onClose();
            return;
          }
          const res =
            partyType === 'customer'
              ? deleteCustomerLedgerEntry(partyObj.id, deleteTarget.entry.id)
              : deleteSupplierLedgerEntry(partyObj.id, deleteTarget.entry.id);
          if (!res.ok) {
            setActionError(res.error || 'Could not delete ledger entry.');
          } else {
            setActionError(null);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
