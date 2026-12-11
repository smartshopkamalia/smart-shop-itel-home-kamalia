import {
  AccessoryItem,
  DemandCategoryOption,
  DemandEntry,
  DeviceItem,
  ProductCategory,
  StockArrivalAlertItem
} from '../types/inventory';
import {
  isUsedPhoneDevice,
  resolveAccessoryCategory,
  resolveDeviceCategory
} from './categoryHelpers';

export interface ArrivedStockDescriptor {
  name: string;
  brand?: string;
  modelName?: string;
  variant?: string;
  category: ProductCategory;
  isUsed?: boolean;
  accessoryCategory?: string;
  quantity: number;
  unitPrice?: number;
}

export const DEMAND_CATEGORY_LABELS: Record<DemandCategoryOption, string> = {
  mobile_phone: 'New Mobile Phone',
  used_phone: 'Used / Pre-Owned Phone',
  accessory: 'Accessory / Gadget',
  home_appliance: 'Home Appliance',
  ev_bike: 'EV Bike / Scooter',
  other: 'Any / General Item'
};

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'phone',
  'mobile',
  'new',
  'used',
  'original',
  'item',
  'model',
  'stock',
  'color',
  'edition'
]);

export function normalizeDemandText(str?: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractDemandTokens(str?: string): string[] {
  const norm = normalizeDemandText(str);
  if (!norm) return [];
  const raw = norm.split(' ').filter(Boolean);
  const filtered = raw.filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
  return Array.from(new Set(filtered.length > 0 ? filtered : raw));
}

function isCategoryCompatible(
  demandCat: DemandCategoryOption | undefined,
  arrived: ArrivedStockDescriptor
): boolean {
  if (!demandCat || demandCat === 'other') return true;
  if (demandCat === 'used_phone') {
    return arrived.category === 'mobile_phone' && (arrived.isUsed === undefined || arrived.isUsed);
  }
  if (demandCat === 'mobile_phone') {
    return arrived.category === 'mobile_phone';
  }
  if (demandCat === 'home_appliance') {
    return arrived.category === 'home_appliance';
  }
  if (demandCat === 'ev_bike') {
    return arrived.category === 'ev_bike';
  }
  if (demandCat === 'accessory') {
    return arrived.category === 'accessory' || arrived.category === 'home_appliance';
  }
  return true;
}

export function doesStockMatchDemand(
  demand: DemandEntry,
  arrived: ArrivedStockDescriptor
): boolean {
  if (!isCategoryCompatible(demand.category, arrived)) {
    return false;
  }

  const demandComposite = normalizeDemandText(
    [demand.brand, demand.modelName, demand.requestedItem].filter(Boolean).join(' ')
  );
  const demandPrimary = normalizeDemandText(demand.requestedItem || demand.modelName || '');
  const arrivedComposite = normalizeDemandText(
    [
      arrived.brand,
      arrived.modelName,
      arrived.variant,
      arrived.name,
      arrived.accessoryCategory
    ]
      .filter(Boolean)
      .join(' ')
  );
  const arrivedModelName = normalizeDemandText(
    [arrived.brand, arrived.modelName].filter(Boolean).join(' ') || arrived.name
  );

  if (!demandPrimary || !arrivedComposite) return false;

  // 1. Direct normalized substring check
  if (
    demandPrimary.length >= 3 &&
    (arrivedComposite.includes(demandPrimary) ||
      (arrivedModelName.length >= 3 && demandPrimary.includes(arrivedModelName)))
  ) {
    return true;
  }

  // 2. Token-based intelligent matching
  const demandTokens = extractDemandTokens(demandComposite || demandPrimary);
  const arrivedTokens = extractDemandTokens(arrivedComposite);
  if (demandTokens.length === 0 || arrivedTokens.length === 0) return false;

  const arrivedTokenSet = new Set(arrivedTokens);
  const matchedTokens = demandTokens.filter(
    (dt) =>
      arrivedTokenSet.has(dt) ||
      arrivedTokens.some((at) => dt.length >= 3 && (at.includes(dt) || dt.includes(at)))
  );

  // If demand has 1 token (e.g. "A70" or "AirPods"), require exact token match (>= 3 chars)
  if (demandTokens.length === 1) {
    return demandTokens[0].length >= 3 && matchedTokens.length === 1;
  }

  // If all demand tokens matched inside arrived stock
  if (matchedTokens.length === demandTokens.length) {
    return true;
  }

  // If 2+ meaningful tokens matched AND at least half of demand tokens matched
  // (e.g. Demand: "iPhone 15 Pro Max 256GB", Arrived: "Apple iPhone 15 Pro Max")
  if (matchedTokens.length >= 2 && matchedTokens.length >= Math.ceil(demandTokens.length * 0.6)) {
    return true;
  }

  // Special case: if demand brand + model both appear even with extra variant notes
  if (demand.brand && demand.modelName) {
    const brandNorm = normalizeDemandText(demand.brand);
    const modelNorm = normalizeDemandText(demand.modelName);
    if (
      brandNorm &&
      modelNorm.length >= 2 &&
      arrivedComposite.includes(brandNorm) &&
      arrivedComposite.includes(modelNorm)
    ) {
      return true;
    }
  }

  return false;
}

export function findMatchingDemandsForArrivedBatch(
  demands: DemandEntry[],
  arrivedItems: ArrivedStockDescriptor[],
  source: StockArrivalAlertItem['arrivedSource']
): StockArrivalAlertItem[] {
  const pending = demands.filter((d) => d.status === 'Pending / Waiting');
  if (pending.length === 0 || arrivedItems.length === 0) return [];

  // Consolidate identical arrived products in the same batch (e.g. 5 IMEIs of same phone)
  const consolidatedMap = new Map<string, ArrivedStockDescriptor>();
  arrivedItems.forEach((item) => {
    if (item.quantity <= 0) return;
    const key = [
      item.category,
      normalizeDemandText(item.brand),
      normalizeDemandText(item.modelName || item.name),
      normalizeDemandText(item.variant),
      item.isUsed ? 'used' : 'new'
    ].join('|');
    const existing = consolidatedMap.get(key);
    if (existing) {
      existing.quantity += item.quantity;
      if (item.unitPrice && item.unitPrice > 0) {
        existing.unitPrice = item.unitPrice;
      }
    } else {
      consolidatedMap.set(key, { ...item });
    }
  });

  const consolidated = Array.from(consolidatedMap.values());
  const nowIso = new Date().toISOString();
  const alerts: StockArrivalAlertItem[] = [];

  pending.forEach((demand) => {
    const matchingArrived = consolidated.filter((item) => doesStockMatchDemand(demand, item));
    if (matchingArrived.length === 0) return;

    // Pick the strongest arrived group (or sum quantities)
    const primary = matchingArrived[0];
    const totalArrivedQty = matchingArrived.reduce((s, m) => s + m.quantity, 0);
    const labelParts = [primary.brand, primary.modelName || primary.name, primary.variant]
      .filter(Boolean)
      .join(' ')
      .trim();

    alerts.push({
      id: `ALERT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 6)}`,
      demandId: demand.id,
      customerName: demand.customerName,
      customerPhone: demand.customerPhone,
      requestedItem: demand.requestedItem,
      requestedQuantity: demand.quantity || 1,
      demandDate: demand.dateRecorded,
      demandNotes: demand.notes,
      arrivedItemName:
        matchingArrived.length > 1
          ? `${labelParts || primary.name} (+${matchingArrived.length - 1} more)`
          : labelParts || primary.name,
      arrivedQty: totalArrivedQty,
      arrivedSource: source,
      arrivedUnitPrice: primary.unitPrice,
      arrivedAt: nowIso,
      category: demand.category,
      brand: primary.brand
    });
  });

  return alerts;
}

export function findInStockMatchesForDemand(
  demand: DemandEntry,
  devices: DeviceItem[],
  accessories: AccessoryItem[]
): {
  totalQty: number;
  sampleNames: string[];
  latestUnitPrice?: number;
} {
  const descriptors: ArrivedStockDescriptor[] = [];

  devices.forEach((d) => {
    if (d.status !== 'In Stock') return;
    descriptors.push({
      name: `${d.brand} ${d.modelName}${d.variant ? ` (${d.variant})` : ''}`,
      brand: d.brand,
      modelName: d.modelName,
      variant: d.variant,
      category: resolveDeviceCategory(d),
      isUsed: isUsedPhoneDevice(d),
      quantity: 1,
      unitPrice: d.sellingPrice
    });
  });

  accessories.forEach((a) => {
    if (a.stockQuantity <= 0) return;
    descriptors.push({
      name: a.name,
      brand: a.brand,
      modelName: a.name,
      variant: a.compatibleModels,
      category: resolveAccessoryCategory(a),
      accessoryCategory: a.category,
      quantity: a.stockQuantity,
      unitPrice: a.retailPrice
    });
  });

  const matched = descriptors.filter((item) => doesStockMatchDemand(demand, item));
  if (matched.length === 0) {
    return { totalQty: 0, sampleNames: [] };
  }

  const totalQty = matched.reduce((sum, item) => sum + item.quantity, 0);
  const sampleNames = Array.from(new Set(matched.map((m) => m.name))).slice(0, 3);
  const latestUnitPrice = matched.find((m) => (m.unitPrice || 0) > 0)?.unitPrice;
  return { totalQty, sampleNames, latestUnitPrice };
}

export function buildDemandArrivalWhatsAppMessage(params: {
  shopName: string;
  customerName: string;
  itemLabel: string;
  unitPrice?: number;
  currencySymbol?: string;
  shopAddress?: string;
  shopPhone?: string;
}): string {
  const cur = params.currencySymbol || 'Rs.';
  const storeName = (params.shopName || '').trim() || 'Smart Shop / Itel Home';
  const storeAddress = (params.shopAddress || '').trim() || 'Rajana Road, Kamalia';
  const storePhone = (params.shopPhone || '').trim() || '0300-1234567';
  const priceLine =
    params.unitPrice && params.unitPrice > 0
      ? `\nPrice: ${cur} ${params.unitPrice.toLocaleString()}`
      : '';
  return [
    `Assalam-o-Alaikum ${params.customerName},`,
    '',
    `Good news from *${storeName}*! The item you requested is now back in stock:`,
    '',
    `• ${params.itemLabel}${priceLine}`,
    '',
    'Please visit our store or reply to reserve it. Thank you!',
    '',
    '--------------------------------',
    `*${storeName}*`,
    `Address: ${storeAddress}`,
    `Phone: ${storePhone}`
  ].join('\n');
}
