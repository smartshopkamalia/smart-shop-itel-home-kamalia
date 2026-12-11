import React, { useState, useEffect } from 'react';
import { X, Headphones, Tv, Image as ImageIcon, Upload, Trash2 } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { AccessoryCategory } from '../types/inventory';
import {
  ACCESSORY_ONLY_CATEGORIES,
  HOME_APPLIANCE_BATCH_CATEGORIES
} from '../utils/categoryHelpers';
import { compressProductPhotoFile, sanitizeProductImageUrl } from '../utils/imageHelpers';

interface AddAccessoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddAccessoryModal: React.FC<AddAccessoryModalProps> = ({ isOpen, onClose }) => {
  const { addAccessory, shopSettings } = useInventory();

  const [productCategory, setProductCategory] = useState<'accessory' | 'home_appliance'>('accessory');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('Itel');
  const [category, setCategory] = useState<AccessoryCategory>('Chargers & Cables');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [compatibleModels, setCompatibleModels] = useState('Universal');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [minReorderLevel, setMinReorderLevel] = useState('4');
  const [warrantyMonths, setWarrantyMonths] = useState('3');
  const [costPrice, setCostPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [retailPrice, setRetailPrice] = useState('');
  const [locationShelf, setLocationShelf] = useState('A-01');
  const [imageUrl, setImageUrl] = useState('');
  const [photoError, setPhotoError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDepartmentChange = (nextDept: 'accessory' | 'home_appliance') => {
    setProductCategory(nextDept);
    if (nextDept === 'home_appliance') {
      setCategory('Fans & Cooling');
      setWarrantyMonths('12');
      setBrand('Itel Home');
      setLocationShelf('Appliances');
    } else {
      setCategory('Chargers & Cables');
      setWarrantyMonths('3');
      setBrand('Anker');
      setLocationShelf('A-01');
    }
  };

  const categoryOptions =
    productCategory === 'home_appliance'
      ? HOME_APPLIANCE_BATCH_CATEGORIES
      : ACCESSORY_ONLY_CATEGORIES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !costPrice || !retailPrice) return;

    const generatedSku =
      sku.trim() || `${brand.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
    const generatedBarcode =
      barcode.trim() || `${Math.floor(100000000000 + Math.random() * 900000000000)}`;
    const parsedWarranty = parseInt(warrantyMonths, 10);

    const parsedWholesale = parseFloat(wholesalePrice);
    addAccessory({
      name: name.trim(),
      brand: brand.trim(),
      productCategory,
      category,
      sku: generatedSku,
      barcode: generatedBarcode,
      compatibleModels: compatibleModels.trim() || 'Universal',
      stockQuantity: parseInt(stockQuantity) || 0,
      minReorderLevel: parseInt(minReorderLevel) || 3,
      costPrice: parseFloat(costPrice),
      wholesalePrice: !isNaN(parsedWholesale) && parsedWholesale > 0 ? parsedWholesale : undefined,
      retailPrice: parseFloat(retailPrice),
      warrantyMonths: !isNaN(parsedWarranty) && parsedWarranty >= 0 ? parsedWarranty : 3,
      locationShelf: locationShelf.trim() || 'A-01',
      imageUrl: sanitizeProductImageUrl(imageUrl) || undefined
    });

    setImageUrl('');
    setPhotoError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Workspace Header */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            {productCategory === 'home_appliance' ? (
              <Tv className="w-4 h-4" />
            ) : (
              <Headphones className="w-4 h-4" />
            )}
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            {productCategory === 'home_appliance'
              ? 'Add Batch Home Appliance'
              : 'Add Accessory / Gadget'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close & Return to Dashboard (Esc)"
          className="min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3 py-2 sm:py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close / Dashboard</span>
          <span className="sm:hidden">Close</span>
        </button>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col text-xs">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-8">
          <div className="max-w-3xl mx-auto bg-white border border-[#E2E8F0] rounded-xl p-5 md:p-6 shadow-sm space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                Add Quantity-Tracked Product
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Register accessories, smart gadgets, or non-serialized home appliances by SKU &amp; quantity
              </p>
            </div>

            {/* Department Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDepartmentChange('accessory')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-colors ${
                  productCategory === 'accessory'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-800 font-semibold'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">Accessories &amp; Smart Gadgets</div>
                  <div className="text-[10px] opacity-75">Chargers, Cases, Audio, Spare Parts</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleDepartmentChange('home_appliance')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-colors ${
                  productCategory === 'home_appliance'
                    ? 'bg-amber-50 border-amber-500 text-amber-900 font-semibold'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Tv className="w-4 h-4 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">Home Appliances (Batch Qty)</div>
                  <div className="text-[10px] opacity-75">Fans, Kitchen, Smart Home Items</div>
                </div>
              </button>
            </div>

            <div>
              <label className="block text-[#475569] font-medium mb-1">Item Title / Model *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  productCategory === 'home_appliance'
                    ? 'e.g. Pak Fan 56" Deluxe or Itel Electric Kettle 1.8L'
                    : 'e.g. 67W GaN Fast Charger or Itel TWS Earbuds'
                }
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Brand / Manufacturer</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Itel, Itel Home, Anker, Pak Fan"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">Sub-Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AccessoryCategory)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  {categoryOptions.map((catOpt) => (
                    <option key={catOpt} value={catOpt}>
                      {catOpt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">SKU Code (Optional)</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Auto-generated if empty"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Barcode / EAN (Optional)</label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Auto-generated if empty"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  {productCategory === 'home_appliance'
                    ? 'Spec / Wattage / Size'
                    : 'Compatible Device Models'}
                </label>
                <input
                  type="text"
                  value={compatibleModels}
                  onChange={(e) => setCompatibleModels(e.target.value)}
                  placeholder={
                    productCategory === 'home_appliance'
                      ? 'e.g. 220V 1500W, Copper Winding'
                      : 'e.g. iPhone 16 Pro, Itel, Universal'
                  }
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">Warranty (Months)</label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Initial Stock Units</label>
                <input
                  type="number"
                  min="0"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Min Reorder Alert Level</label>
                <input
                  type="number"
                  min="1"
                  value={minReorderLevel}
                  onChange={(e) => setMinReorderLevel(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[#475569] font-medium mb-1">Shelf / Zone Location</label>
                <input
                  type="text"
                  value={locationShelf}
                  onChange={(e) => setLocationShelf(e.target.value)}
                  placeholder="e.g. A-02"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Cost Price ({shopSettings.currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="1500"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Wholesale Price ({shopSettings.currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  placeholder="1850"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Retail Selling Price ({shopSettings.currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value)}
                  placeholder="2200"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Product Photo (Optional — for Wholesale Catalog PDF)</span>
                </span>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setPhotoError('');
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
                {sanitizeProductImageUrl(imageUrl) && (
                  <img
                    src={sanitizeProductImageUrl(imageUrl)}
                    alt={name || 'Accessory'}
                    referrerPolicy="no-referrer"
                    onError={() => setImageUrl('')}
                    className="w-14 h-14 rounded-lg object-contain bg-white border border-[#E2E8F0] p-1 shrink-0"
                  />
                )}
                <div className="flex-1 w-full flex flex-col sm:flex-row gap-2">
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg cursor-pointer font-semibold whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setPhotoError('');
                        try {
                          const compressed = await compressProductPhotoFile(file);
                          setImageUrl(compressed);
                        } catch (err) {
                          setPhotoError(err instanceof Error ? err.message : 'Unable to load photo.');
                        }
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onChange={(e) => {
                      setPhotoError('');
                      setImageUrl(e.target.value);
                    }}
                    placeholder={
                      imageUrl.startsWith('data:')
                        ? 'Uploaded photo attached (paste URL to replace)'
                        : 'Or paste image URL (https://...)'
                    }
                    className="flex-1 bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              {photoError && <p className="text-[11px] text-rose-600 font-medium">{photoError}</p>}
            </div>
          </div>
        </div>

        {/* Pinned Bottom Action Footer */}
        <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-8 py-3 pb-safe">
          <div className="max-w-3xl mx-auto flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-slate-100 font-medium whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-5 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm whitespace-nowrap"
            >
              Save to Catalog
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
