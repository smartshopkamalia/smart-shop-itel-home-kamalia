import {
  AccessoryItem,
  Customer,
  DemandEntry,
  DeviceItem,
  PurchaseBill,
  PurchaseReturn,
  RepairTicket,
  SaleInvoice,
  SaleReturn,
  Supplier,
  WarrantyClaimRecord
} from '../types/inventory';
import { findInStockMatchesForDemand } from './demandMatchingHelpers';

export interface MatchedSaleInvoiceRecord {
  invoice: SaleInvoice;
  matchKind: 'sold_item' | 'trade_in';
  itemLabel: string;
  price: number;
}

export interface MatchedPurchaseBillRecord {
  bill: PurchaseBill;
  itemLabel: string;
  unitCost: number;
}

export interface ImeiHistoryMatchResult {
  hasMatch: boolean;
  normalizedCode: string;
  inCurrentDraft: boolean;
  hasInStockDevice: boolean;
  hasSoldRecord: boolean;
  hasPurchaseRecord: boolean;
  hasTradeInRecord: boolean;
  primaryStatusLabel: string;
  headline: string;
  detailLine: string;
  severity: 'danger' | 'warning';
  matchedDevices: DeviceItem[];
  matchedSaleInvoices: MatchedSaleInvoiceRecord[];
  matchedPurchaseBills: MatchedPurchaseBillRecord[];
}

function normCode(value?: string | null): string {
  return (value || '').trim().toLowerCase();
}

function splitCommaCodes(value?: string | null): string[] {
  return (value || '')
    .split(',')
    .map((part) => normCode(part))
    .filter(Boolean);
}

export function collectDeviceCodes(device: DeviceItem): string[] {
  return [
    device.imei1,
    device.imei2,
    device.chassisNumber,
    device.motorOrBatterySerial,
    device.serialNumber,
    device.barcode
  ]
    .map(normCode)
    .filter(Boolean);
}

export function findImeiHistoryMatches(
  rawCode: string,
  params: {
    devices: DeviceItem[];
    invoices?: SaleInvoice[];
    purchaseBills?: PurchaseBill[];
    saleReturns?: SaleReturn[];
    currentDraftCodes?: string[];
    minLength?: number;
  }
): ImeiHistoryMatchResult {
  const {
    devices,
    invoices = [],
    purchaseBills = [],
    saleReturns = [],
    currentDraftCodes = [],
    minLength = 4
  } = params;

  const clean = normCode(rawCode);
  const emptyResult: ImeiHistoryMatchResult = {
    hasMatch: false,
    normalizedCode: clean,
    inCurrentDraft: false,
    hasInStockDevice: false,
    hasSoldRecord: false,
    hasPurchaseRecord: false,
    hasTradeInRecord: false,
    primaryStatusLabel: '',
    headline: '',
    detailLine: '',
    severity: 'warning',
    matchedDevices: [],
    matchedSaleInvoices: [],
    matchedPurchaseBills: []
  };

  if (!clean || clean.length < minLength) {
    return emptyResult;
  }

  const draftSet = new Set(currentDraftCodes.map(normCode).filter(Boolean));
  const inCurrentDraft = draftSet.has(clean);

  const matchedDevices = devices.filter((d) => collectDeviceCodes(d).includes(clean));
  const expandedCodes = new Set<string>([clean]);
  const matchedDeviceIds = new Set<string>();
  matchedDevices.forEach((d) => {
    matchedDeviceIds.add(d.id);
    collectDeviceCodes(d).forEach((c) => expandedCodes.add(c));
  });

  const matchedSaleInvoices: MatchedSaleInvoiceRecord[] = [];
  const seenInvKeys = new Set<string>();

  invoices.forEach((inv) => {
    (inv.items || []).forEach((item) => {
      const itemCodes = [
        item.imei,
        item.chassisNumber,
        item.motorOrBatterySerial,
        item.serialNumber
      ]
        .map(normCode)
        .filter(Boolean);
      const matchesByCode = itemCodes.some((c) => expandedCodes.has(c));
      const matchesByDeviceId =
        item.type === 'device' && matchedDeviceIds.has(item.itemId);
      if (matchesByCode || matchesByDeviceId) {
        const key = `${inv.id}:sold:${item.itemId}`;
        if (!seenInvKeys.has(key)) {
          seenInvKeys.add(key);
          matchedSaleInvoices.push({
            invoice: inv,
            matchKind: 'sold_item',
            itemLabel: item.name,
            price: item.total
          });
        }
      }
    });

    (inv.tradeInItems || []).forEach((ti, idx) => {
      const tiCodes = [
        ti.imei1,
        ti.imei2,
        ti.chassisNumber,
        ti.motorOrBatterySerial,
        ti.serialNumber
      ]
        .map(normCode)
        .filter(Boolean);
      const matchesByCode = tiCodes.some((c) => expandedCodes.has(c));
      const matchesByDeviceId = Boolean(
        ti.createdDeviceId && matchedDeviceIds.has(ti.createdDeviceId)
      );
      if (matchesByCode || matchesByDeviceId) {
        const key = `${inv.id}:tradein:${idx}`;
        if (!seenInvKeys.has(key)) {
          seenInvKeys.add(key);
          matchedSaleInvoices.push({
            invoice: inv,
            matchKind: 'trade_in',
            itemLabel: `${ti.brand} ${ti.modelName}`.trim(),
            price: ti.tradeInValue
          });
        }
      }
    });
  });

  // Sort matchedSaleInvoices newest first so latest cycle appears first
  matchedSaleInvoices.sort((a, b) => {
    const dateCmp = (b.invoice.date || '').localeCompare(a.invoice.date || '');
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (b.invoice.createdAt || '').localeCompare(a.invoice.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return (b.invoice.invoiceNumber || '').localeCompare(a.invoice.invoiceNumber || '', undefined, {
      numeric: true
    });
  });

  const matchedPurchaseBills: MatchedPurchaseBillRecord[] = [];
  const seenBillKeys = new Set<string>();

  purchaseBills.forEach((bill) => {
    (bill.items || []).forEach((item) => {
      const directCodes = (item.imeis || []).map(normCode).filter(Boolean);
      const entryCodes = (item.imeiEntries || []).flatMap((ent) =>
        [ent.imei1, ent.imei2, ent.chassisNumber, ent.motorOrBatterySerial, ent.serialNumber]
          .map(normCode)
          .filter(Boolean)
      );
      const matchesByCode =
        directCodes.some((c) => expandedCodes.has(c)) ||
        entryCodes.some((c) => expandedCodes.has(c));
      const matchesByDeviceId = Boolean(
        item.createdDeviceIds?.some((id) => matchedDeviceIds.has(id))
      );
      if (matchesByCode || matchesByDeviceId) {
        const key = `${bill.id}:${item.id}`;
        if (!seenBillKeys.has(key)) {
          seenBillKeys.add(key);
          matchedPurchaseBills.push({
            bill,
            itemLabel: `${item.brand} ${item.modelName}`.trim(),
            unitCost: item.unitCostPrice
          });
        }
      }
    });
  });

  const matchedSaleReturnsCount = saleReturns.filter((sr) => {
    const byLine = (sr.items || []).some((it) => {
      if (it.itemType !== 'device') return false;
      if (matchedDeviceIds.has(it.itemId)) return true;
      return [it.imei, it.chassisNumber, it.motorOrBatterySerial, it.serialNumber]
        .map(normCode)
        .some((c) => c && expandedCodes.has(c));
    });
    const byTopImei = splitCommaCodes(sr.imei).some((c) => expandedCodes.has(c));
    return byLine || byTopImei;
  }).length;

  const hasMatch =
    inCurrentDraft ||
    matchedDevices.length > 0 ||
    matchedSaleInvoices.length > 0 ||
    matchedPurchaseBills.length > 0 ||
    matchedSaleReturnsCount > 0;

  if (!hasMatch) {
    return emptyResult;
  }

  const inStockDev = matchedDevices.find((d) => d.status === 'In Stock');
  const latestDev = inStockDev || matchedDevices[0];
  const soldInvoices = matchedSaleInvoices.filter((m) => m.matchKind === 'sold_item');
  const soldInvEntry =
    (latestDev?.soldInvoiceId &&
      soldInvoices.find((m) => m.invoice.invoiceNumber === latestDev.soldInvoiceId)) ||
    soldInvoices[0];
  const tradeInInvEntry = matchedSaleInvoices.find((m) => m.matchKind === 'trade_in');
  const latestBillEntry = matchedPurchaseBills[0];

  const hasInStockDevice = Boolean(inStockDev);
  const hasSoldRecord =
    soldInvoices.length > 0 || matchedDevices.some((d) => d.status === 'Sold');
  const hasPurchaseRecord = matchedPurchaseBills.length > 0;
  const hasTradeInRecord =
    Boolean(tradeInInvEntry) || matchedDevices.some((d) => Boolean(d.isTradeIn));

  const cycleNote =
    soldInvoices.length > 1 || matchedSaleReturnsCount > 0
      ? ` · ${soldInvoices.length} sale(s)${
          matchedSaleReturnsCount > 0 ? `, ${matchedSaleReturnsCount} return(s)` : ''
        } in lifecycle`
      : '';

  let primaryStatusLabel = 'Found in System History';
  let headline = `Duplicate / Repeat Identifier (${rawCode.trim()})`;
  let detailLine = '';
  let severity: 'danger' | 'warning' = 'warning';

  if (inCurrentDraft) {
    primaryStatusLabel = 'Already Added in Current Form';
    headline = `Already entered in this bill (${rawCode.trim()})`;
    detailLine = 'This IMEI / Serial is already listed in the current bill or trade-in list.';
    severity = 'danger';
  } else if (inStockDev) {
    primaryStatusLabel = 'Already In Stock';
    headline = `Already In Stock: ${inStockDev.brand} ${inStockDev.modelName}`;
    detailLine = `Added ${inStockDev.purchaseDate}${
      inStockDev.supplierName ? ` · From ${inStockDev.supplierName}` : ''
    }${inStockDev.isTradeIn ? ' · Trade-In Stock' : ''}${cycleNote}`;
    severity = 'danger';
  } else if (latestDev && latestDev.status === 'Sold') {
    primaryStatusLabel = 'Already Sold';
    const invRef = soldInvEntry
      ? `#${soldInvEntry.invoice.invoiceNumber} (${soldInvEntry.invoice.date}) to ${soldInvEntry.invoice.customerName}`
      : latestDev.soldInvoiceId
      ? `#${latestDev.soldInvoiceId}${latestDev.soldDate ? ` (${latestDev.soldDate})` : ''}`
      : latestDev.soldDate || 'past sale';
    headline = `Already Sold: ${latestDev.brand} ${latestDev.modelName}`;
    detailLine = `Sold on Invoice ${invRef}${cycleNote}`;
    severity = 'danger';
  } else if (soldInvEntry) {
    primaryStatusLabel = 'Already Sold';
    headline = `Already Sold: ${soldInvEntry.itemLabel}`;
    detailLine = `Sold on Invoice #${soldInvEntry.invoice.invoiceNumber} (${soldInvEntry.invoice.date}) to ${soldInvEntry.invoice.customerName}${cycleNote}`;
    severity = 'danger';
  } else if (latestDev) {
    primaryStatusLabel = `Status: ${latestDev.status}`;
    headline = `Existing System Record (${latestDev.status}): ${latestDev.brand} ${latestDev.modelName}`;
    detailLine = `Purchased ${latestDev.purchaseDate}${
      latestDev.supplierName ? ` · Supplier/Seller: ${latestDev.supplierName}` : ''
    }${latestDev.isTradeIn ? ' · Previously Traded In' : ''}${cycleNote}`;
    severity = 'warning';
  } else if (tradeInInvEntry) {
    primaryStatusLabel = 'Previously Traded In';
    headline = `Previously Traded In: ${tradeInInvEntry.itemLabel}`;
    detailLine = `Trade-In recorded on Invoice #${tradeInInvEntry.invoice.invoiceNumber} (${tradeInInvEntry.invoice.date}) from ${tradeInInvEntry.invoice.customerName}`;
    severity = 'warning';
  } else if (latestBillEntry) {
    primaryStatusLabel = 'Previously Purchased';
    headline = `Previously Purchased: ${latestBillEntry.itemLabel}`;
    detailLine = `Purchase Bill #${latestBillEntry.bill.billNumber} (${latestBillEntry.bill.date}) · ${
      latestBillEntry.bill.stockType === 'used' ? 'Used / Second-Hand' : 'Brand New'
    } from ${latestBillEntry.bill.supplierName}`;
    severity = 'warning';
  }

  return {
    hasMatch: true,
    normalizedCode: clean,
    inCurrentDraft,
    hasInStockDevice,
    hasSoldRecord,
    hasPurchaseRecord,
    hasTradeInRecord,
    primaryStatusLabel,
    headline,
    detailLine,
    severity,
    matchedDevices,
    matchedSaleInvoices,
    matchedPurchaseBills
  };
}

export type ImeiLifecycleEventType =
  | 'purchase'
  | 'trade_in'
  | 'initial_stock'
  | 'sale'
  | 'sale_return'
  | 'purchase_return'
  | 'warranty_claim'
  | 'repair';

export interface ImeiLifecycleEvent {
  id: string;
  type: ImeiLifecycleEventType;
  date: string;
  createdAt?: string;
  cycleNumber?: number;
  title: string;
  badgeLabel: string;
  partyLabel?: string;
  amount?: number;
  amountLabel?: string;
  isCostSensitive?: boolean;
  referenceNumber?: string;
  detailLines: string[];
  invoice?: SaleInvoice;
  purchaseBill?: PurchaseBill;
  saleReturn?: SaleReturn;
  purchaseReturn?: PurchaseReturn;
  warrantyClaim?: WarrantyClaimRecord;
  repairTicket?: RepairTicket;
}

export interface ImeiLifecycleSummary {
  totalEvents: number;
  purchaseCount: number;
  tradeInCount: number;
  saleCount: number;
  saleReturnCount: number;
  purchaseReturnCount: number;
  warrantyClaimCount: number;
  repairCount: number;
  cycleCount: number;
}

export interface ImeiLifecycleResult {
  normalizedCode: string;
  matchedDevices: DeviceItem[];
  allIdentifiers: string[];
  events: ImeiLifecycleEvent[];
  summary: ImeiLifecycleSummary;
}

const SAME_DAY_EVENT_PRIORITY: Record<ImeiLifecycleEventType, number> = {
  purchase: 1,
  initial_stock: 1,
  sale: 2,
  repair: 3,
  warranty_claim: 3,
  sale_return: 4,
  trade_in: 5,
  purchase_return: 6
};

/**
 * Builds the complete chronological multi-cycle lifecycle for an IMEI / Serial / Chassis / Barcode:
 * Initial Purchase / Trade-In -> First Sale -> Customer Return -> Re-Sale #2 -> Subsequent Returns / Repairs / Warranty Claims.
 */
export function buildCompleteImeiLifecycle(
  rawCode: string,
  params: {
    devices: DeviceItem[];
    invoices?: SaleInvoice[];
    purchaseBills?: PurchaseBill[];
    saleReturns?: SaleReturn[];
    purchaseReturns?: PurchaseReturn[];
    warrantyClaims?: WarrantyClaimRecord[];
    repairs?: RepairTicket[];
  }
): ImeiLifecycleResult {
  const {
    devices,
    invoices = [],
    purchaseBills = [],
    saleReturns = [],
    purchaseReturns = [],
    warrantyClaims = [],
    repairs = []
  } = params;

  const clean = normCode(rawCode);
  const emptySummary: ImeiLifecycleSummary = {
    totalEvents: 0,
    purchaseCount: 0,
    tradeInCount: 0,
    saleCount: 0,
    saleReturnCount: 0,
    purchaseReturnCount: 0,
    warrantyClaimCount: 0,
    repairCount: 0,
    cycleCount: 0
  };

  if (!clean) {
    return {
      normalizedCode: '',
      matchedDevices: [],
      allIdentifiers: [],
      events: [],
      summary: emptySummary
    };
  }

  // Step 1: Collect matching DeviceItems & expand all identifiers across IMEI1, IMEI2, Chassis, Serial, Barcode
  const allCodesSet = new Set<string>([clean]);
  const matchedDeviceIds = new Set<string>();
  const matchedDevicesMap = new Map<string, DeviceItem>();

  const registerDevice = (d: DeviceItem) => {
    matchedDevicesMap.set(d.id, d);
    matchedDeviceIds.add(d.id);
    collectDeviceCodes(d).forEach((c) => allCodesSet.add(c));
  };

  devices.forEach((d) => {
    if (collectDeviceCodes(d).includes(clean)) {
      registerDevice(d);
    }
  });

  // Also expand secondary identifiers from PurchaseBills & Trade-Ins even if DeviceItem was deleted
  purchaseBills.forEach((bill) => {
    (bill.items || []).forEach((item) => {
      if (item.itemType !== 'device') return;
      (item.imeiEntries || []).forEach((ent) => {
        const entCodes = [
          ent.imei1,
          ent.imei2,
          ent.chassisNumber,
          ent.motorOrBatterySerial,
          ent.serialNumber
        ]
          .map(normCode)
          .filter(Boolean);
        if (entCodes.some((c) => allCodesSet.has(c))) {
          entCodes.forEach((c) => allCodesSet.add(c));
        }
      });
    });
  });

  invoices.forEach((inv) => {
    (inv.tradeInItems || []).forEach((ti) => {
      const tiCodes = [
        ti.imei1,
        ti.imei2,
        ti.chassisNumber,
        ti.motorOrBatterySerial,
        ti.serialNumber
      ]
        .map(normCode)
        .filter(Boolean);
      if (tiCodes.some((c) => allCodesSet.has(c))) {
        tiCodes.forEach((c) => allCodesSet.add(c));
        if (ti.createdDeviceId) {
          const linked = devices.find((d) => d.id === ti.createdDeviceId);
          if (linked) registerDevice(linked);
        }
      }
    });
  });

  // Also discover linked DeviceItems referenced by sale/return/warranty itemIds matching our codes
  const tryLinkDeviceById = (devId?: string) => {
    if (!devId || matchedDeviceIds.has(devId)) return;
    const found = devices.find((d) => d.id === devId);
    if (found) registerDevice(found);
  };

  invoices.forEach((inv) => {
    (inv.items || []).forEach((it) => {
      if (it.type !== 'device') return;
      const codes = [it.imei, it.chassisNumber, it.motorOrBatterySerial, it.serialNumber]
        .map(normCode)
        .filter(Boolean);
      if (codes.some((c) => allCodesSet.has(c))) {
        tryLinkDeviceById(it.itemId);
      }
    });
  });

  saleReturns.forEach((sr) => {
    (sr.items || []).forEach((it) => {
      if (it.itemType !== 'device') return;
      const codes = [it.imei, it.chassisNumber, it.motorOrBatterySerial, it.serialNumber]
        .map(normCode)
        .filter(Boolean);
      if (codes.some((c) => allCodesSet.has(c))) {
        tryLinkDeviceById(it.itemId);
      }
    });
  });

  warrantyClaims.forEach((wc) => {
    const faultyCodes = [wc.imei, wc.chassisNumber, wc.serialNumber].map(normCode).filter(Boolean);
    const replCodes = [
      wc.replacementImei,
      wc.replacementChassisNumber,
      wc.replacementSerialNumber
    ]
      .map(normCode)
      .filter(Boolean);
    if (faultyCodes.some((c) => allCodesSet.has(c))) {
      if (wc.itemType === 'device') tryLinkDeviceById(wc.itemId);
    }
    if (replCodes.some((c) => allCodesSet.has(c))) {
      tryLinkDeviceById(wc.replacementDeviceId);
    }
  });

  const matchedDevices = Array.from(matchedDevicesMap.values());
  const events: ImeiLifecycleEvent[] = [];
  const coveredPurchaseBillRefs = new Set<string>();
  const coveredTradeInDeviceIds = new Set<string>();
  const coveredTradeInInvoiceRefs = new Set<string>();

  // 1. Purchase Bills (Brand New or Used / Second-Hand)
  const seenPbKeys = new Set<string>();
  purchaseBills.forEach((bill) => {
    (bill.items || []).forEach((item) => {
      if (item.itemType !== 'device') return;
      const directCodes = (item.imeis || []).map(normCode).filter(Boolean);
      const entryCodes = (item.imeiEntries || []).flatMap((ent) =>
        [ent.imei1, ent.imei2, ent.chassisNumber, ent.motorOrBatterySerial, ent.serialNumber]
          .map(normCode)
          .filter(Boolean)
      );
      const matchesByCode =
        directCodes.some((c) => allCodesSet.has(c)) ||
        entryCodes.some((c) => allCodesSet.has(c));
      const matchesByDeviceId = Boolean(
        item.createdDeviceIds?.some((id) => matchedDeviceIds.has(id))
      );

      if (!matchesByCode && !matchesByDeviceId) return;
      const key = `${bill.id}:${item.id}`;
      if (seenPbKeys.has(key)) return;
      seenPbKeys.add(key);

      coveredPurchaseBillRefs.add(bill.id);
      coveredPurchaseBillRefs.add(bill.billNumber);

      const isUsed = bill.stockType === 'used';
      const specs = [item.variant, item.color, item.condition].filter(Boolean).join(' · ');
      const detailLines = [`${item.brand} ${item.modelName}${specs ? ` (${specs})` : ''}`];
      if (isUsed && bill.sellerVerification?.affidavitConfirmed) {
        detailLines.push('Used Phone Ownership Affidavit Verified');
      }

      events.push({
        id: `pb-${bill.id}-${item.id}`,
        type: 'purchase',
        date: bill.date || '',
        createdAt: bill.createdAt,
        title: `${isUsed ? 'Used Phone Purchased' : 'Purchased into Stock'} (#${bill.billNumber})`,
        badgeLabel: isUsed ? 'Used Purchase' : 'Brand New Purchase',
        partyLabel: `${isUsed ? 'Seller' : 'Supplier'}: ${bill.supplierName}${
          bill.supplierPhone ? ` (${bill.supplierPhone})` : ''
        }`,
        amount: item.unitCostPrice,
        amountLabel: 'Unit Cost',
        isCostSensitive: true,
        referenceNumber: bill.billNumber,
        detailLines,
        purchaseBill: bill
      });
    });
  });

  // 2. Trade-In Acquisitions from Sale Invoices
  const seenTiKeys = new Set<string>();
  invoices.forEach((inv) => {
    (inv.tradeInItems || []).forEach((ti, idx) => {
      const tiCodes = [
        ti.imei1,
        ti.imei2,
        ti.chassisNumber,
        ti.motorOrBatterySerial,
        ti.serialNumber
      ]
        .map(normCode)
        .filter(Boolean);
      const matchesByCode = tiCodes.some((c) => allCodesSet.has(c));
      const matchesById = Boolean(ti.createdDeviceId && matchedDeviceIds.has(ti.createdDeviceId));
      if (!matchesByCode && !matchesById) return;

      const key = `${inv.id}:ti:${idx}`;
      if (seenTiKeys.has(key)) return;
      seenTiKeys.add(key);

      if (ti.createdDeviceId) coveredTradeInDeviceIds.add(ti.createdDeviceId);
      coveredTradeInInvoiceRefs.add(inv.invoiceNumber);
      coveredTradeInInvoiceRefs.add(inv.id);

      const specs = [ti.variant, ti.color, ti.condition].filter(Boolean).join(' · ');
      const detailLines = [`${ti.brand} ${ti.modelName}${specs ? ` (${specs})` : ''}`];
      if (ti.sellerVerification?.affidavitConfirmed) {
        detailLines.push('Ownership Affidavit Verified');
      }

      events.push({
        id: `ti-${inv.id}-${idx}`,
        type: 'trade_in',
        date: inv.date || '',
        createdAt: inv.createdAt,
        title: `Trade-In Acquired (on Invoice #${inv.invoiceNumber})`,
        badgeLabel: 'Trade-In Intake',
        partyLabel: `Customer: ${inv.customerName}${
          inv.customerPhone ? ` (${inv.customerPhone})` : ''
        }`,
        amount: ti.tradeInValue,
        amountLabel: 'Trade-In Credit',
        isCostSensitive: true,
        referenceNumber: inv.invoiceNumber,
        detailLines,
        invoice: inv
      });
    });
  });

  // 3. Direct / Opening Stock Device records not already represented by a PurchaseBill or Invoice Trade-In
  matchedDevices.forEach((dev) => {
    const coveredByBill =
      (dev.purchaseBillId && coveredPurchaseBillRefs.has(dev.purchaseBillId)) ||
      (dev.purchaseBillNumber && coveredPurchaseBillRefs.has(dev.purchaseBillNumber));
    const coveredByTradeIn =
      coveredTradeInDeviceIds.has(dev.id) ||
      (dev.tradeInInvoiceId && coveredTradeInInvoiceRefs.has(dev.tradeInInvoiceId));

    if (coveredByBill || coveredByTradeIn) return;

    const specs = [dev.variant, dev.color, dev.condition].filter(Boolean).join(' · ');
    const isTradeInFallback = Boolean(dev.isTradeIn);
    events.push({
      id: `init-${dev.id}`,
      type: isTradeInFallback ? 'trade_in' : 'initial_stock',
      date: dev.purchaseDate || '',
      title: isTradeInFallback
        ? `Trade-In Stock Added${dev.tradeInInvoiceId ? ` (#${dev.tradeInInvoiceId})` : ''}`
        : `Direct / Opening Stock Added${
            dev.purchaseBillNumber ? ` (#${dev.purchaseBillNumber})` : ''
          }`,
      badgeLabel: isTradeInFallback ? 'Trade-In Intake' : 'Direct Stock-In',
      partyLabel: dev.supplierName
        ? `${isTradeInFallback ? 'Customer' : 'Supplier'}: ${dev.supplierName}`
        : undefined,
      amount: dev.purchaseCost,
      amountLabel: 'Cost Basis',
      isCostSensitive: true,
      referenceNumber: dev.purchaseBillNumber || dev.tradeInInvoiceId,
      detailLines: [`${dev.brand} ${dev.modelName}${specs ? ` (${specs})` : ''}`]
    });
  });

  // 4. Sale Invoices (First Sale, Re-Sale #2, etc.)
  const seenSaleKeys = new Set<string>();
  invoices.forEach((inv) => {
    (inv.items || []).forEach((item, idx) => {
      const itemCodes = [
        item.imei,
        item.chassisNumber,
        item.motorOrBatterySerial,
        item.serialNumber
      ]
        .map(normCode)
        .filter(Boolean);
      const matchesByCode = itemCodes.some((c) => allCodesSet.has(c));
      const matchesByDeviceId =
        item.type === 'device' && matchedDeviceIds.has(item.itemId);
      if (!matchesByCode && !matchesByDeviceId) return;

      const key = `${inv.id}:item:${item.itemId}:${idx}`;
      if (seenSaleKeys.has(key)) return;
      seenSaleKeys.add(key);

      const unitSalePrice =
        item.quantity > 0 ? +(item.total / item.quantity).toFixed(2) : item.unitPrice;
      const detailLines = [
        item.name,
        `Payment: ${inv.paymentMethod}${
          inv.balanceDue && inv.balanceDue > 0 ? ` · Balance Due: ${inv.balanceDue}` : ''
        }`
      ];
      if (item.warrantyMonths > 0) {
        detailLines.push(`Warranty: ${item.warrantyMonths} Months`);
      }

      events.push({
        id: `sale-${inv.id}-${idx}`,
        type: 'sale',
        date: inv.date || '',
        createdAt: inv.createdAt,
        title: `Sold on Invoice #${inv.invoiceNumber}`,
        badgeLabel: 'Sale',
        partyLabel: `Customer: ${inv.customerName}${
          inv.customerPhone ? ` (${inv.customerPhone})` : ''
        }`,
        amount: unitSalePrice,
        amountLabel: 'Sale Price',
        isCostSensitive: false,
        referenceNumber: inv.invoiceNumber,
        detailLines,
        invoice: inv
      });
    });
  });

  // 5. Customer Sale Returns (including Auto-Restore to Stock notes)
  const seenSrIds = new Set<string>();
  saleReturns.forEach((sr) => {
    const matchedLine = (sr.items || []).find((it) => {
      if (it.itemType !== 'device') return false;
      if (matchedDeviceIds.has(it.itemId)) return true;
      return [it.imei, it.chassisNumber, it.motorOrBatterySerial, it.serialNumber]
        .map(normCode)
        .some((c) => c && allCodesSet.has(c));
    });
    const matchedTopImei = splitCommaCodes(sr.imei).some((c) => allCodesSet.has(c));

    if (!matchedLine && !matchedTopImei) return;
    if (seenSrIds.has(sr.id)) return;
    seenSrIds.add(sr.id);

    const refNum = sr.returnNumber || sr.id;
    const detailLines = [
      matchedLine?.name || sr.itemName,
      `Reason: ${sr.reason}`,
      `Refund Mode: ${sr.refundMode}${sr.bankName ? ` (${sr.bankName})` : ''}`,
      sr.restockInventory
        ? 'Restored to In Stock (eligible for re-sale)'
        : 'Not returned to In Stock'
    ];
    if (sr.invoiceNumber) {
      detailLines.push(`Against Invoice #${sr.invoiceNumber}`);
    }

    events.push({
      id: `sr-${sr.id}`,
      type: 'sale_return',
      date: sr.date || '',
      createdAt: sr.createdAt,
      title: `Customer Sale Return (${refNum})`,
      badgeLabel: 'Customer Return',
      partyLabel: `Customer: ${sr.customerName}${
        sr.customerPhone ? ` (${sr.customerPhone})` : ''
      }`,
      amount: matchedLine?.returnAmount ?? sr.refundAmount,
      amountLabel: 'Refunded',
      isCostSensitive: false,
      referenceNumber: refNum,
      detailLines,
      saleReturn: sr
    });
  });

  // 6. Purchase Returns (Returned to Supplier)
  const seenPrIds = new Set<string>();
  purchaseReturns.forEach((pr) => {
    const matchedLine = (pr.items || []).find((it) => {
      if (it.itemType !== 'device') return false;
      if (matchedDeviceIds.has(it.itemId)) return true;
      return [it.imei, it.chassisNumber, it.motorOrBatterySerial, it.serialNumber]
        .map(normCode)
        .some((c) => c && allCodesSet.has(c));
    });
    const matchedTopImei = splitCommaCodes(pr.imei).some((c) => allCodesSet.has(c));

    if (!matchedLine && !matchedTopImei) return;
    if (seenPrIds.has(pr.id)) return;
    seenPrIds.add(pr.id);

    const refNum = pr.returnNumber || pr.id;
    const detailLines = [
      matchedLine?.name || pr.itemName,
      `Reason: ${pr.reason}`,
      `Settlement: ${pr.settlementMode || pr.refundStatus}`
    ];
    if (pr.purchaseBillNumber) {
      detailLines.push(`Against Purchase Bill #${pr.purchaseBillNumber}`);
    }

    events.push({
      id: `pr-${pr.id}`,
      type: 'purchase_return',
      date: pr.date || '',
      createdAt: pr.createdAt,
      title: `Returned to Supplier (${refNum})`,
      badgeLabel: 'Purchase Return',
      partyLabel: `Supplier: ${pr.supplierName}${
        pr.supplierPhone ? ` (${pr.supplierPhone})` : ''
      }`,
      amount: matchedLine?.returnAmount ?? pr.returnAmount,
      amountLabel: 'Return Credit',
      isCostSensitive: true,
      referenceNumber: refNum,
      detailLines,
      purchaseReturn: pr
    });
  });

  // 7. Warranty & DOA Claims
  warrantyClaims.forEach((wc) => {
    const faultyCodes = [wc.imei, wc.chassisNumber, wc.serialNumber].map(normCode).filter(Boolean);
    const replCodes = [
      wc.replacementImei,
      wc.replacementChassisNumber,
      wc.replacementSerialNumber
    ]
      .map(normCode)
      .filter(Boolean);
    const isFaultyUnit =
      faultyCodes.some((c) => allCodesSet.has(c)) ||
      (wc.itemType === 'device' && matchedDeviceIds.has(wc.itemId));
    const isReplacementUnit =
      replCodes.some((c) => allCodesSet.has(c)) ||
      Boolean(wc.replacementDeviceId && matchedDeviceIds.has(wc.replacementDeviceId));

    if (!isFaultyUnit && !isReplacementUnit) return;

    const detailLines = [
      `${wc.brand} ${wc.modelName}`,
      `Status: ${wc.status}`,
      `Issue: ${wc.issueDescription}`
    ];
    if (isReplacementUnit && !isFaultyUnit) {
      detailLines.push(`Issued as replacement for ${wc.imei || wc.claimNumber}`);
    } else if (wc.replacementImei) {
      detailLines.push(`Replacement Issued: ${wc.replacementImei}`);
    }

    events.push({
      id: `wc-${wc.id}`,
      type: 'warranty_claim',
      date: wc.date || '',
      createdAt: wc.createdAt,
      title: isReplacementUnit && !isFaultyUnit
        ? `Issued as Warranty Replacement (${wc.claimNumber})`
        : `Warranty / DOA Claim (${wc.claimNumber})`,
      badgeLabel: isReplacementUnit && !isFaultyUnit ? 'Replacement Unit' : 'Warranty / DOA',
      partyLabel: wc.customerName
        ? `Customer: ${wc.customerName}${wc.customerPhone ? ` (${wc.customerPhone})` : ''}`
        : wc.supplierName
        ? `Supplier: ${wc.supplierName}`
        : undefined,
      amount: wc.creditNoteAmount,
      amountLabel: wc.creditNoteAmount ? 'Supplier Credit' : undefined,
      isCostSensitive: Boolean(wc.creditNoteAmount),
      referenceNumber: wc.claimNumber,
      detailLines,
      warrantyClaim: wc
    });
  });

  // 8. Repair Tickets
  repairs.forEach((rep) => {
    const repCode = normCode(rep.imeiOrSerial);
    if (!repCode || !allCodesSet.has(repCode)) return;

    events.push({
      id: `rep-${rep.id}`,
      type: 'repair',
      date: rep.dateReceived || '',
      createdAt: rep.createdAt,
      title: `Service / Repair Ticket (${rep.id})`,
      badgeLabel: rep.status,
      partyLabel: `Customer: ${rep.customerName}${
        rep.customerPhone ? ` (${rep.customerPhone})` : ''
      }`,
      amount: rep.finalCost ?? rep.estimatedCost,
      amountLabel: rep.finalCost !== undefined ? 'Final Charge' : 'Est. Charge',
      isCostSensitive: false,
      referenceNumber: rep.id,
      detailLines: [
        rep.deviceModel,
        `Issue: ${rep.problemDescription}`,
        `Status: ${rep.status}${rep.technician ? ` · Tech: ${rep.technician}` : ''}`
      ],
      repairTicket: rep
    });
  });

  // Step 2: Sort Chronologically (Oldest -> Newest) with Causal Same-Day Tie-Breaking
  events.sort((a, b) => {
    const dateCmp = (a.date || '').localeCompare(b.date || '');
    if (dateCmp !== 0) return dateCmp;

    // Causal link check within same date: Sale precedes its Sale Return; Purchase precedes its Purchase Return
    if (
      a.type === 'sale' &&
      b.type === 'sale_return' &&
      ((b.saleReturn?.invoiceId && b.saleReturn.invoiceId === a.invoice?.id) ||
        (b.saleReturn?.invoiceNumber &&
          b.saleReturn.invoiceNumber === a.invoice?.invoiceNumber))
    ) {
      return -1;
    }
    if (
      b.type === 'sale' &&
      a.type === 'sale_return' &&
      ((a.saleReturn?.invoiceId && a.saleReturn.invoiceId === b.invoice?.id) ||
        (a.saleReturn?.invoiceNumber &&
          a.saleReturn.invoiceNumber === b.invoice?.invoiceNumber))
    ) {
      return 1;
    }
    if (
      a.type === 'purchase' &&
      b.type === 'purchase_return' &&
      ((b.purchaseReturn?.purchaseBillId &&
        b.purchaseReturn.purchaseBillId === a.purchaseBill?.id) ||
        (b.purchaseReturn?.purchaseBillNumber &&
          b.purchaseReturn.purchaseBillNumber === a.purchaseBill?.billNumber))
    ) {
      return -1;
    }
    if (
      b.type === 'purchase' &&
      a.type === 'purchase_return' &&
      ((a.purchaseReturn?.purchaseBillId &&
        a.purchaseReturn.purchaseBillId === b.purchaseBill?.id) ||
        (a.purchaseReturn?.purchaseBillNumber &&
          a.purchaseReturn.purchaseBillNumber === b.purchaseBill?.billNumber))
    ) {
      return 1;
    }

    // Exact creation timestamps when both events carry createdAt on the same date
    if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
      return a.createdAt.localeCompare(b.createdAt);
    }

    // Fallback same-day lifecycle priority
    const prioDiff = SAME_DAY_EVENT_PRIORITY[a.type] - SAME_DAY_EVENT_PRIORITY[b.type];
    if (prioDiff !== 0) return prioDiff;

    return (a.referenceNumber || a.id).localeCompare(b.referenceNumber || b.id, undefined, {
      numeric: true
    });
  });

  // Step 3: Assign Cycle Numbers & Clear Multi-Cycle Labels
  const totalSales = events.filter((e) => e.type === 'sale').length;
  const totalReturns = events.filter((e) => e.type === 'sale_return').length;
  let saleSeq = 0;
  let returnSeq = 0;

  events.forEach((ev) => {
    if (ev.type === 'sale') {
      saleSeq += 1;
      ev.cycleNumber = saleSeq;
      if (totalSales > 1 || totalReturns > 0) {
        ev.title =
          saleSeq === 1
            ? `First Sale (#${ev.referenceNumber})`
            : `Re-Sale #${saleSeq} (#${ev.referenceNumber})`;
        ev.badgeLabel = saleSeq === 1 ? 'Sale #1' : `Re-Sale #${saleSeq}`;
      }
    } else if (ev.type === 'sale_return') {
      returnSeq += 1;
      ev.cycleNumber = returnSeq;
      ev.title =
        totalReturns > 1
          ? `Customer Return #${returnSeq} (${ev.referenceNumber})`
          : `Customer Return (${ev.referenceNumber})`;
      ev.badgeLabel = totalReturns > 1 ? `Return #${returnSeq}` : 'Customer Return';
    }
  });

  const purchaseCount = events.filter(
    (e) => e.type === 'purchase' || e.type === 'initial_stock'
  ).length;
  const tradeInCount = events.filter((e) => e.type === 'trade_in').length;
  const purchaseReturnCount = events.filter((e) => e.type === 'purchase_return').length;
  const warrantyClaimCount = events.filter((e) => e.type === 'warranty_claim').length;
  const repairCount = events.filter((e) => e.type === 'repair').length;

  return {
    normalizedCode: clean,
    matchedDevices,
    allIdentifiers: Array.from(allCodesSet),
    events,
    summary: {
      totalEvents: events.length,
      purchaseCount,
      tradeInCount,
      saleCount: totalSales,
      saleReturnCount: totalReturns,
      purchaseReturnCount,
      warrantyClaimCount,
      repairCount,
      cycleCount: Math.max(totalSales, totalReturns)
    }
  };
}

export function normalizePhoneForMatch(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export interface CustomerRecentItemSummary {
  invoiceId: string;
  invoiceNumber: string;
  date: string;
  name: string;
  identifier?: string;
  quantity: number;
  total: number;
}

export interface CustomerTradeInHistoryItem {
  key: string;
  date: string;
  brand: string;
  modelName: string;
  imei: string;
  tradeInValue: number;
  currentStatus: string;
  invoiceNumber?: string;
}

export interface CustomerOpenDemandSummary {
  entry: DemandEntry;
  availableStockQty: number;
}

export interface CustomerHistorySummary {
  hasContext: boolean;
  sourceKind: 'customer' | 'supplier' | 'walkin_matched_party' | 'walkin_history' | 'none';
  displayName: string;
  displayPhone: string;
  matchedCustomer: Customer | null;
  matchedSupplier: Supplier | null;
  ledgerBalance: number | null;
  visitCount: number;
  totalSpent: number;
  lastVisitDate: string | null;
  recentItems: CustomerRecentItemSummary[];
  tradeInHistory: CustomerTradeInHistoryItem[];
  openDemands: CustomerOpenDemandSummary[];
}

export function buildCustomerHistorySummary(params: {
  selectedParty:
    | { type: 'walkin' }
    | { type: 'customer'; id: string }
    | { type: 'supplier'; id: string };
  walkinName?: string;
  walkinPhone?: string;
  customers: Customer[];
  suppliers: Supplier[];
  invoices: SaleInvoice[];
  devices: DeviceItem[];
  accessories: AccessoryItem[];
  demandEntries: DemandEntry[];
}): CustomerHistorySummary {
  const {
    selectedParty,
    walkinName = '',
    walkinPhone = '',
    customers,
    suppliers,
    invoices,
    devices,
    accessories,
    demandEntries
  } = params;

  const empty: CustomerHistorySummary = {
    hasContext: false,
    sourceKind: 'none',
    displayName: '',
    displayPhone: '',
    matchedCustomer: null,
    matchedSupplier: null,
    ledgerBalance: null,
    visitCount: 0,
    totalSpent: 0,
    lastVisitDate: null,
    recentItems: [],
    tradeInHistory: [],
    openDemands: []
  };

  let matchedCustomer: Customer | null = null;
  let matchedSupplier: Supplier | null = null;
  let sourceKind: CustomerHistorySummary['sourceKind'] = 'none';
  let targetName = '';
  let targetPhoneNorm = '';
  let targetPartyId: string | null = null;

  if (selectedParty.type === 'customer') {
    matchedCustomer = customers.find((c) => c.id === selectedParty.id) || null;
    if (!matchedCustomer) return empty;
    sourceKind = 'customer';
    targetPartyId = matchedCustomer.id;
    targetName = (matchedCustomer.name || '').trim();
    targetPhoneNorm = normalizePhoneForMatch(matchedCustomer.phone);
  } else if (selectedParty.type === 'supplier') {
    matchedSupplier = suppliers.find((s) => s.id === selectedParty.id) || null;
    if (!matchedSupplier) return empty;
    sourceKind = 'supplier';
    targetPartyId = matchedSupplier.id;
    targetName = (matchedSupplier.name || '').trim();
    targetPhoneNorm = normalizePhoneForMatch(matchedSupplier.phone);
  } else {
    const wPhoneNorm = normalizePhoneForMatch(walkinPhone);
    const wNameClean = (walkinName || '').trim();
    const isGenericWalkin =
      !wNameClean || wNameClean.toLowerCase() === 'walk-in customer';

    if (!wPhoneNorm && (isGenericWalkin || wNameClean.length < 3)) {
      return empty;
    }

    if (wPhoneNorm) {
      matchedCustomer =
        customers.find((c) => normalizePhoneForMatch(c.phone) === wPhoneNorm) || null;
      if (!matchedCustomer) {
        matchedSupplier =
          suppliers.find((s) => normalizePhoneForMatch(s.phone) === wPhoneNorm) || null;
      }
    } else if (!isGenericWalkin) {
      const lowerName = wNameClean.toLowerCase();
      matchedCustomer =
        customers.find((c) => (c.name || '').trim().toLowerCase() === lowerName) || null;
      if (!matchedCustomer) {
        matchedSupplier =
          suppliers.find((s) => (s.name || '').trim().toLowerCase() === lowerName) || null;
      }
    }

    if (matchedCustomer) {
      sourceKind = 'walkin_matched_party';
      targetPartyId = matchedCustomer.id;
      targetName = (matchedCustomer.name || '').trim();
      targetPhoneNorm = normalizePhoneForMatch(matchedCustomer.phone) || wPhoneNorm;
    } else if (matchedSupplier) {
      sourceKind = 'walkin_matched_party';
      targetPartyId = matchedSupplier.id;
      targetName = (matchedSupplier.name || '').trim();
      targetPhoneNorm = normalizePhoneForMatch(matchedSupplier.phone) || wPhoneNorm;
    } else {
      sourceKind = 'walkin_history';
      targetName = !isGenericWalkin ? wNameClean : '';
      targetPhoneNorm = wPhoneNorm;
    }
  }

  const targetNameLower = targetName.toLowerCase();
  const matchesTarget = (opts: {
    partyId?: string;
    name?: string;
    phone?: string;
  }) => {
    if (targetPartyId && opts.partyId && opts.partyId === targetPartyId) return true;
    const optPhoneNorm = normalizePhoneForMatch(opts.phone);
    if (targetPhoneNorm && optPhoneNorm && optPhoneNorm === targetPhoneNorm) return true;
    if (
      targetNameLower &&
      targetNameLower !== 'walk-in customer' &&
      (opts.name || '').trim().toLowerCase() === targetNameLower
    ) {
      if (!targetPhoneNorm || !optPhoneNorm) return true;
    }
    return false;
  };

  const matchedInvoices = invoices
    .filter((inv) =>
      matchesTarget({
        partyId: inv.partyId,
        name: inv.customerName,
        phone: inv.customerPhone
      })
    )
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const visitCount = matchedInvoices.length;
  const totalSpent = +matchedInvoices
    .reduce((sum, inv) => sum + (inv.grandTotal || 0), 0)
    .toFixed(2);
  const lastVisitDate = matchedInvoices[0]?.date || null;

  const recentItems: CustomerRecentItemSummary[] = [];
  for (const inv of matchedInvoices) {
    for (const item of inv.items || []) {
      recentItems.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: inv.date,
        name: item.name,
        identifier: item.imei || item.chassisNumber || item.serialNumber || undefined,
        quantity: item.quantity,
        total: item.total
      });
      if (recentItems.length >= 8) break;
    }
    if (recentItems.length >= 8) break;
  }

  // Trade-in / Exchange history
  const tradeInMap = new Map<string, CustomerTradeInHistoryItem>();
  matchedInvoices.forEach((inv) => {
    (inv.tradeInItems || []).forEach((ti) => {
      const imeiKey = normCode(ti.imei1 || ti.chassisNumber || ti.serialNumber);
      const linkedDev = imeiKey
        ? devices.find((d) => collectDeviceCodes(d).includes(imeiKey))
        : ti.createdDeviceId
        ? devices.find((d) => d.id === ti.createdDeviceId)
        : undefined;
      const mapKey = `${imeiKey || `${ti.brand}-${ti.modelName}`}:${inv.date || ''}`;
      tradeInMap.set(mapKey, {
        key: mapKey,
        date: inv.date || '',
        brand: ti.brand,
        modelName: ti.modelName,
        imei: ti.imei1 || ti.chassisNumber || ti.serialNumber || '—',
        tradeInValue: ti.tradeInValue,
        currentStatus: linkedDev ? linkedDev.status : 'Recorded',
        invoiceNumber: inv.invoiceNumber
      });
    });
  });

  devices.forEach((d) => {
    if (!d.isTradeIn && !d.sellerVerification) return;
    const sellerMatched = matchesTarget({
      name: d.tradeInCustomerName || d.sellerVerification?.sellerName || d.supplierName,
      phone: d.sellerPhone || d.sellerVerification?.sellerPhone
    });
    if (!sellerMatched) return;
    const imeiKey = normCode(d.imei1 || d.chassisNumber || d.serialNumber);
    const mapKey = `${imeiKey || d.id}:${d.purchaseDate || ''}`;
    if (!tradeInMap.has(mapKey)) {
      tradeInMap.set(mapKey, {
        key: mapKey,
        date: d.purchaseDate || '',
        brand: d.brand,
        modelName: d.modelName,
        imei: d.imei1 || d.chassisNumber || d.serialNumber || '—',
        tradeInValue: d.purchaseCost,
        currentStatus: d.status,
        invoiceNumber: d.tradeInInvoiceId
      });
    }
  });

  const tradeInHistory = Array.from(tradeInMap.values()).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );

  // Open Demand List entries
  const openDemands: CustomerOpenDemandSummary[] = demandEntries
    .filter(
      (d) =>
        (d.status === 'Pending / Waiting' || d.status === 'Notified / Contacted') &&
        matchesTarget({ name: d.customerName, phone: d.customerPhone })
    )
    .sort((a, b) => (b.dateRecorded || '').localeCompare(a.dateRecorded || ''))
    .map((entry) => {
      const stockMatch = findInStockMatchesForDemand(entry, devices, accessories);
      return {
        entry,
        availableStockQty: stockMatch.totalQty
      };
    });

  const ledgerBalance = matchedCustomer
    ? matchedCustomer.currentBalance
    : matchedSupplier
    ? matchedSupplier.pendingBalance
    : null;

  const hasContext =
    selectedParty.type !== 'walkin' ||
    Boolean(matchedCustomer || matchedSupplier) ||
    visitCount > 0 ||
    tradeInHistory.length > 0 ||
    openDemands.length > 0;

  if (!hasContext) {
    return empty;
  }

  return {
    hasContext: true,
    sourceKind,
    displayName:
      matchedCustomer?.name ||
      matchedSupplier?.name ||
      matchedInvoices[0]?.customerName ||
      openDemands[0]?.entry.customerName ||
      targetName ||
      'Customer',
    displayPhone:
      matchedCustomer?.phone ||
      matchedSupplier?.phone ||
      matchedInvoices[0]?.customerPhone ||
      openDemands[0]?.entry.customerPhone ||
      walkinPhone.trim(),
    matchedCustomer,
    matchedSupplier,
    ledgerBalance,
    visitCount,
    totalSpent,
    lastVisitDate,
    recentItems,
    tradeInHistory,
    openDemands
  };
}
