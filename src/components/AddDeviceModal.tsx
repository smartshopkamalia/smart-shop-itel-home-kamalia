import React, { useState, useEffect } from 'react';
import { X, Smartphone, Bike, Tv, CheckCircle2, Tag, ShieldCheck, Image as ImageIcon, Upload, Trash2 } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { ProductModel, UnitTrackedCategory } from '../types/inventory';
import { BrandSearchSelect } from './BrandSearchSelect';
import { PRODUCT_CATEGORY_META } from '../utils/categoryHelpers';
import { compressProductPhotoFile, sanitizeProductImageUrl } from '../utils/imageHelpers';

interface AddDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingModel?: ProductModel | null;
  onModelSaved?: (model: ProductModel) => void;
  initialCategory?: UnitTrackedCategory;
}

const PRESETS_BY_CATEGORY: Record<UnitTrackedCategory, string[]> = {
  mobile_phone: [
    '4GB/64GB',
    '4GB/128GB',
    '6GB/128GB',
    '8GB/128GB',
    '8GB/256GB',
    '12GB/256GB',
    '12GB/512GB',
    '16GB/1TB'
  ],
  ev_bike: [
    '48V 20Ah / 800W',
    '60V 20Ah / 1000W',
    '60V 32Ah / 1200W',
    '72V 32Ah / 1500W',
    '72V 38Ah / 2000W',
    'Standard'
  ],
  home_appliance: [
    '32" HD LED',
    '43" 4K Smart TV',
    '55" 4K UHD TV',
    '56" Ceiling Fan',
    '12 Cu Ft',
    '1.5 Ton Inverter',
    'Standard'
  ]
};

export const AddDeviceModal: React.FC<AddDeviceModalProps> = ({
  isOpen,
  onClose,
  editingModel = null,
  onModelSaved,
  initialCategory = 'mobile_phone'
}) => {
  const { addProductModel, updateProductModel, customBrands, shopSettings } = useInventory();

  const [productCategory, setProductCategory] = useState<UnitTrackedCategory>(initialCategory);
  const [brand, setBrand] = useState(customBrands[0] || 'Apple');
  const [modelName, setModelName] = useState('');
  const [variantPreset, setVariantPreset] = useState('8GB/256GB');
  const [customVariant, setCustomVariant] = useState('');
  const [color, setColor] = useState('');
  const [defaultPurchaseCost, setDefaultPurchaseCost] = useState('');
  const [defaultWholesalePrice, setDefaultWholesalePrice] = useState('');
  const [defaultSellingPrice, setDefaultSellingPrice] = useState('');
  const [defaultWarrantyMonths, setDefaultWarrantyMonths] = useState('12');
  const [requiresSerial, setRequiresSerial] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [photoError, setPhotoError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingModel) {
      const cat: UnitTrackedCategory = editingModel.productCategory || 'mobile_phone';
      setProductCategory(cat);
      setBrand(editingModel.brand);
      setModelName(editingModel.modelName);
      const presets = PRESETS_BY_CATEGORY[cat];
      if (presets.includes(editingModel.variant)) {
        setVariantPreset(editingModel.variant);
        setCustomVariant('');
      } else {
        setVariantPreset('custom');
        setCustomVariant(editingModel.variant);
      }
      setColor(editingModel.color);
      setDefaultPurchaseCost(
        editingModel.defaultPurchaseCost !== undefined
          ? editingModel.defaultPurchaseCost.toString()
          : ''
      );
      setDefaultWholesalePrice(
        editingModel.defaultWholesalePrice !== undefined
          ? editingModel.defaultWholesalePrice.toString()
          : ''
      );
      setDefaultSellingPrice(
        editingModel.defaultSellingPrice !== undefined
          ? editingModel.defaultSellingPrice.toString()
          : ''
      );
      setDefaultWarrantyMonths(
        String(
          editingModel.defaultWarrantyMonths ??
            PRODUCT_CATEGORY_META[cat].defaultWarrantyMonths
        )
      );
      setRequiresSerial(editingModel.requiresSerial ?? true);
      setImageUrl(editingModel.imageUrl || '');
      setPhotoError('');
    } else {
      const cat = initialCategory || 'mobile_phone';
      setProductCategory(cat);
      setBrand(
        cat === 'mobile_phone'
          ? customBrands[0] || 'Itel'
          : cat === 'ev_bike'
          ? 'Yadea'
          : 'Itel Home'
      );
      setModelName('');
      setVariantPreset(PRESETS_BY_CATEGORY[cat][0] || 'Standard');
      setCustomVariant('');
      setColor('');
      setDefaultPurchaseCost('');
      setDefaultWholesalePrice('');
      setDefaultSellingPrice('');
      setDefaultWarrantyMonths(String(PRODUCT_CATEGORY_META[cat].defaultWarrantyMonths));
      setRequiresSerial(true);
      setImageUrl('');
      setPhotoError('');
    }
  }, [isOpen, editingModel, initialCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCategorySwitch = (nextCat: UnitTrackedCategory) => {
    setProductCategory(nextCat);
    const presets = PRESETS_BY_CATEGORY[nextCat];
    setVariantPreset(nextCat === 'mobile_phone' ? '8GB/256GB' : presets[0]);
    setCustomVariant('');
    setDefaultWarrantyMonths(String(PRODUCT_CATEGORY_META[nextCat].defaultWarrantyMonths));
    if (!editingModel) {
      if (nextCat === 'ev_bike') setBrand('Yadea');
      else if (nextCat === 'home_appliance') setBrand('Itel Home');
      else setBrand(customBrands[0] || 'Itel');
    }
  };

  const activePresets = PRESETS_BY_CATEGORY[productCategory];
  const resolvedVariant =
    variantPreset === 'custom' ? customVariant.trim() || 'Standard' : variantPreset;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.trim() || !modelName.trim()) return;

    const costNum = parseFloat(defaultPurchaseCost);
    const wholesaleNum = parseFloat(defaultWholesalePrice);
    const sellNum = parseFloat(defaultSellingPrice);
    const warrantyNum = parseInt(defaultWarrantyMonths, 10);

    const payload: Omit<ProductModel, 'id' | 'createdAt'> = {
      productCategory,
      brand: brand.trim(),
      modelName: modelName.trim(),
      variant: resolvedVariant,
      color: color.trim() || 'Assorted',
      defaultPurchaseCost: !isNaN(costNum) && costNum > 0 ? costNum : undefined,
      defaultWholesalePrice: !isNaN(wholesaleNum) && wholesaleNum > 0 ? wholesaleNum : undefined,
      defaultSellingPrice: !isNaN(sellNum) && sellNum > 0 ? sellNum : undefined,
      defaultWarrantyMonths:
        !isNaN(warrantyNum) && warrantyNum >= 0
          ? warrantyNum
          : PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths,
      requiresSerial: productCategory === 'home_appliance' ? requiresSerial : true,
      imageUrl: sanitizeProductImageUrl(imageUrl) || undefined
    };

    if (editingModel) {
      updateProductModel(editingModel.id, payload);
      if (onModelSaved) {
        onModelSaved({ ...editingModel, ...payload });
      }
    } else {
      const created = addProductModel(payload);
      if (onModelSaved) {
        onModelSaved(created);
      }
    }

    onClose();
  };

  const CategoryIcon =
    productCategory === 'ev_bike'
      ? Bike
      : productCategory === 'home_appliance'
      ? Tv
      : Smartphone;

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Workspace Header */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            <CategoryIcon className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            {editingModel
              ? `Edit ${PRODUCT_CATEGORY_META[productCategory].shortLabel} Model`
              : `Add ${PRODUCT_CATEGORY_META[productCategory].shortLabel} Model`}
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
        {/* Scrollable Workspace Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-8">
          <div className="max-w-3xl mx-auto bg-white border border-[#E2E8F0] rounded-xl p-5 md:p-6 shadow-sm space-y-5">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                {editingModel
                  ? 'Edit Product Model (Catalog)'
                  : 'Add New Product Model (Catalog)'}
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Define product specs with 0 initial stock — IMEIs, Chassis #s, Serial #s &amp; Suppliers are entered in Purchase Bills
              </p>
            </div>

            {/* Product Category Selector */}
            <div>
              <label className="block text-[#475569] font-semibold mb-1.5">
                Product Category *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['mobile_phone', 'ev_bike', 'home_appliance'] as UnitTrackedCategory[]).map((cat) => {
                  const active = productCategory === cat;
                  const Icon = cat === 'ev_bike' ? Bike : cat === 'home_appliance' ? Tv : Smartphone;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategorySwitch(cat)}
                      className={`px-3 py-2.5 rounded-lg border text-left transition-colors flex items-center gap-2 ${
                        active
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-800 font-semibold'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                      <div>
                        <div className="text-xs font-semibold leading-tight">
                          {PRODUCT_CATEGORY_META[cat].label}
                        </div>
                        <div className="text-[10px] opacity-75">
                          {cat === 'mobile_phone'
                            ? 'IMEI 1 / IMEI 2'
                            : cat === 'ev_bike'
                            ? 'Chassis & Motor #'
                            : 'Serial # / Warranty'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Brand & Model Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[#475569] font-semibold mb-1.5">
                  Brand / Manufacturer *
                </label>
                <BrandSearchSelect value={brand} onChange={setBrand} />
              </div>

              <div>
                <label className="block text-[#475569] font-semibold mb-1.5">
                  Model Name *
                </label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder={
                    productCategory === 'ev_bike'
                      ? 'e.g. T5 Pro, E8S Electric, C3'
                      : productCategory === 'home_appliance'
                      ? 'e.g. Itel 43" Smart TV, Inverter AC'
                      : 'e.g. A70, Spark 20, Reno 14'
                  }
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            {/* Variant / Spec + Color / Finish */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[#475569] font-semibold mb-1.5">
                  {productCategory === 'ev_bike'
                    ? 'Battery / Motor Spec *'
                    : productCategory === 'home_appliance'
                    ? 'Size / Capacity / Spec *'
                    : 'Storage & Memory Variant *'}
                </label>
                <select
                  value={variantPreset}
                  onChange={(e) => setVariantPreset(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  {activePresets.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                  <option value="custom">+ Type Custom Spec...</option>
                </select>
                {variantPreset === 'custom' && (
                  <input
                    type="text"
                    value={customVariant}
                    onChange={(e) => setCustomVariant(e.target.value)}
                    placeholder={
                      productCategory === 'ev_bike'
                        ? 'e.g. 72V 26Ah Graphene'
                        : productCategory === 'home_appliance'
                        ? 'e.g. 50" QLED 4K'
                        : 'e.g. 6GB/64GB or 16GB/512GB'
                    }
                    className="mt-2 w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                    required
                  />
                )}
              </div>

              <div>
                <label className="block text-[#475569] font-semibold mb-1.5">
                  Color / Finish
                </label>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. Black, Midnight Blue, Silver, Pearl White"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Warranty & Serialized Tracking */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
              <div>
                <label className="block text-[#475569] font-semibold mb-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Default Warranty Period (Months)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={defaultWarrantyMonths}
                  onChange={(e) => setDefaultWarrantyMonths(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              {productCategory === 'home_appliance' && (
                <label className="flex items-start gap-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer mt-4 sm:mt-0">
                  <input
                    type="checkbox"
                    checked={requiresSerial}
                    onChange={(e) => setRequiresSerial(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      Track Individual Product Serial Numbers
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      Keep checked for TVs/Fridges with serial #s. Uncheck for batch-quantity appliances.
                    </div>
                  </div>
                </label>
              )}
            </div>

            {/* Optional Reference Prices */}
            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Reference Pricing (Optional)</span>
                </span>
                <span className="text-[11px] text-[#475569]">
                  Auto-fills in Purchase Bills &amp; editable anytime
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Purchase Cost ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={defaultPurchaseCost}
                    onChange={(e) => setDefaultPurchaseCost(e.target.value)}
                    placeholder="Optional (e.g. 42000)"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Wholesale Rate ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={defaultWholesalePrice}
                    onChange={(e) => setDefaultWholesalePrice(e.target.value)}
                    placeholder="Optional (e.g. 44000)"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Retail Sale Price ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={defaultSellingPrice}
                    onChange={(e) => setDefaultSellingPrice(e.target.value)}
                    placeholder="Optional (e.g. 46500)"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Optional Product Photo for Wholesale Catalogs */}
            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-2.5">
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

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                {sanitizeProductImageUrl(imageUrl) && (
                  <img
                    src={sanitizeProductImageUrl(imageUrl)}
                    alt={`${brand} ${modelName}`.trim() || 'Product'}
                    referrerPolicy="no-referrer"
                    onError={() => setImageUrl('')}
                    className="w-16 h-16 rounded-lg object-contain bg-white border border-[#E2E8F0] p-1 shrink-0"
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
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-slate-100 font-medium transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-5 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {editingModel ? 'Save Model Changes' : 'Save Model to Catalog'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
