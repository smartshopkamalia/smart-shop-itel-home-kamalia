import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Search,
  Printer,
  Trash2,
  RotateCcw,
  AlertCircle,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { SaleInvoice, SaleReturn } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { formatSettlementModeLabel } from '../utils/partyLedgerHelpers';

interface InvoicesViewProps {
  initialSubTab?: 'invoices' | 'returns';
  onViewInvoice: (invoice: SaleInvoice) => void;
  onOpenSaleReturn: (invoiceId?: string) => void;
  onViewSaleReturn: (saleReturn: SaleReturn) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  initialSubTab,
  onViewInvoice,
  onOpenSaleReturn,
  onViewSaleReturn
}) => {
  const {
    invoices,
    saleReturns,
    bankAccounts,
    deleteInvoice,
    hasPermission,
    shopSettings
  } = useInventory();

  const canCreateSales = hasPermission('createSales');
  const canDeleteSale = hasPermission('editDeleteSales') && hasPermission('editDeleteRecords');
  const [deleteTarget, setDeleteTarget] = useState<SaleInvoice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'invoices' | 'returns'>(initialSubTab || 'invoices');
  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPayment, setSelectedPayment] = useState('All');

  const paymentMethods = Array.from(
    new Set([
      'All',
      'Cash',
      ...bankAccounts.map((b) => b.accountName).filter(Boolean),
      'Split Payment',
      'Credit / Ledger',
      ...invoices.map((i) => i.paymentMethod).filter(Boolean)
    ])
  );

  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.customerName.toLowerCase().includes(q) ||
      inv.customerPhone.toLowerCase().includes(q) ||
      inv.items.some(
        (i) => i.name.toLowerCase().includes(q) || (i.imei && i.imei.toLowerCase().includes(q))
      );

    const matchesPayment =
      selectedPayment === 'All' || inv.paymentMethod === selectedPayment;

    return matchesSearch && matchesPayment;
  });

  const filteredReturns = saleReturns.filter((sr) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      q === '' ||
      sr.id.toLowerCase().includes(q) ||
      (sr.returnNumber && sr.returnNumber.toLowerCase().includes(q)) ||
      (sr.invoiceNumber && sr.invoiceNumber.toLowerCase().includes(q)) ||
      sr.customerName.toLowerCase().includes(q) ||
      sr.itemName.toLowerCase().includes(q) ||
      (sr.imei && sr.imei.toLowerCase().includes(q))
    );
  });

  const totalRevenue = invoices.reduce((sum, inv) => sum + inv.grandTotal, 0);
  const totalReturned = saleReturns.reduce((sum, sr) => sum + sr.refundAmount, 0);
  const totalItemsSold = invoices.reduce(
    (sum, inv) => sum + inv.items.reduce((isum, item) => isum + item.quantity, 0),
    0
  );
  const avgOrderValue = invoices.length > 0 ? totalRevenue / invoices.length : 0;

  return (
    <div className="space-y-5">
      {/* Top Header & Metrics Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            Customer Sales &amp; Sale Returns Ledger
          </h2>
          <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{invoices.length} Invoices Issued</span>
            <span className="text-slate-300">·</span>
            <span>
              Total Revenue:{' '}
              <strong className="text-emerald-600 font-mono">
                {shopSettings.currencySymbol}
                {totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>
              Avg Bill:{' '}
              <strong className="text-[#0F172A] font-mono">
                {shopSettings.currencySymbol}
                {avgOrderValue.toFixed(2)}
              </strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>{totalItemsSold} Products Sold</span>
            {saleReturns.length > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-amber-700 font-semibold">
                  {saleReturns.length} Returns ({shopSettings.currencySymbol}
                  {totalReturned.toLocaleString()})
                </span>
              </>
            )}
          </div>
        </div>

        {canCreateSales && (
          <button
            type="button"
            onClick={() => onOpenSaleReturn()}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Sale Return</span>
          </button>
        )}
      </div>

      {actionError && (
        <div className="px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-medium">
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

      {/* Sub-Tabs: Sales Invoices vs. Sale Returns */}
      <div className="inline-flex flex-wrap items-center p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-sm gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('invoices')}
          className={`px-3.5 py-2 md:py-1.5 min-h-[44px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            activeSubTab === 'invoices'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Sales Invoices</span>
          <span
            className={`px-1.5 rounded text-[10px] font-mono ${
              activeSubTab === 'invoices' ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-[#475569]'
            }`}
          >
            {invoices.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('returns')}
          className={`px-3.5 py-2 md:py-1.5 min-h-[44px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            activeSubTab === 'returns'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Sale Returns</span>
          <span
            className={`px-1.5 rounded text-[10px] font-mono ${
              activeSubTab === 'returns' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-[#475569]'
            }`}
          >
            {saleReturns.length}
          </span>
        </button>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className={activeSubTab === 'invoices' ? 'md:col-span-2 relative' : 'md:col-span-3 relative'}>
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeSubTab === 'invoices'
                  ? 'Search by invoice number (INV-...), customer name, phone, or IMEI...'
                  : 'Search Sale Returns by Return #, Invoice #, Customer, Model, or IMEI...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          {activeSubTab === 'invoices' && (
            <div>
              <select
                value={selectedPayment}
                onChange={(e) => setSelectedPayment(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              >
                {paymentMethods.map((pm) => (
                  <option key={pm} value={pm}>
                    Payment: {pm}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Content Table */}
      {activeSubTab === 'invoices' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredInvoices.length === 0 ? (
            <div className="p-12 text-center">
              <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">No invoices found</h4>
              <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto">
                No transactions match your current search filters.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredInvoices.map((inv) => (
                  <div key={inv.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-indigo-600 text-sm">
                            {inv.invoiceNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0]">
                            {inv.paymentMethod}
                          </span>
                        </div>
                        {inv.paymentMethod === 'Split Payment' && inv.paymentDetails && (
                          <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                            Cash: {shopSettings.currencySymbol}
                            {(inv.paymentDetails.cashAmount ?? 0).toLocaleString()} ·{' '}
                            {inv.paymentDetails.bankName || 'Bank'}: {shopSettings.currencySymbol}
                            {(
                              inv.paymentDetails.bankAmount ??
                              inv.paymentDetails.cardOrUpiAmount ??
                              0
                            ).toLocaleString()}
                          </div>
                        )}
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {inv.customerName}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569]">
                          {inv.date}
                          {inv.customerPhone ? ` · ${inv.customerPhone}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-base text-[#0F172A] tabular-nums">
                          {shopSettings.currencySymbol}
                          {inv.grandTotal.toLocaleString()}
                        </div>
                        {inv.taxAmount > 0 && (
                          <div className="text-[10px] font-mono text-[#475569]">
                            Tax: {shopSettings.currencySymbol}
                            {inv.taxAmount.toFixed(0)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 space-y-1 text-xs">
                      {inv.items.slice(0, 3).map((item, idx) => (
                        <div key={idx} className="text-[#475569] truncate">
                          <span className="font-semibold text-[#0F172A]">{item.quantity}x</span>{' '}
                          {item.name}
                          {item.imei && (
                            <span className="ml-1 text-[10px] font-mono text-indigo-600">
                              [{item.imei}]
                            </span>
                          )}
                        </div>
                      ))}
                      {inv.items.length > 3 && (
                        <div className="text-[10px] text-[#475569]">
                          +{inv.items.length - 3} more item(s)
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onViewInvoice(inv)}
                        className="flex-1 min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-[#E2E8F0]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </button>
                      {canCreateSales && (
                        <button
                          type="button"
                          onClick={() => onOpenSaleReturn(inv.id)}
                          className="min-h-[44px] px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border border-amber-200"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Return</span>
                        </button>
                      )}
                      {canDeleteSale && (
                        <button
                          onClick={() => setDeleteTarget(inv)}
                          aria-label="Delete Invoice"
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
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Billed Items</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4 text-right">Grand Total</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredInvoices.map((inv) => (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50 transition-colors group"
                      >
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-indigo-600">
                            {inv.invoiceNumber}
                          </span>
                          {(inv.createdByName || inv.cashierName) && (
                            <div className="text-[10px] text-[#475569] mt-0.5">
                              By: {inv.createdByName || inv.cashierName} ({inv.createdByRole || 'Staff'})
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono text-[#475569]">
                          {inv.date}
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{inv.customerName}</div>
                          <div className="text-[11px] font-mono text-[#475569] mt-0.5">
                            {inv.customerPhone}
                          </div>
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          <div className="space-y-1">
                            {inv.items.map((item, idx) => (
                              <div key={idx} className="text-[11px] text-[#475569] truncate">
                                <span className="font-semibold text-[#0F172A]">{item.quantity}x</span>{' '}
                                {item.name}
                                {item.imei && (
                                  <span className="ml-1 text-[10px] font-mono text-indigo-600">
                                    [IMEI: {item.imei}]
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0]">
                            {inv.paymentMethod}
                          </span>
                          {inv.paymentMethod === 'Split Payment' && inv.paymentDetails && (
                            <div className="text-[10px] font-mono text-[#475569] mt-1">
                              Cash: {shopSettings.currencySymbol}
                              {(inv.paymentDetails.cashAmount ?? 0).toLocaleString()} +{' '}
                              {inv.paymentDetails.bankName || 'Bank'}:{' '}
                              {shopSettings.currencySymbol}
                              {(
                                inv.paymentDetails.bankAmount ??
                                inv.paymentDetails.cardOrUpiAmount ??
                                0
                              ).toLocaleString()}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                            {shopSettings.currencySymbol}{inv.grandTotal.toFixed(2)}
                          </div>
                          {inv.taxAmount > 0 && (
                            <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                              Tax: {shopSettings.currencySymbol}{inv.taxAmount.toFixed(2)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {canCreateSales && (
                            <button
                              type="button"
                              onClick={() => onOpenSaleReturn(inv.id)}
                              title="Return item(s) from this invoice"
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded text-xs font-semibold inline-flex items-center gap-1 border border-amber-200 transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Return</span>
                            </button>
                          )}

                          <button
                            onClick={() => onViewInvoice(inv)}
                            className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 rounded text-xs font-semibold inline-flex items-center gap-1 border border-[#E2E8F0] transition-colors"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>

                          {canDeleteSale && (
                            <button
                              onClick={() => setDeleteTarget(inv)}
                              className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded transition-colors inline-block"
                              title="Delete Invoice"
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
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredReturns.length === 0 ? (
            <div className="p-12 text-center">
              <RotateCcw className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">No Sale Returns Recorded</h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Click "Sale Return" to process a customer or dealer return, restock the sold IMEI back to In Stock, and automatically sync Ledgers or Cash/Bank Book.
              </p>
              {canCreateSales && (
                <button
                  type="button"
                  onClick={() => onOpenSaleReturn()}
                  className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Process First Sale Return</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredReturns.map((sr) => (
                  <div key={sr.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-amber-700 text-sm">
                          {sr.returnNumber || sr.id}
                          {sr.invoiceNumber && (
                            <span className="ml-1.5 text-[11px] font-normal text-[#475569]">
                              · Ref {sr.invoiceNumber}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {sr.customerName}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569]">{sr.date}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-rose-600 tabular-nums">
                          {shopSettings.currencySymbol}
                          {sr.refundAmount.toLocaleString()}
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          {formatSettlementModeLabel(sr.refundMode)}
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs">
                      <div className="font-medium text-[#0F172A]">{sr.itemName}</div>
                      {sr.imei && (
                        <div className="text-[11px] font-mono text-indigo-600 mt-0.5">
                          IMEI: {sr.imei}
                        </div>
                      )}
                      <div className="text-[11px] text-[#475569] mt-0.5">Reason: {sr.reason}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewSaleReturn(sr)}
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
                      <th className="py-3 px-4">Return # / Invoice</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Customer / Party</th>
                      <th className="py-3 px-4">Returned Items &amp; IMEI</th>
                      <th className="py-3 px-4">Refund Mode</th>
                      <th className="py-3 px-4 text-right">Refund / Credit</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredReturns.map((sr) => (
                      <tr key={sr.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-amber-700">
                            {sr.returnNumber || sr.id}
                          </div>
                          {sr.invoiceNumber && (
                            <div className="text-[10px] font-mono text-[#475569]">
                              Ref: {sr.invoiceNumber}
                            </div>
                          )}
                          {sr.createdByName && (
                            <div className="text-[10px] text-[#475569] mt-0.5">
                              By: {sr.createdByName} ({sr.createdByRole || 'Staff'})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                          {sr.date}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{sr.customerName}</div>
                          {sr.customerPhone && (
                            <div className="text-[11px] font-mono text-[#475569]">
                              {sr.customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-medium text-[#0F172A] truncate">{sr.itemName}</div>
                          {sr.imei && (
                            <div className="text-[10px] font-mono text-indigo-600 mt-0.5">
                              IMEI: {sr.imei}
                            </div>
                          )}
                          <div className="text-[10px] text-[#475569] mt-0.5">
                            Reason: {sr.reason}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            {formatSettlementModeLabel(sr.refundMode)}
                            {sr.bankName ? ` (${sr.bankName})` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-rose-600 tabular-nums">
                          {shopSettings.currencySymbol}
                          {sr.refundAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewSaleReturn(sr)}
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
        title="Delete Sale Invoice"
        itemLabel={deleteTarget ? `${deleteTarget.invoiceNumber} (${deleteTarget.customerName})` : ''}
        warningText="This permanently removes the sale invoice record."
        details={
          deleteTarget
            ? [
                { label: 'Date', value: deleteTarget.date },
                {
                  label: 'Grand Total',
                  value: `${shopSettings.currencySymbol}${deleteTarget.grandTotal.toLocaleString()}`
                },
                { label: 'Payment Mode', value: deleteTarget.paymentMethod }
              ]
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deleteInvoice(deleteTarget.id);
            if (!res.ok) {
              setActionError(res.error || 'Could not delete invoice.');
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
