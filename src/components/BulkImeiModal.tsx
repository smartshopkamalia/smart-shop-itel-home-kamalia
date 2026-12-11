import React, { useState } from 'react';
import {
  X,
  PackagePlus,
  CheckCircle2,
  Wand2
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DeviceCondition } from '../types/inventory';

interface BulkImeiModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BulkImeiModal: React.FC<BulkImeiModalProps> = ({ isOpen, onClose }) => {
  const { bulkAddDevices, suppliers, shopSettings } = useInventory();

  const [brand, setBrand] = useState('Apple');
  const [modelName, setModelName] = useState('iPhone 16');
  const [variant, setVariant] = useState('128GB / Ultramarine');
  const [color, setColor] = useState('Ultramarine');
  const [condition] = useState<DeviceCondition>('Brand New');
  const [purchaseCost, setPurchaseCost] = useState('699.00');
  const [sellingPrice, setSellingPrice] = useState('829.00');
  const [warrantyMonths] = useState(12);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || 'SUP-01');
  const [rawImeis, setRawImeis] = useState('');

  if (!isOpen) return null;

  // Parse raw text into individual IMEI strings
  const parsedImeis = rawImeis
    .split(/[\n,; \t]+/)
    .map((s) => s.trim().replace(/\D/g, ''))
    .filter((s) => s.length >= 14 && s.length <= 16);

  const handleFillDemoImeis = () => {
    const demo = Array.from({ length: 5 }, () => {
      const p = '35984' + Math.floor(10000 + Math.random() * 90000);
      const s = Math.floor(100000 + Math.random() * 900000);
      return `${p}${s}`.slice(0, 15);
    }).join('\n');
    setRawImeis(demo);
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedImeis.length === 0 || !modelName.trim() || !purchaseCost || !sellingPrice) return;

    const supplierObj = suppliers.find((s) => s.id === supplierId);
    const costNum = parseFloat(purchaseCost);
    const sellNum = parseFloat(sellingPrice);
    const today = new Date().toISOString().split('T')[0];

    const deviceRecords = parsedImeis.map((imei) => ({
      brand,
      modelName: modelName.trim(),
      variant: variant.trim(),
      color: color.trim(),
      imei1: imei,
      condition,
      batteryHealth: 100,
      purchaseCost: costNum,
      sellingPrice: sellNum,
      status: 'In Stock' as const,
      supplierId,
      supplierName: supplierObj?.name,
      purchaseDate: today,
      warrantyMonths,
      barcode: imei.slice(-12),
      notes: `Batch inward carton receipt (${parsedImeis.length} units)`
    }));

    bulkAddDevices(deviceRecords);
    onClose();
  };

  const costNum = parseFloat(purchaseCost) || 0;
  const totalBatchCost = costNum * parsedImeis.length;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl sm:my-8 max-h-[92dvh] flex flex-col overflow-hidden pb-safe">
        {/* Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">Bulk IMEI Smartphone Inwarding</h3>
              <p className="text-xs text-[#475569] truncate">
                Inward multi-unit master cartons by pasting scanner / invoice IMEIs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="Close bulk inwarding modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleBulkSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Common Batch Specs */}
          <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3">
            <span className="font-semibold text-[#0F172A] block">Batch Product Specifications</span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Brand</label>
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                >
                  <option value="Apple">Apple</option>
                  <option value="Samsung">Samsung</option>
                  <option value="Google">Google</option>
                  <option value="OnePlus">OnePlus</option>
                  <option value="Xiaomi">Xiaomi</option>
                  <option value="Motorola">Motorola</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#475569] font-medium mb-1">Model Name</label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="e.g. iPhone 16"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Variant</label>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  placeholder="e.g. 128GB / Ultramarine"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Color Finish</label>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. Ultramarine"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Unit Cost ({shopSettings.currencySymbol})</label>
                <input
                  type="number"
                  step="0.01"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Retail Price ({shopSettings.currencySymbol})</label>
                <input
                  type="number"
                  step="0.01"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Supplier</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Raw IMEI Input Area */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-semibold text-[#0F172A]">
                Paste / Scan IMEI List (One per line or comma-separated)
              </label>
              <button
                type="button"
                onClick={handleFillDemoImeis}
                className="text-[11px] text-emerald-600 hover:text-emerald-700 flex items-center gap-1 font-mono font-semibold"
              >
                <Wand2 className="w-3 h-3" /> Auto-fill 5 Valid Sample IMEIs
              </button>
            </div>

            <textarea
              rows={6}
              value={rawImeis}
              onChange={(e) => setRawImeis(e.target.value)}
              placeholder="358942110482910&#10;358942110482911&#10;358942110482912&#10;358942110482913..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 font-mono text-xs text-indigo-700 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />

            {/* Parsing validation banner */}
            <div className="flex items-center justify-between text-xs p-2.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    parsedImeis.length > 0 ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span className="font-medium text-[#475569]">
                  <strong className="text-[#0F172A] font-mono">{parsedImeis.length}</strong> Valid IMEIs
                  Detected
                </span>
              </div>

              {parsedImeis.length > 0 && (
                <div className="text-[#475569] font-mono text-[11px]">
                  Batch Capital: <strong className="text-[#0F172A]">{shopSettings.currencySymbol}{totalBatchCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-0 sm:py-2 bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={parsedImeis.length === 0}
              className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>Inward {parsedImeis.length} Phones to Stock</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
