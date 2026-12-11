import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  FileSpreadsheet,
  ImagePlus,
  LayoutGrid,
  ListChecks,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Sparkles,
  Store,
  Trash2,
  User,
  X
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { isUsedPhoneDevice, PRODUCT_CATEGORY_META, resolveDeviceCategory, resolveModelCategory } from '../utils/categoryHelpers';
import { compressProductPhotoFile, sanitizeProductImageUrl } from '../utils/imageHelpers';
import { appendWhatsAppStoreFooter, resolveStoreWhatsAppContact } from '../utils/whatsappMessageHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';

type CatalogFilterTab = 'all' | 'mobile_phone' | 'used_phones' | 'ev_bike' | 'home_appliance' | 'accessory';
type PdfLayoutMode = 'catalog_cards' | 'rate_table';

interface CatalogPickerItem {
  key: string;
  sourceKind: 'product_model' | 'device_group' | 'used_device' | 'accessory' | 'custom';
  sourceId?: string;
  title: string;
  variantLabel?: string;
  brand: string;
  categoryLabel: string;
  filterCategory: Exclude<CatalogFilterTab, 'all'>;
  specs: string;
  wholesaleRate: number;
  rateFallbackUsed: boolean;
  inStockCount: number;
  warrantyMonths?: number;
  warrantyInfo?: string;
  photoUrl?: string;
  defaultNote?: string;
}

interface SelectedWholesaleItem {
  uid: string;
  catalogKey: string;
  sourceKind: CatalogPickerItem['sourceKind'];
  sourceId?: string;
  title: string;
  variantLabel: string;
  brand: string;
  categoryLabel: string;
  specs: string;
  warrantyInfo: string;
  note: string;
  wholesaleRate: number;
  inStockCount: number;
  photoUrl?: string;
  photoBroken?: boolean;
}

interface WholesaleCatalogBuilderViewProps {
  onBack?: () => void;
}

export const WholesaleCatalogBuilderView: React.FC<WholesaleCatalogBuilderViewProps> = ({
  onBack
}) => {
  const {
    productModels,
    devices,
    accessories,
    customers,
    shopSettings,
    hasPermission,
    updateProductModel,
    updateAccessory
  } = useInventory();

  const canEditInventory = hasPermission('editInventory');
  const storeContact = resolveStoreWhatsAppContact(shopSettings);
  const cur = storeContact.currencySymbol;
  const todayIso = new Date().toISOString().split('T')[0];

  // Mobile two-pane toggle
  const [mobilePane, setMobilePane] = useState<'picker' | 'sheet'>('picker');

  // Left panel filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryTab, setCategoryTab] = useState<CatalogFilterTab>('all');
  const [brandFilter, setBrandFilter] = useState('All');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [brokenPickerImages, setBrokenPickerImages] = useState<Record<string, boolean>>({});

  // Custom item inline drawer
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [customSpecs, setCustomSpecs] = useState('');
  const [customWarranty, setCustomWarranty] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [customPhoto, setCustomPhoto] = useState('');

  // Right panel sheet metadata & selection
  const [selectedItems, setSelectedItems] = useState<SelectedWholesaleItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [sheetTitle, setSheetTitle] = useState('Wholesale Rate & Product Catalog');
  const [sheetDate, setSheetDate] = useState(todayIso);
  const [validUntil, setValidUntil] = useState('');
  const [sheetTerms, setSheetTerms] = useState(
    'Wholesale rates subject to stock availability. Confirm order before dispatch.'
  );
  const [pdfLayout, setPdfLayout] = useState<PdfLayoutMode>('catalog_cards');
  // Export toggles (all optional customer-sheet extras default to unchecked/off)
  const [showWarrantyInfo, setShowWarrantyInfo] = useState(false);
  const [showStockBadge, setShowStockBadge] = useState(false);
  const [showSpecsAndNotes, setShowSpecsAndNotes] = useState(false);
  const [showStoreFooter, setShowStoreFooter] = useState(true);

  // Print / PDF & WhatsApp modals
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);

  // Build unified wholesale catalog strictly WITHOUT purchaseCost or profit margins
  const catalogItems = useMemo<CatalogPickerItem[]>(() => {
    const items: CatalogPickerItem[] = [];
    const inStockDevices = devices.filter((d) => d.status === 'In Stock');
    const matchedDeviceIds = new Set<string>();

    // 1. Catalog Product Models (Phones, EV Bikes, Serialized Appliances)
    productModels.forEach((model) => {
      const cat = resolveModelCategory(model);
      const matchingUnits = inStockDevices.filter((d) => {
        if (d.productModelId && d.productModelId === model.id) return true;
        return (
          d.brand.trim().toLowerCase() === model.brand.trim().toLowerCase() &&
          d.modelName.trim().toLowerCase() === model.modelName.trim().toLowerCase() &&
          d.variant.trim().toLowerCase() === model.variant.trim().toLowerCase()
        );
      });
      matchingUnits.forEach((u) => matchedDeviceIds.add(u.id));

      const unitWholesale = matchingUnits.find((u) => (u.wholesalePrice ?? 0) > 0)?.wholesalePrice;
      const unitSelling = matchingUnits.find((u) => u.sellingPrice > 0)?.sellingPrice;
      const rawWholesale = model.defaultWholesalePrice ?? unitWholesale;
      const fallbackRate = model.defaultSellingPrice ?? unitSelling ?? 0;
      const wholesaleRate = rawWholesale && rawWholesale > 0 ? rawWholesale : fallbackRate;

      const specsParts = [
        model.color && model.color !== 'Assorted' ? model.color : ''
      ].filter(Boolean);

      items.push({
        key: `model:${model.id}`,
        sourceKind: 'product_model',
        sourceId: model.id,
        title: `${model.brand} ${model.modelName}`,
        variantLabel: model.variant || '',
        brand: model.brand,
        categoryLabel: PRODUCT_CATEGORY_META[cat].shortLabel,
        filterCategory: cat,
        specs: specsParts.join(' · '),
        wholesaleRate,
        rateFallbackUsed: !(rawWholesale && rawWholesale > 0),
        inStockCount: matchingUnits.length,
        warrantyMonths: model.defaultWarrantyMonths,
        warrantyInfo: model.defaultWarrantyMonths ? `${model.defaultWarrantyMonths} Months Warranty` : '',
        photoUrl: sanitizeProductImageUrl(model.imageUrl) || undefined,
        defaultNote: ''
      });
    });

    // 2. Unmatched In-Stock Devices (Grouped for Brand New, Individual for Used/Pre-Owned)
    const brandNewGroups = new Map<string, typeof inStockDevices>();
    inStockDevices.forEach((dev) => {
      const isUsed = isUsedPhoneDevice(dev);
      if (!isUsed && matchedDeviceIds.has(dev.id)) return;

      if (isUsed) {
        const specsParts = [
          dev.color,
          dev.condition,
          dev.batteryHealth ? `BH ${dev.batteryHealth}%` : '',
          dev.boxIncluded ? 'With Box' : '',
          dev.chargerIncluded ? 'Charger' : ''
        ].filter(Boolean);
        const rate = dev.wholesalePrice && dev.wholesalePrice > 0 ? dev.wholesalePrice : dev.sellingPrice;
        items.push({
          key: `used:${dev.id}`,
          sourceKind: 'used_device',
          sourceId: dev.id,
          title: `${dev.brand} ${dev.modelName}`,
          variantLabel: dev.variant || '',
          brand: dev.brand,
          categoryLabel: 'Used / Pre-Owned',
          filterCategory: 'used_phones',
          specs: specsParts.join(' · ') || dev.condition,
          wholesaleRate: rate,
          rateFallbackUsed: !(dev.wholesalePrice && dev.wholesalePrice > 0),
          inStockCount: 1,
          warrantyMonths: dev.warrantyMonths,
          warrantyInfo: dev.warrantyMonths > 0 ? `${dev.warrantyMonths}m Check Warranty` : '',
          defaultNote: dev.notes || ''
        });
        return;
      }

      const groupKey = `${dev.brand.toLowerCase()}::${dev.modelName.toLowerCase()}::${dev.variant.toLowerCase()}`;
      const arr = brandNewGroups.get(groupKey) || [];
      arr.push(dev);
      brandNewGroups.set(groupKey, arr);
    });

    brandNewGroups.forEach((groupUnits, groupKey) => {
      const first = groupUnits[0];
      const cat = resolveDeviceCategory(first);
      const wholesaleUnit = groupUnits.find((u) => (u.wholesalePrice ?? 0) > 0);
      const rate = wholesaleUnit ? wholesaleUnit.wholesalePrice! : first.sellingPrice;
      const specsParts = [
        first.color,
        first.condition !== 'Brand New' ? first.condition : ''
      ].filter(Boolean);

      items.push({
        key: `devgroup:${groupKey}`,
        sourceKind: 'device_group',
        sourceId: first.id,
        title: `${first.brand} ${first.modelName}`,
        variantLabel: first.variant || '',
        brand: first.brand,
        categoryLabel: PRODUCT_CATEGORY_META[cat].shortLabel,
        filterCategory: cat,
        specs: specsParts.join(' · '),
        wholesaleRate: rate,
        rateFallbackUsed: !wholesaleUnit,
        inStockCount: groupUnits.length,
        warrantyMonths: first.warrantyMonths,
        warrantyInfo: first.warrantyMonths > 0 ? `${first.warrantyMonths} Months Warranty` : '',
        defaultNote: ''
      });
    });

    // 3. Accessories & Batch Home Appliances
    accessories.forEach((acc) => {
      const dept = acc.productCategory === 'home_appliance' ? 'home_appliance' : 'accessory';
      const hasWs = acc.wholesalePrice !== undefined && acc.wholesalePrice > 0;
      const rate = hasWs ? acc.wholesalePrice! : acc.retailPrice;
      const specsParts = [
        acc.compatibleModels && acc.compatibleModels !== 'Universal' ? acc.compatibleModels : '',
        acc.sku ? `SKU: ${acc.sku}` : ''
      ].filter(Boolean);

      items.push({
        key: `acc:${acc.id}`,
        sourceKind: 'accessory',
        sourceId: acc.id,
        title: acc.brand ? `${acc.brand} ${acc.name}` : acc.name,
        variantLabel: acc.category || '',
        brand: acc.brand || 'Generic',
        categoryLabel: dept === 'home_appliance' ? 'Appliance' : acc.category,
        filterCategory: dept,
        specs: specsParts.join(' · '),
        wholesaleRate: rate,
        rateFallbackUsed: !hasWs,
        inStockCount: acc.stockQuantity,
        warrantyMonths: acc.warrantyMonths,
        warrantyInfo: acc.warrantyMonths ? `${acc.warrantyMonths} Months Warranty` : '',
        photoUrl: sanitizeProductImageUrl(acc.imageUrl) || undefined,
        defaultNote: ''
      });
    });

    return items;
  }, [productModels, devices, accessories]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    catalogItems.forEach((i) => {
      if (i.brand.trim()) set.add(i.brand.trim());
    });
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [catalogItems]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (categoryTab !== 'all' && item.filterCategory !== categoryTab) return false;
      if (brandFilter !== 'All' && item.brand !== brandFilter) return false;
      if (onlyInStock && item.inStockCount <= 0) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.variantLabel || '').toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.specs.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [catalogItems, categoryTab, brandFilter, onlyInStock, searchQuery]);

  const selectedKeysSet = useMemo(
    () => new Set(selectedItems.map((it) => it.catalogKey)),
    [selectedItems]
  );

  // Customers list sorted with Wholesale buyers first
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return [...customers]
      .sort((a, b) => {
        const aw = a.customerType === 'wholesale' ? 0 : 1;
        const bw = b.customerType === 'wholesale' ? 0 : 1;
        if (aw !== bw) return aw - bw;
        return a.name.localeCompare(b.name);
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q)
        );
      });
  }, [customers, customerSearch]);

  // Escape key exits PDF preview modal
  useEffect(() => {
    if (!isPdfPreviewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPdfPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPdfPreviewOpen]);

  const handleTogglePickItem = (item: CatalogPickerItem) => {
    if (selectedKeysSet.has(item.key)) {
      setSelectedItems((prev) => prev.filter((it) => it.catalogKey !== item.key));
      return;
    }
    setSelectedItems((prev) => [
      ...prev,
      {
        uid: `${item.key}::${Date.now()}::${Math.random().toString(36).slice(2, 6)}`,
        catalogKey: item.key,
        sourceKind: item.sourceKind,
        sourceId: item.sourceId,
        title: item.title,
        variantLabel: item.variantLabel || '',
        brand: item.brand,
        categoryLabel: item.categoryLabel,
        specs: item.specs,
        warrantyInfo: item.warrantyInfo || '',
        note: item.defaultNote || '',
        wholesaleRate: item.wholesaleRate,
        inStockCount: item.inStockCount,
        photoUrl: item.photoUrl
      }
    ]);
  };

  const handleAddAllFiltered = () => {
    setSelectedItems((prev) => {
      const existingKeys = new Set(prev.map((p) => p.catalogKey));
      const additions: SelectedWholesaleItem[] = [];
      filteredCatalog.forEach((item) => {
        if (existingKeys.has(item.key)) return;
        existingKeys.add(item.key);
        additions.push({
          uid: `${item.key}::${Date.now()}::${Math.random().toString(36).slice(2, 6)}`,
          catalogKey: item.key,
          sourceKind: item.sourceKind,
          sourceId: item.sourceId,
          title: item.title,
          variantLabel: item.variantLabel || '',
          brand: item.brand,
          categoryLabel: item.categoryLabel,
          specs: item.specs,
          warrantyInfo: item.warrantyInfo || '',
          note: item.defaultNote || '',
          wholesaleRate: item.wholesaleRate,
          inStockCount: item.inStockCount,
          photoUrl: item.photoUrl
        });
      });
      return [...prev, ...additions];
    });
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const rate = Math.max(0, parseFloat(customRate) || 0);
    const cleanBrand = customBrand.trim() || 'Custom';
    const uid = `custom::${Date.now()}::${Math.random().toString(36).slice(2, 6)}`;
    setSelectedItems((prev) => [
      ...prev,
      {
        uid,
        catalogKey: uid,
        sourceKind: 'custom',
        title: customTitle.trim(),
        variantLabel: '',
        brand: cleanBrand,
        categoryLabel: 'Custom Item',
        specs: customSpecs.trim(),
        warrantyInfo: customWarranty.trim(),
        note: customNote.trim(),
        wholesaleRate: rate,
        inStockCount: 1,
        photoUrl: sanitizeProductImageUrl(customPhoto) || undefined
      }
    ]);
    setCustomTitle('');
    setCustomBrand('');
    setCustomSpecs('');
    setCustomWarranty('');
    setCustomRate('');
    setCustomNote('');
    setCustomPhoto('');
    setIsCustomOpen(false);
    setMobilePane('sheet');
  };

  const updateSelectedItem = (uid: string, patch: Partial<SelectedWholesaleItem>) => {
    setSelectedItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, ...patch } : it)));
  };

  const moveSelectedItem = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selectedItems.length) return;
    setSelectedItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleAttachPhotoToItem = async (item: SelectedWholesaleItem, file: File) => {
    try {
      const compressed = await compressProductPhotoFile(file);
      updateSelectedItem(item.uid, { photoUrl: compressed, photoBroken: false });
      if (canEditInventory && item.sourceId) {
        if (item.sourceKind === 'product_model') {
          updateProductModel(item.sourceId, { imageUrl: compressed });
        } else if (item.sourceKind === 'accessory') {
          updateAccessory(item.sourceId, { imageUrl: compressed });
        }
      }
    } catch {
      // Ignore invalid image files cleanly
    }
  };

  const handleSelectCustomer = (custId: string) => {
    const found = customers.find((c) => c.id === custId);
    if (!found) return;
    setSelectedCustomerId(found.id);
    setRecipientName(found.name);
    setRecipientPhone(found.phone || '');
    setCustomerSearch('');
    setIsCustomerDropdownOpen(false);
  };

  const buildWholesaleWhatsAppText = () => {
    const lines: string[] = [
      `*${sheetTitle.trim() || 'WHOLESALE RATE LIST'}*`,
      `*${storeContact.storeName}*`,
      `Date: ${sheetDate}${validUntil ? ` | Valid Until: ${validUntil}` : ''}`
    ];
    if (recipientName.trim()) {
      lines.push(`Prepared For: *${recipientName.trim()}*${recipientPhone.trim() ? ` (${recipientPhone.trim()})` : ''}`);
    }
    lines.push('--------------------------------');

    selectedItems.forEach((item, idx) => {
      const variantText = item.variantLabel.trim() ? ` (${item.variantLabel.trim()})` : '';
      const specText = showSpecsAndNotes && item.specs.trim() ? ` — ${item.specs.trim()}` : '';
      const stockText = showStockBadge && item.inStockCount > 0 ? ` (${item.inStockCount} avail)` : '';
      lines.push(`${idx + 1}. *${item.title}${variantText}*${specText}`);
      lines.push(`   Wholesale Rate: *${cur}${item.wholesaleRate.toLocaleString()}*${stockText}`);
      if (showWarrantyInfo && item.warrantyInfo.trim()) {
        lines.push(`   Warranty: ${item.warrantyInfo.trim()}`);
      }
      if (showSpecsAndNotes && item.note.trim()) {
        lines.push(`   Note: ${item.note.trim()}`);
      }
    });

    if (sheetTerms.trim()) {
      lines.push('--------------------------------');
      lines.push(sheetTerms.trim());
    }

    return appendWhatsAppStoreFooter(lines.join('\n'), shopSettings);
  };

  const activePhotoCount = selectedItems.filter(
    (it) => Boolean(sanitizeProductImageUrl(it.photoUrl)) && !it.photoBroken
  ).length;

  return (
    <div className="space-y-4 min-w-0 overflow-x-hidden">
      {/* Top Action Bar */}
      <div className="no-print bg-white border border-[#E2E8F0] rounded-xl px-3.5 sm:px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[42px] md:min-h-0 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Stock</span>
            </button>
          )}
          <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] tracking-tight truncate">
              Wholesale Rate &amp; Catalog PDF Builder
            </h2>
            <p className="text-xs text-[#475569] truncate">
              Pick items · Edit wholesale rates &amp; buyer details · Export clean PDF
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={selectedItems.length === 0}
            onClick={() => setIsWhatsAppOpen(true)}
            className="min-h-[44px] md:min-h-0 px-3 sm:px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 disabled:pointer-events-none text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">WhatsApp / Copy</span>
          </button>

          <button
            type="button"
            disabled={selectedItems.length === 0}
            onClick={() => setIsPdfPreviewOpen(true)}
            className="min-h-[44px] md:min-h-0 px-3 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:pointer-events-none text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap transition-colors"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Preview PDF ({selectedItems.length})</span>
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher (< 768px) */}
      <div className="no-print md:hidden grid grid-cols-2 gap-1.5 p-1 bg-white border border-[#E2E8F0] rounded-xl">
        <button
          type="button"
          onClick={() => setMobilePane('picker')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors px-2 ${
            mobilePane === 'picker'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">1. Pick Items ({filteredCatalog.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('sheet')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors px-2 ${
            mobilePane === 'sheet'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <ListChecks className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">2. Selected List ({selectedItems.length})</span>
        </button>
      </div>

      {/* Two-Panel Interactive Workspace (>= 768px side-by-side, < 768px tabbed) */}
      <div className="no-print grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch min-w-0">
        {/* LEFT PANEL: Catalog / Stock Picker */}
        <section
          className={`${
            mobilePane === 'picker' ? 'flex' : 'hidden md:flex'
          } md:col-span-6 flex-col bg-white border border-[#E2E8F0] rounded-xl overflow-hidden md:h-[calc(100dvh-13rem)] md:min-h-[460px] min-w-0`}
        >
          {/* Left Panel Header & Filters */}
          <div className="p-3.5 border-b border-[#E2E8F0] space-y-2.5 shrink-0 bg-[#F8FAFC]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F172A]">
                Catalog &amp; Stock Picker
                <span className="ml-2 font-normal text-[#475569] tabular-nums">
                  ({filteredCatalog.length} items)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsCustomOpen((v) => !v)}
                  className="min-h-[36px] md:min-h-0 px-2.5 py-1 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3 text-indigo-600" />
                  <span>Custom Item</span>
                </button>
                {filteredCatalog.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddAllFiltered}
                    className="min-h-[36px] md:min-h-0 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-semibold whitespace-nowrap"
                  >
                    + Add All ({filteredCatalog.length})
                  </button>
                )}
              </div>
            </div>

            {/* Inline Custom Item Drawer */}
            {isCustomOpen && (
              <form
                onSubmit={handleAddCustomItem}
                className="p-3 bg-white border border-indigo-200 rounded-xl space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F172A]">Add Custom Wholesale Line</span>
                  <button
                    type="button"
                    onClick={() => setIsCustomOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Item / Model Name *"
                    required
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A]"
                  />
                  <input
                    type="text"
                    value={customBrand}
                    onChange={(e) => setCustomBrand(e.target.value)}
                    placeholder="Brand (optional)"
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A]"
                  />
                  <input
                    type="text"
                    value={customSpecs}
                    onChange={(e) => setCustomSpecs(e.target.value)}
                    placeholder="Specs / Color (optional)"
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={customRate}
                    onChange={(e) => setCustomRate(e.target.value)}
                    placeholder={`Wholesale Rate (${cur})`}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A] font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customWarranty}
                    onChange={(e) => setCustomWarranty(e.target.value)}
                    placeholder="Warranty info (optional)"
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A]"
                  />
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Short note (optional)"
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-[#0F172A]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <label className="min-h-[38px] md:min-h-0 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] rounded-lg cursor-pointer text-[11px] font-semibold inline-flex items-center gap-1">
                    <ImagePlus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{customPhoto ? 'Photo Ready' : 'Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          setCustomPhoto(await compressProductPhotoFile(f));
                        } catch {
                          // ignore
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    className="min-h-[38px] md:min-h-0 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold"
                  >
                    Add to Sheet
                  </button>
                </div>
              </form>
            )}

            {/* Search & Brand / Stock Row */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search brand, model, spec, color, SKU..."
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
              >
                {availableBrands.map((b) => (
                  <option key={b} value={b}>
                    {b === 'All' ? 'All Brands' : b}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-2 bg-white border border-[#E2E8F0] rounded-lg text-xs text-[#0F172A] cursor-pointer whitespace-nowrap select-none">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>In Stock Only</span>
              </label>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All Items' },
                  { id: 'mobile_phone', label: 'Phones' },
                  { id: 'used_phones', label: 'Used Phones' },
                  { id: 'ev_bike', label: 'EV Bikes' },
                  { id: 'home_appliance', label: 'Appliances' },
                  { id: 'accessory', label: 'Accessories' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    categoryTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-[#475569] border border-[#E2E8F0] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Left Panel Scrollable Catalog List */}
          <div className="md:flex-1 md:min-h-0 overflow-y-auto divide-y divide-[#E2E8F0]">
            {filteredCatalog.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#0F172A]">No matching items found</p>
                <p className="text-xs text-[#475569]">
                  Adjust your search or filters, or use Custom Item above to add a line manually.
                </p>
              </div>
            ) : (
              filteredCatalog.map((item) => {
                const isAdded = selectedKeysSet.has(item.key);
                const validPhoto =
                  !brokenPickerImages[item.key] && sanitizeProductImageUrl(item.photoUrl);

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleTogglePickItem(item)}
                    className={`w-full min-h-[56px] text-left px-3.5 py-3 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${
                      isAdded
                        ? 'bg-indigo-50/70 hover:bg-indigo-50'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      {/* Render photo ONLY when the item actually has a valid photo */}
                      {validPhoto && (
                        <img
                          src={validPhoto}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenPickerImages((prev) => ({ ...prev, [item.key]: true }))
                          }
                          className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg object-contain bg-white border border-[#E2E8F0] p-0.5 shrink-0"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-[#0F172A] truncate">
                            {item.title}
                            {item.variantLabel ? ` (${item.variantLabel})` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#475569] truncate mt-0.5">
                          <span>{item.categoryLabel}</span>
                          {item.specs && (
                            <>
                              <span className="mx-1.5 text-slate-300">·</span>
                              <span>{item.specs}</span>
                            </>
                          )}
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span
                            className={
                              item.inStockCount > 0
                                ? 'text-emerald-700 font-medium tabular-nums'
                                : 'text-slate-400 tabular-nums'
                            }
                          >
                            {item.inStockCount > 0 ? `${item.inStockCount} in stock` : 'Catalog'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="text-xs font-bold font-mono tabular-nums text-[#0F172A]">
                          {cur}
                          {item.wholesaleRate.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-[#475569]">
                          {item.rateFallbackUsed ? 'Std Rate' : 'Wholesale'}
                        </div>
                      </div>

                      <span
                        className={`w-8 h-8 md:w-7 md:h-7 rounded-lg flex items-center justify-center border text-xs font-semibold transition-colors ${
                          isAdded
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                        }`}
                        aria-hidden="true"
                      >
                        {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT PANEL: Selected Wholesale Sheet & Customer Stamp */}
        <section
          className={`${
            mobilePane === 'sheet' ? 'flex' : 'hidden md:flex'
          } md:col-span-6 flex-col bg-white border border-[#E2E8F0] rounded-xl overflow-hidden md:h-[calc(100dvh-13rem)] md:min-h-[460px] min-w-0`}
        >
          {/* Sheet Header Configuration */}
          <div className="p-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F172A]">
                Selected Wholesale Sheet
                <span className="ml-2 font-normal text-[#475569] tabular-nums">
                  ({selectedItems.length} selected{activePhotoCount > 0 ? ` · ${activePhotoCount} with photo` : ''})
                </span>
              </div>
              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedItems([])}
                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear All</span>
                </button>
              )}
            </div>

            {/* Target Customer / Wholesaler Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Target Customer / Wholesaler
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-[#475569] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={recipientName}
                    onFocus={() => setIsCustomerDropdownOpen(true)}
                    onChange={(e) => {
                      setSelectedCustomerId('');
                      setRecipientName(e.target.value);
                      setCustomerSearch(e.target.value);
                      setIsCustomerDropdownOpen(true);
                    }}
                    placeholder="Pick party or type buyer name..."
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-8 pr-7 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                  {recipientName && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId('');
                        setRecipientName('');
                        setRecipientPhone('');
                        setCustomerSearch('');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Clear recipient"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isCustomerDropdownOpen && filteredCustomers.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg max-h-48 overflow-y-auto z-20 divide-y divide-slate-100">
                    <div className="px-2.5 py-1.5 bg-slate-50 flex items-center justify-between text-[10px] font-semibold text-[#475569]">
                      <span>Select Existing Customer / Wholesaler</span>
                      <button
                        type="button"
                        onClick={() => setIsCustomerDropdownOpen(false)}
                        className="text-indigo-600 hover:underline"
                      >
                        Done
                      </button>
                    </div>
                    {filteredCustomers.slice(0, 15).map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => handleSelectCustomer(cust.id)}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 flex items-center justify-between gap-2 ${
                          selectedCustomerId === cust.id ? 'bg-indigo-50/80' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] truncate">{cust.name}</div>
                          <div className="text-[10px] text-[#475569] truncate">
                            {cust.customerType === 'wholesale' ? 'Wholesale Buyer' : 'Customer'}
                            {cust.phone ? ` · ${cust.phone}` : ''}
                          </div>
                        </div>
                        {selectedCustomerId === cust.id && (
                          <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Recipient WhatsApp / Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Sheet Title, Date & Layout Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  placeholder="Catalog / Sheet Title"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="date"
                  value={sheetDate}
                  onChange={(e) => setSheetDate(e.target.value)}
                  title="Sheet Date"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2 py-1.5 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-4 flex items-center gap-1 p-0.5 bg-white border border-[#E2E8F0] rounded-lg">
                <button
                  type="button"
                  onClick={() => setPdfLayout('catalog_cards')}
                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    pdfLayout === 'catalog_cards'
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Catalog</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfLayout('rate_table')}
                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    pdfLayout === 'rate_table'
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <ListChecks className="w-3 h-3" />
                  <span>Table</span>
                </button>
              </div>
            </div>

            {/* Terms & Customer Sheet Display Checkboxes */}
            <div className="space-y-2">
              <input
                type="text"
                value={sheetTerms}
                onChange={(e) => setSheetTerms(e.target.value)}
                placeholder="Footer note / wholesale terms..."
                className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 md:py-1.5 text-xs md:text-[11px] text-[#0F172A] focus:outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#334155]">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer select-none hover:border-indigo-300">
                  <input
                    type="checkbox"
                    checked={showWarrantyInfo}
                    onChange={(e) => setShowWarrantyInfo(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-medium">Show Warranty Info</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer select-none hover:border-indigo-300">
                  <input
                    type="checkbox"
                    checked={showStockBadge}
                    onChange={(e) => setShowStockBadge(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-medium">Show Stock Availability / Qty</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer select-none hover:border-indigo-300">
                  <input
                    type="checkbox"
                    checked={showSpecsAndNotes}
                    onChange={(e) => setShowSpecsAndNotes(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-medium">Show Specs / Notes</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer select-none hover:border-indigo-300">
                  <input
                    type="checkbox"
                    checked={showStoreFooter}
                    onChange={(e) => setShowStoreFooter(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-medium">Store Footer</span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Panel Selected Items Editor */}
          <div className="md:flex-1 md:min-h-0 overflow-y-auto p-3 space-y-2.5">
            {selectedItems.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#E2E8F0] rounded-xl bg-[#F8FAFC]">
                <Sparkles className="w-7 h-7 text-indigo-500 mb-2" />
                <p className="text-sm font-semibold text-[#0F172A]">
                  Your Wholesale Sheet is Empty
                </p>
                <p className="text-xs text-[#475569] max-w-sm mt-1">
                  Click items in the left catalog picker to add them here, edit wholesale rates on the spot, and export a clean PDF for your customer.
                </p>
              </div>
            ) : (
              selectedItems.map((item, idx) => {
                const validPhoto = !item.photoBroken && sanitizeProductImageUrl(item.photoUrl);

                return (
                  <div
                    key={item.uid}
                    className="p-3 bg-white border border-[#E2E8F0] rounded-xl space-y-2.5 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="text-[11px] font-mono font-semibold text-[#475569] mt-1.5 shrink-0 tabular-nums">
                          {idx + 1}.
                        </span>

                        {validPhoto && (
                          <div className="relative shrink-0">
                            <img
                              src={validPhoto}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={() => updateSelectedItem(item.uid, { photoBroken: true })}
                              className="w-12 h-12 rounded-lg object-contain bg-white border border-[#E2E8F0] p-0.5"
                            />
                            <button
                              type="button"
                              title="Remove photo from this row"
                              onClick={() => updateSelectedItem(item.uid, { photoUrl: undefined })}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 sm:w-4 sm:h-4 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center"
                            >
                              ×
                            </button>
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => updateSelectedItem(item.uid, { title: e.target.value })}
                              placeholder="Item / Model Name"
                              className="flex-1 min-w-0 font-bold text-xs text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-2 py-1.5 sm:py-1 focus:outline-none focus:bg-white focus:border-indigo-500"
                            />
                            {/* Operator-only stock indicator (printed only if Show Stock Availability is ticked) */}
                            <span
                              title="Available stock (operator view only unless Show Stock Availability is ticked)"
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 tabular-nums ${
                                item.inStockCount > 0
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-50 text-slate-500 border-slate-200'
                              }`}
                            >
                              {item.inStockCount > 0 ? `${item.inStockCount} stk` : 'Cat'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={item.variantLabel}
                              onChange={(e) => updateSelectedItem(item.uid, { variantLabel: e.target.value })}
                              placeholder="Variant (e.g. 8GB/256GB)"
                              className="w-full text-[11px] text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-2 py-1.5 sm:py-1 focus:outline-none focus:bg-white focus:border-indigo-500"
                            />
                            <input
                              type="text"
                              value={item.warrantyInfo}
                              onChange={(e) => updateSelectedItem(item.uid, { warrantyInfo: e.target.value })}
                              placeholder={showWarrantyInfo ? 'Warranty info' : 'Warranty (hidden on sheet)'}
                              className={`w-full text-[11px] border rounded-md px-2 py-1.5 sm:py-1 focus:outline-none focus:bg-white focus:border-indigo-500 ${
                                showWarrantyInfo
                                  ? 'text-[#0F172A] bg-[#F8FAFC] border-[#E2E8F0]'
                                  : 'text-slate-400 bg-slate-50/70 border-slate-200/80'
                              }`}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={item.specs}
                              onChange={(e) => updateSelectedItem(item.uid, { specs: e.target.value })}
                              placeholder={showSpecsAndNotes ? 'Specs / Color / Condition' : 'Specs (hidden on sheet)'}
                              className={`w-full text-[11px] border rounded-md px-2 py-1.5 sm:py-1 focus:outline-none focus:bg-white focus:border-indigo-500 ${
                                showSpecsAndNotes
                                  ? 'text-[#475569] bg-[#F8FAFC] border-[#E2E8F0]'
                                  : 'text-slate-400 bg-slate-50/70 border-slate-200/80'
                              }`}
                            />
                            <input
                              type="text"
                              value={item.note}
                              onChange={(e) => updateSelectedItem(item.uid, { note: e.target.value })}
                              placeholder={showSpecsAndNotes ? 'Short note (e.g. Box Pack / MOQ)' : 'Note (hidden on sheet)'}
                              className={`w-full text-[11px] border rounded-md px-2 py-1.5 sm:py-1 focus:outline-none focus:bg-white focus:border-indigo-500 ${
                                showSpecsAndNotes
                                  ? 'text-[#475569] bg-[#F8FAFC] border-[#E2E8F0]'
                                  : 'text-slate-400 bg-slate-50/70 border-slate-200/80'
                              }`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Spot Wholesale Rate Editor + Row Controls */}
                      <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#475569]">{cur}</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.wholesaleRate}
                            onChange={(e) =>
                              updateSelectedItem(item.uid, {
                                wholesaleRate: Math.max(0, parseFloat(e.target.value) || 0)
                              })
                            }
                            aria-label={`Wholesale rate for ${item.title}`}
                            className="w-28 sm:w-24 text-right font-mono font-bold tabular-nums text-xs bg-indigo-50/70 border border-indigo-200 rounded-md px-2 py-1.5 sm:py-1 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          {!validPhoto && (
                            <label
                              title="Attach product photo"
                              className="w-8 h-8 sm:w-auto sm:h-auto p-1.5 sm:p-1 flex items-center justify-center text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"
                            >
                              <ImagePlus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) void handleAttachPhotoToItem(item, f);
                                }}
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSelectedItem(idx, -1)}
                            title="Move up"
                            className="w-8 h-8 sm:w-auto sm:h-auto p-1.5 sm:p-1 flex items-center justify-center text-[#475569] hover:text-[#0F172A] disabled:opacity-30 rounded"
                          >
                            <ArrowUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedItems.length - 1}
                            onClick={() => moveSelectedItem(idx, 1)}
                            title="Move down"
                            className="w-8 h-8 sm:w-auto sm:h-auto p-1.5 sm:p-1 flex items-center justify-center text-[#475569] hover:text-[#0F172A] disabled:opacity-30 rounded"
                          >
                            <ArrowDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedItems((prev) => prev.filter((x) => x.uid !== item.uid))
                            }
                            title="Remove item"
                            className="w-8 h-8 sm:w-auto sm:h-auto p-1.5 sm:p-1 flex items-center justify-center text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Printable PDF / Preview Modal */}
      {isPdfPreviewOpen && (
        <div
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[80] flex items-center justify-center p-0 sm:p-4 overflow-y-auto wholesale-pdf-print-wrapper"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPdfPreviewOpen(false);
          }}
        >
          <div className="bg-white sm:rounded-2xl max-w-4xl w-full h-[100dvh] sm:h-auto sm:max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden wholesale-pdf-print-wrapper">
            {/* Modal Controls (Hidden in Print / PDF) */}
            <div className="no-print px-3.5 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center justify-between gap-2 w-full sm:w-auto min-w-0">
                  <span className="text-sm font-bold text-[#0F172A] truncate">
                    Wholesale Catalog PDF Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsPdfPreviewOpen(false)}
                    aria-label="Close PDF preview"
                    className="sm:hidden min-w-[38px] min-h-[38px] p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-end shrink-0">
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    title="Optional Valid Until date"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2 py-1.5 text-xs font-mono text-[#0F172A] flex-1 sm:flex-initial min-w-[125px]"
                  />
                  <button
                    type="button"
                    onClick={() => setIsWhatsAppOpen(true)}
                    className="min-h-[38px] sm:min-h-0 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[38px] sm:min-h-0 px-3 sm:px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPdfPreviewOpen(false)}
                    aria-label="Close PDF preview"
                    className="hidden sm:flex p-1.5 items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mobile + Desktop Layout Switch & Optional Customer Sheet Checkboxes */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="grid grid-cols-2 sm:flex items-center gap-1 p-0.5 bg-white border border-[#E2E8F0] rounded-lg text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPdfLayout('catalog_cards')}
                    className={`min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded font-semibold ${
                      pdfLayout === 'catalog_cards' ? 'bg-indigo-600 text-white' : 'text-[#475569]'
                    }`}
                  >
                    Catalog Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfLayout('rate_table')}
                    className={`min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded font-semibold ${
                      pdfLayout === 'rate_table' ? 'bg-indigo-600 text-white' : 'text-[#475569]'
                    }`}
                  >
                    Compact Rate Table
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#334155]">
                  <label className="inline-flex items-center gap-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showWarrantyInfo}
                      onChange={(e) => setShowWarrantyInfo(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Warranty</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showStockBadge}
                      onChange={(e) => setShowStockBadge(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Stock Qty</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showSpecsAndNotes}
                      onChange={(e) => setShowSpecsAndNotes(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Specs / Notes</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Printable Catalog / Rate Sheet Canvas */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-8 bg-slate-100 wholesale-pdf-print-wrapper">
              <div className="wholesale-pdf-printable bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-8 max-w-3xl mx-auto shadow-sm text-[#0F172A] space-y-5 sm:space-y-6">
                {/* Document Header */}
                <header className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Store className="w-5 h-5 text-indigo-700 shrink-0" />
                      <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
                        {storeContact.storeName}
                      </h1>
                    </div>
                    <p className="text-xs text-slate-600">
                      {storeContact.storeAddress} · Phone: {storeContact.storePhone}
                    </p>
                    {shopSettings.tagline && (
                      <p className="text-[11px] text-slate-500">{shopSettings.tagline}</p>
                    )}
                  </div>

                  <div className="sm:text-right space-y-1 shrink-0">
                    <div className="text-sm sm:text-base font-bold text-indigo-700">
                      {sheetTitle.trim() || 'Wholesale Rate & Product Catalog'}
                    </div>
                    <div className="text-xs text-slate-600 font-mono tabular-nums">
                      Date: {sheetDate}
                      {validUntil ? ` · Valid Until: ${validUntil}` : ''}
                    </div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      Total Items: {selectedItems.length}
                    </div>
                  </div>
                </header>

                {/* Target Customer / Wholesaler Stamp */}
                {(recipientName.trim() || recipientPhone.trim()) && (
                  <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 font-medium">Prepared For: </span>
                      <span className="font-bold text-slate-900">{recipientName.trim()}</span>
                    </div>
                    {recipientPhone.trim() && (
                      <div className="font-mono text-slate-700">
                        Contact: {recipientPhone.trim()}
                      </div>
                    )}
                  </div>
                )}

                {/* Smart Rendering: Catalog Cards Layout */}
                {pdfLayout === 'catalog_cards' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                    {selectedItems.map((item, idx) => {
                      const validPhoto = !item.photoBroken && sanitizeProductImageUrl(item.photoUrl);

                      return (
                        <article
                          key={item.uid}
                          className="wholesale-pdf-item-card border border-slate-200 rounded-xl p-3 sm:p-3.5 bg-white flex items-stretch gap-3"
                        >
                          {/* Photo block ONLY when item has a valid photo — zero empty boxes */}
                          {validPhoto && (
                            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                              <img
                                src={validPhoto}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={() => updateSelectedItem(item.uid, { photoBroken: true })}
                                className="max-w-full max-h-full object-contain"
                              />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                            <div>
                              <div className="text-[11px] text-slate-500">
                                {idx + 1}. {item.categoryLabel}
                                {showStockBadge && item.inStockCount > 0 && (
                                  <>
                                    <span className="mx-1">·</span>
                                    <span className="text-emerald-700 font-medium">
                                      {item.inStockCount} in stock
                                    </span>
                                  </>
                                )}
                              </div>
                              <h3 className="text-sm font-bold text-slate-900 leading-snug mt-0.5">
                                {item.title}
                                {item.variantLabel.trim() && (
                                  <span className="font-semibold text-slate-600">
                                    {' '}
                                    · {item.variantLabel.trim()}
                                  </span>
                                )}
                              </h3>
                              {showSpecsAndNotes && item.specs.trim() && (
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                  {item.specs.trim()}
                                </p>
                              )}
                              {showWarrantyInfo && item.warrantyInfo.trim() && (
                                <p className="text-[11px] text-indigo-700 font-medium mt-1">
                                  {item.warrantyInfo.trim()}
                                </p>
                              )}
                              {showSpecsAndNotes && item.note.trim() && (
                                <p className="text-[11px] text-slate-500 mt-1 italic">
                                  {item.note.trim()}
                                </p>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-500">
                                Wholesale Rate
                              </span>
                              <span className="text-base font-extrabold font-mono tabular-nums text-indigo-700">
                                {cur}
                                {item.wholesaleRate.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  /* Smart Rendering: Compact Rate Table Layout */
                  <div className="overflow-x-auto print:overflow-visible border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 text-white">
                          <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 font-semibold w-8 sm:w-10">#</th>
                          <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 font-semibold">
                            Item &amp; Variant
                          </th>
                          {(showWarrantyInfo || showStockBadge || showSpecsAndNotes) && (
                            <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 font-semibold">
                              Details
                            </th>
                          )}
                          <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 font-semibold text-right whitespace-nowrap">
                            Wholesale Rate
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedItems.map((item, idx) => {
                          const validPhoto =
                            !item.photoBroken && sanitizeProductImageUrl(item.photoUrl);
                          const hasExtraColumn =
                            showWarrantyInfo || showStockBadge || showSpecsAndNotes;

                          return (
                            <tr key={item.uid} className="wholesale-pdf-item-card even:bg-slate-50/60">
                              <td className="py-2 sm:py-2.5 px-2.5 sm:px-3 font-mono tabular-nums text-slate-500 align-top">
                                {idx + 1}
                              </td>
                              <td className="py-2 sm:py-2.5 px-2.5 sm:px-3 align-top">
                                <div className="flex items-start gap-2.5">
                                  {validPhoto && (
                                    <img
                                      src={validPhoto}
                                      alt={item.title}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        updateSelectedItem(item.uid, { photoBroken: true })
                                      }
                                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-md object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900">
                                      {item.title}
                                      {item.variantLabel.trim() && (
                                        <span className="font-semibold text-slate-600">
                                          {' '}
                                          · {item.variantLabel.trim()}
                                        </span>
                                      )}
                                    </div>
                                    {showSpecsAndNotes && item.specs.trim() && (
                                      <div className="text-[11px] text-slate-600 mt-0.5">
                                        {item.specs.trim()}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              {hasExtraColumn && (
                                <td className="py-2 sm:py-2.5 px-2.5 sm:px-3 text-[11px] text-slate-600 align-top space-y-0.5">
                                  {showWarrantyInfo && item.warrantyInfo.trim() && (
                                    <div className="text-indigo-700 font-medium">
                                      {item.warrantyInfo.trim()}
                                    </div>
                                  )}
                                  {showStockBadge && item.inStockCount > 0 && (
                                    <div className="text-emerald-700 font-medium">
                                      {item.inStockCount} in stock
                                    </div>
                                  )}
                                  {showSpecsAndNotes && item.note.trim() && (
                                    <div>{item.note.trim()}</div>
                                  )}
                                  {!(showWarrantyInfo && item.warrantyInfo.trim()) &&
                                    !(showStockBadge && item.inStockCount > 0) &&
                                    !(showSpecsAndNotes && item.note.trim()) && (
                                      <span className="text-slate-400">—</span>
                                    )}
                                </td>
                              )}
                              <td className="py-2 sm:py-2.5 px-2.5 sm:px-3 text-right font-mono font-bold tabular-nums text-slate-900 align-top whitespace-nowrap">
                                {cur}
                                {item.wholesaleRate.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Document Footer & Terms */}
                {(sheetTerms.trim() || showStoreFooter) && (
                  <footer className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div>{sheetTerms.trim()}</div>
                    {showStoreFooter && (
                      <div className="font-semibold text-slate-800 sm:text-right shrink-0">
                        {storeContact.storeName} · {storeContact.storeAddress} · {storeContact.storePhone}
                      </div>
                    )}
                  </footer>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp / Copy Share Modal */}
      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        title="Send Wholesale Rate List via WhatsApp"
        subtitle={
          recipientName.trim()
            ? `Prepared for ${recipientName.trim()}`
            : 'Preview, edit, copy, or send directly to buyer'
        }
        initialPhone={recipientPhone}
        initialMessage={buildWholesaleWhatsAppText()}
        shopSettings={shopSettings}
      />
    </div>
  );
};
