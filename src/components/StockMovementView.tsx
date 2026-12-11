import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Flame,
  Hourglass,
  Search,
  Tag,
  History,
  ShoppingBag,
  SlidersHorizontal,
  X,
  ExternalLink,
  CheckCircle2,
  Package,
  TrendingUp,
  Lock
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  AccessoryItem,
  DeviceItem,
  ProductCategory,
  ProductModel
} from '../types/inventory';
import { ALL_PRODUCT_CATEGORIES, PRODUCT_CATEGORY_META } from '../utils/categoryHelpers';
import {
  analyzeStockMovement,
  buildModelGroupKey,
  CatalogMovementRow,
  getTodayIsoDate,
  normalizeStockAgingConfig,
  StockMovementStatus,
  UnitMovementRow
} from '../utils/stockMovementHelpers';

interface StockMovementViewProps {
  onOpenImeiLookup: (imei: string) => void;
  onOpenPurchaseStock?: (modelId?: string) => void;
  setActiveTab: (tab: string) => void;
}

type MovementTab = 'dead' | 'slow' | 'running' | 'all';
type GranularityMode = 'catalog' | 'units';

type ClearanceTarget =
  | { kind: 'unit'; row: UnitMovementRow }
  | { kind: 'catalog'; row: CatalogMovementRow };

export const StockMovementView: React.FC<StockMovementViewProps> = ({
  onOpenImeiLookup,
  onOpenPurchaseStock,
  setActiveTab
}) => {
  const {
    productModels,
    devices,
    accessories,
    invoices,
    saleReturns,
    purchaseBills,
    priceChangeLogs,
    shopSettings,
    updateShopSettings,
    updateProductModel,
    updateDevice,
    updateAccessory,
    hasPermission
  } = useInventory();

  const canViewCost = hasPermission('viewCostAndProfit');
  const canEditInventory = hasPermission('editInventory');
  const canManageSettings = hasPermission('manageSettingsAndUsers') || canEditInventory;
  const canCreatePurchases = hasPermission('createPurchases');
  const cur = shopSettings.currencySymbol || 'Rs.';

  const config = useMemo(
    () => normalizeStockAgingConfig(shopSettings.stockAgingConfig),
    [shopSettings.stockAgingConfig]
  );

  const [activeSubTab, setActiveSubTab] = useState<MovementTab>('dead');
  const [granularity, setGranularity] = useState<GranularityMode>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [showThresholdDrawer, setShowThresholdDrawer] = useState(false);

  // Local draft inputs for thresholds so typing feels instant
  const [slowInput, setSlowInput] = useState<string>(String(config.slowMovingDays));
  const [deadInput, setDeadInput] = useState<string>(String(config.deadStockDays));

  // Keep local inputs synced when settings change externally
  React.useEffect(() => {
    setSlowInput(String(config.slowMovingDays));
    setDeadInput(String(config.deadStockDays));
  }, [config.slowMovingDays, config.deadStockDays]);

  // Quick Clearance Price Modal State
  const [clearanceTarget, setClearanceTarget] = useState<ClearanceTarget | null>(null);
  const [clearancePriceInput, setClearancePriceInput] = useState<string>('');
  const [applyToActiveSellingPrice, setApplyToActiveSellingPrice] = useState<boolean>(false);

  // Stock History Modal State (for models & batch accessories)
  const [historyRow, setHistoryRow] = useState<CatalogMovementRow | null>(null);

  const analysis = useMemo(
    () =>
      analyzeStockMovement({
        productModels,
        devices,
        accessories,
        invoices,
        saleReturns,
        purchaseBills,
        config
      }),
    [productModels, devices, accessories, invoices, saleReturns, purchaseBills, config]
  );

  const applyThresholdPreset = (presetDeadDays: 30 | 45 | 60) => {
    const presetSlow = presetDeadDays === 30 ? 15 : presetDeadDays === 45 ? 30 : 45;
    setSlowInput(String(presetSlow));
    setDeadInput(String(presetDeadDays));
    updateShopSettings({
      stockAgingConfig: {
        ...config,
        slowMovingDays: presetSlow,
        deadStockDays: presetDeadDays
      }
    });
  };

  const commitCustomThresholds = () => {
    const slow = Math.max(1, Math.round(Number(slowInput) || 30));
    const dead = Math.max(slow + 1, Math.round(Number(deadInput) || 45));
    setSlowInput(String(slow));
    setDeadInput(String(dead));
    updateShopSettings({
      stockAgingConfig: {
        ...config,
        slowMovingDays: slow,
        deadStockDays: dead
      }
    });
  };

  const handleChangeWindow = (days: number) => {
    updateShopSettings({
      stockAgingConfig: {
        ...config,
        analysisWindowDays: days
      }
    });
  };

  const openClearanceModal = (target: ClearanceTarget) => {
    setClearanceTarget(target);
    const existingClearance =
      target.kind === 'unit' ? target.row.clearancePrice : target.row.clearancePrice;
    const baseSelling =
      target.kind === 'unit' ? target.row.sellingPrice : target.row.retailPrice;
    const suggested =
      existingClearance && existingClearance > 0
        ? existingClearance
        : Math.max(0, Math.round(baseSelling * 0.9));
    setClearancePriceInput(String(suggested));
    setApplyToActiveSellingPrice(false);
  };

  const handleSaveClearancePrice = (clearValue = false) => {
    if (!clearanceTarget || !canEditInventory) return;
    const today = getTodayIsoDate();
    const numericPrice = clearValue ? undefined : Math.max(0, Number(clearancePriceInput) || 0);
    const timestamp = clearValue ? undefined : today;

    if (clearanceTarget.kind === 'unit') {
      const dev = clearanceTarget.row.device;
      const updates: Partial<DeviceItem> = {
        clearancePrice: numericPrice,
        clearanceUpdatedAt: timestamp
      };
      if (!clearValue && applyToActiveSellingPrice && numericPrice && numericPrice > 0) {
        updates.sellingPrice = numericPrice;
      }
      updateDevice(dev.id, updates);
    } else {
      const catRow = clearanceTarget.row;
      if (catRow.kind === 'accessory' && catRow.accessoryId) {
        const updates: Partial<AccessoryItem> = {
          clearancePrice: numericPrice,
          clearanceUpdatedAt: timestamp
        };
        if (!clearValue && applyToActiveSellingPrice && numericPrice && numericPrice > 0) {
          updates.retailPrice = numericPrice;
        }
        updateAccessory(catRow.accessoryId, updates);
      } else {
        if (catRow.modelId) {
          const updates: Partial<ProductModel> = {
            clearancePrice: numericPrice,
            clearanceUpdatedAt: timestamp
          };
          if (!clearValue && applyToActiveSellingPrice && numericPrice && numericPrice > 0) {
            updates.defaultSellingPrice = numericPrice;
          }
          updateProductModel(catRow.modelId, updates);
        }
        // Also propagate clearance/active rate to currently In Stock units of this model
        const targetSig = catRow.key.startsWith('model:') ? null : catRow.key.replace(/^sig:/, '');
        devices
          .filter((d) => {
            if (d.status !== 'In Stock') return false;
            if (catRow.modelId && d.productModelId === catRow.modelId) return true;
            if (catRow.modelId) {
              const m = productModels.find((pm) => pm.id === catRow.modelId);
              if (m) {
                return (
                  buildModelGroupKey(d.brand, d.modelName, d.variant) ===
                  buildModelGroupKey(m.brand, m.modelName, m.variant)
                );
              }
            }
            return targetSig
              ? buildModelGroupKey(d.brand, d.modelName, d.variant) === targetSig
              : false;
          })
          .forEach((d) => {
            const devUpdates: Partial<DeviceItem> = {
              clearancePrice: numericPrice,
              clearanceUpdatedAt: timestamp
            };
            if (!clearValue && applyToActiveSellingPrice && numericPrice && numericPrice > 0) {
              devUpdates.sellingPrice = numericPrice;
            }
            updateDevice(d.id, devUpdates);
          });
      }
    }

    setClearanceTarget(null);
  };

  // Filtered Catalog Rows per Active Sub-Tab
  const filteredCatalogRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = analysis.catalogRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.productCategory !== categoryFilter) return false;
      if (
        q &&
        !row.name.toLowerCase().includes(q) &&
        !row.brand.toLowerCase().includes(q) &&
        !row.subtitle.toLowerCase().includes(q)
      ) {
        return false;
      }

      if (activeSubTab === 'dead') {
        return row.inStockQty > 0 && (row.status === 'dead' || row.deadUnitCount > 0);
      }
      if (activeSubTab === 'slow') {
        return row.inStockQty > 0 && (row.status === 'slow' || row.slowUnitCount > 0);
      }
      if (activeSubTab === 'running') {
        return row.status === 'running' || row.soldQtyInWindow > 0;
      }
      return true;
    });

    if (activeSubTab === 'dead') {
      return [...base].sort(
        (a, b) => b.blockedCapital - a.blockedCapital || b.daysUnsold - a.daysUnsold
      );
    }
    if (activeSubTab === 'slow') {
      return [...base].sort(
        (a, b) => b.daysUnsold - a.daysUnsold || b.blockedCapital - a.blockedCapital
      );
    }
    if (activeSubTab === 'running') {
      return [...base].sort(
        (a, b) =>
          b.soldQtyInWindow - a.soldQtyInWindow ||
          b.grossProfitInWindow - a.grossProfitInWindow ||
          b.salesRevenueInWindow - a.salesRevenueInWindow
      );
    }
    return [...base].sort((a, b) => b.daysUnsold - a.daysUnsold);
  }, [analysis.catalogRows, activeSubTab, categoryFilter, searchQuery]);

  // Filtered Individual Serialized Unit Rows per Active Sub-Tab
  const filteredUnitRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = analysis.unitRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.productCategory !== categoryFilter) return false;
      if (
        q &&
        !row.displayName.toLowerCase().includes(q) &&
        !row.identifier.toLowerCase().includes(q) &&
        !row.device.color.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (activeSubTab === 'dead') return row.status === 'dead';
      if (activeSubTab === 'slow') return row.status === 'slow';
      if (activeSubTab === 'running') return row.status === 'running';
      return true;
    });

    if (activeSubTab === 'dead' || activeSubTab === 'slow') {
      return [...base].sort(
        (a, b) => b.daysInStock - a.daysInStock || b.purchaseCost - a.purchaseCost
      );
    }
    return [...base].sort((a, b) => a.daysInStock - b.daysInStock);
  }, [analysis.unitRows, activeSubTab, categoryFilter, searchQuery]);

  // Item Stock History Lookup for Selected Catalog Row
  const historyDetails = useMemo(() => {
    if (!historyRow) return null;

    const matchingDevices =
      historyRow.kind === 'model'
        ? devices.filter((d) => {
            if (historyRow.modelId && d.productModelId === historyRow.modelId) return true;
            if (historyRow.modelId) {
              const m = productModels.find((pm) => pm.id === historyRow.modelId);
              if (m) {
                return (
                  buildModelGroupKey(d.brand, d.modelName, d.variant) ===
                  buildModelGroupKey(m.brand, m.modelName, m.variant)
                );
              }
            }
            return (
              `sig:${buildModelGroupKey(d.brand, d.modelName, d.variant)}` === historyRow.key
            );
          })
        : [];

    const matchingDeviceIds = new Set(matchingDevices.map((d) => d.id));
    const matchingImeis = new Set(
      matchingDevices
        .flatMap((d) => [d.imei1, d.imei2, d.chassisNumber, d.serialNumber])
        .filter((v): v is string => Boolean(v))
        .map((v) => v.trim().toLowerCase())
    );

    const relatedBills = purchaseBills.filter((bill) =>
      bill.items.some((it) => {
        if (historyRow.kind === 'accessory' && historyRow.accessoryId) {
          return it.accessoryId === historyRow.accessoryId || it.createdAccessoryId === historyRow.accessoryId;
        }
        if (historyRow.modelId && it.productModelId === historyRow.modelId) return true;
        return (
          `${it.brand} ${it.modelName}`.trim().toLowerCase() === historyRow.name.trim().toLowerCase()
        );
      })
    );

    const relatedInvoices = invoices.filter((inv) =>
      inv.items.some((it) => {
        if (historyRow.kind === 'accessory' && historyRow.accessoryId) {
          return it.type === 'accessory' && it.itemId === historyRow.accessoryId;
        }
        if (it.type !== 'device') return false;
        if (matchingDeviceIds.has(it.itemId)) return true;
        if (it.imei && matchingImeis.has(it.imei.trim().toLowerCase())) return true;
        return it.name.toLowerCase().includes(historyRow.name.toLowerCase());
      })
    );

    const relatedPriceLogs = priceChangeLogs.filter((log) => {
      if (historyRow.kind === 'accessory' && historyRow.accessoryId) {
        return log.itemId === historyRow.accessoryId;
      }
      if (historyRow.modelId && log.itemId === historyRow.modelId) return true;
      return matchingDeviceIds.has(log.itemId);
    });

    return {
      inStockUnits: matchingDevices.filter((d) => d.status === 'In Stock'),
      relatedBills,
      relatedInvoices,
      relatedPriceLogs
    };
  }, [historyRow, devices, productModels, purchaseBills, invoices, priceChangeLogs]);

  const renderStatusBadge = (status: StockMovementStatus) => {
    if (status === 'dead') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Dead Stock
        </span>
      );
    }
    if (status === 'slow') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          <Hourglass className="w-3 h-3" />
          Slow-Moving
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <Flame className="w-3 h-3" />
        Running
      </span>
    );
  };

  const deadSharePct =
    analysis.summary.totalInventoryBlockedCapital > 0
      ? Math.round(
          (analysis.summary.deadBlockedCapital / analysis.summary.totalInventoryBlockedCapital) *
            100
        )
      : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600" />
            <span>Stock Movement &amp; Dead Stock Analysis</span>
          </h2>
          <p className="text-xs text-[#475569] mt-1">
            Identify fast-moving bestsellers, slow-moving items needing offers, and aging dead stock locking up store capital.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Threshold Presets */}
          <div className="inline-flex flex-wrap items-center bg-white border border-[#E2E8F0] rounded-lg p-1 gap-1 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] px-2">Dead Cutoff:</span>
            {([30, 45, 60] as const).map((presetDays) => {
              const isSelected = config.deadStockDays === presetDays;
              return (
                <button
                  key={presetDays}
                  type="button"
                  disabled={!canManageSettings}
                  onClick={() => applyThresholdPreset(presetDays)}
                  className={`px-2.5 py-1.5 md:py-1 min-h-[40px] md:min-h-0 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  {presetDays}d{presetDays === 45 ? ' (Default)' : ''}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowThresholdDrawer((prev) => !prev)}
              className={`px-2.5 py-1.5 md:py-1 min-h-[40px] md:min-h-0 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                showThresholdDrawer
                  ? 'bg-slate-900 text-white'
                  : 'text-[#0F172A] bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Custom</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('devices')}
            className="px-3 py-2 min-h-[44px] md:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold shadow-sm whitespace-nowrap"
          >
            All Inventory
          </button>
        </div>
      </div>

      {/* Configurable Aging Thresholds Panel */}
      {showThresholdDrawer && (
        <div className="bg-white border border-indigo-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                <span>Custom Stock Aging Thresholds</span>
              </h3>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Settings save automatically to your store database and apply across catalog models, batch accessories, and individual IMEI/serial units.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowThresholdDrawer(false)}
              className="p-1 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg">
              <div className="font-bold text-emerald-800">Running (Fast-Moving)</div>
              <div className="text-[11px] text-emerald-700 mt-1">
                Units in stock or sold within <strong>0 to {config.slowMovingDays - 1} days</strong>.
              </div>
            </div>

            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg space-y-1.5">
              <label className="block font-bold text-amber-800">
                Slow-Moving Starts At (Days)
              </label>
              <input
                type="number"
                min={1}
                disabled={!canManageSettings}
                value={slowInput}
                onChange={(e) => setSlowInput(e.target.value)}
                onBlur={commitCustomThresholds}
                className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold text-[#0F172A]"
              />
              <div className="text-[11px] text-amber-800">
                Range: {config.slowMovingDays}–{config.deadStockDays - 1} days without sale.
              </div>
            </div>

            <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-lg space-y-1.5">
              <label className="block font-bold text-rose-800">
                Dead Stock Starts At (Days)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={2}
                  disabled={!canManageSettings}
                  value={deadInput}
                  onChange={(e) => setDeadInput(e.target.value)}
                  onBlur={commitCustomThresholds}
                  className="w-full bg-white border border-rose-300 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold text-[#0F172A]"
                />
                {canManageSettings && (
                  <button
                    type="button"
                    onClick={commitCustomThresholds}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold whitespace-nowrap"
                  >
                    Apply
                  </button>
                )}
              </div>
              <div className="text-[11px] text-rose-800">
                {config.deadStockDays}+ days unsold or age in stock.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => setActiveSubTab('dead')}
          className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm cursor-pointer hover:border-rose-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>Cash Locked in Dead Stock</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-700 tabular-nums mt-1.5">
            {canViewCost ? (
              `${cur}${analysis.summary.deadBlockedCapital.toLocaleString('en-US', {
                maximumFractionDigits: 0
              })}`
            ) : (
              <span className="inline-flex items-center gap-1 text-sm text-[#475569]">
                <Lock className="w-3.5 h-3.5" /> Cost Hidden
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#475569] mt-1 flex items-center justify-between">
            <span>
              {analysis.summary.deadTotalUnitsCount} aging unit(s) ({config.deadStockDays}+ days)
            </span>
            {canViewCost && <span className="font-mono font-bold text-rose-700">{deadSharePct}% of stock</span>}
          </div>
        </div>

        <div
          onClick={() => setActiveSubTab('slow')}
          className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm cursor-pointer hover:border-amber-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Slow-Moving Capital</span>
            <Hourglass className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1.5">
            {canViewCost ? (
              `${cur}${analysis.summary.slowBlockedCapital.toLocaleString('en-US', {
                maximumFractionDigits: 0
              })}`
            ) : (
              <span className="inline-flex items-center gap-1 text-sm text-[#475569]">
                <Lock className="w-3.5 h-3.5" /> Cost Hidden
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#475569] mt-1">
            {analysis.summary.slowTotalUnitsCount} unit(s) ({config.slowMovingDays}–
            {config.deadStockDays - 1} days)
          </div>
        </div>

        <div
          onClick={() => setActiveSubTab('running')}
          className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm cursor-pointer hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>
              Fast-Moving Sales ({config.analysisWindowDays === 0 ? 'All' : `${config.analysisWindowDays}d`})
            </span>
            <Flame className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
            {analysis.summary.totalUnitsSoldInWindow.toLocaleString()} Units Sold
          </div>
          <div className="text-[11px] text-[#475569] mt-1 flex items-center justify-between">
            <span>
              {canViewCost
                ? `Profit: ${cur}${analysis.summary.totalProfitInWindow.toLocaleString('en-US', {
                    maximumFractionDigits: 0
                  })}`
                : 'Turnover velocity active'}
            </span>
            <span className="font-semibold text-emerald-700">
              {analysis.summary.runningInStockUnitsCount} healthy in stock
            </span>
          </div>
        </div>

        <div
          onClick={() => setActiveSubTab('running')}
          className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-700">
            <span>Top Running Product</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-sm font-bold text-[#0F172A] mt-2 truncate">
            {analysis.summary.topRunningItem
              ? analysis.summary.topRunningItem.name
              : 'No sales in period'}
          </div>
          <div className="text-[11px] text-[#475569] mt-1 truncate">
            {analysis.summary.topRunningItem ? (
              <>
                <span className="font-mono font-bold text-indigo-700">
                  {analysis.summary.topRunningItem.soldQtyInWindow} sold
                </span>{' '}
                · {analysis.summary.topRunningItem.inStockQty} left in stock
              </>
            ) : (
              'Record sales in POS to track bestsellers'
            )}
          </div>
        </div>
      </div>

      {/* Main Filter Tabs + Granularity + Analysis Period */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Movement Status View Tabs */}
          <div className="inline-flex flex-wrap items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl gap-1">
            {(
              [
                {
                  id: 'dead',
                  label: 'Dead Stock',
                  count:
                    granularity === 'units'
                      ? analysis.summary.deadUnitsCount
                      : analysis.summary.deadCatalogItemsCount,
                  activeClass: 'bg-rose-600 text-white shadow-sm'
                },
                {
                  id: 'slow',
                  label: 'Slow-Moving',
                  count:
                    granularity === 'units'
                      ? analysis.summary.slowUnitsCount
                      : analysis.summary.slowCatalogItemsCount,
                  activeClass: 'bg-amber-600 text-white shadow-sm'
                },
                {
                  id: 'running',
                  label: 'Fast-Moving (Running)',
                  count:
                    granularity === 'units'
                      ? analysis.unitRows.filter((u) => u.status === 'running').length
                      : analysis.catalogRows.filter(
                          (c) => c.status === 'running' || c.soldQtyInWindow > 0
                        ).length,
                  activeClass: 'bg-emerald-600 text-white shadow-sm'
                },
                {
                  id: 'all',
                  label: 'All Stock Items',
                  count:
                    granularity === 'units'
                      ? analysis.unitRows.length
                      : analysis.catalogRows.length,
                  activeClass: 'bg-indigo-600 text-white shadow-sm'
                }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeSubTab === tab.id
                    ? tab.activeClass
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                    activeSubTab === tab.id ? 'bg-white/20 text-white' : 'bg-white text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Granularity Switcher: Models/SKUs vs Individual IMEI/Serial Units */}
          <div className="inline-flex flex-wrap items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setGranularity('catalog')}
              className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                granularity === 'catalog'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Models &amp; Batch SKUs
            </button>
            <button
              type="button"
              onClick={() => setGranularity('units')}
              className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                granularity === 'units'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Individual IMEI / Serial Units
            </button>
          </div>
        </div>

        {/* Search, Category & Sales Velocity Window */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-[#E2E8F0]">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                granularity === 'units'
                  ? 'Search by Model, Brand, Color, IMEI, Serial, or Chassis #...'
                  : 'Search by Brand, Model, Accessory Name, or SKU...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | ProductCategory)}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            >
              <option value="ALL">All Departments</option>
              {ALL_PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PRODUCT_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={config.analysisWindowDays}
              onChange={(e) => handleChangeWindow(Number(e.target.value))}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            >
              <option value={7}>Turnover Period: Last 7 Days</option>
              <option value={15}>Turnover Period: Last 15 Days</option>
              <option value={30}>Turnover Period: Last 30 Days</option>
              <option value={60}>Turnover Period: Last 60 Days</option>
              <option value={90}>Turnover Period: Last 90 Days</option>
              <option value={0}>Turnover Period: All Time</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
        {granularity === 'catalog' ? (
          filteredCatalogRows.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-[#0F172A]">
                {activeSubTab === 'dead'
                  ? 'No Dead Stock Found'
                  : activeSubTab === 'slow'
                  ? 'No Slow-Moving Stock Found'
                  : activeSubTab === 'running'
                  ? 'No Running Sales Recorded in Selected Period'
                  : 'No Stock Items Found'}
              </h4>
              <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
                {activeSubTab === 'dead'
                  ? `Great news — no stocked models or batch accessories have exceeded the ${config.deadStockDays}-day unsold threshold.`
                  : 'Adjust your search, department filter, or aging threshold presets above.'}
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {filteredCatalogRows.map((row) => {
                  const catMeta = PRODUCT_CATEGORY_META[row.productCategory];
                  const hasClearance = Boolean(row.clearancePrice && row.clearancePrice > 0);
                  return (
                    <div key={row.key} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-[#0F172A]">{row.name}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {row.subtitle || row.brand}
                          </div>
                          {row.kind === 'model' && row.deadUnitCount > 0 && row.status !== 'dead' && (
                            <div className="text-[11px] font-semibold text-rose-700 mt-0.5">
                              {row.deadUnitCount} unit(s) aged {config.deadStockDays}+ days
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right space-y-1">
                          {renderStatusBadge(row.status)}
                          <div className="text-[11px] font-mono font-bold text-[#0F172A]">
                            Stock: {row.inStockQty}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs">
                        <div>
                          <div className="text-[10px] text-[#475569]">Aging &amp; Dates</div>
                          <div className="font-mono font-semibold text-[#0F172A]">
                            {row.inStockQty > 0
                              ? row.daysSinceLastSale !== null
                                ? `${row.daysSinceLastSale}d since sale`
                                : row.oldestPurchaseDate
                                ? `${row.daysInStockOldest}d unsold`
                                : 'No sale yet'
                              : row.lastSaleDate
                              ? `Sold ${row.daysSinceLastSale}d ago`
                              : 'Out of stock'}
                          </div>
                          <div className="text-[10px] font-mono text-[#475569]">
                            Last sale: {row.lastSaleDate || 'Never'}
                          </div>
                        </div>
                        {activeSubTab === 'running' ? (
                          <div className="text-right">
                            <div className="text-[10px] text-[#475569]">Turnover</div>
                            <div className="font-mono font-bold text-emerald-700">
                              {row.soldQtyInWindow} sold ({row.dailyVelocity.toFixed(1)}/d)
                            </div>
                            {canViewCost && (
                              <div className="text-[11px] font-mono text-emerald-700">
                                Profit: {cur}
                                {row.grossProfitInWindow.toLocaleString('en-US', {
                                  maximumFractionDigits: 0
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-right">
                            <div className="text-[10px] text-[#475569]">
                              {canViewCost ? 'Blocked Capital / Rate' : 'Selling Rate'}
                            </div>
                            {canViewCost && (
                              <div className="font-mono font-bold text-rose-700">
                                {cur}
                                {row.blockedCapital.toLocaleString('en-US', {
                                  maximumFractionDigits: 0
                                })}
                              </div>
                            )}
                            <div className="font-mono font-semibold text-[#0F172A]">
                              Rate: {cur}
                              {row.retailPrice.toLocaleString()}
                            </div>
                            {hasClearance && (
                              <div className="text-[10px] font-mono font-bold text-indigo-700">
                                Clearance: {cur}
                                {row.clearancePrice!.toLocaleString()}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {canEditInventory && row.inStockQty > 0 && (
                          <button
                            type="button"
                            onClick={() => openClearanceModal({ kind: 'catalog', row })}
                            className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Tag className="w-3.5 h-3.5" />
                            <span>{hasClearance ? 'Edit Clearance' : 'Clearance Price'}</span>
                          </button>
                        )}
                        {activeSubTab === 'running' &&
                          canCreatePurchases &&
                          onOpenPurchaseStock &&
                          row.kind === 'model' &&
                          row.modelId && (
                            <button
                              type="button"
                              onClick={() => onOpenPurchaseStock(row.modelId)}
                              className="min-h-[44px] px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Restock</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setHistoryRow(row)}
                          className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <History className="w-3.5 h-3.5 text-[#475569]" />
                          <span>History</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Item / Model</th>
                      <th className="py-3 px-4">Status &amp; Aging</th>
                      <th className="py-3 px-4 text-center">In Stock</th>
                      <th className="py-3 px-4">Last Sale / Purchase</th>
                      {activeSubTab === 'running' ? (
                        <>
                          <th className="py-3 px-4 text-right">Units Sold</th>
                          {canViewCost && <th className="py-3 px-4 text-right">Profit Generated</th>}
                          <th className="py-3 px-4 text-right">Est. Days Cover</th>
                        </>
                      ) : (
                        <>
                          {canViewCost && <th className="py-3 px-4 text-right">Unit Cost</th>}
                          {canViewCost && <th className="py-3 px-4 text-right">Blocked Capital</th>}
                          <th className="py-3 px-4 text-right">Selling / Clearance</th>
                        </>
                      )}
                      <th className="py-3 px-4 text-right">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredCatalogRows.map((row) => {
                      const catMeta = PRODUCT_CATEGORY_META[row.productCategory];
                      const hasClearance = Boolean(row.clearancePrice && row.clearancePrice > 0);
                      return (
                        <tr key={row.key} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-[#0F172A]">{row.name}</span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#475569] mt-0.5">
                              {row.subtitle || row.brand}
                            </div>
                            {row.kind === 'model' && row.deadUnitCount > 0 && row.status !== 'dead' && (
                              <div className="text-[10px] font-semibold text-rose-700 mt-0.5">
                                {row.deadUnitCount} individual unit(s) aged {config.deadStockDays}+ days
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            {renderStatusBadge(row.status)}
                            <div className="text-[11px] font-mono text-[#475569] mt-1 tabular-nums">
                              {row.inStockQty > 0
                                ? row.daysSinceLastSale !== null
                                  ? `${row.daysSinceLastSale}d since last sale`
                                  : row.oldestPurchaseDate
                                  ? `${row.daysInStockOldest}d unsold since buy`
                                  : 'No sale date yet'
                                : row.lastSaleDate
                                ? `Sold ${row.daysSinceLastSale}d ago`
                                : 'Out of stock'}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded font-mono font-bold text-xs tabular-nums ${
                                row.inStockQty === 0
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-[#0F172A] border border-[#E2E8F0]'
                              }`}
                            >
                              {row.inStockQty}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#475569] whitespace-nowrap">
                            <div>
                              Sale:{' '}
                              <span className="text-[#0F172A] font-semibold">
                                {row.lastSaleDate || 'Never'}
                              </span>
                            </div>
                            <div>
                              Buy:{' '}
                              <span>{row.oldestPurchaseDate || row.latestPurchaseDate || '—'}</span>
                            </div>
                          </td>

                          {activeSubTab === 'running' ? (
                            <>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                {row.soldQtyInWindow}
                                <div className="text-[10px] font-normal text-[#475569]">
                                  {row.dailyVelocity.toFixed(2)}/day
                                </div>
                              </td>
                              {canViewCost && (
                                <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                  {cur}
                                  {row.grossProfitInWindow.toLocaleString('en-US', {
                                    maximumFractionDigits: 0
                                  })}
                                  <div className="text-[10px] font-normal text-[#475569]">
                                    Rev: {cur}
                                    {row.salesRevenueInWindow.toLocaleString('en-US', {
                                      maximumFractionDigits: 0
                                    })}
                                  </div>
                                </td>
                              )}
                              <td className="py-3 px-4 text-right font-mono text-[#0F172A] tabular-nums whitespace-nowrap">
                                {row.inStockQty === 0 ? (
                                  <span className="text-rose-600 font-bold">Restock Now</span>
                                ) : row.daysOfCover !== null ? (
                                  `${row.daysOfCover}d left`
                                ) : (
                                  '—'
                                )}
                              </td>
                            </>
                          ) : (
                            <>
                              {canViewCost && (
                                <td className="py-3 px-4 text-right font-mono text-[#475569] tabular-nums whitespace-nowrap">
                                  {cur}
                                  {row.unitCost.toLocaleString('en-US', {
                                    maximumFractionDigits: 0
                                  })}
                                </td>
                              )}
                              {canViewCost && (
                                <td className="py-3 px-4 text-right font-mono font-bold text-rose-700 tabular-nums whitespace-nowrap">
                                  {cur}
                                  {row.blockedCapital.toLocaleString('en-US', {
                                    maximumFractionDigits: 0
                                  })}
                                </td>
                              )}
                              <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                                <div className="font-semibold text-[#0F172A]">
                                  {cur}
                                  {row.retailPrice.toLocaleString('en-US', {
                                    maximumFractionDigits: 0
                                  })}
                                </div>
                                {hasClearance && (
                                  <div className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 inline-block px-1.5 py-0.2 rounded mt-0.5">
                                    Clearance: {cur}
                                    {row.clearancePrice!.toLocaleString()}
                                  </div>
                                )}
                              </td>
                            </>
                          )}

                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            {canEditInventory && row.inStockQty > 0 && (
                              <button
                                type="button"
                                onClick={() => openClearanceModal({ kind: 'catalog', row })}
                                title="Set Suggested Clearance / Discount Price"
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Tag className="w-3 h-3" />
                                <span>{hasClearance ? 'Edit Clearance' : 'Clearance Price'}</span>
                              </button>
                            )}

                            {activeSubTab === 'running' &&
                              canCreatePurchases &&
                              onOpenPurchaseStock &&
                              row.kind === 'model' &&
                              row.modelId && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPurchaseStock(row.modelId)}
                                  title="Restock this fast-moving model"
                                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  <span>Restock</span>
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() => setHistoryRow(row)}
                              title="View Purchase, Sale & Price History"
                              className="px-2.5 py-1 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <History className="w-3 h-3 text-[#475569]" />
                              <span>History</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : filteredUnitRows.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#0F172A]">No Individual Units Match</h4>
            <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
              Switch aging thresholds or department filters to inspect serialized units.
            </p>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filteredUnitRows.map((row) => {
                const catMeta = PRODUCT_CATEGORY_META[row.productCategory];
                const hasClearance = Boolean(row.clearancePrice && row.clearancePrice > 0);
                return (
                  <div key={row.device.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-[#0F172A]">{row.displayName}</span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5">
                          {row.device.color} · {row.device.condition}
                        </div>
                      </div>
                      <div className="shrink-0 text-right space-y-1">
                        {renderStatusBadge(row.status)}
                        <div className="text-[11px] font-mono font-bold text-[#0F172A]">
                          {row.daysInStock}d in stock
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs space-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenImeiLookup(row.identifier)}
                        className="font-mono font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{row.identifier}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#475569]">
                        <span>Bought: {row.device.purchaseDate}</span>
                        {canViewCost ? (
                          <span className="font-bold text-rose-700">
                            Cost: {cur}
                            {row.purchaseCost.toLocaleString()}
                          </span>
                        ) : (
                          <span>
                            Rate: {cur}
                            {row.sellingPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEditInventory && (
                        <button
                          type="button"
                          onClick={() => openClearanceModal({ kind: 'unit', row })}
                          className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Tag className="w-3.5 h-3.5" />
                          <span>{hasClearance ? 'Edit Clearance' : 'Clearance Price'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenImeiLookup(row.identifier)}
                        className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <History className="w-3.5 h-3.5 text-[#475569]" />
                        <span>Unit History</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <tr>
                    <th className="py-3 px-4">Product &amp; Color</th>
                    <th className="py-3 px-4">IMEI / Serial / Chassis #</th>
                    <th className="py-3 px-4">Status &amp; Days in Stock</th>
                    <th className="py-3 px-4">Purchase Date / Last Model Sale</th>
                    {canViewCost && <th className="py-3 px-4 text-right">Unit Cost</th>}
                    <th className="py-3 px-4 text-right">Selling / Clearance</th>
                    <th className="py-3 px-4 text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredUnitRows.map((row) => {
                    const catMeta = PRODUCT_CATEGORY_META[row.productCategory];
                    const hasClearance = Boolean(row.clearancePrice && row.clearancePrice > 0);
                    return (
                      <tr key={row.device.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-[#0F172A]">{row.displayName}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#475569] mt-0.5">
                            {row.device.color} · {row.device.condition}
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono">
                          <button
                            type="button"
                            onClick={() => onOpenImeiLookup(row.identifier)}
                            className="text-indigo-600 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <span>{row.identifier}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          {row.device.supplierName && (
                            <div className="text-[10px] text-[#475569] font-sans mt-0.5">
                              Supplier: {row.device.supplierName}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {renderStatusBadge(row.status)}
                          <div className="text-[11px] font-mono text-[#0F172A] font-semibold mt-1 tabular-nums">
                            {row.daysInStock} days in stock
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-[#475569] whitespace-nowrap">
                          <div>Bought: {row.device.purchaseDate}</div>
                          <div>
                            Model Sale:{' '}
                            {row.lastModelSaleDate
                              ? `${row.lastModelSaleDate} (${row.daysSinceLastModelSale}d ago)`
                              : 'Never'}
                          </div>
                        </td>

                        {canViewCost && (
                          <td className="py-3 px-4 text-right font-mono font-bold text-rose-700 tabular-nums whitespace-nowrap">
                            {cur}
                            {row.purchaseCost.toLocaleString()}
                          </td>
                        )}

                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[#0F172A]">
                            {cur}
                            {row.sellingPrice.toLocaleString()}
                          </div>
                          {hasClearance && (
                            <div className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 inline-block px-1.5 py-0.2 rounded mt-0.5">
                              Clearance: {cur}
                              {row.clearancePrice!.toLocaleString()}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {canEditInventory && (
                            <button
                              type="button"
                              onClick={() => openClearanceModal({ kind: 'unit', row })}
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Tag className="w-3 h-3" />
                              <span>{hasClearance ? 'Edit Clearance' : 'Clearance Price'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenImeiLookup(row.identifier)}
                            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <History className="w-3 h-3 text-[#475569]" />
                            <span>Unit History</span>
                          </button>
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

      {/* Clearance / Discount Price Modal */}
      {clearanceTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-indigo-600" />
                  <span>Suggested Clearance / Discount Price</span>
                </h3>
                <p className="text-[11px] text-[#475569] mt-0.5 truncate max-w-xs">
                  {clearanceTarget.kind === 'unit'
                    ? `${clearanceTarget.row.displayName} (${clearanceTarget.row.identifier})`
                    : clearanceTarget.row.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClearanceTarget(null)}
                className="p-1 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {(() => {
                const baseSelling =
                  clearanceTarget.kind === 'unit'
                    ? clearanceTarget.row.sellingPrice
                    : clearanceTarget.row.retailPrice;
                const unitCost =
                  clearanceTarget.kind === 'unit'
                    ? clearanceTarget.row.purchaseCost
                    : clearanceTarget.row.unitCost;
                const val = Number(clearancePriceInput) || 0;
                const margin = val - unitCost;

                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                      <div>
                        <div className="text-[11px] text-[#475569]">Current Selling Price</div>
                        <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {cur}
                          {baseSelling.toLocaleString()}
                        </div>
                      </div>
                      {canViewCost && (
                        <div>
                          <div className="text-[11px] text-[#475569]">Unit Cost Price</div>
                          <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                            {cur}
                            {unitCost.toLocaleString()}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="font-semibold text-[#0F172A]">
                          Clearance / Offer Price ({cur})
                        </label>
                        <div className="flex items-center gap-1">
                          {[5, 10, 15, 20].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() =>
                                setClearancePriceInput(
                                  String(Math.max(0, Math.round(baseSelling * (1 - pct / 100))))
                                )
                              }
                              className="px-2 py-0.5 bg-slate-100 hover:bg-indigo-100 text-[#0F172A] hover:text-indigo-700 rounded text-[10px] font-mono font-semibold"
                            >
                              -{pct}%
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={clearancePriceInput}
                        onChange={(e) => setClearancePriceInput(e.target.value)}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-sm font-bold text-[#0F172A] focus:outline-none focus:border-indigo-500"
                      />
                      {canViewCost && (
                        <div
                          className={`text-[11px] font-mono font-semibold mt-1.5 ${
                            margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {margin >= 0
                            ? `Projected Profit: +${cur}${margin.toLocaleString()}`
                            : `Below Cost by ${cur}${Math.abs(margin).toLocaleString()} (Loss Clearance)`}
                        </div>
                      )}
                    </div>

                    <label className="flex items-start gap-2.5 p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyToActiveSellingPrice}
                        onChange={(e) => setApplyToActiveSellingPrice(e.target.checked)}
                        className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-semibold text-indigo-950">
                          Also update active POS Selling Price immediately
                        </div>
                        <div className="text-[11px] text-indigo-800 mt-0.5">
                          Updates the live selling price and records the rate change in the Price Change Log.
                        </div>
                      </div>
                    </label>
                  </>
                );
              })()}
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSaveClearancePrice(true)}
                className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg"
              >
                Clear Clearance Tag
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setClearanceTarget(null)}
                  className="px-3 py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveClearancePrice(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Clearance Price</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stock History Modal for Models & Batch Accessories */}
      {historyRow && historyDetails && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-600" />
                  <span>Stock &amp; Movement History — {historyRow.name}</span>
                </h3>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  {historyRow.subtitle} · Current Stock: {historyRow.inStockQty} unit(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryRow(null)}
                className="p-1 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {historyRow.kind === 'model' && (
                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    Current In-Stock Serialized Units ({historyDetails.inStockUnits.length})
                  </h4>
                  {historyDetails.inStockUnits.length === 0 ? (
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569]">
                      No physical units currently in stock.
                    </div>
                  ) : (
                    <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-48 overflow-y-auto">
                      {historyDetails.inStockUnits.map((dev) => {
                        const identifier =
                          dev.chassisNumber || dev.serialNumber || dev.imei1 || dev.barcode;
                        const age = Math.max(
                          0,
                          Math.floor(
                            (Date.parse(`${getTodayIsoDate()}T00:00:00Z`) -
                              Date.parse(`${dev.purchaseDate.slice(0, 10)}T00:00:00Z`)) /
                              86400000
                          )
                        );
                        return (
                          <div
                            key={dev.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setHistoryRow(null);
                                  onOpenImeiLookup(identifier);
                                }}
                                className="font-mono font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
                              >
                                {identifier}
                                <ExternalLink className="w-3 h-3" />
                              </button>
                              <div className="text-[10px] text-[#475569]">
                                {dev.color} · Bought {dev.purchaseDate} ({age}d in stock)
                              </div>
                            </div>
                            <div className="text-right font-mono">
                              <div className="font-semibold text-[#0F172A]">
                                {cur}
                                {dev.sellingPrice.toLocaleString()}
                              </div>
                              {canViewCost && (
                                <div className="text-[10px] text-[#475569]">
                                  Cost: {cur}
                                  {dev.purchaseCost.toLocaleString()}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    Purchase Bills ({historyDetails.relatedBills.length})
                  </h4>
                  {historyDetails.relatedBills.length === 0 ? (
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569]">
                      No purchase bills linked.
                    </div>
                  ) : (
                    <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-48 overflow-y-auto">
                      {historyDetails.relatedBills.slice(0, 12).map((bill) => (
                        <div key={bill.id} className="px-3 py-2 flex items-center justify-between">
                          <div>
                            <div className="font-mono font-semibold text-[#0F172A]">
                              {bill.billNumber}
                            </div>
                            <div className="text-[10px] text-[#475569]">
                              {bill.date} · {bill.supplierName}
                            </div>
                          </div>
                          <div className="font-mono font-semibold text-[#0F172A]">
                            {cur}
                            {bill.grandTotal.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    Recent Sales Invoices ({historyDetails.relatedInvoices.length})
                  </h4>
                  {historyDetails.relatedInvoices.length === 0 ? (
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569]">
                      No sales recorded yet for this item.
                    </div>
                  ) : (
                    <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-48 overflow-y-auto">
                      {historyDetails.relatedInvoices.slice(0, 12).map((inv) => (
                        <div key={inv.id} className="px-3 py-2 flex items-center justify-between">
                          <div>
                            <div className="font-mono font-semibold text-indigo-700">
                              {inv.invoiceNumber}
                            </div>
                            <div className="text-[10px] text-[#475569]">
                              {inv.date} · {inv.customerName}
                            </div>
                          </div>
                          <div className="font-mono font-semibold text-emerald-700">
                            {cur}
                            {inv.grandTotal.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {historyDetails.relatedPriceLogs.length > 0 && (
                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    Price Change Audit ({historyDetails.relatedPriceLogs.length})
                  </h4>
                  <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-40 overflow-y-auto">
                    {historyDetails.relatedPriceLogs
                      .filter((log) => canViewCost || log.fieldChanged !== 'Purchase Cost')
                      .slice(0, 10)
                      .map((log) => (
                        <div key={log.id} className="px-3 py-2 flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-[#0F172A]">
                              {log.fieldChanged}
                            </span>
                            <span className="text-[#475569] ml-2">
                              {log.date} · {log.changedByName}
                            </span>
                          </div>
                          <div className="font-mono">
                            <span className="text-[#475569]">
                              {cur}
                              {log.oldPrice.toLocaleString()}
                            </span>
                            <span className="mx-1.5">→</span>
                            <span className="font-bold text-[#0F172A]">
                              {cur}
                              {log.newPrice.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
