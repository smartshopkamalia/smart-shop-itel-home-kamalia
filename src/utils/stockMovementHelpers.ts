import {
  AccessoryItem,
  DeviceItem,
  ProductCategory,
  ProductModel,
  PurchaseBill,
  SaleInvoice,
  SaleReturn,
  StockAgingConfig
} from '../types/inventory';
import {
  resolveAccessoryCategory,
  resolveDeviceCategory,
  resolveModelCategory
} from './categoryHelpers';

export type StockMovementStatus = 'running' | 'slow' | 'dead';

export const DEFAULT_STOCK_AGING_CONFIG: StockAgingConfig = {
  slowMovingDays: 30,
  deadStockDays: 45,
  analysisWindowDays: 30
};

export function normalizeStockAgingConfig(config?: Partial<StockAgingConfig>): StockAgingConfig {
  const slow = Math.max(1, Math.round(Number(config?.slowMovingDays ?? DEFAULT_STOCK_AGING_CONFIG.slowMovingDays) || 30));
  const rawDead = Math.round(Number(config?.deadStockDays ?? DEFAULT_STOCK_AGING_CONFIG.deadStockDays) || 45);
  const dead = Math.max(slow + 1, rawDead);
  const windowDays = Number(config?.analysisWindowDays ?? DEFAULT_STOCK_AGING_CONFIG.analysisWindowDays);
  const validWindow = [0, 7, 15, 30, 60, 90].includes(windowDays) ? windowDays : 30;
  return {
    slowMovingDays: slow,
    deadStockDays: dead,
    analysisWindowDays: validWindow
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenDates(fromIso?: string | null, toIso?: string): number {
  if (!fromIso) return 0;
  const fromPart = fromIso.slice(0, 10);
  const toPart = (toIso || getTodayIsoDate()).slice(0, 10);
  const fromMs = Date.parse(`${fromPart}T00:00:00Z`);
  const toMs = Date.parse(`${toPart}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.max(0, Math.floor((toMs - fromMs) / 86400000));
}

export function buildModelGroupKey(brand: string, modelName: string, variant?: string): string {
  return `${brand.trim().toLowerCase()}|${modelName.trim().toLowerCase()}|${(variant || '').trim().toLowerCase()}`;
}

export interface UnitMovementRow {
  device: DeviceItem;
  productCategory: ProductCategory;
  displayName: string;
  identifier: string;
  daysInStock: number;
  lastModelSaleDate: string | null;
  daysSinceLastModelSale: number | null;
  status: StockMovementStatus;
  purchaseCost: number;
  sellingPrice: number;
  wholesalePrice?: number;
  clearancePrice?: number;
}

export interface CatalogMovementRow {
  key: string;
  kind: 'model' | 'accessory';
  modelId?: string;
  accessoryId?: string;
  productCategory: ProductCategory;
  brand: string;
  name: string;
  subtitle: string;
  inStockQty: number;
  unitCost: number;
  blockedCapital: number;
  retailPrice: number;
  wholesalePrice?: number;
  retailValuation: number;
  clearancePrice?: number;
  oldestPurchaseDate: string | null;
  latestPurchaseDate: string | null;
  lastSaleDate: string | null;
  daysInStockOldest: number;
  daysSinceLastSale: number | null;
  daysUnsold: number;
  soldQtyInWindow: number;
  salesRevenueInWindow: number;
  grossProfitInWindow: number;
  dailyVelocity: number;
  daysOfCover: number | null;
  status: StockMovementStatus;
  deadUnitCount: number;
  slowUnitCount: number;
}

export interface StockMovementAnalysis {
  config: StockAgingConfig;
  unitRows: UnitMovementRow[];
  catalogRows: CatalogMovementRow[];
  summary: {
    deadUnitsCount: number;
    deadBatchUnitsCount: number;
    deadTotalUnitsCount: number;
    deadBlockedCapital: number;
    deadCatalogItemsCount: number;
    slowUnitsCount: number;
    slowBatchUnitsCount: number;
    slowTotalUnitsCount: number;
    slowBlockedCapital: number;
    slowCatalogItemsCount: number;
    runningInStockUnitsCount: number;
    totalUnitsSoldInWindow: number;
    totalProfitInWindow: number;
    totalInventoryBlockedCapital: number;
    topRunningItem: CatalogMovementRow | null;
  };
}

export function analyzeStockMovement(params: {
  productModels: ProductModel[];
  devices: DeviceItem[];
  accessories: AccessoryItem[];
  invoices: SaleInvoice[];
  saleReturns: SaleReturn[];
  purchaseBills: PurchaseBill[];
  config?: Partial<StockAgingConfig>;
  today?: string;
}): StockMovementAnalysis {
  const {
    productModels,
    devices,
    accessories,
    invoices,
    saleReturns,
    purchaseBills,
    today = getTodayIsoDate()
  } = params;
  const config = normalizeStockAgingConfig(params.config);
  const { slowMovingDays, deadStockDays, analysisWindowDays } = config;

  // Lookup maps for resolving devices & models cleanly
  const devById = new Map<string, DeviceItem>();
  const devByImei = new Map<string, DeviceItem>();
  devices.forEach((d) => {
    devById.set(d.id, d);
    if (d.imei1) devByImei.set(d.imei1.trim().toLowerCase(), d);
    if (d.imei2) devByImei.set(d.imei2.trim().toLowerCase(), d);
    if (d.chassisNumber) devByImei.set(d.chassisNumber.trim().toLowerCase(), d);
    if (d.serialNumber) devByImei.set(d.serialNumber.trim().toLowerCase(), d);
  });

  const modelById = new Map<string, ProductModel>();
  const modelBySignature = new Map<string, ProductModel>();
  productModels.forEach((m) => {
    modelById.set(m.id, m);
    modelBySignature.set(buildModelGroupKey(m.brand, m.modelName, m.variant), m);
  });

  const getDeviceModelKey = (d: DeviceItem): string => {
    if (d.productModelId && modelById.has(d.productModelId)) {
      return `model:${d.productModelId}`;
    }
    const sig = buildModelGroupKey(d.brand, d.modelName, d.variant);
    const matched = modelBySignature.get(sig);
    if (matched) return `model:${matched.id}`;
    return `sig:${sig}`;
  };

  // Build returned quantities lookup from saleReturns so Top Fast-Moving reflects net movement
  const returnedDeviceIds = new Set<string>();
  const returnedDeviceImeis = new Set<string>();
  const returnedAccQty = new Map<string, number>();

  saleReturns.forEach((sr) => {
    const inWindow =
      analysisWindowDays === 0 || daysBetweenDates(sr.date, today) < analysisWindowDays;
    if (!inWindow) return;

    if (sr.items && sr.items.length > 0) {
      sr.items.forEach((it) => {
        if (it.itemType === 'device') {
          if (it.itemId) returnedDeviceIds.add(it.itemId);
          if (it.imei) returnedDeviceImeis.add(it.imei.trim().toLowerCase());
        } else if (it.itemType === 'accessory' && it.itemId) {
          returnedAccQty.set(it.itemId, (returnedAccQty.get(it.itemId) || 0) + it.quantity);
        }
      });
    } else if (sr.itemType === 'device') {
      if (sr.imei) returnedDeviceImeis.add(sr.imei.trim().toLowerCase());
    }
  });

  // Aggregate sales history across all invoices
  interface SalesAgg {
    lastSaleDate: string | null;
    soldQtyInWindow: number;
    salesRevenueInWindow: number;
    grossProfitInWindow: number;
  }

  const modelSalesMap = new Map<string, SalesAgg>();
  const accSalesMap = new Map<string, SalesAgg>();

  const ensureAgg = (map: Map<string, SalesAgg>, key: string): SalesAgg => {
    let agg = map.get(key);
    if (!agg) {
      agg = {
        lastSaleDate: null,
        soldQtyInWindow: 0,
        salesRevenueInWindow: 0,
        grossProfitInWindow: 0
      };
      map.set(key, agg);
    }
    return agg;
  };

  invoices.forEach((inv) => {
    const invDate = (inv.date || '').slice(0, 10);
    const inWindow =
      analysisWindowDays === 0 || daysBetweenDates(invDate, today) < analysisWindowDays;
    const lineSum = inv.items.reduce((s, x) => s + x.total, 0);

    inv.items.forEach((it) => {
      if (it.type === 'repair') return;

      // Attribute share of invoice discount if any
      const revenue = lineSum > 0 ? inv.grandTotal * (it.total / lineSum) : it.total;
      const costTotal = (it.costPrice || 0) * it.quantity;
      const profit = revenue - costTotal;

      if (it.type === 'accessory') {
        const agg = ensureAgg(accSalesMap, it.itemId);
        if (!agg.lastSaleDate || invDate > agg.lastSaleDate) {
          agg.lastSaleDate = invDate;
        }
        if (inWindow) {
          agg.soldQtyInWindow += it.quantity;
          agg.salesRevenueInWindow += revenue;
          agg.grossProfitInWindow += profit;
        }
        return;
      }

      if (it.type === 'device') {
        const dev =
          devById.get(it.itemId) ||
          (it.imei ? devByImei.get(it.imei.trim().toLowerCase()) : undefined) ||
          (it.chassisNumber ? devByImei.get(it.chassisNumber.trim().toLowerCase()) : undefined) ||
          (it.serialNumber ? devByImei.get(it.serialNumber.trim().toLowerCase()) : undefined);

        let groupKey: string | null = dev ? getDeviceModelKey(dev) : null;
        if (!groupKey) {
          // Fallback match by productModel title
          const cleanName = it.name.trim().toLowerCase();
          const matchedModel = productModels.find((m) =>
            cleanName.includes(`${m.brand} ${m.modelName}`.trim().toLowerCase())
          );
          if (matchedModel) {
            groupKey = `model:${matchedModel.id}`;
          } else {
            groupKey = `name:${cleanName}`;
          }
        }

        const agg = ensureAgg(modelSalesMap, groupKey);
        if (!agg.lastSaleDate || invDate > agg.lastSaleDate) {
          agg.lastSaleDate = invDate;
        }
        const wasReturnedInWindow =
          inWindow &&
          ((dev && returnedDeviceIds.has(dev.id)) ||
            (it.imei && returnedDeviceImeis.has(it.imei.trim().toLowerCase())));

        if (inWindow && !wasReturnedInWindow) {
          agg.soldQtyInWindow += it.quantity;
          agg.salesRevenueInWindow += revenue;
          agg.grossProfitInWindow += profit;
        }
      }
    });
  });

  // Deduct returned accessory quantities in analysis window proportionally
  returnedAccQty.forEach((retQty, accId) => {
    const agg = accSalesMap.get(accId);
    if (!agg || agg.soldQtyInWindow <= 0) return;
    const netQty = Math.max(0, agg.soldQtyInWindow - retQty);
    const ratio = netQty / agg.soldQtyInWindow;
    agg.soldQtyInWindow = netQty;
    agg.salesRevenueInWindow *= ratio;
    agg.grossProfitInWindow *= ratio;
  });

  // Purchase date lookup for Accessories (since AccessoryItem has no native purchaseDate field)
  const accPurchaseDates = new Map<string, { earliest: string; latest: string }>();
  purchaseBills.forEach((bill) => {
    const billDate = (bill.date || '').slice(0, 10);
    if (!billDate) return;
    bill.items.forEach((it) => {
      if (it.itemType !== 'accessory') return;
      const targetId = it.accessoryId || it.createdAccessoryId;
      if (!targetId) return;
      const cur = accPurchaseDates.get(targetId);
      if (!cur) {
        accPurchaseDates.set(targetId, { earliest: billDate, latest: billDate });
      } else {
        if (billDate < cur.earliest) cur.earliest = billDate;
        if (billDate > cur.latest) cur.latest = billDate;
      }
    });
  });

  // 1. Unit-level analysis for In Stock serialized units (Phones, EV Bikes, Appliances)
  const inStockDevices = devices.filter((d) => d.status === 'In Stock');
  const unitRows: UnitMovementRow[] = inStockDevices.map((d) => {
    const groupKey = getDeviceModelKey(d);
    const modelSales = modelSalesMap.get(groupKey);
    const daysInStock = daysBetweenDates(d.purchaseDate, today);
    const lastModelSaleDate = modelSales?.lastSaleDate || null;
    const daysSinceLastModelSale = lastModelSaleDate
      ? daysBetweenDates(lastModelSaleDate, today)
      : null;

    let status: StockMovementStatus = 'running';
    if (daysInStock >= deadStockDays) {
      status = 'dead';
    } else if (daysInStock >= slowMovingDays) {
      status = 'slow';
    }

    const cat = resolveDeviceCategory(d);
    const identifier = d.chassisNumber || d.serialNumber || d.imei1 || d.barcode;
    const model = d.productModelId ? modelById.get(d.productModelId) : undefined;

    return {
      device: d,
      productCategory: cat,
      displayName: `${d.brand} ${d.modelName}${d.variant ? ` (${d.variant})` : ''}`,
      identifier,
      daysInStock,
      lastModelSaleDate,
      daysSinceLastModelSale,
      status,
      purchaseCost: d.purchaseCost,
      sellingPrice: d.sellingPrice,
      wholesalePrice: d.wholesalePrice,
      clearancePrice: d.clearancePrice ?? model?.clearancePrice
    };
  });

  // Index in-stock unit rows by catalog group key
  const unitsByGroup = new Map<string, UnitMovementRow[]>();
  unitRows.forEach((ur) => {
    const key = getDeviceModelKey(ur.device);
    const arr = unitsByGroup.get(key) || [];
    arr.push(ur);
    unitsByGroup.set(key, arr);
  });

  // Collect all model group keys (from ProductModels + any orphan devices)
  const allModelKeys = new Set<string>();
  productModels.forEach((m) => allModelKeys.add(`model:${m.id}`));
  devices.forEach((d) => allModelKeys.add(getDeviceModelKey(d)));

  const catalogRows: CatalogMovementRow[] = [];

  allModelKeys.forEach((groupKey) => {
    const modelId = groupKey.startsWith('model:') ? groupKey.slice(6) : undefined;
    const model = modelId ? modelById.get(modelId) : undefined;
    const inStockUnitRows = unitsByGroup.get(groupKey) || [];
    const matchingAllDevices = devices.filter((d) => getDeviceModelKey(d) === groupKey);
    const sampleDev = matchingAllDevices[0];

    if (!model && !sampleDev) return;

    const brand = model?.brand || sampleDev?.brand || 'Unknown';
    const nameOnly = model?.modelName || sampleDev?.modelName || 'Model';
    const variant = model?.variant || sampleDev?.variant || '';
    const color = model?.color || sampleDev?.color || '';
    const productCategory: ProductCategory = model
      ? resolveModelCategory(model)
      : sampleDev
      ? resolveDeviceCategory(sampleDev)
      : 'mobile_phone';

    const inStockQty = inStockUnitRows.length;
    const blockedCapital = inStockUnitRows.reduce((s, u) => s + u.purchaseCost, 0);
    const retailValuation = inStockUnitRows.reduce((s, u) => s + u.sellingPrice, 0);
    const unitCost =
      inStockQty > 0
        ? blockedCapital / inStockQty
        : model?.defaultPurchaseCost ?? sampleDev?.purchaseCost ?? 0;
    const retailPrice =
      inStockQty > 0
        ? retailValuation / inStockQty
        : model?.defaultSellingPrice ?? sampleDev?.sellingPrice ?? 0;
    const wholesalePrice =
      inStockUnitRows.find((u) => (u.wholesalePrice || 0) > 0)?.wholesalePrice ??
      model?.defaultWholesalePrice ??
      sampleDev?.wholesalePrice;

    const clearanceCandidates = inStockUnitRows
      .map((u) => u.clearancePrice)
      .filter((p): p is number => typeof p === 'number' && p > 0);
    const clearancePrice =
      model?.clearancePrice ??
      (clearanceCandidates.length > 0 ? Math.min(...clearanceCandidates) : undefined);

    const purchaseDates = inStockUnitRows
      .map((u) => u.device.purchaseDate)
      .filter(Boolean)
      .sort();
    const oldestPurchaseDate = purchaseDates[0] || null;
    const latestPurchaseDate = purchaseDates[purchaseDates.length - 1] || null;
    const daysInStockOldest = oldestPurchaseDate
      ? daysBetweenDates(oldestPurchaseDate, today)
      : 0;

    const salesAgg = modelSalesMap.get(groupKey);
    const lastSaleDate = salesAgg?.lastSaleDate || null;
    const daysSinceLastSale = lastSaleDate ? daysBetweenDates(lastSaleDate, today) : null;

    // For a stocked item: if never sold, aging is oldest unit age; if sold before, aging is days since last sale
    const daysUnsold =
      inStockQty > 0
        ? daysSinceLastSale !== null
          ? daysSinceLastSale
          : daysInStockOldest
        : daysSinceLastSale ?? 0;

    const soldQtyInWindow = salesAgg?.soldQtyInWindow || 0;
    const salesRevenueInWindow = salesAgg?.salesRevenueInWindow || 0;
    const grossProfitInWindow = salesAgg?.grossProfitInWindow || 0;
    const effectiveWindow = analysisWindowDays > 0 ? analysisWindowDays : 30;
    const dailyVelocity = soldQtyInWindow / effectiveWindow;
    const daysOfCover =
      dailyVelocity > 0 && inStockQty > 0 ? Math.round(inStockQty / dailyVelocity) : null;

    let status: StockMovementStatus = 'running';
    if (inStockQty > 0) {
      if (daysUnsold >= deadStockDays) {
        status = 'dead';
      } else if (daysUnsold >= slowMovingDays) {
        status = 'slow';
      } else {
        status = 'running';
      }
    } else {
      status =
        soldQtyInWindow > 0 || (daysSinceLastSale !== null && daysSinceLastSale < slowMovingDays)
          ? 'running'
          : 'slow';
    }

    const deadUnitCount = inStockUnitRows.filter((u) => u.status === 'dead').length;
    const slowUnitCount = inStockUnitRows.filter((u) => u.status === 'slow').length;

    // Skip catalog templates that have 0 stock AND 0 sales history so list stays meaningful
    if (inStockQty === 0 && soldQtyInWindow === 0 && !lastSaleDate) {
      return;
    }

    catalogRows.push({
      key: groupKey,
      kind: 'model',
      modelId: model?.id,
      productCategory,
      brand,
      name: `${brand} ${nameOnly}`.trim(),
      subtitle: [variant, color].filter(Boolean).join(' · '),
      inStockQty,
      unitCost,
      blockedCapital,
      retailPrice,
      wholesalePrice,
      retailValuation,
      clearancePrice,
      oldestPurchaseDate,
      latestPurchaseDate,
      lastSaleDate,
      daysInStockOldest,
      daysSinceLastSale,
      daysUnsold,
      soldQtyInWindow,
      salesRevenueInWindow,
      grossProfitInWindow,
      dailyVelocity,
      daysOfCover,
      status,
      deadUnitCount,
      slowUnitCount
    });
  });

  // 2. Batch Accessories & Batch Appliances
  accessories.forEach((acc) => {
    const cat = resolveAccessoryCategory(acc);
    const salesAgg = accSalesMap.get(acc.id);
    const pDates = accPurchaseDates.get(acc.id);
    const oldestPurchaseDate = pDates?.earliest || null;
    const latestPurchaseDate = pDates?.latest || null;
    const daysInStockOldest = oldestPurchaseDate
      ? daysBetweenDates(oldestPurchaseDate, today)
      : 0;
    const lastSaleDate = salesAgg?.lastSaleDate || null;
    const daysSinceLastSale = lastSaleDate ? daysBetweenDates(lastSaleDate, today) : null;

    const inStockQty = acc.stockQuantity;
    const daysUnsold =
      inStockQty > 0
        ? daysSinceLastSale !== null
          ? daysSinceLastSale
          : daysInStockOldest
        : daysSinceLastSale ?? 0;

    const soldQtyInWindow = salesAgg?.soldQtyInWindow || 0;
    const salesRevenueInWindow = salesAgg?.salesRevenueInWindow || 0;
    const grossProfitInWindow = salesAgg?.grossProfitInWindow || 0;
    const effectiveWindow = analysisWindowDays > 0 ? analysisWindowDays : 30;
    const dailyVelocity = soldQtyInWindow / effectiveWindow;
    const daysOfCover =
      dailyVelocity > 0 && inStockQty > 0 ? Math.round(inStockQty / dailyVelocity) : null;

    let status: StockMovementStatus = 'running';
    if (inStockQty > 0) {
      if (daysUnsold >= deadStockDays) {
        status = 'dead';
      } else if (daysUnsold >= slowMovingDays) {
        status = 'slow';
      } else {
        status = 'running';
      }
    } else {
      status =
        soldQtyInWindow > 0 || (daysSinceLastSale !== null && daysSinceLastSale < slowMovingDays)
          ? 'running'
          : 'slow';
    }

    catalogRows.push({
      key: `acc:${acc.id}`,
      kind: 'accessory',
      accessoryId: acc.id,
      productCategory: cat,
      brand: acc.brand,
      name: acc.name,
      subtitle: `${acc.category} · SKU: ${acc.sku}`,
      inStockQty,
      unitCost: acc.costPrice,
      blockedCapital: acc.costPrice * inStockQty,
      retailPrice: acc.retailPrice,
      wholesalePrice: acc.wholesalePrice,
      retailValuation: acc.retailPrice * inStockQty,
      clearancePrice: acc.clearancePrice,
      oldestPurchaseDate,
      latestPurchaseDate,
      lastSaleDate,
      daysInStockOldest,
      daysSinceLastSale,
      daysUnsold,
      soldQtyInWindow,
      salesRevenueInWindow,
      grossProfitInWindow,
      dailyVelocity,
      daysOfCover,
      status,
      deadUnitCount: status === 'dead' ? inStockQty : 0,
      slowUnitCount: status === 'slow' ? inStockQty : 0
    });
  });

  // Summary KPI calculations (never double count serialized units + batch items)
  const deadUnitRows = unitRows.filter((u) => u.status === 'dead');
  const slowUnitRows = unitRows.filter((u) => u.status === 'slow');
  const runningUnitRows = unitRows.filter((u) => u.status === 'running');

  const deadBatchRows = catalogRows.filter(
    (c) => c.kind === 'accessory' && c.status === 'dead' && c.inStockQty > 0
  );
  const slowBatchRows = catalogRows.filter(
    (c) => c.kind === 'accessory' && c.status === 'slow' && c.inStockQty > 0
  );
  const runningBatchRows = catalogRows.filter(
    (c) => c.kind === 'accessory' && c.status === 'running' && c.inStockQty > 0
  );

  const deadBlockedCapital =
    deadUnitRows.reduce((s, u) => s + u.purchaseCost, 0) +
    deadBatchRows.reduce((s, c) => s + c.blockedCapital, 0);
  const slowBlockedCapital =
    slowUnitRows.reduce((s, u) => s + u.purchaseCost, 0) +
    slowBatchRows.reduce((s, c) => s + c.blockedCapital, 0);

  const totalInventoryBlockedCapital =
    unitRows.reduce((s, u) => s + u.purchaseCost, 0) +
    catalogRows
      .filter((c) => c.kind === 'accessory')
      .reduce((s, c) => s + c.blockedCapital, 0);

  const deadBatchUnitsCount = deadBatchRows.reduce((s, c) => s + c.inStockQty, 0);
  const slowBatchUnitsCount = slowBatchRows.reduce((s, c) => s + c.inStockQty, 0);
  const runningBatchUnitsCount = runningBatchRows.reduce((s, c) => s + c.inStockQty, 0);

  const deadCatalogItemsCount = catalogRows.filter(
    (c) => c.inStockQty > 0 && (c.status === 'dead' || c.deadUnitCount > 0)
  ).length;
  const slowCatalogItemsCount = catalogRows.filter(
    (c) => c.inStockQty > 0 && (c.status === 'slow' || c.slowUnitCount > 0)
  ).length;

  const fastSorted = [...catalogRows]
    .filter((c) => c.soldQtyInWindow > 0)
    .sort((a, b) => b.soldQtyInWindow - a.soldQtyInWindow || b.grossProfitInWindow - a.grossProfitInWindow);

  const totalUnitsSoldInWindow = catalogRows.reduce((s, c) => s + c.soldQtyInWindow, 0);
  const totalProfitInWindow = catalogRows.reduce((s, c) => s + c.grossProfitInWindow, 0);

  return {
    config,
    unitRows,
    catalogRows,
    summary: {
      deadUnitsCount: deadUnitRows.length,
      deadBatchUnitsCount,
      deadTotalUnitsCount: deadUnitRows.length + deadBatchUnitsCount,
      deadBlockedCapital,
      deadCatalogItemsCount,
      slowUnitsCount: slowUnitRows.length,
      slowBatchUnitsCount,
      slowTotalUnitsCount: slowUnitRows.length + slowBatchUnitsCount,
      slowBlockedCapital,
      slowCatalogItemsCount,
      runningInStockUnitsCount: runningUnitRows.length + runningBatchUnitsCount,
      totalUnitsSoldInWindow,
      totalProfitInWindow,
      totalInventoryBlockedCapital,
      topRunningItem: fastSorted[0] || null
    }
  };
}
