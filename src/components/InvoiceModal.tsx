import React, { useEffect, useState } from 'react';
import {
  X,
  Printer,
  FileText,
  Receipt,
  Smartphone,
  ShieldCheck,
  MessageCircle
} from 'lucide-react';
import { SaleInvoice } from '../types/inventory';
import { useInventory } from '../context/InventoryContext';
import { DEFAULT_PRINT_CONFIG } from '../data/initialData';
import {
  PRODUCT_CATEGORY_META,
  getSaleItemIdentifierLines
} from '../utils/categoryHelpers';
import {
  WhatsAppMessageTemplateOption,
  WhatsAppShareModal
} from './WhatsAppShareModal';
import {
  buildSaleInvoiceWhatsAppMessage,
  buildTradeInAffidavitWhatsAppMessage
} from '../utils/whatsappMessageHelpers';

interface InvoiceModalProps {
  invoice: SaleInvoice | null;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ invoice, onClose }) => {
  const { shopSettings } = useInventory();
  const rawPrintCfg = { ...DEFAULT_PRINT_CONFIG, ...(shopSettings.printConfig || {}) };
  const printCfg = {
    ...rawPrintCfg,
    invoiceHeaderTitle:
      rawPrintCfg.invoiceHeaderTitle?.trim() || DEFAULT_PRINT_CONFIG.invoiceHeaderTitle
  };
  const [printFormat, setPrintFormat] = useState<'a4' | 'thermal'>(printCfg.defaultFormat);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  useEffect(() => {
    setPrintFormat(printCfg.defaultFormat);
    setIsWhatsAppOpen(false);
  }, [invoice?.id, printCfg.defaultFormat]);

  if (!invoice) return null;

  const whatsappTemplates: WhatsAppMessageTemplateOption[] = [
    {
      id: 'sale_invoice',
      label: invoice.tradeInItems && invoice.tradeInItems.length > 0
        ? 'Sale Invoice + Trade-In Summary'
        : 'Sale Invoice Receipt',
      defaultPhone: invoice.customerPhone || '',
      message: buildSaleInvoiceWhatsAppMessage(invoice, shopSettings)
    },
    ...(invoice.tradeInItems || []).map((ti, idx) => ({
      id: `trade_in_affidavit_${idx}`,
      label:
        (invoice.tradeInItems?.length || 0) > 1
          ? `Trade-In Affidavit #${idx + 1} (${ti.modelName})`
          : 'Trade-In Affidavit',
      defaultPhone: ti.sellerVerification?.sellerPhone || invoice.customerPhone || '',
      message: buildTradeInAffidavitWhatsAppMessage(
        {
          mode: 'trade_in',
          referenceLabel: `Invoice #${invoice.invoiceNumber}`,
          date: invoice.date,
          sellerName: ti.sellerVerification?.sellerName || invoice.customerName,
          sellerPhone: ti.sellerVerification?.sellerPhone || invoice.customerPhone,
          sellerCnic: ti.sellerVerification?.sellerCnic,
          brand: ti.brand,
          modelName: ti.modelName,
          variant: ti.variant,
          color: ti.color,
          condition: ti.conditionGrade,
          imei1: ti.imei1,
          imei2: ti.imei2,
          agreedValue: ti.tradeInValue,
          affidavitText: ti.sellerVerification?.affidavitText,
          affidavitConfirmed: ti.sellerVerification?.affidavitConfirmed,
          affidavitSignedName: ti.sellerVerification?.affidavitSignedName,
          notes: ti.notes
        },
        shopSettings
      )
    }))
  ];

  const handlePrint = () => {
    window.print();
  };

  const termsLines = printCfg.termsAndConditions
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-3xl w-full sm:my-4 flex flex-col shadow-2xl overflow-hidden max-h-[94dvh] pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Modal Controls Bar (Hidden during print) */}
        <div className="no-print p-3 sm:p-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#0F172A] hidden sm:inline">Print Template:</span>
            <div className="flex items-center p-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setPrintFormat('a4')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-0 sm:py-1 text-xs font-medium rounded-md transition-colors ${
                  printFormat === 'a4'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Full (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('thermal')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-0 sm:py-1 text-xs font-medium rounded-md transition-colors ${
                  printFormat === 'thermal'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Thermal</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsWhatsAppOpen(true)}
              className="px-3.5 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Print Bill</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#F8FAFC] flex justify-center print:p-0 print:bg-white">
          {printFormat === 'a4' ? (
            /* Standard A4 Corporate Invoice Document */
            <div className="printable-area w-full max-w-2xl bg-white text-slate-900 p-4 sm:p-8 rounded-xl shadow-lg border border-slate-200 print:shadow-none print:border-0">
              {/* Header: Shop Info & Invoice Metadata */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b border-slate-200 pb-6">
                <div>
                  {shopSettings.headerText?.trim() && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 mb-0.5">
                      {shopSettings.headerText.trim()}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-indigo-700 font-extrabold text-xl tracking-tight">
                    <Smartphone className="w-6 h-6" />
                    <span>{shopSettings.shopName}</span>
                    {shopSettings.branchCode?.trim() && (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {shopSettings.branchCode.trim()}
                      </span>
                    )}
                  </div>
                  {printCfg.showTagline && shopSettings.tagline && (
                    <p className="text-xs text-slate-500 mt-1">{shopSettings.tagline}</p>
                  )}
                  {printCfg.showAddress && shopSettings.address && (
                    <p className="text-xs text-slate-600 mt-2 max-w-xs">{shopSettings.address}</p>
                  )}
                  {printCfg.showPhoneEmail && (
                    <p className="text-xs text-slate-600">
                      Phone: {shopSettings.phone}
                      {shopSettings.email ? ` · Email: ${shopSettings.email}` : ''}
                    </p>
                  )}
                  {printCfg.showTaxNumber && shopSettings.taxNumber && (
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      Tax / GST Reg: {shopSettings.taxNumber}
                    </p>
                  )}
                </div>

                <div className="sm:text-right">
                  <div className="text-2xl font-black text-slate-900 tracking-wider">
                    {printCfg.invoiceHeaderTitle || 'TAX INVOICE'}
                  </div>
                  <div className="font-mono font-bold text-sm text-indigo-600 mt-1">
                    {invoice.invoiceNumber}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Date: <strong className="text-slate-700 font-mono">{invoice.date}</strong>
                  </p>
                  <p className="text-xs text-slate-500">
                    Payment: <strong className="text-slate-700">{invoice.paymentMethod}</strong>
                  </p>
                  {invoice.paymentMethod === 'Split Payment' && invoice.paymentDetails && (
                    <p className="text-[11px] font-mono text-slate-600">
                      Cash: {shopSettings.currencySymbol}
                      {(invoice.paymentDetails.cashAmount ?? 0).toLocaleString()} ·{' '}
                      {invoice.paymentDetails.bankName || 'Bank'}: {shopSettings.currencySymbol}
                      {(
                        invoice.paymentDetails.bankAmount ??
                        invoice.paymentDetails.cardOrUpiAmount ??
                        0
                      ).toLocaleString()}
                    </p>
                  )}
                  {printCfg.showCreatedBy && (
                    <p className="text-[11px] text-slate-500">
                      Created By: {invoice.createdByName || invoice.cashierName}
                      {invoice.createdByRole ? ` (${invoice.createdByRole})` : ''}
                    </p>
                  )}
                </div>
              </div>

              {/* Billed To Customer */}
              <div className="my-5 p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex flex-col sm:flex-row justify-between gap-3 text-xs">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Customer Information
                  </span>
                  <div className="font-bold text-slate-900 text-sm mt-0.5">
                    {invoice.customerName}
                  </div>
                  {printCfg.showCustomerPhone && (
                    <div className="text-slate-600 font-mono mt-0.5">
                      Phone: {invoice.customerPhone}
                    </div>
                  )}
                  {printCfg.showCustomerEmail && invoice.customerEmail && (
                    <div className="text-slate-600">{invoice.customerEmail}</div>
                  )}
                </div>

                {printCfg.showCustomerGst && invoice.customerGst && (
                  <div className="sm:text-right">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Tax Reg / GSTIN
                    </span>
                    <div className="font-mono font-semibold text-slate-800 mt-0.5">
                      {invoice.customerGst}
                    </div>
                  </div>
                )}
              </div>

              {/* Items Table */}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-300 text-slate-600 font-bold uppercase text-[11px]">
                      <th className="py-2.5">
                        Item Description{printCfg.showIdentifiers ? ' & IMEI / Serial' : ''}
                      </th>
                      {printCfg.showWarrantyColumn && (
                        <th className="py-2.5 text-center">Warranty</th>
                      )}
                      <th className="py-2.5 text-center">Qty</th>
                      <th className="py-2.5 text-right">Unit Price</th>
                      {printCfg.showDiscountColumn && (
                        <th className="py-2.5 text-right">Discount</th>
                      )}
                      <th className="py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {invoice.items.map((item, idx) => {
                      const idLines = printCfg.showIdentifiers
                        ? getSaleItemIdentifierLines(item)
                        : [];
                      const catMeta = item.productCategory
                        ? PRODUCT_CATEGORY_META[item.productCategory]
                        : null;
                      return (
                        <tr key={idx} className="text-slate-800">
                          <td className="py-2.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900">{item.name}</span>
                              {catMeta && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                              )}
                            </div>
                            {idLines.map((line, lIdx) => (
                              <div
                                key={lIdx}
                                className="text-[11px] font-mono font-semibold text-indigo-700 mt-0.5"
                              >
                                {line.label}: {line.value}
                              </div>
                            ))}
                          </td>
                          {printCfg.showWarrantyColumn && (
                            <td className="py-2.5 text-center text-slate-600 font-mono">
                              {item.warrantyMonths ? `${item.warrantyMonths} Months` : 'N/A'}
                            </td>
                          )}
                          <td className="py-2.5 text-center font-mono font-semibold">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {shopSettings.currencySymbol}
                            {item.unitPrice.toFixed(2)}
                          </td>
                          {printCfg.showDiscountColumn && (
                            <td className="py-2.5 text-right font-mono text-slate-500 tabular-nums">
                              {item.discount > 0
                                ? `-${shopSettings.currencySymbol}${item.discount.toFixed(2)}`
                                : '—'}
                            </td>
                          )}
                          <td className="py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {shopSettings.currencySymbol}
                            {item.total.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary */}
              <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end">
                <div className="w-full sm:w-64 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {shopSettings.currencySymbol}
                      {invoice.subtotal.toFixed(2)}
                    </span>
                  </div>

                  {invoice.discountAmount > 0 && (
                    <div className="flex justify-between text-amber-600">
                      <span>Discount:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        -{shopSettings.currencySymbol}
                        {invoice.discountAmount.toFixed(2)}
                      </span>
                    </div>
                  )}

                  {printCfg.showTaxRow && (
                    <div className="flex justify-between">
                      <span>Tax ({invoice.taxRatePercent}%):</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {shopSettings.currencySymbol}
                        {invoice.taxAmount.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t-2 border-slate-800">
                    <span>Grand Total:</span>
                    <span className="font-mono text-indigo-700 text-lg tabular-nums">
                      {shopSettings.currencySymbol}
                      {invoice.grandTotal.toFixed(2)}
                    </span>
                  </div>

                  {printCfg.showTradeInDetails &&
                    invoice.tradeInTotal !== undefined &&
                    invoice.tradeInTotal > 0 && (
                      <>
                        <div className="flex justify-between text-amber-700 pt-1 font-semibold">
                          <span>
                            Trade-In Credit ({invoice.tradeInItems?.length || 1}):
                          </span>
                          <span className="font-mono tabular-nums">
                            -{shopSettings.currencySymbol}
                            {invoice.tradeInTotal.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-indigo-900 border-t border-slate-300 pt-1">
                          <span>Net Payable:</span>
                          <span className="font-mono tabular-nums">
                            {shopSettings.currencySymbol}
                            {(
                              invoice.netPayableAfterTradeIn ??
                              Math.max(0, invoice.grandTotal - invoice.tradeInTotal)
                            ).toFixed(2)}
                          </span>
                        </div>
                      </>
                    )}

                  {invoice.balanceDue !== undefined && invoice.balanceDue > 0 && (
                    <>
                      <div className="flex justify-between text-emerald-700 pt-1">
                        <span>Paid Now:</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {shopSettings.currencySymbol}
                          {(invoice.paidAmount ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-rose-700 font-bold">
                        <span>Balance Due (Ledger):</span>
                        <span className="font-mono tabular-nums">
                          {shopSettings.currencySymbol}
                          {invoice.balanceDue.toFixed(2)}
                        </span>
                      </div>
                      {invoice.dueDate && (
                        <div className="flex justify-between text-[11px] text-amber-700 font-semibold">
                          <span>Promise / Due Date:</span>
                          <span className="font-mono">{invoice.dueDate}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {printCfg.showTradeInDetails &&
                invoice.tradeInItems &&
                invoice.tradeInItems.length > 0 && (
                  <div className="mt-4 p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-1.5">
                    <div className="font-bold uppercase tracking-wider text-[10px]">
                      Trade-In / Exchanged Device(s) Accepted (Added to Used Stock)
                    </div>
                    {invoice.tradeInItems.map((ti, tIdx) => (
                      <div key={tIdx} className="space-y-0.5">
                        <div className="flex justify-between font-mono">
                          <span>
                            {ti.brand} {ti.modelName} ({ti.imei1})
                            {ti.conditionGrade ? ` · ${ti.conditionGrade}` : ''}
                          </span>
                          <span className="font-bold">
                            -{shopSettings.currencySymbol}
                            {ti.tradeInValue.toFixed(2)}
                          </span>
                        </div>
                        {ti.sellerVerification && (
                          <div className="text-[10px] text-amber-800">
                            Seller: {ti.sellerVerification.sellerName}
                            {ti.sellerVerification.sellerCnic
                              ? ` · CNIC: ${ti.sellerVerification.sellerCnic}`
                              : ''}
                            {ti.sellerVerification.affidavitConfirmed
                              ? ' · Ownership Affidavit Verified ✓'
                              : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

              {/* Warranty and Terms Clause */}
              {printCfg.showTermsAndConditions && termsLines.length > 0 && (
                <div className="mt-8 pt-4 border-t border-slate-200 text-[10px] text-slate-500 space-y-1">
                  <div className="flex items-center gap-1 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Warranty Terms &amp; Purchase Condition</span>
                  </div>
                  {termsLines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              )}

              {/* Authorized Signature */}
              {printCfg.showSignatures && (
                <div className="mt-8 pt-6 flex flex-col sm:flex-row justify-between gap-4 sm:items-end text-xs text-slate-500">
                  <div>
                    <p>Customer Signature: __________________</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-bold text-slate-800">{shopSettings.shopName}</p>
                    <p className="mt-4">Authorized Store Signatory</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* 80mm POS Thermal Slip */
            <div className="printable-area w-80 bg-white text-slate-900 p-4 rounded-lg shadow-lg font-mono text-[11px] leading-tight border border-slate-300">
              <div className="text-center pb-2 border-b border-dashed border-slate-400">
                {shopSettings.headerText?.trim() && (
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-700 mb-0.5">
                    {shopSettings.headerText.trim()}
                  </div>
                )}
                <div className="font-black text-sm">
                  {shopSettings.shopName}
                  {shopSettings.branchCode?.trim() ? ` (${shopSettings.branchCode.trim()})` : ''}
                </div>
                {printCfg.showPhoneEmail && (
                  <div className="text-[10px] text-slate-600">{shopSettings.phone}</div>
                )}
                {printCfg.showAddress && shopSettings.address && (
                  <div className="text-[9px] text-slate-500">{shopSettings.address}</div>
                )}
                {printCfg.showTaxNumber && shopSettings.taxNumber && (
                  <div className="text-[9px] text-slate-500">Tax Reg: {shopSettings.taxNumber}</div>
                )}
              </div>

              <div className="text-center font-black text-[11px] tracking-wider uppercase py-1 border-b border-dashed border-slate-400">
                {printCfg.invoiceHeaderTitle}
              </div>

              <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
                <div className="flex justify-between font-bold">
                  <span>BILL #{invoice.invoiceNumber}</span>
                  <span>{invoice.date}</span>
                </div>
                <div>Customer: {invoice.customerName}</div>
                {printCfg.showCustomerPhone && <div>Phone: {invoice.customerPhone}</div>}
                <div>Payment: {invoice.paymentMethod}</div>
                {invoice.paymentMethod === 'Split Payment' && invoice.paymentDetails && (
                  <div className="text-[9px] text-slate-600">
                    Cash: {shopSettings.currencySymbol}
                    {(invoice.paymentDetails.cashAmount ?? 0).toLocaleString()} +{' '}
                    {invoice.paymentDetails.bankName || 'Bank'}: {shopSettings.currencySymbol}
                    {(
                      invoice.paymentDetails.bankAmount ??
                      invoice.paymentDetails.cardOrUpiAmount ??
                      0
                    ).toLocaleString()}
                  </div>
                )}
                {printCfg.showCreatedBy && (
                  <div>
                    By: {invoice.createdByName || invoice.cashierName}
                    {invoice.createdByRole ? ` (${invoice.createdByRole})` : ''}
                  </div>
                )}
              </div>

              <div className="py-2 border-b border-dashed border-slate-400 space-y-2">
                {invoice.items.map((item, idx) => {
                  const idLines = printCfg.showIdentifiers
                    ? getSaleItemIdentifierLines(item)
                    : [];
                  return (
                    <div key={idx}>
                      <div className="font-bold text-[11px]">{item.name}</div>
                      {idLines.map((line, lIdx) => (
                        <div key={lIdx} className="text-[10px] font-semibold text-slate-700">
                          {line.label}: {line.value}
                        </div>
                      ))}
                      {printCfg.showWarrantyColumn && item.warrantyMonths > 0 && (
                        <div className="text-[9px] text-slate-600">
                          Warranty: {item.warrantyMonths} Months
                        </div>
                      )}
                      <div className="flex justify-between text-[10px] text-slate-600">
                        <span>
                          {item.quantity} x {shopSettings.currencySymbol}
                          {item.unitPrice.toFixed(2)}
                        </span>
                        <span className="font-bold text-slate-900">
                          {shopSettings.currencySymbol}
                          {item.total.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>
                    {shopSettings.currencySymbol}
                    {invoice.subtotal.toFixed(2)}
                  </span>
                </div>
                {invoice.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount:</span>
                    <span>
                      -{shopSettings.currencySymbol}
                      {invoice.discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                {printCfg.showTaxRow && (
                  <div className="flex justify-between">
                    <span>Tax ({invoice.taxRatePercent}%):</span>
                    <span>
                      {shopSettings.currencySymbol}
                      {invoice.taxAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-black text-sm pt-1 border-t border-slate-400">
                  <span>TOTAL:</span>
                  <span>
                    {shopSettings.currencySymbol}
                    {invoice.grandTotal.toFixed(2)}
                  </span>
                </div>
                {printCfg.showTradeInDetails &&
                  invoice.tradeInTotal !== undefined &&
                  invoice.tradeInTotal > 0 && (
                    <>
                      <div className="flex justify-between text-[10px]">
                        <span>Trade-In ({invoice.tradeInItems?.length || 1}):</span>
                        <span>
                          -{shopSettings.currencySymbol}
                          {invoice.tradeInTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between font-black text-xs border-t border-slate-400 pt-0.5">
                        <span>NET PAYABLE:</span>
                        <span>
                          {shopSettings.currencySymbol}
                          {(
                            invoice.netPayableAfterTradeIn ??
                            Math.max(0, invoice.grandTotal - invoice.tradeInTotal)
                          ).toFixed(2)}
                        </span>
                      </div>
                    </>
                  )}
                {invoice.balanceDue !== undefined && invoice.balanceDue > 0 && (
                  <>
                    <div className="flex justify-between text-[10px]">
                      <span>Paid:</span>
                      <span>
                        {shopSettings.currencySymbol}
                        {(invoice.paidAmount ?? 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[11px]">
                      <span>Balance Due:</span>
                      <span>
                        {shopSettings.currencySymbol}
                        {invoice.balanceDue.toFixed(2)}
                      </span>
                    </div>
                    {invoice.dueDate && (
                      <div className="flex justify-between text-[10px]">
                        <span>Due Date:</span>
                        <span>{invoice.dueDate}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="pt-3 text-center text-[9px] text-slate-600 space-y-1">
                {printCfg.showTermsAndConditions && (
                  <p>Retain bill for IMEI / Chassis / Serial warranty.</p>
                )}
                <p>{printCfg.footerNote || 'Thank you for shopping with us!'}</p>
                <div className="text-[8px] text-slate-400 mt-2">
                  *** {shopSettings.shopName.toUpperCase()} ***
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title={`WhatsApp Receipt — #${invoice.invoiceNumber}`}
        subtitle={`Customer: ${invoice.customerName}${invoice.customerPhone ? ` · ${invoice.customerPhone}` : ''}`}
        initialPhone={invoice.customerPhone || ''}
        templates={whatsappTemplates}
        shopSettings={shopSettings}
      />
    </div>
  );
};

