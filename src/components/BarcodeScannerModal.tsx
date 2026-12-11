import React, { useState } from 'react';
import {
  X,
  Barcode,
  CheckCircle2,
  ScanLine,
  Zap
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanResult: (code: string) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScanResult
}) => {
  const { devices, accessories } = useInventory();
  const [manualCode, setManualCode] = useState('');
  const [scannedFeedback, setScannedFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSimulateScan = (code: string) => {
    setScannedFeedback(`Beep! Scanned: ${code}`);
    setTimeout(() => {
      onScanResult(code);
      onClose();
    }, 600);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleSimulateScan(manualCode.trim());
  };

  // Sample items for quick test scanning
  const inStockPhones = devices.filter((d) => d.status === 'In Stock').slice(0, 3);
  const sampleAccs = accessories.slice(0, 3);

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <Barcode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">Barcode &amp; IMEI Rapid Scanner</h3>
              <p className="text-xs text-[#475569] truncate">Scan smartphone box barcodes or accessories</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Viewfinder Graphic with Laser Beam */}
          <div className="relative h-36 sm:h-44 bg-[#F8FAFC] rounded-xl border-2 border-dashed border-slate-300 overflow-hidden flex flex-col items-center justify-center p-4 select-none">
            {/* Laser Line Animation */}
            <div className="absolute inset-x-0 h-0.5 bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-bounce" />

            {/* Corner Guides */}
            <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-indigo-600" />
            <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-indigo-600" />
            <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-indigo-600" />
            <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-indigo-600" />

            {scannedFeedback ? (
              <div className="flex flex-col items-center gap-2 text-emerald-600 animate-pulse">
                <CheckCircle2 className="w-8 h-8" />
                <span className="font-mono text-sm font-bold">{scannedFeedback}</span>
              </div>
            ) : (
              <div className="text-center space-y-1">
                <ScanLine className="w-8 h-8 text-indigo-600 mx-auto opacity-80" />
                <p className="text-xs text-[#0F172A] font-semibold">Ready for Barcode Gun / Input</p>
                <p className="text-[11px] text-[#475569]">
                  Point hardware scanner or tap any sample barcode below
                </p>
              </div>
            )}
          </div>

          {/* Gun manual input */}
          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Type barcode or paste IMEI number..."
              className="flex-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 text-xs sm:text-sm text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
              autoFocus
            />
            <button
              type="submit"
              className="px-4 min-h-[44px] sm:min-h-0 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Scan</span>
            </button>
          </form>

          {/* Quick Test Barcode Pills */}
          <div className="space-y-2 pt-2 border-t border-[#E2E8F0] text-xs">
            <span className="text-[11px] font-semibold text-[#475569] block uppercase tracking-wide">
              Instant Test Barcodes (Tap to emulate scan):
            </span>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {inStockPhones.map((phone) => (
                <button
                  key={phone.id}
                  type="button"
                  onClick={() => handleSimulateScan(phone.imei1)}
                  className="w-full min-h-[44px] sm:min-h-0 p-2.5 sm:p-2 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-2 text-left transition-colors group"
                >
                  <div className="truncate">
                    <span className="text-[#0F172A] font-medium">{phone.brand} {phone.modelName}</span>
                    <span className="text-[10px] text-[#475569] ml-1.5">({phone.variant})</span>
                  </div>
                  <div className="font-mono text-[11px] text-indigo-600 font-semibold group-hover:text-indigo-700 shrink-0">
                    {phone.imei1}
                  </div>
                </button>
              ))}

              {sampleAccs.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => handleSimulateScan(acc.barcode)}
                  className="w-full min-h-[44px] sm:min-h-0 p-2.5 sm:p-2 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-2 text-left transition-colors group"
                >
                  <div className="truncate">
                    <span className="text-[#0F172A] font-medium">{acc.name}</span>
                  </div>
                  <div className="font-mono text-[11px] text-emerald-600 font-semibold group-hover:text-emerald-700 shrink-0">
                    {acc.barcode}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
