import React, { useState, useMemo } from 'react';
import {
  Smartphone,
  Search,
  Plus,
  ShoppingBag,
  Copy,
  Check,
  Printer,
  Trash2,
  ShoppingCart,
  ExternalLink,
  Layers,
  Pencil,
  ClipboardCheck,
  History,
  AlertTriangle,
  Activity,
  FileCheck2,
  Repeat,
  BellPlus,
  FileSpreadsheet
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DeviceItem, ProductModel, UnitTrackedCategory } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { SellerVerificationModal } from './SellerVerificationModal';
import { QuickDemandModal } from './QuickDemandModal';
import {
  getDeviceIdentifiers,
  isUsedPhoneDevice,
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveModelCategory
} from '../utils/categoryHelpers';
import {
  countSellerVerificationPhotos,
  hasSellerVerificationData
} from '../utils/sellerVerificationHelpers';
import {
  daysBetweenDates,
  getTodayIsoDate,
  normalizeStockAgingConfig
} from '../utils/stockMovementHelpers';

interface DevicesViewProps {
  onOpenAddDevice: () => void;
  onOpenEditModel: (model: ProductModel) => void;
  onOpenPurchaseStock: (modelId?: string) => void;
  onOpenLabelModal: (device: DeviceItem) => void;
  onOpenImeiLookup: (imei: string) => void;
  onOpenStockAudit?: () => void;
  setActiveTab: (tab: string) => void;
}

export const DevicesView: React.FC<DevicesViewProps> = ({
  onOpenAddDevice,
  onOpenEditModel,
  onOpenPurchaseStock,
  onOpenLabelModal,
  onOpenImeiLookup,
  onOpenStockAudit,
  setActiveTab
}) => {
  const {
    devices,
    accessories,
    invoices,
    productModels,
    priceChangeLogs,
    deleteDevice,
    deleteProductModel,
    addToCart,
    hasPermission,
    shopSettings
  } = useInventory();

  const canViewCostAndProfit = hasPermission('viewCostAndProfit');
  const canEditInventory = hasPermission('editInventory');
  const canDeleteInventory = hasPermission('editInventory') && hasPermission('editDeleteRecords');
  const canCreateSales = hasPermission('createSales');

  const [viewMode, setViewMode] = useState<'stock' | 'catalog' | 'price_log'>(() =>
    devices.length === 0 && productModels.length > 0 ? 'catalog' : 'stock'
  );
  const [priceFieldFilter, setPriceFieldFilter] = useState<'ALL' | 'Purchase Cost' | 'Wholesale Price' | 'Retail / Selling Price'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'used_phones' | UnitTrackedCategory>('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [selectedCondition, setSelectedCondition] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('In Stock');
  const [onlyTradeIn, setOnlyTradeIn] = useState<boolean>(false);
  const [copiedImei, setCopiedImei] = useState<string | null>(null);
  const [isQuickDemandOpen, setIsQuickDemandOpen] = useState<boolean>(false);
  const [verificationDevice, setVerificationDevice] = useState<DeviceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'model'; model: ProductModel }
    | { kind: 'device'; device: DeviceItem }
    | null
  >(null);

  const brands = useMemo(() => {
    const set = new Set<string>();
    devices.forEach((d) => set.add(d.brand));
    productModels.forEach((m) => set.add(m.brand));
    return ['All', ...Array.from(set)];
  }, [devices, productModels]);

  const conditions = [
    'All',
    'Brand New',
    'Open Box',
    'Refurbished Grade A',
    'Refurbished Grade B',
    'Pre-Owned'
  ];
  const statuses = [
    'All',
    'In Stock',
    'Sold',
    'In Repair',
    'Warranty Claim',
    'Returned to Supplier',
    'Returned',
    'Audit Missing'
  ];

  // Filtered physical devices
  const filteredDevices = devices.filter((d) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      d.modelName.toLowerCase().includes(q) ||
      d.brand.toLowerCase().includes(q) ||
      d.variant.toLowerCase().includes(q) ||
      d.imei1.toLowerCase().includes(q) ||
      (d.imei2 && d.imei2.toLowerCase().includes(q)) ||
      (d.chassisNumber && d.chassisNumber.toLowerCase().includes(q)) ||
      (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase().includes(q)) ||
      (d.serialNumber && d.serialNumber.toLowerCase().includes(q)) ||
      (d.sellerCnic && d.sellerCnic.toLowerCase().includes(q)) ||
      (d.tradeInCustomerName && d.tradeInCustomerName.toLowerCase().includes(q)) ||
      d.barcode.toLowerCase().includes(q);

    const cat = resolveDeviceCategory(d);
    const matchesCategory =
      selectedCategory === 'All'
        ? true
        : selectedCategory === 'used_phones'
        ? isUsedPhoneDevice(d)
        : cat === selectedCategory;
    const matchesBrand = selectedBrand === 'All' || d.brand === selectedBrand;
    const matchesCondition = selectedCondition === 'All' || d.condition === selectedCondition;
    const matchesStatus = selectedStatus === 'All' || d.status === selectedStatus;
    const matchesTradeIn = !onlyTradeIn || Boolean(d.isTradeIn);

    return (
      matchesSearch &&
      matchesCategory &&
      matchesBrand &&
      matchesCondition &&
      matchesStatus &&
      matchesTradeIn
    );
  });

  // Filtered catalog models
  const filteredModels = productModels.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      m.brand.toLowerCase().includes(q) ||
      m.modelName.toLowerCase().includes(q) ||
      m.variant.toLowerCase().includes(q) ||
      m.color.toLowerCase().includes(q);
    const cat = resolveModelCategory(m);
    const matchesCategory =
      selectedCategory === 'All' || selectedCategory === 'used_phones'
        ? true
        : cat === selectedCategory;
    const matchesBrand = selectedBrand === 'All' || m.brand === selectedBrand;
    return matchesSearch && matchesCategory && matchesBrand;
  });

  const filteredPriceLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return priceChangeLogs.filter((entry) => {
      if (!canViewCostAndProfit && entry.fieldChanged === 'Purchase Cost') return false;
      if (priceFieldFilter !== 'ALL' && entry.fieldChanged !== priceFieldFilter) return false;
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'used_phones' &&
        entry.productCategory !== selectedCategory
      )
        return false;
      if (q && !entry.itemName.toLowerCase().includes(q) && !entry.changedByName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [priceChangeLogs, searchQuery, priceFieldFilter, selectedCategory, canViewCostAndProfit]);

  const getModelStockCount = (model: ProductModel) => {
    return devices.filter((d) => {
      if (d.status !== 'In Stock') return false;
      if (d.productModelId && d.productModelId === model.id) return true;
      return (
        d.brand.trim().toLowerCase() === model.brand.trim().toLowerCase() &&
        d.modelName.trim().toLowerCase() === model.modelName.trim().toLowerCase() &&
        d.variant.trim().toLowerCase() === model.variant.trim().toLowerCase()
      );
    }).length;
  };

  const handleCopyImei = (imei: string) => {
    navigator.clipboard.writeText(imei);
    setCopiedImei(imei);
    setTimeout(() => setCopiedImei(null), 1800);
  };

  const handleDirectSell = (device: DeviceItem) => {
    const cat = resolveDeviceCategory(device);
    const ids = getDeviceIdentifiers(device);
    addToCart({
      id: `cart-${device.id}`,
      type: 'device',
      itemId: device.id,
      title: `${device.brand} ${device.modelName}`,
      subtitle: `${device.variant} · ${device.color}`,
      productCategory: cat,
      imei: cat === 'mobile_phone' ? device.imei1 : ids.primaryValue,
      chassisNumber: device.chassisNumber,
      motorOrBatterySerial: device.motorOrBatterySerial,
      serialNumber: device.serialNumber,
      unitPrice: device.sellingPrice,
      retailPrice: device.sellingPrice,
      wholesalePrice: device.wholesalePrice,
      priceTier: 'retail',
      costPrice: device.purchaseCost,
      quantity: 1,
      discount: 0,
      warrantyMonths: device.warrantyMonths,
      availableStock: 1
    });
    setActiveTab('pos');
  };

  const getDeviceSaleAndProfit = (device: DeviceItem) => {
    if (device.status === 'Sold' && device.soldInvoiceId) {
      const inv = invoices.find((i) => i.invoiceNumber === device.soldInvoiceId);
      const line = inv?.items.find(
        (it) =>
          it.itemId === device.id ||
          (it.imei && it.imei.toLowerCase() === device.imei1.toLowerCase())
      );
      if (line) {
        const effectiveRate =
          line.quantity > 0 ? +(line.total / line.quantity).toFixed(2) : line.unitPrice;
        const realizedProfit = +(effectiveRate - device.purchaseCost).toFixed(2);
        return {
          effectiveRate,
          profit: realizedProfit,
          pct:
            device.purchaseCost > 0
              ? Math.round((realizedProfit / device.purchaseCost) * 100)
              : 0,
          isRealized: true
        };
      }
    }
    const estProfit = +(device.sellingPrice - device.purchaseCost).toFixed(2);
    return {
      effectiveRate: device.sellingPrice,
      profit: estProfit,
      pct: device.purchaseCost > 0 ? Math.round((estProfit / device.purchaseCost) * 100) : 0,
      isRealized: device.status === 'Sold'
    };
  };

  const inStockList = devices.filter((d) => d.status === 'In Stock');
  const inStockCost = inStockList.reduce((acc, d) => acc + d.purchaseCost, 0);
  const inStockRetail = inStockList.reduce((acc, d) => acc + d.sellingPrice, 0);
  const lowBatchCount = accessories.filter((a) => a.stockQuantity <= a.minReorderLevel).length;

  const usedPhonesSummary = useMemo(() => {
    const allUsed = devices.filter((d) => isUsedPhoneDevice(d));
    const inStockUsed = allUsed.filter((d) => d.status === 'In Stock');
    const soldUsed = allUsed.filter((d) => d.status === 'Sold');
    const capitalLocked = inStockUsed.reduce((sum, d) => sum + d.purchaseCost, 0);
    const projectedRevenue = inStockUsed.reduce((sum, d) => sum + d.sellingPrice, 0);
    const realizedProfit = soldUsed.reduce(
      (sum, d) => sum + getDeviceSaleAndProfit(d).profit,
      0
    );
    const tradeInCount = allUsed.filter((d) => Boolean(d.isTradeIn)).length;
    return {
      inStockCount: inStockUsed.length,
      soldCount: soldUsed.length,
      capitalLocked,
      projectedRevenue,
      realizedProfit,
      tradeInCount
    };
  }, [devices, invoices]);

  return (
    <div className="space-y-5">
      {/* Top Header & Metrics Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-indigo-600" />
            Product Catalog &amp; Unit Inventory (Phones · EV Bikes · Appliances)
          </h2>
          <div className="text-xs text-[#475569] mt-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>Units in Stock:</span>
              <strong className="font-mono tabular-nums">{inStockList.length}</strong>
            </span>
            {lowBatchCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('accessories')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-semibold transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Low Stock Batch:</span>
                <strong className="font-mono tabular-nums">{lowBatchCount} items</strong>
              </button>
            )}
            <span className="font-semibold text-[#0F172A]">{productModels.length} Catalog Models</span>
            {canViewCostAndProfit && (
              <>
                <span className="text-slate-300">·</span>
                <span>
                  Capital Invested:{' '}
                  <strong className="text-[#0F172A] font-mono tabular-nums">
                    {shopSettings.currencySymbol}{inStockCost.toLocaleString()}
                  </strong>
                </span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span>
              Projected Revenue:{' '}
              <strong className="text-emerald-600 font-mono tabular-nums">
                {shopSettings.currencySymbol}{inStockRetail.toLocaleString()}
              </strong>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {(hasPermission('viewInventory') || hasPermission('viewSales') || hasPermission('createSales')) && (
            <button
              type="button"
              onClick={() => setActiveTab('wholesale_catalog')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors shadow-sm whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Wholesale Catalog PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsQuickDemandOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition-colors shadow-sm whitespace-nowrap"
          >
            <BellPlus className="w-3.5 h-3.5" />
            <span>Log Demand</span>
          </button>
          {(hasPermission('viewInventory') || hasPermission('viewReports')) && (
            <button
              type="button"
              onClick={() => setActiveTab('stock_movement')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 transition-colors shadow-sm whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Movement &amp; Dead Stock</span>
            </button>
          )}
          {onOpenStockAudit && (
            <button
              type="button"
              onClick={onOpenStockAudit}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors shadow-sm whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Stock Audit</span>
            </button>
          )}
          {canEditInventory && (
            <>
              <button
                onClick={() => onOpenPurchaseStock()}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-semibold rounded-lg border border-[#E2E8F0] transition-colors shadow-sm whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                <span>Purchase Stock</span>
              </button>
              <button
                onClick={onOpenAddDevice}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Catalog Model</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode Switcher & Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-sm gap-1">
          <button
            type="button"
            onClick={() => setViewMode('stock')}
            className={`px-3 py-2 md:py-1.5 min-h-[44px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'stock'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Physical Stock (Units)</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                viewMode === 'stock' ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              {devices.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('catalog')}
            className={`px-3 py-2 md:py-1.5 min-h-[44px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'catalog'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Product Catalog (Models)</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                viewMode === 'catalog' ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              {productModels.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('price_log')}
            className={`px-3 py-2 md:py-1.5 min-h-[44px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'price_log'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Price Change Log</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                viewMode === 'price_log' ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              {priceChangeLogs.length}
            </span>
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 bg-white border border-[#E2E8F0] rounded-xl p-1 shadow-sm">
          {(
            [
              { id: 'All', label: 'All Units' },
              { id: 'mobile_phone', label: 'Mobile Phones' },
              {
                id: 'used_phones',
                label: `Used Phones (${usedPhonesSummary.inStockCount})`
              },
              { id: 'ev_bike', label: 'EV Bikes' },
              { id: 'home_appliance', label: 'Home Appliances' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedCategory(tab.id);
                if (tab.id === 'used_phones' && viewMode !== 'stock') {
                  setViewMode('stock');
                }
              }}
              className={`px-2.5 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedCategory === tab.id
                  ? tab.id === 'used_phones'
                    ? 'bg-amber-600 text-white'
                    : 'bg-indigo-600 text-white'
                  : tab.id === 'used_phones'
                  ? 'text-amber-800 hover:bg-amber-50'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Used Phones & Trade-In Stock Summary Strip */}
      {viewMode === 'stock' && selectedCategory === 'used_phones' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
            <div className="text-[11px] font-semibold text-amber-900 flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 text-amber-700" />
              <span>Used Phones In Stock</span>
            </div>
            <div className="font-mono text-lg font-extrabold text-[#0F172A] mt-1 tabular-nums">
              {usedPhonesSummary.inStockCount}
            </div>
            <div className="text-[10px] text-amber-800 mt-0.5">
              {usedPhonesSummary.tradeInCount} Trade-In units tracked total
            </div>
          </div>

          {canViewCostAndProfit && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-[#475569]">
                Used Stock Capital (Trade-In / Buy)
              </div>
              <div className="font-mono text-lg font-extrabold text-[#0F172A] mt-1 tabular-nums">
                {shopSettings.currencySymbol}
                {usedPhonesSummary.capitalLocked.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#475569] mt-0.5">
                Projected Resale: {shopSettings.currencySymbol}
                {usedPhonesSummary.projectedRevenue.toLocaleString()}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5">
            <div className="text-[11px] font-semibold text-[#475569]">Used Phones Resold</div>
            <div className="font-mono text-lg font-extrabold text-indigo-700 mt-1 tabular-nums">
              {usedPhonesSummary.soldCount}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">
              Click status &quot;Sold&quot; below to inspect
            </div>
          </div>

          {canViewCostAndProfit && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-emerald-900">
                Realized Used Re-Sale Profit
              </div>
              <div
                className={`font-mono text-lg font-extrabold mt-1 tabular-nums ${
                  usedPhonesSummary.realizedProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {usedPhonesSummary.realizedProfit >= 0 ? '+' : ''}
                {shopSettings.currencySymbol}
                {usedPhonesSummary.realizedProfit.toLocaleString()}
              </div>
              <div className="text-[10px] text-emerald-800 mt-0.5">
                Sale Price minus Trade-In / Buy Cost
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Search */}
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                viewMode === 'price_log'
                  ? 'Search price change history by item name or staff...'
                  : viewMode === 'catalog'
                  ? 'Search catalog by Brand, Model, Spec, or Color...'
                  : 'Search by Model, Brand, IMEI, Chassis #, Motor #, Serial #, or Barcode...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          {viewMode === 'price_log' ? (
            <>
              <div>
                <select
                  value={priceFieldFilter}
                  onChange={(e) =>
                    setPriceFieldFilter(
                      e.target.value as 'ALL' | 'Purchase Cost' | 'Wholesale Price' | 'Retail / Selling Price'
                    )
                  }
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="ALL">All Price Fields</option>
                  {canViewCostAndProfit && <option value="Purchase Cost">Purchase Cost</option>}
                  <option value="Wholesale Price">Wholesale Price</option>
                  <option value="Retail / Selling Price">Retail / Selling Price</option>
                </select>
              </div>
              <div className="flex items-center justify-end text-xs text-[#475569] font-mono">
                {filteredPriceLogs.length} Price Update{filteredPriceLogs.length === 1 ? '' : 's'}
              </div>
            </>
          ) : (
            <>
              {/* Brand select */}
              <div>
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="All">All Brands</option>
                  {brands.filter((b) => b !== 'All').map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              {/* Condition select (only relevant in Stock view) */}
              {viewMode === 'stock' ? (
                <div>
                  <select
                    value={selectedCondition}
                    onChange={(e) => setSelectedCondition(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="All">All Conditions</option>
                    {conditions.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center justify-end text-xs text-[#475569] font-mono">
                  {filteredModels.length} of {productModels.length} Models
                </div>
              )}
            </>
          )}
        </div>

        {/* Status segmented buttons (only in Stock view) */}
        {viewMode === 'stock' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
              <span className="text-[11px] text-[#475569] font-medium mr-1">Status:</span>
              {statuses.map((status) => (
                <button
                  key={status}
                  onClick={() => setSelectedStatus(status)}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
                    selectedStatus === status
                      ? 'bg-indigo-600 text-white'
                      : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
                  }`}
                >
                  {status}
                  <span className="ml-1 text-[10px] opacity-80 font-mono">
                    (
                    {status === 'All'
                      ? devices.length
                      : devices.filter((d) => d.status === status).length}
                    )
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOnlyTradeIn((prev) => !prev)}
                className={`px-2.5 py-1 text-xs rounded-md font-semibold transition-colors whitespace-nowrap border ${
                  onlyTradeIn
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                Trade-In Only ({devices.filter((d) => Boolean(d.isTradeIn)).length})
              </button>
            </div>

            <span className="text-xs text-[#475569] font-mono hidden sm:inline">
              Showing {filteredDevices.length} of {devices.length}
            </span>
          </div>
        )}
      </div>

      {/* Main Content Table */}
      {viewMode === 'price_log' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredPriceLogs.length === 0 ? (
            <div className="p-12 text-center">
              <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">No Price Changes Recorded Yet</h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Whenever any Purchase Cost, Wholesale Rate, or Retail Selling Price is modified on a Catalog Model, Unit, or Accessory, the old vs. new rate audit is logged automatically here.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredPriceLogs.map((log) => {
                  const diff = log.newPrice - log.oldPrice;
                  const catMeta = log.productCategory
                    ? PRODUCT_CATEGORY_META[log.productCategory]
                    : null;
                  return (
                    <div key={log.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0F172A] truncate">
                            {log.itemName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] uppercase font-mono text-[#475569] bg-slate-100 px-1.5 py-0.5 rounded">
                              {log.itemType}
                            </span>
                            {catMeta && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-[#0F172A]">
                              · {log.fieldChanged}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold text-xs tabular-nums shrink-0 ${
                            diff > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {diff > 0 ? '+' : ''}
                          {shopSettings.currencySymbol}
                          {diff.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                        <span className="text-[#475569]">
                          {shopSettings.currencySymbol}
                          {log.oldPrice.toLocaleString()} →{' '}
                          <strong className="text-[#0F172A]">
                            {shopSettings.currencySymbol}
                            {log.newPrice.toLocaleString()}
                          </strong>
                        </span>
                        <span className="text-[11px] font-sans text-[#475569]">
                          {log.date} · {log.changedByName}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time</th>
                      <th className="py-3 px-4 whitespace-nowrap">Item &amp; Type</th>
                      <th className="py-3 px-4 whitespace-nowrap">Price Field</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Old Price</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">New Price</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Variance</th>
                      <th className="py-3 px-4 whitespace-nowrap">Updated By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredPriceLogs.map((log) => {
                      const diff = log.newPrice - log.oldPrice;
                      const catMeta = log.productCategory
                        ? PRODUCT_CATEGORY_META[log.productCategory]
                        : null;
                      return (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-[#475569]">
                            <div className="font-semibold text-[#0F172A]">{log.date}</div>
                            <div>{new Date(log.timestamp).toLocaleTimeString()}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0F172A]">{log.itemName}</div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] uppercase font-mono text-[#475569] bg-slate-100 px-1.5 py-0.2 rounded">
                                {log.itemType}
                              </span>
                              {catMeta && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-medium text-[#0F172A]">
                            {log.fieldChanged}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-[#475569] tabular-nums whitespace-nowrap">
                            {shopSettings.currencySymbol}
                            {log.oldPrice.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                            {shopSettings.currencySymbol}
                            {log.newPrice.toLocaleString()}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              diff > 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {diff > 0 ? '+' : ''}
                            {shopSettings.currencySymbol}
                            {diff.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-[#475569]">
                            {log.changedByName}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : viewMode === 'catalog' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredModels.length === 0 ? (
            <div className="p-12 text-center">
              <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">
                {productModels.length === 0
                  ? 'No Phone Models in Catalog Yet'
                  : 'No models match your search'}
              </h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Add product templates (Brand, Model, Storage Variant, Color, Optional Default Pricing) here first, then scan IMEIs during Purchase Bills.
              </p>
              {canEditInventory && (
                <button
                  onClick={onOpenAddDevice}
                  className="mt-4 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Phone Model</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredModels.map((model) => {
                  const stockCount = getModelStockCount(model);
                  const modelCat = resolveModelCategory(model);
                  const catMeta = PRODUCT_CATEGORY_META[modelCat];
                  return (
                    <div key={model.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-[#0F172A]">
                              {model.brand} {model.modelName}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {model.variant} · {model.color || 'Assorted'}
                            {model.defaultWarrantyMonths !== undefined &&
                              ` · ${model.defaultWarrantyMonths}m warranty`}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center px-2 py-1 rounded font-mono text-[11px] font-bold ${
                            stockCount > 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                          }`}
                        >
                          {stockCount} {stockCount === 1 ? 'Unit' : 'Units'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs">
                        <div>
                          <div className="text-[10px] text-[#475569]">Retail Rate</div>
                          <div className="font-mono font-bold text-indigo-600 tabular-nums">
                            {model.defaultSellingPrice !== undefined
                              ? `${shopSettings.currencySymbol}${model.defaultSellingPrice.toLocaleString()}`
                              : '—'}
                          </div>
                          {model.clearancePrice !== undefined && model.clearancePrice > 0 && (
                            <div className="text-[10px] font-mono font-bold text-rose-700">
                              Offer: {shopSettings.currencySymbol}
                              {model.clearancePrice.toLocaleString()}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="text-[10px] text-[#475569]">Wholesale</div>
                          <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                            {model.defaultWholesalePrice !== undefined
                              ? `${shopSettings.currencySymbol}${model.defaultWholesalePrice.toLocaleString()}`
                              : '—'}
                          </div>
                        </div>
                        {canViewCostAndProfit && (
                          <div>
                            <div className="text-[10px] text-[#475569]">Default Cost</div>
                            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
                              {model.defaultPurchaseCost !== undefined
                                ? `${shopSettings.currencySymbol}${model.defaultPurchaseCost.toLocaleString()}`
                                : '—'}
                            </div>
                          </div>
                        )}
                      </div>

                      {(canEditInventory || canDeleteInventory) && (
                        <div className="flex items-center gap-2 pt-0.5">
                          {canEditInventory && (
                            <>
                              <button
                                onClick={() => onOpenPurchaseStock(model.id)}
                                className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Stock-In</span>
                              </button>
                              <button
                                onClick={() => onOpenEditModel(model)}
                                className="min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            </>
                          )}
                          {canDeleteInventory && (
                            <button
                              onClick={() => setDeleteTarget({ kind: 'model', model })}
                              aria-label="Delete Model"
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Brand &amp; Model Name</th>
                      <th className="py-3 px-4">Storage / Memory Variant</th>
                      <th className="py-3 px-4">Color / Finish</th>
                      {canViewCostAndProfit && (
                        <th className="py-3 px-4 text-right">Default Cost</th>
                      )}
                      <th className="py-3 px-4 text-right">Wholesale</th>
                      <th className="py-3 px-4 text-right">Default Retail</th>
                      <th className="py-3 px-4 text-center">In Stock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredModels.map((model) => {
                      const stockCount = getModelStockCount(model);
                      const modelCat = resolveModelCategory(model);
                      const catMeta = PRODUCT_CATEGORY_META[modelCat];
                      return (
                        <tr key={model.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-[#0F172A]">
                                {model.brand} {model.modelName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                              Added {model.createdAt}
                              {model.defaultWarrantyMonths !== undefined && (
                                <span> · {model.defaultWarrantyMonths}m warranty</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium text-[#0F172A]">
                            {model.variant}
                          </td>
                          <td className="py-3 px-4 text-[#475569]">
                            {model.color || 'Assorted'}
                          </td>
                          {canViewCostAndProfit && (
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0F172A]">
                              {model.defaultPurchaseCost !== undefined
                                ? `${shopSettings.currencySymbol}${model.defaultPurchaseCost.toLocaleString()}`
                                : '—'}
                            </td>
                          )}
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            {model.defaultWholesalePrice !== undefined
                              ? `${shopSettings.currencySymbol}${model.defaultWholesalePrice.toLocaleString()}`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-indigo-600">
                            {model.defaultSellingPrice !== undefined
                              ? `${shopSettings.currencySymbol}${model.defaultSellingPrice.toLocaleString()}`
                              : '—'}
                            {model.clearancePrice !== undefined && model.clearancePrice > 0 && (
                              <div className="text-[10px] font-bold text-rose-700">
                                Clearance: {shopSettings.currencySymbol}
                                {model.clearancePrice.toLocaleString()}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                                stockCount > 0
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                              }`}
                            >
                              {stockCount} {stockCount === 1 ? 'Unit' : 'Units'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            {canEditInventory && (
                              <>
                                <button
                                  onClick={() => onOpenPurchaseStock(model.id)}
                                  title="Purchase Stock & Scan IMEIs for this model"
                                  className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  <span>Stock-In</span>
                                </button>

                                <button
                                  onClick={() => onOpenEditModel(model)}
                                  title="Edit Product Model"
                                  className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded transition-colors inline-block"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {canDeleteInventory && (
                              <button
                                onClick={() => setDeleteTarget({ kind: 'model', model })}
                                title="Delete Model"
                                className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded transition-colors inline-block"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          {filteredDevices.length === 0 ? (
            <div className="p-12 text-center">
              <Smartphone className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">No physical IMEI stock yet</h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                Add a Phone Model to your Product Catalog, or create a Purchase Bill to scan IMEIs into stock.
              </p>
              {canEditInventory && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={onOpenAddDevice}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold"
                  >
                    + Add Phone Model
                  </button>
                  <button
                    onClick={() => onOpenPurchaseStock()}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                  >
                    + Purchase Stock (Scan IMEI)
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredDevices.map((device) => {
                  const saleProfitInfo = getDeviceSaleAndProfit(device);
                  const profit = saleProfitInfo.profit;
                  const profitMarginPct = saleProfitInfo.pct;
                  const hasVerification = hasSellerVerificationData(device);
                  const photoCount = countSellerVerificationPhotos(device.sellerVerification);
                  const devCat = resolveDeviceCategory(device);
                  const catMeta = PRODUCT_CATEGORY_META[devCat];
                  const ids = getDeviceIdentifiers(device);
                  const agingCfg = normalizeStockAgingConfig(shopSettings.stockAgingConfig);
                  const days = daysBetweenDates(device.purchaseDate, getTodayIsoDate());
                  const badgeLabel =
                    days >= agingCfg.deadStockDays
                      ? `Dead · ${days}d`
                      : days >= agingCfg.slowMovingDays
                      ? `Slow · ${days}d`
                      : `Running · ${days}d`;
                  const badgeCls =
                    days >= agingCfg.deadStockDays
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : days >= agingCfg.slowMovingDays
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-50 text-[#475569] border-[#E2E8F0]';

                  return (
                    <div key={device.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-[#0F172A]">
                              {device.brand} {device.modelName}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                            {device.isTradeIn && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                                Trade-In
                              </span>
                            )}
                            {device.sellerVerification?.affidavitConfirmed && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                                Affidavit ✓
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {device.variant} · {device.color} · {device.condition}
                            {device.batteryHealth !== undefined && ` · ${device.batteryHealth}% BH`}
                          </div>
                          {hasVerification && (
                            <div className="text-[11px] text-indigo-700 mt-0.5">
                              Seller: {device.sellerVerification?.sellerName || device.tradeInCustomerName || 'Recorded'}
                              {photoCount > 0 ? ` · ${photoCount} ID Photo${photoCount > 1 ? 's' : ''}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                              device.status === 'In Stock'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : device.status === 'Sold'
                                ? 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                                : device.status === 'Returned to Supplier' ||
                                  device.status === 'Audit Missing'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {device.status}
                          </span>
                          {device.status === 'In Stock' && (
                            <div>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${badgeCls}`}
                              >
                                {badgeLabel}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[10px] text-[#475569]">{ids.primaryLabel}</div>
                          <button
                            onClick={() => onOpenImeiLookup(ids.primaryValue)}
                            className="font-mono font-bold text-indigo-600 hover:underline inline-flex items-center gap-1 break-all text-left"
                          >
                            <span>{ids.primaryValue}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </button>
                          {ids.secondaryValue && (
                            <div className="text-[10px] font-mono text-[#475569]">
                              {ids.secondaryLabel}: {ids.secondaryValue}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => handleCopyImei(ids.primaryValue)}
                          aria-label={`Copy ${ids.primaryLabel}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center bg-white border border-[#E2E8F0] rounded-lg text-[#475569]"
                        >
                          {copiedImei === ids.primaryValue ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-50 border border-[#E2E8F0] rounded-lg p-2">
                          <div className="text-[10px] text-[#475569]">
                            {device.status === 'Sold' ? 'Sold Price' : 'Selling Rate'}
                          </div>
                          <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                            {shopSettings.currencySymbol}
                            {saleProfitInfo.effectiveRate.toLocaleString()}
                          </div>
                          {device.clearancePrice !== undefined && device.clearancePrice > 0 && (
                            <div className="text-[10px] font-mono font-bold text-rose-700">
                              Offer: {shopSettings.currencySymbol}
                              {device.clearancePrice.toLocaleString()}
                            </div>
                          )}
                        </div>
                        {canViewCostAndProfit ? (
                          <div className="bg-slate-50 border border-[#E2E8F0] rounded-lg p-2">
                            <div className="text-[10px] text-[#475569]">
                              {device.status === 'Sold' ? 'Cost / Realized Profit' : 'Cost / Profit'}
                            </div>
                            <div className="font-mono text-[#475569] tabular-nums">
                              Cost: {shopSettings.currencySymbol}
                              {device.purchaseCost.toLocaleString()}
                            </div>
                            <div
                              className={`font-mono font-semibold tabular-nums ${
                                profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {profit >= 0 ? '+' : ''}
                              {shopSettings.currencySymbol}
                              {profit.toLocaleString()} ({profitMarginPct}%)
                            </div>
                          </div>
                        ) : (
                          <div className="bg-slate-50 border border-[#E2E8F0] rounded-lg p-2">
                            <div className="text-[10px] text-[#475569]">Warranty / W/S</div>
                            <div className="font-mono font-semibold text-[#0F172A]">
                              {device.warrantyMonths > 0 ? `${device.warrantyMonths}m` : 'Standard'}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {device.status === 'In Stock' && canCreateSales && (
                          <button
                            onClick={() => handleDirectSell(device)}
                            className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Sell in POS</span>
                          </button>
                        )}
                        {hasVerification && (
                          <button
                            type="button"
                            onClick={() => setVerificationDevice(device)}
                            className="min-h-[44px] px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Affidavit</span>
                          </button>
                        )}
                        <button
                          onClick={() => onOpenLabelModal(device)}
                          className="min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Label</span>
                        </button>
                        {canDeleteInventory && (
                          <button
                            onClick={() => setDeleteTarget({ kind: 'device', device })}
                            aria-label="Delete Device"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Product &amp; Specifications</th>
                      <th className="py-3 px-4">IMEI / Chassis / Serial #</th>
                      <th className="py-3 px-4">Condition &amp; Battery</th>
                      <th className="py-3 px-4">
                        {canViewCostAndProfit ? 'Cost / Selling' : 'Selling Price'}
                      </th>
                      {canViewCostAndProfit && (
                        <th className="py-3 px-4">Profit Margin</th>
                      )}
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredDevices.map((device) => {
                      const saleProfitInfo = getDeviceSaleAndProfit(device);
                      const profit = saleProfitInfo.profit;
                      const profitMarginPct = saleProfitInfo.pct;
                      const hasVerification = hasSellerVerificationData(device);
                      const photoCount = countSellerVerificationPhotos(device.sellerVerification);
                      const devCat = resolveDeviceCategory(device);
                      const catMeta = PRODUCT_CATEGORY_META[devCat];
                      const ids = getDeviceIdentifiers(device);

                      return (
                        <tr key={device.id} className="hover:bg-slate-50 transition-colors group">
                          {/* Device & Specs */}
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0F172A] flex items-center gap-1.5 flex-wrap">
                              <span>
                                {device.brand} {device.modelName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                              {device.isTradeIn && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                                  Trade-In
                                </span>
                              )}
                              {device.sellerVerification?.affidavitConfirmed && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                                  Affidavit ✓
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#475569] flex items-center gap-2 mt-0.5">
                              <span>{device.variant}</span>
                              <span className="text-slate-300">·</span>
                              <span className="text-[#0F172A]">{device.color}</span>
                              {device.warrantyMonths > 0 && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono">{device.warrantyMonths}m warranty</span>
                                </>
                              )}
                            </div>
                            {hasVerification && (
                              <div className="text-[10px] text-indigo-700 mt-0.5">
                                Seller: {device.sellerVerification?.sellerName || device.tradeInCustomerName || 'Recorded'}
                                {photoCount > 0 ? ` · ${photoCount} ID Photo${photoCount > 1 ? 's' : ''}` : ''}
                              </div>
                            )}
                          </td>

                          {/* Unit Identifiers (IMEI / Chassis / Motor / Serial) */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-semibold text-[#475569]">
                                {ids.primaryLabel}:
                              </span>
                              <button
                                onClick={() => onOpenImeiLookup(ids.primaryValue)}
                                title="Click to view unit timeline"
                                className="font-mono text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline flex items-center gap-1"
                              >
                                {ids.primaryValue}
                                <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                              </button>
                              <button
                                onClick={() => handleCopyImei(ids.primaryValue)}
                                className="text-[#475569] hover:text-[#0F172A] p-0.5"
                                title={`Copy ${ids.primaryLabel}`}
                              >
                                {copiedImei === ids.primaryValue ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {ids.secondaryValue && (
                              <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                {ids.secondaryLabel}: {ids.secondaryValue}
                              </div>
                            )}
                            {ids.tertiaryValue && (
                              <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                {ids.tertiaryLabel}: {ids.tertiaryValue}
                              </div>
                            )}
                          </td>

                          {/* Condition & Battery */}
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#0F172A]">{device.condition}</div>
                            {device.batteryHealth !== undefined && (
                              <div className="text-[11px] font-mono text-[#475569] mt-0.5 flex items-center gap-1">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    device.batteryHealth >= 90
                                      ? 'bg-emerald-500'
                                      : device.batteryHealth >= 80
                                      ? 'bg-amber-500'
                                      : 'bg-rose-500'
                                  }`}
                                ></span>
                                {device.batteryHealth}% Battery Health
                              </div>
                            )}
                          </td>

                          {/* Cost / Selling */}
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                              {shopSettings.currencySymbol}{saleProfitInfo.effectiveRate.toFixed(2)}
                            </div>
                            {device.status === 'Sold' && (
                              <div className="text-[10px] text-indigo-700 font-semibold">Sold Rate</div>
                            )}
                            {device.clearancePrice !== undefined && device.clearancePrice > 0 && (
                              <div className="text-[10px] font-mono font-bold text-rose-700 tabular-nums">
                                Clearance: {shopSettings.currencySymbol}{device.clearancePrice.toFixed(2)}
                              </div>
                            )}
                            {device.wholesalePrice !== undefined && device.wholesalePrice > 0 && (
                              <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                                W/S: {shopSettings.currencySymbol}{device.wholesalePrice.toFixed(2)}
                              </div>
                            )}
                            {canViewCostAndProfit && (
                              <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                                {device.isTradeIn ? 'Trade-In Cost' : 'Cost'}: {shopSettings.currencySymbol}{device.purchaseCost.toFixed(2)}
                              </div>
                            )}
                          </td>

                          {/* Profit Margin */}
                          {canViewCostAndProfit && (
                            <td className="py-3 px-4">
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {profit >= 0 ? '+' : ''}
                                {shopSettings.currencySymbol}
                                {profit.toFixed(2)}
                              </span>
                              <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                                {profitMarginPct >= 0 ? '+' : ''}
                                {profitMarginPct}% {saleProfitInfo.isRealized ? 'Realized' : 'ROI'}
                              </div>
                            </td>
                          )}

                          {/* Status */}
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                                device.status === 'In Stock'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : device.status === 'Sold'
                                  ? 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                                  : device.status === 'Returned to Supplier' ||
                                    device.status === 'Audit Missing'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {device.status}
                            </span>
                            {device.status === 'In Stock' &&
                              (() => {
                                const agingCfg = normalizeStockAgingConfig(shopSettings.stockAgingConfig);
                                const days = daysBetweenDates(device.purchaseDate, getTodayIsoDate());
                                const badgeLabel =
                                  days >= agingCfg.deadStockDays
                                    ? `Dead · ${days}d`
                                    : days >= agingCfg.slowMovingDays
                                    ? `Slow · ${days}d`
                                    : `Running · ${days}d`;
                                const badgeCls =
                                  days >= agingCfg.deadStockDays
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : days >= agingCfg.slowMovingDays
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-50 text-[#475569] border-[#E2E8F0]';
                                return (
                                  <div className="mt-1">
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold border ${badgeCls}`}
                                    >
                                      {badgeLabel}
                                    </span>
                                  </div>
                                );
                              })()}
                            {device.status === 'Sold' && device.soldInvoiceId && (
                              <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                {device.soldInvoiceId}
                              </div>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            {device.status === 'In Stock' && canCreateSales && (
                              <button
                                onClick={() => handleDirectSell(device)}
                                title="Sell this phone in POS"
                                className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <ShoppingCart className="w-3 h-3" />
                                <span>Sell</span>
                              </button>
                            )}

                            {hasVerification && (
                              <button
                                type="button"
                                onClick={() => setVerificationDevice(device)}
                                title="View & Print Seller Verification / Affidavit"
                                className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <FileCheck2 className="w-3 h-3" />
                                <span>Affidavit</span>
                              </button>
                            )}

                            <button
                              onClick={() => onOpenLabelModal(device)}
                              title="Print Box IMEI Barcode Label"
                              className="p-1 text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded transition-colors inline-block"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>

                            {canDeleteInventory && (
                              <button
                                onClick={() => setDeleteTarget({ kind: 'device', device })}
                                title="Delete Device"
                                className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded transition-colors inline-block"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      <SellerVerificationModal
        device={verificationDevice}
        onClose={() => setVerificationDevice(null)}
      />

      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'model'
            ? 'Delete Catalog Product Model'
            : 'Delete Unit Inventory Record'
        }
        itemLabel={
          deleteTarget?.kind === 'model'
            ? `${deleteTarget.model.brand} ${deleteTarget.model.modelName} (${deleteTarget.model.variant})`
            : deleteTarget?.kind === 'device'
            ? `${deleteTarget.device.brand} ${deleteTarget.device.modelName} · ${getDeviceIdentifiers(deleteTarget.device).primaryLabel}: ${getDeviceIdentifiers(deleteTarget.device).primaryValue}`
            : ''
        }
        warningText={
          deleteTarget?.kind === 'model'
            ? 'Removes this model template from your Product Catalog. Existing physical stock will not be deleted.'
            : 'Permanently removes this physical unit from inventory.'
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'model') {
            deleteProductModel(deleteTarget.model.id);
          } else {
            deleteDevice(deleteTarget.device.id);
          }
          setDeleteTarget(null);
        }}
      />

      <QuickDemandModal
        isOpen={isQuickDemandOpen}
        onClose={() => setIsQuickDemandOpen(false)}
        initialRequestedItem={searchQuery.trim()}
        initialBrand={selectedBrand !== 'All' ? selectedBrand : ''}
        initialCategory={
          selectedCategory === 'used_phones'
            ? 'used_phone'
            : selectedCategory !== 'All'
            ? selectedCategory
            : 'mobile_phone'
        }
      />
    </div>
  );
};
