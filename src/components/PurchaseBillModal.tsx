import React, { useState } from 'react';
import {
  X,
  Printer,
  ShoppingBag,
  Smartphone,
  CheckCircle2,
  Package,
  ShieldCheck,
  FileCheck2,
  MessageCircle
} from 'lucide-react';
import { PurchaseBill } from '../types/inventory';
import { useInventory } from '../context/InventoryContext';
import { PRODUCT_CATEGORY_META } from '../utils/categoryHelpers';
import {
  WhatsAppMessageTemplateOption,
  WhatsAppShareModal
} from './WhatsAppShareModal';
import {
  buildPurchaseBillWhatsAppMessage,
  buildTradeInAffidavitWhatsAppMessage
} from '../utils/whatsappMessageHelpers';

interface PurchaseBillModalProps {
  bill: PurchaseBill | null;
  onClose: () => void;
}

export const PurchaseBillModal: React.FC<PurchaseBillModalProps> = ({ bill, onClose }) => {
  const { shopSettings, devices } = useInventory();
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  if (!bill) return null;

  const linkedUsedDevice =
    bill.stockType === 'used'
      ? devices.find(
          (d) =>
            (d.purchaseBillId === bill.id ||
              bill.items.some((it) => it.createdDeviceIds?.includes(d.id))) &&
            Boolean(d.sellerVerification)
        )
      : undefined;
  const sv = linkedUsedDevice?.sellerVerification || bill.sellerVerification;

  const firstItem = bill.items[0];
  const firstImei = firstItem
    ? firstItem.imeiEntries?.[0]?.imei1 || firstItem.imeis?.[0] || ''
    : '';
  const whatsappTemplates: WhatsAppMessageTemplateOption[] = [
    {
      id: 'purchase_bill',
      label: bill.stockType === 'used' ? 'Used Purchase Receipt' : 'Purchase Bill Receipt',
      defaultPhone: sv?.sellerPhone || bill.supplierPhone || '',
      message: buildPurchaseBillWhatsAppMessage(bill, shopSettings, sv)
    },
    ...(bill.stockType === 'used'
      ? [
          {
            id: 'used_affidavit',
            label: 'Used Phone Affidavit',
            defaultPhone: sv?.sellerPhone || bill.supplierPhone || '',
            message: buildTradeInAffidavitWhatsAppMessage(
              {
                mode: 'used_purchase',
                referenceLabel: `Bill #${bill.billNumber}`,
                date: bill.date,
                sellerName: sv?.sellerName || bill.supplierName,
                sellerPhone: sv?.sellerPhone || bill.supplierPhone,
                sellerCnic: sv?.sellerCnic || bill.sellerCnic,
                brand: firstItem?.brand || '',
                modelName: firstItem?.modelName || 'Used Phone',
                variant: firstItem?.variant,
                color: firstItem?.color,
                condition: firstItem?.condition,
                imei1: firstImei,
                agreedValue: bill.grandTotal,
                affidavitText: sv?.affidavitText,
                affidavitConfirmed: sv?.affidavitConfirmed,
                affidavitSignedName: sv?.affidavitSignedName,
                notes: bill.notes
              },
              shopSettings
            )
          }
        ]
      : [])
  ];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-3xl w-full sm:my-6 flex flex-col shadow-2xl overflow-hidden max-h-[94dvh] pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Modal Controls Bar (Hidden during print) */}
        <div className="no-print p-3 sm:p-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Purchase Bill #{bill.billNumber}
              </h3>
              <p className="text-[11px] text-[#475569] truncate">
                {bill.date} · {bill.supplierName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              <span className="hidden xs:inline sm:inline">Print Purchase Bill</span>
              <span className="xs:hidden sm:hidden">Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Close purchase bill"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Purchase Bill Document */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#F8FAFC] flex justify-center print:p-0 print:bg-white">
          <div className="printable-area w-full max-w-2xl bg-white text-slate-900 p-4 sm:p-8 rounded-xl shadow-lg border border-slate-200 print:shadow-none print:border-0">
            {/* Header */}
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
                <p className="text-xs text-slate-500 mt-1">{shopSettings.tagline}</p>
                <p className="text-xs text-slate-600 mt-2 max-w-xs">{shopSettings.address}</p>
                <p className="text-xs text-slate-600">
                  Phone: {shopSettings.phone}
                </p>
              </div>

              <div className="sm:text-right">
                <div className="text-2xl font-black text-slate-900 tracking-wider">
                  PURCHASE BILL
                </div>
                <div className="font-mono font-bold text-sm text-indigo-600 mt-1">
                  #{bill.billNumber}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Date: <strong className="text-slate-700 font-mono">{bill.date}</strong>
                </p>
                <p className="text-xs text-slate-500">
                  Stock Type:{' '}
                  <strong className="text-slate-800">
                    {bill.stockType === 'used' ? 'Used / Second-Hand' : 'New / Box-Packed'}
                  </strong>
                </p>
                {bill.createdByName && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Created By: {bill.createdByName}
                    {bill.createdByRole ? ` (${bill.createdByRole})` : ''}
                  </p>
                )}
              </div>
            </div>

            {/* Supplier / Seller Details */}
            <div className="my-5 p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex flex-col sm:flex-row justify-between gap-3 text-xs">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {bill.stockType === 'used' ? 'Used Phone Seller Details' : 'Supplier Details'}
                </span>
                <div className="font-bold text-slate-900 text-sm mt-0.5">
                  {bill.supplierName}
                </div>
                {bill.supplierPhone && (
                  <div className="text-slate-600 font-mono mt-0.5">
                    Phone: {bill.supplierPhone}
                  </div>
                )}
                {bill.sellerCnic && (
                  <div className="text-slate-600 font-mono">
                    CNIC: {bill.sellerCnic}
                  </div>
                )}
              </div>

              <div className="sm:text-right">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Settlement Status
                </span>
                <div className="mt-1">
                  {bill.remainingBalance <= 0 ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Fully Paid
                    </span>
                  ) : (
                    <span className="font-bold text-rose-700 font-mono">
                      Due: {shopSettings.currencySymbol}{bill.remainingBalance.toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Account:{' '}
                  {bill.paidAmount > 0
                    ? bill.paymentAccount === 'cash'
                      ? 'Cash in Hand'
                      : bill.bankName || 'Bank / Wallet'
                    : 'Credit (On Account)'}
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-2.5">Item & Specifications</th>
                    <th className="py-2.5 text-center">Qty</th>
                    <th className="py-2.5 text-right">Unit Cost</th>
                    <th className="py-2.5 text-right">Wholesale</th>
                    <th className="py-2.5 text-right">Retail Price</th>
                    <th className="py-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {bill.items.map((item) => {
                    const itemCat =
                      item.productCategory ||
                      (item.itemType === 'accessory' ? 'accessory' : 'mobile_phone');
                    const catMeta = PRODUCT_CATEGORY_META[itemCat];
                    return (
                    <tr key={item.id} className="text-slate-800 align-top">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">
                            {item.brand} {item.modelName}
                          </span>
                          <span
                            className={`inline-block px-1.5 py-0.2 rounded border text-[9px] font-semibold ${catMeta.badgeClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {item.variant} {item.color ? `· ${item.color}` : ''} · {item.condition}
                          {item.warrantyMonths > 0 && (
                            <span> · {item.warrantyMonths}m Warranty</span>
                          )}
                          {(item.schemePercent || 0) > 0 && itemCat === 'mobile_phone' && (
                            <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-semibold">
                              Scheme {item.schemePercent}%
                            </span>
                          )}
                        </div>
                        {bill.stockType === 'used' && item.itemType === 'device' && itemCat === 'mobile_phone' && (
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <Package className="w-3 h-3" />
                              {item.boxIncluded ? 'Box Included' : 'No Box'}
                            </span>
                            <span>·</span>
                            <span>{item.chargerIncluded ? 'Charger Included' : 'No Charger'}</span>
                            {item.batteryHealth !== undefined && (
                              <>
                                <span>·</span>
                                <span>Battery {item.batteryHealth}%</span>
                              </>
                            )}
                          </div>
                        )}
                        {((item.imeiEntries && item.imeiEntries.length > 0) ||
                          (item.imeis && item.imeis.length > 0)) && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.imeiEntries && item.imeiEntries.length > 0
                              ? item.imeiEntries.map((unit) => (
                                  <span
                                    key={unit.imei1}
                                    className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200"
                                  >
                                    {unit.chassisNumber
                                      ? unit.motorOrBatterySerial
                                        ? `Chassis: ${unit.chassisNumber} / Motor: ${unit.motorOrBatterySerial}`
                                        : `Chassis: ${unit.chassisNumber}`
                                      : unit.serialNumber
                                      ? `SN: ${unit.serialNumber}`
                                      : unit.imei2
                                      ? `${unit.imei1} / ${unit.imei2}`
                                      : unit.imei1}
                                  </span>
                                ))
                              : item.imeis.map((imei) => (
                                  <span
                                    key={imei}
                                    className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200"
                                  >
                                    {imei}
                                  </span>
                                ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-center font-mono font-semibold tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {shopSettings.currencySymbol}{item.unitCostPrice.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                        {item.suggestedWholesalePrice && item.suggestedWholesalePrice > 0
                          ? `${shopSettings.currencySymbol}${item.suggestedWholesalePrice.toLocaleString()}`
                          : '—'}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-500 tabular-nums">
                        {shopSettings.currencySymbol}{item.suggestedRetailPrice.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {shopSettings.currencySymbol}{item.lineTotal.toLocaleString()}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="mt-6 pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start gap-4">
              <div className="text-xs text-slate-500 max-w-xs">
                {bill.notes && (
                  <div>
                    <span className="font-semibold text-slate-700 block">Notes:</span>
                    <p className="mt-0.5">{bill.notes}</p>
                  </div>
                )}
              </div>

              <div className="w-full sm:w-64 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Subtotal ({bill.totalItems} units):</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {shopSettings.currencySymbol}{bill.subtotal.toLocaleString()}
                  </span>
                </div>

                {bill.discountReceived > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount Received:</span>
                    <span className="font-mono font-semibold tabular-nums">
                      -{shopSettings.currencySymbol}{bill.discountReceived.toLocaleString()}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t-2 border-slate-800">
                  <span>Grand Total:</span>
                  <span className="font-mono text-indigo-700 tabular-nums">
                    {shopSettings.currencySymbol}{bill.grandTotal.toLocaleString()}
                  </span>
                </div>

                <div className="flex justify-between text-emerald-700 pt-1">
                  <span>Paid Amount:</span>
                  <span className="font-mono font-bold tabular-nums">
                    {shopSettings.currencySymbol}{bill.paidAmount.toLocaleString()}
                  </span>
                </div>

                <div className="flex justify-between text-rose-700 font-bold">
                  <span>Balance Due (Ledger):</span>
                  <span className="font-mono tabular-nums">
                    {shopSettings.currencySymbol}{bill.remainingBalance.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Used Phone Seller Verification Photos & Affidavit (when stockType === 'used') */}
            {bill.stockType === 'used' && sv && (
              <div className="mt-6 p-4 bg-amber-50/50 border border-amber-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <FileCheck2 className="w-4 h-4 text-amber-700" />
                    <span>Used Phone Seller Verification &amp; Ownership Affidavit</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                      sv.affidavitConfirmed
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {sv.affidavitConfirmed ? 'Affidavit Signed & Verified' : 'Recorded'}
                  </span>
                </div>

                {(sv.cnicFrontPhoto || sv.cnicBackPhoto || sv.customerPhoto) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { label: 'CNIC Front Copy', src: sv.cnicFrontPhoto },
                      { label: 'CNIC Back Copy', src: sv.cnicBackPhoto },
                      { label: 'Seller Photo', src: sv.customerPhoto }
                    ].map((ph, idx) =>
                      ph.src ? (
                        <div
                          key={idx}
                          className="border border-slate-200 rounded-lg p-2 bg-white space-y-1"
                        >
                          <div className="text-[10px] font-bold text-slate-700">{ph.label}</div>
                          <img
                            src={ph.src}
                            alt={ph.label}
                            className="w-full h-28 object-contain rounded bg-slate-50 border border-slate-200"
                          />
                        </div>
                      ) : null
                    )}
                  </div>
                )}

                {sv.affidavitText && (
                  <p className="text-[11px] leading-relaxed text-slate-700 bg-white border border-slate-200 rounded-lg p-3 whitespace-pre-line">
                    {sv.affidavitText}
                  </p>
                )}

                {sv.affidavitSignedName && (
                  <div className="text-[11px] text-slate-600 font-semibold">
                    Signed By Seller: <span className="text-slate-900">{sv.affidavitSignedName}</span>
                    {sv.affidavitSignedAt
                      ? ` · ${new Date(sv.affidavitSignedAt).toLocaleString()}`
                      : ''}
                  </div>
                )}
              </div>
            )}

            {/* Signature */}
            <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row justify-between gap-4 sm:items-end text-xs text-slate-500">
              <div>
                <p>Supplier / Seller Signature: __________________</p>
              </div>
              <div className="sm:text-right">
                <p className="font-bold text-slate-800">{shopSettings.shopName}</p>
                <p className="mt-4">Authorized Receiver</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title={`WhatsApp Purchase Bill — #${bill.billNumber}`}
        subtitle={`${bill.stockType === 'used' ? 'Seller' : 'Supplier'}: ${bill.supplierName}`}
        initialPhone={sv?.sellerPhone || bill.supplierPhone || ''}
        templates={whatsappTemplates}
        shopSettings={shopSettings}
      />
    </div>
  );
};
