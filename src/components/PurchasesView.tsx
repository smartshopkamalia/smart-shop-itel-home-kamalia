import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  Printer,
  Trash2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Wallet,
  Building2,
  ArrowUpRight,
  RotateCcw,
  ClipboardList,
  ArrowRightCircle,
  Edit3,
  XCircle,
  Eye
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PurchaseBill, PurchaseOrder, PurchaseReturn } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { formatSettlementModeLabel } from '../utils/partyLedgerHelpers';

interface PurchasesViewProps {
  initialSubTab?: 'bills' | 'orders' | 'returns';
  onOpenNewPurchase: () => void;
  onViewPurchaseBill: (bill: PurchaseBill) => void;
  onOpenPurchaseReturn: (billId?: string, supplierId?: string) => void;
  onViewPurchaseReturn: (purchaseReturn: PurchaseReturn) => void;
  onOpenNewPurchaseOrder: () => void;
  onEditPurchaseOrder: (order: PurchaseOrder) => void;
  onViewPurchaseOrder: (order: PurchaseOrder) => void;
  onConvertPOToBill: (order: PurchaseOrder) => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  initialSubTab,
  onOpenNewPurchase,
  onViewPurchaseBill,
  onOpenPurchaseReturn,
  onViewPurchaseReturn,
  onOpenNewPurchaseOrder,
  onEditPurchaseOrder,
  onViewPurchaseOrder,
  onConvertPOToBill
}) => {
  const {
    purchaseBills,
    purchaseReturns,
    purchaseOrders,
    deletePurchaseBill,
    updatePurchaseOrderStatus,
    deletePurchaseOrder,
    hasPermission,
    shopSettings
  } = useInventory();

  const canCreatePurchases = hasPermission('createPurchases');
  const canDeletePurchase = hasPermission('editDeletePurchases') && hasPermission('editDeleteRecords');

  const [activeSubTab, setActiveSubTab] = useState<'bills' | 'orders' | 'returns'>(
    initialSubTab || 'bills'
  );
  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStockType, setFilterStockType] = useState<'all' | 'new' | 'used'>('all');
  const [deleteTarget, setDeleteTarget] = useState<PurchaseBill | null>(null);
  const [deletePOTarget, setDeletePOTarget] = useState<PurchaseOrder | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const filteredBills = purchaseBills.filter((bill) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      bill.billNumber.toLowerCase().includes(q) ||
      bill.supplierName.toLowerCase().includes(q) ||
      (bill.supplierPhone && bill.supplierPhone.toLowerCase().includes(q)) ||
      (bill.sellerCnic && bill.sellerCnic.toLowerCase().includes(q)) ||
      bill.items.some(
        (item) =>
          item.brand.toLowerCase().includes(q) ||
          item.modelName.toLowerCase().includes(q) ||
          item.imeis.some((imei) => imei.toLowerCase().includes(q))
      );

    const matchesDate = filterDate === '' || bill.date === filterDate;
    const matchesStockType =
      filterStockType === 'all' || bill.stockType === filterStockType;

    return matchesSearch && matchesDate && matchesStockType;
  });

  const filteredReturns = purchaseReturns.filter((pr) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      pr.id.toLowerCase().includes(q) ||
      (pr.returnNumber && pr.returnNumber.toLowerCase().includes(q)) ||
      (pr.purchaseBillNumber && pr.purchaseBillNumber.toLowerCase().includes(q)) ||
      pr.supplierName.toLowerCase().includes(q) ||
      pr.itemName.toLowerCase().includes(q) ||
      (pr.imei && pr.imei.toLowerCase().includes(q));
    const matchesDate = filterDate === '' || pr.date === filterDate;
    return matchesSearch && matchesDate;
  });

  const filteredOrders = purchaseOrders.filter((po) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      po.poNumber.toLowerCase().includes(q) ||
      po.supplierName.toLowerCase().includes(q) ||
      po.items.some(
        (it) =>
          it.brand.toLowerCase().includes(q) || it.modelName.toLowerCase().includes(q)
      );
    const matchesDate = filterDate === '' || po.date === filterDate;
    return matchesSearch && matchesDate;
  });

  const openPOsCount = purchaseOrders.filter(
    (po) => po.status === 'Ordered' || po.status === 'Partially Received'
  ).length;

  // Summary metrics
  const totalProcured = purchaseBills.reduce((sum, b) => sum + b.grandTotal, 0);
  const totalPaid = purchaseBills.reduce((sum, b) => sum + b.paidAmount, 0);
  const totalBalanceDue = purchaseBills.reduce((sum, b) => sum + b.remainingBalance, 0);
  const totalUnitsBought = purchaseBills.reduce((sum, b) => sum + b.totalItems, 0);
  const totalReturnedValue = purchaseReturns.reduce((sum, pr) => sum + pr.returnAmount, 0);

  const confirmReversePurchase = (bill: PurchaseBill) => {
    const result = deletePurchaseBill(bill.id);
    if (!result.ok) {
      setActionFeedback({
        type: 'error',
        message: result.error || 'Unable to reverse purchase bill.'
      });
    } else {
      setActionFeedback({
        type: 'success',
        message: `Purchase Bill #${bill.billNumber} reversed. Stock, Cash/Bank Book, and Supplier Ledger rolled back.`
      });
    }
    setTimeout(() => setActionFeedback(null), 5000);
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-indigo-600" />
            Purchases &amp; Stock-In Bills
          </h2>
          <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{purchaseBills.length} Purchase Bills</span>
            <span className="text-slate-300">·</span>
            <span>{totalUnitsBought} Units Procured</span>
            {purchaseReturns.length > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="font-semibold text-rose-600">
                  {purchaseReturns.length} Returns ({shopSettings.currencySymbol}
                  {totalReturnedValue.toLocaleString()})
                </span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span>Synced with Inventory, Supplier Ledgers &amp; Cash/Bank Book</span>
          </div>
        </div>

        {canCreatePurchases && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={onOpenNewPurchaseOrder}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl transition-colors whitespace-nowrap"
            >
              <ClipboardList className="w-4 h-4" />
              <span>+ New Purchase Order</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPurchaseReturn()}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Purchase Return</span>
            </button>

            <button
              onClick={onOpenNewPurchase}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New Purchase Bill</span>
            </button>
          </div>
        )}
      </div>

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            actionFeedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {actionFeedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-[#475569] font-medium">Total Purchase Bills</div>
            <div className="text-xl font-bold font-mono text-[#0F172A] mt-1 tabular-nums">
              {purchaseBills.length}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">{totalUnitsBought} total units</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <ShoppingBag className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-[#475569] font-medium">Total Purchase Value</div>
            <div className="text-xl font-bold font-mono text-[#0F172A] mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalProcured.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Net after discounts</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-emerald-600 font-semibold">Total Paid on Bills</div>
            <div className="text-xl font-bold font-mono text-emerald-600 mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalPaid.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Recorded in Cash/Bank Book</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-rose-600 font-semibold">Balance Due (You Will Give)</div>
            <div className="text-xl font-bold font-mono text-rose-600 mt-1 tabular-nums">
              {shopSettings.currencySymbol}{totalBalanceDue.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Synced to Supplier Ledgers</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <span className="font-bold text-base font-mono">↑</span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs: Purchase Bills vs Purchase Orders (PO) vs Purchase Returns */}
      <div className="inline-flex flex-wrap items-center p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-sm gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('bills')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            activeSubTab === 'bills'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Purchase Bills</span>
          <span
            className={`px-1.5 rounded text-[10px] font-mono ${
              activeSubTab === 'bills' ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-[#475569]'
            }`}
          >
            {purchaseBills.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('orders')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            activeSubTab === 'orders'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>Purchase Orders (PO)</span>
          <span
            className={`px-1.5 rounded text-[10px] font-mono ${
              activeSubTab === 'orders' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-[#475569]'
            }`}
          >
            {openPOsCount > 0 ? `${openPOsCount} open` : purchaseOrders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('returns')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            activeSubTab === 'returns'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Purchase Returns</span>
          <span
            className={`px-1.5 rounded text-[10px] font-mono ${
              activeSubTab === 'returns' ? 'bg-rose-500 text-white' : 'bg-slate-100 text-[#475569]'
            }`}
          >
            {purchaseReturns.length}
          </span>
        </button>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className={activeSubTab === 'bills' ? 'md:col-span-6 relative' : 'md:col-span-9 relative'}>
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeSubTab === 'bills'
                  ? 'Search by Bill #, Supplier name, Phone, Model, or 15-digit IMEI...'
                  : activeSubTab === 'orders'
                  ? 'Search Purchase Orders by PO #, Supplier, Brand, or Model...'
                  : 'Search Purchase Returns by Return #, Bill #, Supplier, Model, or IMEI...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <div className="md:col-span-3 relative flex items-center gap-1.5">
            <div className="relative flex-1">
              <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] pointer-events-none" />
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-2 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
            {filterDate && (
              <button
                type="button"
                onClick={() => setFilterDate('')}
                className="px-2 py-2 text-[11px] bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
              >
                Clear
              </button>
            )}
          </div>

          {activeSubTab === 'bills' && (
            <div className="md:col-span-3 flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => setFilterStockType('all')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  filterStockType === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterStockType('new')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  filterStockType === 'new'
                    ? 'bg-indigo-600 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                New
              </button>
              <button
                type="button"
                onClick={() => setFilterStockType('used')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  filterStockType === 'used'
                    ? 'bg-amber-600 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Used
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Table */}
      {activeSubTab === 'bills' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredBills.length === 0 ? (
            <div className="p-12 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">
                {purchaseBills.length === 0 ? 'No purchase bills recorded yet' : 'No matching purchase bills'}
              </h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                {purchaseBills.length === 0
                  ? 'Create a Purchase Bill to inward new box-packed or used phones with IMEI scanning, auto-update stock, Cash/Bank Book, and Supplier Ledgers.'
                  : 'Try adjusting your supplier, date, or IMEI search filter.'}
              </p>
              {purchaseBills.length === 0 && canCreatePurchases && (
                <button
                  onClick={onOpenNewPurchase}
                  className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Purchase Bill</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredBills.map((bill) => (
                  <div key={bill.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-indigo-600 text-sm">
                            #{bill.billNumber}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              bill.stockType === 'used'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            }`}
                          >
                            {bill.stockType === 'used' ? 'Used Stock' : 'Box-Packed'}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {bill.supplierName}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569]">
                          {bill.date} · {bill.totalItems} {bill.totalItems === 1 ? 'Unit' : 'Units'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {shopSettings.currencySymbol}
                          {bill.grandTotal.toLocaleString()}
                        </div>
                        {bill.remainingBalance > 0 ? (
                          <div className="text-[11px] font-mono font-bold text-rose-600">
                            Due: {shopSettings.currencySymbol}
                            {bill.remainingBalance.toLocaleString()}
                          </div>
                        ) : (
                          <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            Paid
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs space-y-1">
                      {bill.items.slice(0, 2).map((item) => (
                        <div key={item.id} className="text-[#475569] truncate">
                          <span className="font-semibold text-[#0F172A]">{item.quantity}x</span>{' '}
                          {item.brand} {item.modelName}
                          {item.imeis.length > 0 && (
                            <span className="ml-1 font-mono text-[10px] text-indigo-600">
                              [{item.imeis[0]}
                              {item.imeis.length > 1 ? ` +${item.imeis.length - 1}` : ''}]
                            </span>
                          )}
                        </div>
                      ))}
                      {bill.items.length > 2 && (
                        <div className="text-[10px] text-[#475569]">
                          +{bill.items.length - 2} more item(s)
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onViewPurchaseBill(bill)}
                        className="flex-1 min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-[#E2E8F0]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Bill</span>
                      </button>
                      {canCreatePurchases && (
                        <button
                          type="button"
                          onClick={() => onOpenPurchaseReturn(bill.id, bill.supplierId)}
                          className="min-h-[44px] px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-rose-200"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Return</span>
                        </button>
                      )}
                      {canDeletePurchase && (
                        <button
                          onClick={() => setDeleteTarget(bill)}
                          aria-label="Delete Purchase Bill"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Bill #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Supplier / Seller</th>
                      <th className="py-3 px-4">Items &amp; IMEIs</th>
                      <th className="py-3 px-4 text-right">Grand Total</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredBills.map((bill) => (
                      <tr key={bill.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-indigo-600">
                            #{bill.billNumber}
                          </div>
                          <span
                            className={`inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              bill.stockType === 'used'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            }`}
                          >
                            {bill.stockType === 'used' ? 'Used Stock' : 'Box-Packed'}
                          </span>
                          {bill.createdByName && (
                            <div className="text-[10px] text-[#475569] mt-0.5">
                              By: {bill.createdByName} ({bill.createdByRole || 'Staff'})
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                          {bill.date}
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{bill.supplierName}</div>
                          {bill.supplierPhone && (
                            <div className="text-[11px] font-mono text-[#475569]">
                              {bill.supplierPhone}
                            </div>
                          )}
                          {bill.sellerCnic && (
                            <div className="text-[10px] font-mono text-amber-700">
                              CNIC: {bill.sellerCnic}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-semibold text-[#0F172A] mb-0.5">
                            {bill.totalItems} {bill.totalItems === 1 ? 'Unit' : 'Units'}
                          </div>
                          <div className="space-y-0.5">
                            {bill.items.slice(0, 2).map((item) => (
                              <div key={item.id} className="text-[11px] text-[#475569] truncate">
                                <span className="font-semibold text-[#0F172A]">{item.quantity}x</span>{' '}
                                {item.brand} {item.modelName}
                                {item.imeis.length > 0 && (
                                  <span className="ml-1 font-mono text-[10px] text-indigo-600">
                                    [{item.imeis[0]}
                                    {item.imeis.length > 1 ? ` +${item.imeis.length - 1}` : ''}]
                                  </span>
                                )}
                              </div>
                            ))}
                            {bill.items.length > 2 && (
                              <div className="text-[10px] text-[#475569]">
                                +{bill.items.length - 2} more item(s)
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                          {shopSettings.currencySymbol}{bill.grandTotal.toLocaleString()}
                          {bill.discountReceived > 0 && (
                            <div className="text-[10px] text-emerald-600 font-normal">
                              Disc: -{shopSettings.currencySymbol}{bill.discountReceived.toLocaleString()}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="font-mono font-bold text-emerald-600 tabular-nums">
                            {shopSettings.currencySymbol}{bill.paidAmount.toLocaleString()}
                          </div>
                          {bill.paidAmount > 0 && (
                            <div className="text-[10px] text-[#475569] inline-flex items-center gap-1 justify-end">
                              {bill.paymentAccount === 'cash' ? (
                                <>
                                  <Wallet className="w-2.5 h-2.5" /> Cash
                                </>
                              ) : (
                                <>
                                  <Building2 className="w-2.5 h-2.5" /> {bill.bankName || 'Bank'}
                                </>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {bill.remainingBalance > 0 ? (
                            <span className="font-mono font-bold text-rose-600 tabular-nums">
                              {shopSettings.currencySymbol}{bill.remainingBalance.toLocaleString()}
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              Paid
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {canCreatePurchases && (
                            <button
                              type="button"
                              onClick={() => onOpenPurchaseReturn(bill.id, bill.supplierId)}
                              title="Return in-stock items from this bill to supplier"
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-xs font-semibold inline-flex items-center gap-1 border border-rose-200 transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Return</span>
                            </button>
                          )}

                          <button
                            onClick={() => onViewPurchaseBill(bill)}
                            className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded text-xs font-semibold inline-flex items-center gap-1 border border-[#E2E8F0] transition-colors"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Bill</span>
                          </button>

                          {canDeletePurchase && (
                            <button
                              onClick={() => setDeleteTarget(bill)}
                              className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded transition-colors inline-block"
                              title="Delete & Reverse Purchase (Rolls back stock and ledger)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : activeSubTab === 'orders' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredOrders.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">
                {purchaseOrders.length === 0
                  ? 'No Purchase Orders Created Yet'
                  : 'No Matching Purchase Orders'}
              </h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Create pre-delivery Purchase Orders for accessories, phones, appliances, or EV bikes and send them on WhatsApp without affecting stock or Ledger until goods arrive.
              </p>
              {purchaseOrders.length === 0 && canCreatePurchases && (
                <button
                  type="button"
                  onClick={onOpenNewPurchaseOrder}
                  className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Purchase Order</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredOrders.map((po) => {
                  const canConvert =
                    canCreatePurchases &&
                    (po.status === 'Ordered' || po.status === 'Partially Received');
                  const canEdit = canCreatePurchases && po.status === 'Ordered';
                  return (
                    <div key={po.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-indigo-700 text-sm">
                              #{po.poNumber}
                            </span>
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${
                                po.status === 'Received'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : po.status === 'Partially Received'
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : po.status === 'Cancelled'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {po.status === 'Ordered' ? 'Ordered / Pending' : po.status}
                            </span>
                          </div>
                          <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                            {po.supplierName}
                          </div>
                          <div className="text-[11px] font-mono text-[#475569]">
                            {po.date}
                            {po.expectedDate ? ` · Exp: ${po.expectedDate}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                            {shopSettings.currencySymbol}
                            {po.estimatedSubtotal.toLocaleString()}
                          </div>
                          <div className="text-[11px] font-mono text-[#475569]">
                            Rcvd: {po.totalReceivedQty}/{po.totalOrderedQty}
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs space-y-1">
                        {po.items.slice(0, 2).map((it) => (
                          <div key={it.id} className="text-[#475569] truncate">
                            <span className="font-semibold text-[#0F172A]">{it.orderedQty}x</span>{' '}
                            {it.brand} {it.modelName}
                          </div>
                        ))}
                        {po.items.length > 2 && (
                          <div className="text-[10px] text-[#475569]">
                            +{po.items.length - 2} more line(s)
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canConvert && (
                          <button
                            type="button"
                            onClick={() => onConvertPOToBill(po)}
                            className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            <span>Convert to Bill</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewPurchaseOrder(po)}
                          className="min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-[#E2E8F0]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View / WA</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEditPurchaseOrder(po)}
                            aria-label="Edit Purchase Order"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {(canDeletePurchase || (canCreatePurchases && po.totalReceivedQty === 0)) && (
                          <button
                            type="button"
                            onClick={() => setDeletePOTarget(po)}
                            aria-label="Delete Purchase Order"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">PO #</th>
                      <th className="py-3 px-4">Date &amp; Expected</th>
                      <th className="py-3 px-4">Supplier / Company</th>
                      <th className="py-3 px-4">Ordered Items</th>
                      <th className="py-3 px-4 text-center">Delivery Qty</th>
                      <th className="py-3 px-4 text-right">Est. Subtotal</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredOrders.map((po) => {
                      const canConvert =
                        canCreatePurchases &&
                        (po.status === 'Ordered' || po.status === 'Partially Received');
                      const canEdit = canCreatePurchases && po.status === 'Ordered';
                      return (
                        <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-indigo-700">#{po.poNumber}</div>
                            {po.createdByName && (
                              <div className="text-[10px] text-[#475569] mt-0.5">
                                By: {po.createdByName}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                            <div>{po.date}</div>
                            {po.expectedDate && (
                              <div className="text-[10px] text-amber-700">
                                Exp: {po.expectedDate}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0F172A]">{po.supplierName}</div>
                            {po.supplierPhone && (
                              <div className="text-[11px] font-mono text-[#475569]">
                                {po.supplierPhone}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="space-y-0.5">
                              {po.items.slice(0, 2).map((it) => (
                                <div key={it.id} className="text-[11px] text-[#475569] truncate">
                                  <span className="font-semibold text-[#0F172A]">
                                    {it.orderedQty}x
                                  </span>{' '}
                                  {it.brand} {it.modelName}
                                </div>
                              ))}
                              {po.items.length > 2 && (
                                <div className="text-[10px] text-[#475569]">
                                  +{po.items.length - 2} more line(s)
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums">
                            <span className="font-bold text-[#0F172A]">{po.totalReceivedQty}</span>
                            <span className="text-[#475569]"> / {po.totalOrderedQty}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                            {shopSettings.currencySymbol}
                            {po.estimatedSubtotal.toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                po.status === 'Received'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : po.status === 'Partially Received'
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : po.status === 'Cancelled'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {po.status === 'Ordered' ? 'Ordered / Pending' : po.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            {canConvert && (
                              <button
                                type="button"
                                onClick={() => onConvertPOToBill(po)}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <ArrowRightCircle className="w-3 h-3" />
                                <span>Convert to Bill</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onViewPurchaseOrder(po)}
                              className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded text-xs font-semibold inline-flex items-center gap-1 border border-[#E2E8F0] transition-colors"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View / WA</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onEditPurchaseOrder(po)}
                                title="Edit Purchase Order"
                                className="p-1 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded inline-block"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => updatePurchaseOrderStatus(po.id, 'Cancelled')}
                                title="Mark Order Cancelled"
                                className="p-1 text-[#475569] hover:text-amber-600 hover:bg-amber-50 rounded inline-block"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {(canDeletePurchase || (canCreatePurchases && po.totalReceivedQty === 0)) && (
                              <button
                                type="button"
                                onClick={() => setDeletePOTarget(po)}
                                title="Delete Purchase Order"
                                className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded inline-block"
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
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredReturns.length === 0 ? (
            <div className="p-12 text-center">
              <RotateCcw className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">No Purchase Returns Recorded</h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Click "Purchase Return" to return defective or unsold In-Stock IMEIs back to a supplier and adjust Supplier Ledgers or Cash/Bank Book.
              </p>
              {canCreatePurchases && (
                <button
                  type="button"
                  onClick={() => onOpenPurchaseReturn()}
                  className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Create Purchase Return</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredReturns.map((pr) => (
                  <div key={pr.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-rose-600 text-sm">
                          {pr.returnNumber || pr.id}
                          {pr.purchaseBillNumber && (
                            <span className="ml-1.5 text-[11px] font-normal text-[#475569]">
                              · Bill #{pr.purchaseBillNumber}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {pr.supplierName}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569]">{pr.date}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-emerald-600 tabular-nums">
                          {shopSettings.currencySymbol}
                          {pr.returnAmount.toLocaleString()}
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          {formatSettlementModeLabel(pr.settlementMode || pr.refundStatus)}
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs">
                      <div className="font-medium text-[#0F172A]">{pr.itemName}</div>
                      {pr.imei && (
                        <div className="text-[11px] font-mono text-indigo-600 mt-0.5">
                          IMEI: {pr.imei}
                        </div>
                      )}
                      <div className="text-[11px] text-[#475569] mt-0.5">Reason: {pr.reason}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewPurchaseReturn(pr)}
                      className="w-full min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-[#E2E8F0]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Slip / Print</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Return # / Bill Ref</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Supplier / Distributor</th>
                      <th className="py-3 px-4">Returned Items &amp; IMEI</th>
                      <th className="py-3 px-4">Settlement</th>
                      <th className="py-3 px-4 text-right">Return Value</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredReturns.map((pr) => (
                      <tr key={pr.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-rose-600">
                            {pr.returnNumber || pr.id}
                          </div>
                          {pr.purchaseBillNumber && (
                            <div className="text-[10px] font-mono text-[#475569]">
                              Bill #{pr.purchaseBillNumber}
                            </div>
                          )}
                          {pr.createdByName && (
                            <div className="text-[10px] text-[#475569] mt-0.5">
                              By: {pr.createdByName} ({pr.createdByRole || 'Staff'})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                          {pr.date}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{pr.supplierName}</div>
                          {pr.supplierPhone && (
                            <div className="text-[11px] font-mono text-[#475569]">
                              {pr.supplierPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-medium text-[#0F172A] truncate">{pr.itemName}</div>
                          {pr.imei && (
                            <div className="text-[10px] font-mono text-indigo-600 mt-0.5">
                              IMEI: {pr.imei}
                            </div>
                          )}
                          <div className="text-[10px] text-[#475569] mt-0.5">
                            Reason: {pr.reason}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            {formatSettlementModeLabel(pr.settlementMode || pr.refundStatus)}
                            {pr.bankName ? ` (${pr.bankName})` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums">
                          {shopSettings.currencySymbol}
                          {pr.returnAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewPurchaseReturn(pr)}
                            className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded text-xs font-semibold inline-flex items-center gap-1 border border-[#E2E8F0] transition-colors"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Slip / Print</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete & Reverse Purchase Bill"
        itemLabel={
          deleteTarget
            ? `Bill #${deleteTarget.billNumber} (${deleteTarget.supplierName})`
            : ''
        }
        warningText="This safely removes the added stock from inventory, reverses the Cash/Bank payment, and updates the Supplier Ledger."
        details={
          deleteTarget
            ? [
                { label: 'Date', value: deleteTarget.date },
                {
                  label: 'Grand Total',
                  value: `${shopSettings.currencySymbol}${deleteTarget.grandTotal.toLocaleString()}`
                },
                {
                  label: 'Paid Amount',
                  value: `${shopSettings.currencySymbol}${deleteTarget.paidAmount.toLocaleString()}`
                }
              ]
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            confirmReversePurchase(deleteTarget);
          }
          setDeleteTarget(null);
        }}
      />

      <DeleteConfirmCodeModal
        isOpen={Boolean(deletePOTarget)}
        title="Delete Purchase Order"
        itemLabel={
          deletePOTarget
            ? `PO #${deletePOTarget.poNumber} (${deletePOTarget.supplierName})`
            : ''
        }
        warningText="Deleting a pre-delivery Purchase Order removes the order record. Inventory and Ledgers are unaffected."
        onCancel={() => setDeletePOTarget(null)}
        onConfirm={() => {
          if (deletePOTarget) {
            const res = deletePurchaseOrder(deletePOTarget.id);
            setActionFeedback(
              res.ok
                ? { type: 'success', message: `Deleted Purchase Order #${deletePOTarget.poNumber}.` }
                : { type: 'error', message: res.error || 'Could not delete Purchase Order.' }
            );
            setTimeout(() => setActionFeedback(null), 4000);
          }
          setDeletePOTarget(null);
        }}
      />
    </div>
  );
};
