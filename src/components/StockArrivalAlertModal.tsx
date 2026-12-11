import React from 'react';
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  MessageCircle,
  PackageCheck,
  Phone,
  ShoppingBag,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { buildWhatsAppShareUrl } from '../utils/businessHelpers';
import { buildDemandArrivalWhatsAppMessage } from '../utils/demandMatchingHelpers';

interface StockArrivalAlertModalProps {
  onOpenDemandList?: () => void;
}

export const StockArrivalAlertModal: React.FC<StockArrivalAlertModalProps> = ({
  onOpenDemandList
}) => {
  const {
    stockArrivalAlerts,
    isArrivalAlertModalOpen,
    closeArrivalAlertModal,
    dismissArrivalAlert,
    dismissAllArrivalAlerts,
    updateDemandStatus,
    shopSettings
  } = useInventory();

  if (!isArrivalAlertModalOpen || stockArrivalAlerts.length === 0) {
    return null;
  }

  const cur = shopSettings.currencySymbol;

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-emerald-400 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        {/* Alert Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-white animate-bounce" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  Stock Arrival Alert — Waiting Customers Matched!
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-white text-emerald-800 font-mono text-[11px] font-bold">
                  {stockArrivalAlerts.length} Match{stockArrivalAlerts.length === 1 ? '' : 'es'}
                </span>
              </div>
              <p className="text-xs text-emerald-50 mt-0.5">
                New stock has arrived that matches pending requests in your Customer Demand List. Notify these customers now!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeArrivalAlertModal}
            aria-label="Close alert modal"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Matched Customers List */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 bg-[#F8FAFC]">
          {stockArrivalAlerts.map((alert) => {
            const waText = buildDemandArrivalWhatsAppMessage({
              shopName: shopSettings.shopName,
              shopAddress: shopSettings.address,
              shopPhone: shopSettings.phone,
              customerName: alert.customerName,
              itemLabel: alert.arrivedItemName || alert.requestedItem,
              unitPrice: alert.arrivedUnitPrice,
              currencySymbol: cur
            });
            const waUrl = buildWhatsAppShareUrl(alert.customerPhone, waText);

            return (
              <div
                key={alert.id}
                className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">
                        {alert.customerName}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[#0F172A] font-mono text-xs font-semibold">
                        <Phone className="w-3 h-3 text-indigo-600" />
                        {alert.customerPhone}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      Requested:{' '}
                      <strong className="text-[#0F172A]">
                        {alert.requestedQuantity}x {alert.requestedItem}
                      </strong>{' '}
                      <span className="text-[11px] text-slate-400">
                        (Logged {alert.demandDate})
                      </span>
                    </div>
                    {alert.demandNotes && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
                        Note: {alert.demandNotes}
                      </div>
                    )}
                  </div>

                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 shrink-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>Stock Arrived ({alert.arrivedSource})</span>
                    </div>
                    <div className="text-xs font-bold text-emerald-950 mt-0.5">
                      {alert.arrivedItemName}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-800 mt-0.5">
                      +{alert.arrivedQty} unit{alert.arrivedQty === 1 ? '' : 's'} added
                      {alert.arrivedUnitPrice && alert.arrivedUnitPrice > 0
                        ? ` · ${cur}${alert.arrivedUnitPrice.toLocaleString()}`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* One-Tap Contact & Status Actions */}
                <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`tel:${alert.customerPhone.replace(/\s+/g, '')}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Call</span>
                    </a>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        updateDemandStatus(alert.demandId, 'Notified / Contacted')
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp &amp; Mark Notified</span>
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateDemandStatus(alert.demandId, 'Notified / Contacted')}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Contacted</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateDemandStatus(alert.demandId, 'Fulfilled / Sold')}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Fulfilled</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => dismissArrivalAlert(alert.id)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-slate-100"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {onOpenDemandList ? (
            <button
              type="button"
              onClick={() => {
                closeArrivalAlertModal();
                onOpenDemandList();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ClipboardList className="w-4 h-4" />
              <span>View Full Demand List</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={dismissAllArrivalAlerts}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#475569]"
            >
              Clear Alerts
            </button>
            <button
              type="button"
              onClick={closeArrivalAlertModal}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
