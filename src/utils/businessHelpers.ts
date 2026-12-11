import {
  AccessoryItem,
  CommissionRule,
  Customer,
  DeviceItem,
  ProductCategory,
  SaleCommissionLine,
  SaleInvoice,
  SaleInvoiceItem,
  SaleReturn,
  Supplier
} from '../types/inventory';
import { resolveSaleItemCategory } from './categoryHelpers';

export const formatPeriodMonthLabel = (periodMonth: string): string => {
  const [y, m] = periodMonth.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return periodMonth;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

export const formatWhatsAppPhone = (rawPhone?: string): string => {
  const clean = (rawPhone || '').replace(/\D/g, '');
  if (!clean) return '';
  if (clean.startsWith('0') && clean.length === 11) {
    return `92${clean.slice(1)}`;
  }
  return clean;
};

export const buildWhatsAppShareUrl = (phone: string | undefined, message: string): string => {
  const formatted = formatWhatsAppPhone(phone);
  return formatted
    ? `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
};

// Evaluate highest-priority active commission rule for a sold line item
export function matchCommissionRuleForItem(params: {
  rules: CommissionRule[];
  staffUserId?: string;
  itemType: 'device' | 'accessory' | 'repair';
  itemId: string;
  itemName: string;
  productCategory: ProductCategory;
  productModelId?: string;
}): CommissionRule | null {
  const active = params.rules.filter((r) => r.isActive);
  if (active.length === 0) return null;

  const eligibleForStaff = (rule: CommissionRule) =>
    !rule.staffUserId || (params.staffUserId && rule.staffUserId === params.staffUserId);

  const lowerName = params.itemName.toLowerCase();
  const matchItemRule = (rule: CommissionRule) => {
    if (rule.scope !== 'item') return false;
    if (!eligibleForStaff(rule)) return false;
    if (rule.itemKey) {
      const keyLower = rule.itemKey.toLowerCase();
      if (
        params.itemId.toLowerCase() === keyLower ||
        (params.productModelId && params.productModelId.toLowerCase() === keyLower) ||
        lowerName.includes(keyLower)
      ) {
        return true;
      }
    }
    if (rule.itemLabel && lowerName.includes(rule.itemLabel.toLowerCase())) {
      return true;
    }
    return false;
  };

  // Priority: 1. Staff+Item -> 2. Any+Item -> 3. Staff+Category -> 4. Any+Category -> 5. Staff -> 6. Global
  const prioritized = [
    active.find((r) => Boolean(r.staffUserId) && matchItemRule(r)),
    active.find((r) => !r.staffUserId && matchItemRule(r)),
    active.find(
      (r) =>
        r.scope === 'category' &&
        Boolean(r.staffUserId) &&
        eligibleForStaff(r) &&
        r.productCategory === params.productCategory
    ),
    active.find(
      (r) =>
        r.scope === 'category' &&
        !r.staffUserId &&
        r.productCategory === params.productCategory
    ),
    active.find(
      (r) => r.scope === 'staff' && params.staffUserId && r.staffUserId === params.staffUserId
    ),
    active.find((r) => r.scope === 'global' && eligibleForStaff(r))
  ];

  return prioritized.find(Boolean) || null;
}

export function computeRuleCommissionAmount(params: {
  rule: CommissionRule;
  quantity: number;
  netLineSale: number;
  lineCost: number;
}): number {
  const { rule, quantity, netLineSale, lineCost } = params;
  if (rule.rateValue <= 0 || quantity <= 0) return 0;
  if (rule.rateType === 'fixed_per_unit') {
    return +(rule.rateValue * quantity).toFixed(2);
  }
  if (rule.rateType === 'percent_of_sale') {
    return +((netLineSale * rule.rateValue) / 100).toFixed(2);
  }
  const profit = Math.max(0, netLineSale - lineCost);
  return +((profit * rule.rateValue) / 100).toFixed(2);
}

export function calculateInvoiceCommission(params: {
  invoice: Pick<SaleInvoice, 'items' | 'createdByUserId' | 'grandTotal' | 'subtotal' | 'discountAmount'>;
  rules: CommissionRule[];
  deviceById: Map<string, DeviceItem>;
  deviceByImei: Map<string, DeviceItem>;
  accessoryById: Map<string, AccessoryItem>;
}): { total: number; breakdown: SaleCommissionLine[] } {
  const { invoice, rules, deviceById, deviceByImei, accessoryById } = params;
  if (rules.length === 0) return { total: 0, breakdown: [] };

  const breakdown: SaleCommissionLine[] = [];
  let total = 0;

  invoice.items.forEach((it) => {
    const dev =
      it.type === 'device'
        ? deviceById.get(it.itemId) || (it.imei ? deviceByImei.get(it.imei.toLowerCase()) : undefined)
        : undefined;
    const cat = resolveSaleItemCategory(it, deviceById, deviceByImei, accessoryById);
    const rule = matchCommissionRuleForItem({
      rules,
      staffUserId: invoice.createdByUserId,
      itemType: it.type,
      itemId: it.itemId,
      itemName: it.name,
      productCategory: cat,
      productModelId: dev?.productModelId
    });
    if (!rule) return;
    const amt = computeRuleCommissionAmount({
      rule,
      quantity: it.quantity,
      netLineSale: it.total,
      lineCost: (it.costPrice || 0) * it.quantity
    });
    if (amt > 0) {
      total = +(total + amt).toFixed(2);
      breakdown.push({
        itemName: it.name,
        ruleLabel: rule.label,
        amount: amt
      });
    }
  });

  return { total, breakdown };
}

export function calculateReturnCommissionDeduction(params: {
  saleReturn: SaleReturn;
  invoices: SaleInvoice[];
  rules: CommissionRule[];
  deviceById: Map<string, DeviceItem>;
  deviceByImei: Map<string, DeviceItem>;
  accessoryById: Map<string, AccessoryItem>;
}): {
  staffUserId: string;
  staffName: string;
  deductionAmount: number;
} {
  const { saleReturn, invoices, rules, deviceById, deviceByImei, accessoryById } = params;
  const linkedInv = saleReturn.invoiceId
    ? invoices.find(
        (i) => i.id === saleReturn.invoiceId || i.invoiceNumber === saleReturn.invoiceNumber
      )
    : undefined;

  const staffUserId = linkedInv?.createdByUserId || saleReturn.createdByUserId || 'USR-ADMIN';
  const staffName =
    linkedInv?.createdByName ||
    linkedInv?.cashierName ||
    saleReturn.createdByName ||
    'Store Admin';

  if (rules.length === 0) {
    return { staffUserId, staffName, deductionAmount: 0 };
  }

  const returnItems =
    saleReturn.items && saleReturn.items.length > 0
      ? saleReturn.items
      : [
          {
            itemType: saleReturn.itemType,
            itemId: '',
            name: saleReturn.itemName,
            imei: saleReturn.imei,
            quantity: saleReturn.quantity,
            unitPrice: saleReturn.refundAmount / Math.max(1, saleReturn.quantity),
            returnAmount: saleReturn.refundAmount
          }
        ];

  let deduction = 0;
  returnItems.forEach((ri) => {
    const dev =
      (ri.itemId ? deviceById.get(ri.itemId) : undefined) ||
      (ri.imei ? deviceByImei.get(ri.imei.toLowerCase()) : undefined);
    const acc = ri.itemId ? accessoryById.get(ri.itemId) : undefined;
    const cat: ProductCategory =
      ri.productCategory ||
      dev?.productCategory ||
      acc?.productCategory ||
      (ri.itemType === 'accessory' ? 'accessory' : 'mobile_phone');
    const rule = matchCommissionRuleForItem({
      rules,
      staffUserId,
      itemType: ri.itemType,
      itemId: ri.itemId,
      itemName: ri.name,
      productCategory: cat,
      productModelId: dev?.productModelId
    });
    if (!rule) return;
    const unitCost = dev?.purchaseCost ?? acc?.costPrice ?? 0;
    const amt = computeRuleCommissionAmount({
      rule,
      quantity: ri.quantity,
      netLineSale: ri.returnAmount,
      lineCost: unitCost * ri.quantity
    });
    deduction = +(deduction + amt).toFixed(2);
  });

  return { staffUserId, staffName, deductionAmount: deduction };
}

export interface LastSoldMatch {
  price: number;
  date: string;
  quantity: number;
  invoiceNumber: string;
  customerName: string;
}

export interface LastSoldLookupResult {
  partyLast?: LastSoldMatch;
  overallLast?: LastSoldMatch;
}

const normalizeModelSignature = (brand?: string, modelName?: string, variant?: string) =>
  `${(brand || '').trim().toLowerCase()} ${(modelName || '').trim().toLowerCase()} ${(variant || '').trim().toLowerCase()}`.trim();

export function findLastSoldPriceForItem(params: {
  invoices: SaleInvoice[];
  devices: DeviceItem[];
  accessories: AccessoryItem[];
  partyType: 'walkin' | 'customer' | 'supplier';
  partyId?: string;
  partyName?: string;
  itemType: 'device' | 'accessory' | 'repair';
  itemId: string;
  itemTitle: string;
}): LastSoldLookupResult {
  const { invoices, devices, partyType, partyId, partyName, itemType, itemId, itemTitle } = params;

  const devById = new Map(devices.map((d) => [d.id, d]));
  const targetDevice = itemType === 'device' ? devById.get(itemId) : undefined;
  const targetModelId = targetDevice?.productModelId;
  const targetModelName = targetDevice
    ? `${targetDevice.brand} ${targetDevice.modelName}`.toLowerCase().trim()
    : itemTitle.toLowerCase().trim();
  const targetSig = targetDevice
    ? normalizeModelSignature(targetDevice.brand, targetDevice.modelName, targetDevice.variant)
    : '';

  const isSameItemOrModel = (soldItem: SaleInvoiceItem): boolean => {
    if (soldItem.itemId === itemId) return true;
    if (itemType === 'accessory') {
      return soldItem.type === 'accessory' && soldItem.name.toLowerCase().trim() === itemTitle.toLowerCase().trim();
    }
    if (soldItem.type !== 'device') return false;
    const soldDev = devById.get(soldItem.itemId);
    if (targetModelId && soldDev?.productModelId === targetModelId) return true;
    if (targetSig && soldDev) {
      const soldSig = normalizeModelSignature(soldDev.brand, soldDev.modelName, soldDev.variant);
      if (soldSig === targetSig) return true;
    }
    if (targetModelName && soldItem.name.toLowerCase().includes(targetModelName)) return true;
    return false;
  };

  const isSameParty = (inv: SaleInvoice): boolean => {
    if (partyType === 'walkin') return false;
    if (partyId && inv.partyType === partyType && inv.partyId === partyId) return true;
    if (partyName && inv.customerName.trim().toLowerCase() === partyName.trim().toLowerCase()) {
      return true;
    }
    return false;
  };

  // Invoices are stored newest first, also sort defensively by date descending
  const sorted = [...invoices].sort((a, b) => b.date.localeCompare(a.date));

  let partyLast: LastSoldMatch | undefined;
  let overallLast: LastSoldMatch | undefined;

  for (const inv of sorted) {
    for (const soldItem of inv.items) {
      if (!isSameItemOrModel(soldItem)) continue;
      const netUnitRate =
        soldItem.quantity > 0 ? +(soldItem.total / soldItem.quantity).toFixed(2) : soldItem.unitPrice;
      const match: LastSoldMatch = {
        price: netUnitRate,
        date: inv.date,
        quantity: soldItem.quantity,
        invoiceNumber: inv.invoiceNumber,
        customerName: inv.customerName
      };
      if (!overallLast) {
        overallLast = match;
      }
      if (!partyLast && isSameParty(inv)) {
        partyLast = match;
      }
      if (overallLast && (partyType === 'walkin' || partyLast)) {
        return { partyLast, overallLast };
      }
    }
  }

  return { partyLast, overallLast };
}

export interface RecoveryItem {
  key: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  phone: string;
  isDualOrWholesale: boolean;
  receivableBalance: number;
  dueDate: string;
  overdueDays: number;
  status: 'overdue' | 'due_today' | 'upcoming';
  promiseNote?: string;
  invoiceNumber?: string;
}

export function buildRecoveryDueList(params: {
  customers: Customer[];
  suppliers: Supplier[];
  invoices: SaleInvoice[];
  today: string;
}): RecoveryItem[] {
  const { customers, suppliers, invoices, today } = params;
  const todayMs = new Date(`${today}T00:00:00`).getTime();

  const earliestUnpaidInvoiceByParty = new Map<
    string,
    { dueDate: string; invoiceNumber: string }
  >();
  invoices.forEach((inv) => {
    if (!inv.partyId || !inv.dueDate || (inv.balanceDue || 0) <= 0) return;
    const key = `${inv.partyType || 'customer'}:${inv.partyId}`;
    const existing = earliestUnpaidInvoiceByParty.get(key);
    if (!existing || inv.dueDate < existing.dueDate) {
      earliestUnpaidInvoiceByParty.set(key, {
        dueDate: inv.dueDate,
        invoiceNumber: inv.invoiceNumber
      });
    }
  });

  const list: RecoveryItem[] = [];

  customers.forEach((c) => {
    if (c.currentBalance <= 0) return;
    const invDue = earliestUnpaidInvoiceByParty.get(`customer:${c.id}`);
    const dueDate = c.nextDueDate || invDue?.dueDate || '';
    if (!dueDate) return;
    const dueMs = new Date(`${dueDate}T00:00:00`).getTime();
    const diffDays = Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24));
    list.push({
      key: `customer:${c.id}`,
      partyType: 'customer',
      partyId: c.id,
      partyName: c.name,
      phone: c.phone,
      isDualOrWholesale: c.customerType === 'wholesale',
      receivableBalance: c.currentBalance,
      dueDate,
      overdueDays: diffDays,
      status: diffDays > 0 ? 'overdue' : diffDays === 0 ? 'due_today' : 'upcoming',
      promiseNote: c.promiseNote,
      invoiceNumber: invDue?.invoiceNumber
    });
  });

  suppliers.forEach((s) => {
    if (s.pendingBalance <= 0) return;
    const invDue = earliestUnpaidInvoiceByParty.get(`supplier:${s.id}`);
    const dueDate = s.nextDueDate || invDue?.dueDate || '';
    if (!dueDate) return;
    const dueMs = new Date(`${dueDate}T00:00:00`).getTime();
    const diffDays = Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24));
    list.push({
      key: `supplier:${s.id}`,
      partyType: 'supplier',
      partyId: s.id,
      partyName: s.name,
      phone: s.phone,
      isDualOrWholesale: true,
      receivableBalance: s.pendingBalance,
      dueDate,
      overdueDays: diffDays,
      status: diffDays > 0 ? 'overdue' : diffDays === 0 ? 'due_today' : 'upcoming',
      promiseNote: s.promiseNote,
      invoiceNumber: invDue?.invoiceNumber
    });
  });

  return list.sort((a, b) => {
    const rank = (s: RecoveryItem['status']) =>
      s === 'overdue' ? 0 : s === 'due_today' ? 1 : 2;
    const rDiff = rank(a.status) - rank(b.status);
    if (rDiff !== 0) return rDiff;
    return a.dueDate.localeCompare(b.dueDate);
  });
}
