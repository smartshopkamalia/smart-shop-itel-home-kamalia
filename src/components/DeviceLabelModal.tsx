import React from 'react';
import { X, Printer, Tag } from 'lucide-react';
import { DeviceItem } from '../types/inventory';
import { useInventory } from '../context/InventoryContext';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  getDeviceIdentifiers
} from '../utils/categoryHelpers';

interface DeviceLabelModalProps {
  device: DeviceItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export const DeviceLabelModal: React.FC<DeviceLabelModalProps> = ({
  device,
  isOpen,
  onClose
}) => {
  const { shopSettings } = useInventory();

  if (!isOpen || !device) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        <div className="no-print p-4 sm:p-5 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">Device Box Barcode Label</h3>
              <p className="text-xs text-[#475569] truncate">Formatted for 50mm x 30mm thermal label printers</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="Close label modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1">

        {/* Printable Label View */}
        {(() => {
          const cat = resolveDeviceCategory(device);
          const catMeta = PRODUCT_CATEGORY_META[cat];
          const idInfo = getDeviceIdentifiers(device);
          return (
            <div className="flex justify-center p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
              <div className="printable-area w-64 bg-white text-slate-900 p-3 rounded-md shadow border border-slate-300 font-mono text-[10px] leading-tight space-y-1.5 select-none">
                {/* Header */}
                <div className="flex justify-between items-center border-b border-slate-300 pb-1">
                  <span className="font-extrabold text-[11px] truncate tracking-tight">
                    {shopSettings.shopName}
                  </span>
                  <span className="text-[8px] px-1 bg-slate-200 font-bold rounded shrink-0">
                    {catMeta.shortLabel} · {device.condition}
                  </span>
                </div>

                {/* Model & Spec */}
                <div>
                  <div className="font-black text-xs text-slate-900 truncate">
                    {device.brand} {device.modelName}
                  </div>
                  <div className="text-[9px] text-slate-600 truncate">
                    {device.variant} · {device.color}
                  </div>
                </div>

                {/* Barcode Graphic */}
                <div className="py-1 text-center bg-slate-50 border border-slate-200 rounded p-1">
                  {/* Simulated barcode bars */}
                  <div className="h-9 flex items-center justify-center gap-[2px] overflow-hidden px-2">
                    {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 1, 3, 4, 2, 1, 3].map(
                      (weight, i) => (
                        <div
                          key={i}
                          className="bg-black h-full"
                          style={{ width: `${weight * 1.2}px` }}
                        />
                      )
                    )}
                  </div>
                  <div className="text-[9px] tracking-widest font-bold text-slate-800 mt-0.5 truncate">
                    {idInfo.primaryLabel}: {idInfo.primaryValue}
                  </div>
                </div>

                {/* Serial & Price */}
                <div className="flex justify-between items-end pt-1 border-t border-slate-300">
                  <div className="text-[8px] text-slate-500">
                    {idInfo.secondaryLabel && idInfo.secondaryValue && (
                      <div className="truncate max-w-[140px]">
                        {idInfo.secondaryLabel}: {idInfo.secondaryValue}
                      </div>
                    )}
                    <div>Warranty: {device.warrantyMonths}m</div>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] text-slate-500 block">PRICE</span>
                    <span className="text-sm font-black text-slate-900">
                      {shopSettings.currencySymbol}{device.sellingPrice.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        </div>

        {/* Modal Actions */}
        <div className="no-print p-4 sm:px-6 sm:py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] text-xs font-medium rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Thermal Label</span>
          </button>
        </div>
      </div>
    </div>
  );
};
