import React, { useState } from 'react';
import {
  X,
  Printer,
  FileCheck2,
  ShieldCheck,
  User,
  Phone,
  CreditCard,
  Smartphone,
  Camera,
  CheckCircle2,
  AlertCircle,
  MessageCircle
} from 'lucide-react';
import { DeviceItem } from '../types/inventory';
import { useInventory } from '../context/InventoryContext';
import { getDeviceIdentifiers } from '../utils/categoryHelpers';
import { buildDefaultTradeInAffidavitText } from '../utils/sellerVerificationHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { buildTradeInAffidavitWhatsAppMessage } from '../utils/whatsappMessageHelpers';

interface SellerVerificationModalProps {
  device: DeviceItem | null;
  onClose: () => void;
}

export const SellerVerificationModal: React.FC<SellerVerificationModalProps> = ({
  device,
  onClose
}) => {
  const { invoices, hasPermission, shopSettings } = useInventory();
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  if (!device) return null;

  const canViewCostAndProfit = hasPermission('viewCostAndProfit');
  const sv = device.sellerVerification;
  const ids = getDeviceIdentifiers(device);
  const sellerName =
    sv?.sellerName ||
    device.tradeInCustomerName ||
    device.supplierName?.replace(/^Trade-In:\s*/i, '') ||
    'Not Recorded';
  const sellerPhone = sv?.sellerPhone || device.sellerPhone || 'Not Recorded';
  const sellerCnic = sv?.sellerCnic || device.sellerCnic || 'Not Recorded';

  const soldInvoice = device.soldInvoiceId
    ? invoices.find((inv) => inv.invoiceNumber === device.soldInvoiceId)
    : undefined;
  const soldLine = soldInvoice?.items.find(
    (it) =>
      it.itemId === device.id ||
      (it.imei && it.imei.toLowerCase() === device.imei1.toLowerCase())
  );
  const actualSalePrice =
    device.status === 'Sold' && soldLine
      ? soldLine.quantity > 0
        ? soldLine.total / soldLine.quantity
        : soldLine.unitPrice
      : device.sellingPrice;
  const profit = +(actualSalePrice - device.purchaseCost).toFixed(2);
  const profitPct =
    device.purchaseCost > 0 ? Math.round((profit / device.purchaseCost) * 100) : 0;

  const affidavitText =
    sv?.affidavitText?.trim() ||
    buildDefaultTradeInAffidavitText({
      shopName: shopSettings.shopName,
      sellerName,
      sellerCnic: sellerCnic !== 'Not Recorded' ? sellerCnic : '',
      sellerPhone: sellerPhone !== 'Not Recorded' ? sellerPhone : '',
      brand: device.brand,
      modelName: device.modelName,
      imei1: ids.primaryValue,
      tradeInValue: device.purchaseCost,
      currencySymbol: shopSettings.currencySymbol
    });

  const whatsappAffidavitMessage = buildTradeInAffidavitWhatsAppMessage(
    {
      mode: device.isTradeIn ? 'trade_in' : 'used_purchase',
      referenceLabel: device.tradeInInvoiceId
        ? `Invoice #${device.tradeInInvoiceId}`
        : device.purchaseBillNumber
        ? `Bill #${device.purchaseBillNumber}`
        : undefined,
      date: device.purchaseDate,
      sellerName,
      sellerPhone: sellerPhone !== 'Not Recorded' ? sellerPhone : '',
      sellerCnic: sellerCnic !== 'Not Recorded' ? sellerCnic : '',
      brand: device.brand,
      modelName: device.modelName,
      variant: device.variant,
      color: device.color,
      condition: device.condition,
      imei1: ids.primaryValue,
      imei2: ids.secondaryValue,
      agreedValue: device.purchaseCost,
      affidavitText,
      affidavitConfirmed: sv?.affidavitConfirmed,
      affidavitSignedName: sv?.affidavitSignedName || sellerName,
      notes: device.notes
    },
    shopSettings
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-3xl w-full sm:my-4 flex flex-col shadow-2xl overflow-hidden max-h-[94dvh] pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Modal Header (No Print) */}
        <div className="no-print px-4 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Seller Verification &amp; Ownership Affidavit
              </h3>
              <p className="text-[11px] text-[#475569] truncate">
                {device.brand} {device.modelName} · {ids.primaryLabel}: {ids.primaryValue}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsWhatsAppOpen(true)}
              className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Affidavit</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg"
              aria-label="Close Seller Verification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Content */}
        <div className="overflow-y-auto flex-1 p-4 sm:p-6 bg-slate-100 print:p-0 print:bg-white">
          <div className="printable-area bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5 text-xs text-slate-800 print:border-0 print:rounded-none">
            {/* Store & Document Heading */}
            <div className="flex flex-col sm:flex-row justify-between gap-3 pb-4 border-b-2 border-slate-800">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  {shopSettings.shopName}
                </h1>
                {shopSettings.address && (
                  <p className="text-[11px] text-slate-600 mt-0.5">{shopSettings.address}</p>
                )}
                {shopSettings.phone && (
                  <p className="text-[11px] font-mono text-slate-600">
                    Tel: {shopSettings.phone}
                  </p>
                )}
              </div>
              <div className="sm:text-right">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[11px] uppercase tracking-wider">
                  {device.isTradeIn ? 'Trade-In Used Unit' : 'Pre-Owned Purchase'}
                </span>
                <div className="text-xs font-bold text-slate-900 mt-1.5">
                  SELLER VERIFICATION &amp; AFFIDAVIT
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Acquired: {device.purchaseDate}
                  {device.tradeInInvoiceId
                    ? ` · Ref: ${device.tradeInInvoiceId}`
                    : device.purchaseBillNumber
                    ? ` · Bill: ${device.purchaseBillNumber}`
                    : ''}
                </div>
              </div>
            </div>

            {/* Seller & Device Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Seller / Customer Identity
                </div>
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <User className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{sellerName}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 font-mono">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>CNIC: {sellerCnic}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Phone: {sellerPhone}</span>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Device &amp; Re-Sale Valuation
                </div>
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>
                    {device.brand} {device.modelName} ({device.variant} · {device.color})
                  </span>
                </div>
                <div className="font-mono text-indigo-700 font-bold">
                  {ids.primaryLabel}: {ids.primaryValue}
                  {ids.secondaryValue ? ` · ${ids.secondaryLabel}: ${ids.secondaryValue}` : ''}
                </div>
                <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                  <span>Condition: {device.condition}</span>
                  {device.batteryHealth !== undefined && (
                    <span>Battery: {device.batteryHealth}%</span>
                  )}
                  <span>Box: {device.boxIncluded ? 'Yes' : 'No'}</span>
                  <span>Charger: {device.chargerIncluded ? 'Yes' : 'No'}</span>
                </div>
              </div>
            </div>

            {/* Trade-In Cost & Profit Margin Tracking */}
            {canViewCostAndProfit && (
              <div className="grid grid-cols-3 gap-3 p-3.5 bg-indigo-50/50 border border-indigo-200 rounded-xl">
                <div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {device.isTradeIn ? 'Trade-In Value (Cost)' : 'Purchase Cost'}
                  </div>
                  <div className="font-mono font-bold text-sm text-slate-900 tabular-nums mt-0.5">
                    {shopSettings.currencySymbol}
                    {device.purchaseCost.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {device.status === 'Sold' ? 'Actual Resale Price' : 'Target Resale Price'}
                  </div>
                  <div className="font-mono font-bold text-sm text-indigo-700 tabular-nums mt-0.5">
                    {shopSettings.currencySymbol}
                    {actualSalePrice.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {device.status === 'Sold' ? 'Realized Profit Margin' : 'Projected Profit'}
                  </div>
                  <div
                    className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                      profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {profit >= 0 ? '+' : ''}
                    {shopSettings.currencySymbol}
                    {profit.toLocaleString()} ({profitPct}%)
                  </div>
                </div>
              </div>
            )}

            {/* Uploaded Photos (CNIC Front, CNIC Back, Customer Photo) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-indigo-600" />
                <span>Seller Identification &amp; CNIC Documents</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { label: 'CNIC Front Copy', src: sv?.cnicFrontPhoto },
                    { label: 'CNIC Back Copy', src: sv?.cnicBackPhoto },
                    { label: 'Seller / Customer Photo', src: sv?.customerPhoto }
                  ] as const
                ).map((item, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 flex flex-col gap-1.5"
                  >
                    <div className="text-[10px] font-bold text-slate-700">{item.label}</div>
                    {item.src ? (
                      <img
                        src={item.src}
                        alt={item.label}
                        className="w-full h-36 object-contain rounded-lg bg-white border border-slate-200"
                      />
                    ) : (
                      <div className="w-full h-36 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
                        Not Uploaded
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Legal Affidavit Declaration */}
            <div className="p-4 bg-slate-50 border border-slate-300 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>OWNERSHIP &amp; NON-STOLEN AFFIDAVIT DECLARATION</span>
                </div>
                {sv?.affidavitConfirmed ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" /> Verified &amp; Signed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                    <AlertCircle className="w-3 h-3" /> Pending Signature
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                {affidavitText}
              </p>
              {device.notes && (
                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                  <strong>Inspection Notes:</strong> {device.notes}
                </div>
              )}
            </div>

            {/* Print Signature Block */}
            <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-600">
              <div>
                <div className="font-bold text-slate-900">
                  Seller Signature: {sv?.affidavitSignedName || sellerName}
                </div>
                <div className="mt-6 border-t border-slate-400 pt-1 text-[11px]">
                  Seller Signature / Thumb Impression
                  {sv?.affidavitSignedAt
                    ? ` · Signed ${new Date(sv.affidavitSignedAt).toLocaleString()}`
                    : ''}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="font-bold text-slate-900">{shopSettings.shopName}</div>
                <div className="mt-6 border-t border-slate-400 pt-1 text-[11px]">
                  Authorized Store Verification Officer
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title="WhatsApp Seller Affidavit Preview"
        subtitle={`${device.brand} ${device.modelName} · ${ids.primaryLabel}: ${ids.primaryValue}`}
        initialPhone={sellerPhone !== 'Not Recorded' ? sellerPhone : ''}
        initialMessage={whatsappAffidavitMessage}
        shopSettings={shopSettings}
      />
    </div>
  );
};
