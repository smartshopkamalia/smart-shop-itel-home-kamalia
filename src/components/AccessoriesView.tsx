import React, { useState } from 'react';
import {
  Headphones,
  Search,
  Plus,
  AlertTriangle,
  ShoppingCart,
  PlusCircle,
  MinusCircle,
  Trash2,
  Barcode,
  ClipboardCheck,
  Activity,
  BellPlus,
  FileSpreadsheet
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { AccessoryItem } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { QuickDemandModal } from './QuickDemandModal';
import {
  ACCESSORY_ONLY_CATEGORIES,
  ALL_ACCESSORY_AND_APPLIANCE_CATEGORIES,
  HOME_APPLIANCE_BATCH_CATEGORIES,
  PRODUCT_CATEGORY_META,
  resolveAccessoryCategory
} from '../utils/categoryHelpers';
import { analyzeStockMovement, CatalogMovementRow } from '../utils/stockMovementHelpers';

interface AccessoriesViewProps {
  onOpenAddAccessory: () => void;
  onOpenStockAudit?: () => void;
  setActiveTab: (tab: string) => void;
}

export const AccessoriesView: React.FC<AccessoriesViewProps> = ({
  onOpenAddAccessory,
  onOpenStockAudit,
  setActiveTab
}) => {
  const {
    productModels,
    devices,
    accessories,
    invoices,
    saleReturns,
    purchaseBills,
    adjustAccessoryStock,
    deleteAccessory,
    addToCart,
    hasPermission,
    shopSettings
  } = useInventory();

  const movementByAccessoryId = React.useMemo(() => {
    const analysis = analyzeStockMovement({
      productModels,
      devices,
      accessories,
      invoices,
      saleReturns,
      purchaseBills,
      config: shopSettings.stockAgingConfig
    });
    const map = new Map<string, CatalogMovementRow>();
    analysis.catalogRows.forEach((row) => {
      if (row.kind === 'accessory' && row.accessoryId) {
        map.set(row.accessoryId, row);
      }
    });
    return map;
  }, [productModels, devices, accessories, invoices, saleReturns, purchaseBills, shopSettings.stockAgingConfig]);

  const canViewCostAndProfit = hasPermission('viewCostAndProfit');
  const canEditInventory = hasPermission('editInventory');
  const canDeleteInventory = hasPermission('editInventory') && hasPermission('editDeleteRecords');
  const canCreateSales = hasPermission('createSales');

  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<'all' | 'accessory' | 'home_appliance'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [isQuickDemandOpen, setIsQuickDemandOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AccessoryItem | null>(null);

  const categories: string[] = [
    'All',
    ...(departmentFilter === 'accessory'
      ? ACCESSORY_ONLY_CATEGORIES
      : departmentFilter === 'home_appliance'
      ? HOME_APPLIANCE_BATCH_CATEGORIES
      : ALL_ACCESSORY_AND_APPLIANCE_CATEGORIES)
  ];

  const filteredItems = accessories.filter((item) => {
    const resolvedDept = resolveAccessoryCategory(item);
    const matchesDept = departmentFilter === 'all' || resolvedDept === departmentFilter;

    const matchesSearch =
      searchQuery === '' ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.barcode.includes(searchQuery) ||
      item.compatibleModels.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === 'All' || item.category === selectedCategory;

    const matchesLowStock = !lowStockOnly || item.stockQuantity <= item.minReorderLevel;

    return matchesDept && matchesSearch && matchesCategory && matchesLowStock;
  });

  const handleAddToCart = (item: AccessoryItem) => {
    if (item.stockQuantity <= 0) return;
    const dept = resolveAccessoryCategory(item);
    addToCart({
      id: `cart-${item.id}`,
      type: 'accessory',
      itemId: item.id,
      title: item.name,
      subtitle: `${item.brand} · SKU: ${item.sku}`,
      productCategory: dept,
      unitPrice: item.retailPrice,
      retailPrice: item.retailPrice,
      wholesalePrice: item.wholesalePrice,
      priceTier: 'retail',
      costPrice: item.costPrice,
      quantity: 1,
      discount: 0,
      warrantyMonths:
        item.warrantyMonths ??
        (dept === 'home_appliance' ? 12 : item.category === 'Chargers & Cables' ? 12 : 3),
      availableStock: item.stockQuantity
    });
  };

  const totalStockUnits = filteredItems.reduce((sum, a) => sum + a.stockQuantity, 0);
  const lowStockCount = accessories.filter((a) => a.stockQuantity <= a.minReorderLevel).length;

  return (
    <div className="space-y-5">
      {/* Top Header & Metrics Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Headphones className="w-5 h-5 text-indigo-600" />
            Accessories, Gadgets &amp; Batch Appliances
          </h2>
          <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{filteredItems.length} Catalog Items</span>
            <span className="text-slate-300">·</span>
            <span>Total Units: <strong className="text-[#0F172A] font-mono">{totalStockUnits}</strong></span>
            {lowStockCount > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-amber-600 font-semibold">
                  {lowStockCount} items need restock
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-[#E2E8F0] rounded-lg p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'accessory', label: 'Accessories' },
                { id: 'home_appliance', label: 'Batch Appliances' }
              ] as const
            ).map((dept) => (
              <button
                key={dept.id}
                onClick={() => {
                  setDepartmentFilter(dept.id);
                  setSelectedCategory('All');
                }}
                className={`px-2.5 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  departmentFilter === dept.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {dept.label}
              </button>
            ))}
          </div>

          {(hasPermission('viewInventory') || hasPermission('viewSales') || hasPermission('createSales')) && (
            <button
              type="button"
              onClick={() => setActiveTab('wholesale_catalog')}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Wholesale Catalog PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsQuickDemandOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition-colors whitespace-nowrap"
          >
            <BellPlus className="w-3.5 h-3.5" />
            <span>Log Demand</span>
          </button>

          {(hasPermission('viewInventory') || hasPermission('viewReports')) && (
            <button
              type="button"
              onClick={() => setActiveTab('stock_movement')}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 transition-colors whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Movement &amp; Dead Stock</span>
            </button>
          )}

          {onOpenStockAudit && (
            <button
              type="button"
              onClick={onOpenStockAudit}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Stock Audit</span>
            </button>
          )}

          {canEditInventory && (
            <button
              onClick={onOpenAddAccessory}
              className="flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] md:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Accessory / Appliance</span>
            </button>
          )}
        </div>
      </div>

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
              placeholder="Search by item name, brand, SKU, barcode, or specs..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          {/* Category Select */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Low Stock Toggle Button */}
          <div>
            <button
              onClick={() => setLowStockOnly(!lowStockOnly)}
              className={`w-full py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
                lowStockOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:border-slate-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Low Stock Alerts Only ({lowStockCount})</span>
            </button>
          </div>
        </div>

        {/* Quick Category Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[#E2E8F0]">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Accessories Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
        {filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <Headphones className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#0F172A]">No items found</h4>
            <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto">
              Try adjusting your department, category filter, or search keywords.
            </p>
            {canEditInventory && (
              <button
                onClick={onOpenAddAccessory}
                className="mt-4 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
              >
                Add Accessory / Appliance
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filteredItems.map((item) => {
                const isLowStock = item.stockQuantity <= item.minReorderLevel;
                const isOutOfStock = item.stockQuantity === 0;
                const dept = resolveAccessoryCategory(item);
                const deptMeta = PRODUCT_CATEGORY_META[dept];
                const mov = movementByAccessoryId.get(item.id);

                return (
                  <div key={item.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-[#0F172A]">{item.name}</span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${deptMeta.badgeClass}`}
                          >
                            {deptMeta.shortLabel}
                          </span>
                          {mov && item.stockQuantity > 0 && (
                            <span
                              className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                                mov.status === 'dead'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : mov.status === 'slow'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {mov.status === 'dead'
                                ? `Dead · ${mov.daysUnsold}d`
                                : mov.status === 'slow'
                                ? `Slow · ${mov.daysUnsold}d`
                                : `Running · ${mov.daysUnsold}d`}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5">
                          {item.brand} · {item.category} · Shelf {item.locationShelf}
                        </div>
                        <div className="text-[11px] font-mono text-[#475569] mt-0.5 flex items-center gap-1.5">
                          <span>SKU: {item.sku}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Barcode className="w-3 h-3" /> {item.barcode}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {shopSettings.currencySymbol}
                          {item.retailPrice.toFixed(0)}
                        </div>
                        {item.wholesalePrice !== undefined && item.wholesalePrice > 0 && (
                          <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                            W/S: {shopSettings.currencySymbol}
                            {item.wholesalePrice.toFixed(0)}
                          </div>
                        )}
                        {canViewCostAndProfit && (
                          <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                            Cost: {shopSettings.currencySymbol}
                            {item.costPrice.toFixed(0)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                      <div>
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            isOutOfStock
                              ? 'text-rose-600'
                              : isLowStock
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          {item.stockQuantity} in stock
                        </span>
                        <span className="text-[11px] text-[#475569] ml-1.5">
                          (Min {item.minReorderLevel})
                        </span>
                      </div>

                      {canEditInventory && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => adjustAccessoryStock(item.id, -1)}
                            disabled={item.stockQuantity <= 0}
                            aria-label="Decrease stock by 1"
                            className="w-10 h-10 flex items-center justify-center bg-white border border-[#E2E8F0] rounded-lg text-[#475569] disabled:opacity-30"
                          >
                            <MinusCircle className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => adjustAccessoryStock(item.id, 1)}
                            aria-label="Increase stock by 1"
                            className="w-10 h-10 flex items-center justify-center bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A]"
                          >
                            <PlusCircle className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => adjustAccessoryStock(item.id, 5)}
                            className="h-10 px-2.5 font-mono text-xs font-bold bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A]"
                          >
                            +5
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      {canCreateSales && (
                        <button
                          onClick={() => handleAddToCart(item)}
                          disabled={item.stockQuantity <= 0}
                          className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Add to POS</span>
                        </button>
                      )}
                      {canDeleteInventory && (
                        <button
                          onClick={() => setDeleteTarget(item)}
                          aria-label="Delete Item"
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
                    <th className="py-3 px-4">Item &amp; Specs</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">SKU / Barcode</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Stock Level</th>
                    <th className="py-3 px-4">
                      {canViewCostAndProfit ? 'Cost / W/S / Retail' : 'Retail / W/S Price'}
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredItems.map((item) => {
                    const isLowStock = item.stockQuantity <= item.minReorderLevel;
                    const isOutOfStock = item.stockQuantity === 0;
                    const dept = resolveAccessoryCategory(item);
                    const deptMeta = PRODUCT_CATEGORY_META[dept];
                    const mov = movementByAccessoryId.get(item.id);

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 transition-colors group"
                      >
                        {/* Name & Compatibility */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-[#0F172A]">{item.name}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${deptMeta.badgeClass}`}
                            >
                              {deptMeta.shortLabel}
                            </span>
                            {mov && item.stockQuantity > 0 && (
                              <span
                                className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                                  mov.status === 'dead'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : mov.status === 'slow'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {mov.status === 'dead'
                                  ? `Dead · ${mov.daysUnsold}d`
                                  : mov.status === 'slow'
                                  ? `Slow · ${mov.daysUnsold}d`
                                  : `Running · ${mov.daysUnsold}d`}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#475569] mt-0.5 truncate max-w-xs">
                            {item.brand} · {item.compatibleModels}
                            {item.warrantyMonths !== undefined && item.warrantyMonths > 0 && (
                              <span className="ml-1.5 text-indigo-600 font-medium">
                                · {item.warrantyMonths}m Warranty
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3 px-4">
                          <span className="text-[#0F172A] font-medium">{item.category}</span>
                        </td>

                        {/* SKU & Barcode */}
                        <td className="py-3 px-4">
                          <div className="font-mono text-[#0F172A] font-semibold">{item.sku}</div>
                          <div className="text-[11px] font-mono text-[#475569] flex items-center gap-1 mt-0.5">
                            <Barcode className="w-3 h-3 text-[#475569]" />
                            <span>{item.barcode}</span>
                          </div>
                        </td>

                        {/* Location */}
                        <td className="py-3 px-4">
                          <span className="font-mono text-[#0F172A] px-1.5 py-0.5 bg-[#F8FAFC] rounded border border-[#E2E8F0]">
                            {item.locationShelf}
                          </span>
                        </td>

                        {/* Stock Level with inline quick adjustment */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-mono text-sm font-bold tabular-nums ${
                                  isOutOfStock
                                    ? 'text-rose-600'
                                    : isLowStock
                                    ? 'text-amber-600'
                                    : 'text-emerald-600'
                                }`}
                              >
                                {item.stockQuantity}
                              </span>
                              <span className="text-[11px] text-[#475569]">
                                (Min {item.minReorderLevel})
                              </span>
                            </div>

                            {/* Quick Adjust +/- buttons */}
                            {canEditInventory && (
                              <div className="flex items-center gap-0.5 ml-2">
                                <button
                                  onClick={() => adjustAccessoryStock(item.id, -1)}
                                  disabled={item.stockQuantity <= 0}
                                  title="Decrease 1"
                                  className="p-1 hover:bg-slate-100 text-[#475569] hover:text-[#0F172A] rounded disabled:opacity-30"
                                >
                                  <MinusCircle className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => adjustAccessoryStock(item.id, 1)}
                                  title="Add 1"
                                  className="p-1 hover:bg-slate-100 text-[#475569] hover:text-[#0F172A] rounded"
                                >
                                  <PlusCircle className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => adjustAccessoryStock(item.id, 5)}
                                  title="Restock +5"
                                  className="text-[10px] font-mono font-medium px-1.5 py-0.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded ml-1"
                                >
                                  +5
                                </button>
                              </div>
                            )}
                          </div>

                          {isLowStock && (
                            <div className="text-[10px] text-amber-600 font-semibold flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Reorder advised</span>
                            </div>
                          )}
                        </td>

                        {/* Cost / Wholesale / Retail */}
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                            {shopSettings.currencySymbol}{item.retailPrice.toFixed(2)}
                          </div>
                          {item.clearancePrice !== undefined && item.clearancePrice > 0 && (
                            <div className="text-[10px] font-mono font-bold text-rose-700 tabular-nums">
                              Clearance: {shopSettings.currencySymbol}{item.clearancePrice.toFixed(2)}
                            </div>
                          )}
                          {item.wholesalePrice !== undefined && item.wholesalePrice > 0 && (
                            <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                              W/S: {shopSettings.currencySymbol}{item.wholesalePrice.toFixed(2)}
                            </div>
                          )}
                          {canViewCostAndProfit && (
                            <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                              Cost: {shopSettings.currencySymbol}{item.costPrice.toFixed(2)}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {canCreateSales && (
                            <button
                              onClick={() => handleAddToCart(item)}
                              disabled={item.stockQuantity <= 0}
                              title="Add to POS Cart"
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              <span>Add to POS</span>
                            </button>
                          )}

                          {canDeleteInventory && (
                            <button
                              onClick={() => setDeleteTarget(item)}
                              title="Delete Item"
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

      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Accessory / Batch Item"
        itemLabel={deleteTarget ? `${deleteTarget.name} (SKU: ${deleteTarget.sku})` : ''}
        warningText="Permanently removes this item from your catalog."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteAccessory(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />

      <QuickDemandModal
        isOpen={isQuickDemandOpen}
        onClose={() => setIsQuickDemandOpen(false)}
        initialRequestedItem={searchQuery.trim()}
        initialCategory={departmentFilter === 'home_appliance' ? 'home_appliance' : 'accessory'}
      />
    </div>
  );
};
