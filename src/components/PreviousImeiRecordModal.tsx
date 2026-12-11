import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Barcode,
  Calendar,
  FileCheck2,
  Repeat,
  Smartphone,
  Truck,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  buildCompleteImeiLifecycle,
  ImeiHistoryMatchResult
} from '../utils/imeiAndCustomerHistoryHelpers';
import {
  getDeviceIdentifiers,
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory
} from '../utils/categoryHelpers';
import { hasSellerVerificationData } from '../utils/sellerVerificationHelpers';
import { ImeiLifecycleTimeline } from './ImeiLifecycleTimeline';

interface PreviousImeiRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: ImeiHistoryMatchResult | null;
  queriedCode?: string;
}

export const PreviousImeiRecordModal: React.FC<PreviousImeiRecordModalProps> = ({
  isOpen,
  onClose,
  match,
  queriedCode
}) => {
  const {
    devices,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    warrantyClaims,
    repairs,
    hasPermission,
    shopSettings
  } = useInventory();
  const cur = shopSettings.currencySymbol;
  const canViewCost = hasPermission('viewCostAndProfit');

  const activeIdentifier = queriedCode || match?.normalizedCode || '';

  const lifecycle = useMemo(() => {
    if (!isOpen || !activeIdentifier) return null;
    return buildCompleteImeiLifecycle(activeIdentifier, {
      devices,
      invoices,
      purchaseBills,
      saleReturns,
      purchaseReturns,
      warrantyClaims,
      repairs
    });
  }, [
    isOpen,
    activeIdentifier,
    devices,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    warrantyClaims,
    repairs
  ]);

  if (!isOpen || !match || !match.hasMatch) return null;

  const isDanger = match.severity === 'danger';

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDanger ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isDanger
                  ? 'bg-rose-100 text-rose-700 border-rose-300'
                  : 'bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Previous System Record Found
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    isDanger
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {match.primaryStatusLabel}
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#475569] truncate mt-0.5 flex items-center gap-1">
                <Barcode className="w-3 h-3 shrink-0" />
                <span>Identifier: {activeIdentifier}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close record preview"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-white/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Summary Banner */}
          <div
            className={`p-3 rounded-xl border ${
              isDanger
                ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}
          >
            <div className="font-bold text-xs">{match.headline}</div>
            {match.detailLine && (
              <div className="text-[11px] mt-0.5 opacity-90">{match.detailLine}</div>
            )}
          </div>

          {/* 1. Inventory Device Records */}
          {match.matchedDevices.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                <span>Inventory Unit Record ({match.matchedDevices.length})</span>
              </div>

              {match.matchedDevices.map((dev) => {
                const cat = resolveDeviceCategory(dev);
                const catMeta = PRODUCT_CATEGORY_META[cat];
                const idInfo = getDeviceIdentifiers(dev);
                const hasVerif = hasSellerVerificationData(dev);

                return (
                  <div
                    key={dev.id}
                    className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-[#0F172A]">
                            {dev.brand} {dev.modelName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${catMeta.badgeClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                          {dev.isTradeIn && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                              <Repeat className="w-2.5 h-2.5" />
                              Trade-In Stock
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#475569] mt-0.5">
                          {dev.variant} · {dev.color} · {dev.condition}
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          dev.status === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : dev.status === 'Sold'
                            ? 'bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {dev.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 bg-white rounded-lg border border-[#E2E8F0] break-all">
                        <span className="text-[#475569]">{idInfo.primaryLabel}: </span>
                        <span className="font-mono font-bold text-indigo-700">
                          {idInfo.primaryValue}
                        </span>
                        {idInfo.secondaryValue && (
                          <div className="mt-0.5">
                            <span className="text-[#475569]">{idInfo.secondaryLabel}: </span>
                            <span className="font-mono font-semibold text-[#0F172A]">
                              {idInfo.secondaryValue}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-[#E2E8F0] space-y-0.5">
                        <div className="flex items-center gap-1 text-[#475569]">
                          <Calendar className="w-3 h-3" />
                          <span>Purchased:</span>
                          <span className="font-mono font-semibold text-[#0F172A]">
                            {dev.purchaseDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[#475569] truncate">
                          <Truck className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            From: <strong className="text-[#0F172A]">{dev.supplierName || '—'}</strong>
                          </span>
                        </div>
                        {dev.purchaseBillNumber && (
                          <div className="text-[10px] text-[#475569] font-mono">
                            Bill #{dev.purchaseBillNumber}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] text-[11px]">
                      <div className="flex flex-wrap items-center gap-3">
                        {canViewCost && (
                          <span>
                            Cost:{' '}
                            <strong className="font-mono text-[#0F172A] tabular-nums">
                              {cur}
                              {dev.purchaseCost.toLocaleString()}
                            </strong>
                          </span>
                        )}
                        <span>
                          Sale Price:{' '}
                          <strong className="font-mono text-indigo-700 tabular-nums">
                            {cur}
                            {dev.sellingPrice.toLocaleString()}
                          </strong>
                        </span>
                      </div>
                      {dev.soldDate && (
                        <div className="font-mono text-rose-700 font-semibold">
                          Sold on {dev.soldDate}
                          {dev.soldInvoiceId ? ` · ${dev.soldInvoiceId}` : ''}
                        </div>
                      )}
                    </div>

                    {dev.notes && (
                      <div className="px-2.5 py-1.5 bg-white rounded-lg border border-[#E2E8F0] text-[11px] text-[#475569]">
                        <span className="font-semibold text-[#0F172A]">Notes:</span> {dev.notes}
                      </div>
                    )}

                    {/* Seller Verification & Affidavit if recorded */}
                    {hasVerif && dev.sellerVerification && (
                      <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-900">
                          <span className="flex items-center gap-1.5">
                            <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Seller Verification &amp; Ownership Record</span>
                          </span>
                          {dev.sellerVerification.affidavitConfirmed && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">
                              Affidavit Signed
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-[#475569]">Seller: </span>
                            <strong className="text-[#0F172A]">
                              {dev.sellerVerification.sellerName}
                            </strong>
                          </div>
                          {dev.sellerVerification.sellerPhone && (
                            <div className="font-mono">
                              <span className="text-[#475569]">Phone: </span>
                              <strong className="text-[#0F172A]">
                                {dev.sellerVerification.sellerPhone}
                              </strong>
                            </div>
                          )}
                          {dev.sellerVerification.sellerCnic && (
                            <div className="font-mono">
                              <span className="text-[#475569]">CNIC: </span>
                              <strong className="text-[#0F172A]">
                                {dev.sellerVerification.sellerCnic}
                              </strong>
                            </div>
                          )}
                        </div>
                        {(dev.sellerVerification.cnicFrontPhoto ||
                          dev.sellerVerification.cnicBackPhoto ||
                          dev.sellerVerification.customerPhoto) && (
                          <div className="grid grid-cols-3 gap-2 pt-1">
                            {dev.sellerVerification.cnicFrontPhoto && (
                              <div>
                                <div className="text-[9px] text-[#475569] mb-0.5">CNIC Front</div>
                                <img
                                  src={dev.sellerVerification.cnicFrontPhoto}
                                  alt="CNIC Front"
                                  className="w-full h-16 object-cover rounded border border-[#E2E8F0]"
                                />
                              </div>
                            )}
                            {dev.sellerVerification.cnicBackPhoto && (
                              <div>
                                <div className="text-[9px] text-[#475569] mb-0.5">CNIC Back</div>
                                <img
                                  src={dev.sellerVerification.cnicBackPhoto}
                                  alt="CNIC Back"
                                  className="w-full h-16 object-cover rounded border border-[#E2E8F0]"
                                />
                              </div>
                            )}
                            {dev.sellerVerification.customerPhoto && (
                              <div>
                                <div className="text-[9px] text-[#475569] mb-0.5">Seller Photo</div>
                                <img
                                  src={dev.sellerVerification.customerPhoto}
                                  alt="Seller Photo"
                                  className="w-full h-16 object-cover rounded border border-[#E2E8F0]"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Complete Chronological Multi-Cycle Timeline */}
          {lifecycle && lifecycle.events.length > 0 && (
            <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <ImeiLifecycleTimeline
                lifecycle={lifecycle}
                currencySymbol={cur}
                canViewCost={canViewCost}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white rounded-lg text-xs font-bold"
          >
            Close Record Preview
          </button>
        </div>
      </div>
    </div>
  );
};
