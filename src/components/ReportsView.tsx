import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Receipt,
  Users,
  Percent,
  RotateCcw,
  Smartphone,
  Wallet,
  Download,
  Printer,
  Lock,
  Search,
  TrendingUp,
  BadgePercent,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  ClipboardCheck,
  Award,
  CalendarClock,
  MessageCircle,
  Copy,
  Check,
  Plus,
  Trash2,
  Power
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DateRangeFilterBar } from './DateRangeFilterBar';
import {
  CommissionRateType,
  ProductCategory,
  ReturnLineItem,
  SaleInvoice
} from '../types/inventory';
import {
  ALL_PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveAccessoryCategory,
  resolveSaleItemCategory,
  getDeviceIdentifiers
} from '../utils/categoryHelpers';
import {
  buildRecoveryDueList,
  buildWhatsAppShareUrl,
  calculateInvoiceCommission
} from '../utils/businessHelpers';
import { formatSettlementModeLabel } from '../utils/partyLedgerHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';

export type ReportTab =
  | 'overall_pnl'
  | 'bill_pnl'
  | 'party_pnl'
  | 'discounts'
  | 'returns'
  | 'stock'
  | 'khata'
  | 'cashbank'
  | 'commissions'
  | 'recovery';

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface ReportsViewProps {
  initialSubTab?: ReportTab;
  onOpenCashClosing?: () => void;
  onOpenStockAudit?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  initialSubTab,
  onOpenCashClosing,
  onOpenStockAudit
}) => {
  const {
    invoices,
    saleReturns,
    purchaseBills,
    purchaseReturns,
    devices,
    accessories,
    customers,
    suppliers,
    cashBankTransactions,
    bankAccounts,
    schemeImeiEntries,
    schemeClaims,
    customBrands,
    shopSettings,
    staffUsers,
    commissionRules,
    addCommissionRule,
    updateCommissionRule,
    deleteCommissionRule,
    productModels,
    hasPermission
  } = useInventory();

  const canViewCost = hasPermission('viewCostAndProfit');
  const canViewReports = hasPermission('viewReports');
  const canManageRules = hasPermission('manageSettingsAndUsers');

  const [activeSubTab, setActiveSubTab] = useState<ReportTab>(initialSubTab || 'overall_pnl');
  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [partyFilter, setPartyFilter] = useState<string>('ALL');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Commissions tab state
  const [staffFilter, setStaffFilter] = useState<string>('ALL');
  const [isRuleFormOpen, setIsRuleFormOpen] = useState<boolean>(false);
  const [ruleLabel, setRuleLabel] = useState<string>('');
  const [ruleScope, setRuleScope] = useState<'global' | 'category' | 'staff' | 'item'>('category');
  const [ruleStaffId, setRuleStaffId] = useState<string>('');
  const [ruleCategory, setRuleCategory] = useState<ProductCategory>('mobile_phone');
  const [ruleItemKey, setRuleItemKey] = useState<string>('');
  const [ruleRateType, setRuleRateType] = useState<CommissionRateType>('fixed_per_unit');
  const [ruleRateValue, setRuleRateValue] = useState<string>('');
  const [ruleError, setRuleError] = useState<string>('');

  // Recovery tab state
  const [recoveryStatusFilter, setRecoveryStatusFilter] = useState<
    'ALL' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled'
  >('ALL');
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState<string | null>(null);

  const cur = shopSettings.currencySymbol;
  const fmt = (n: number) => {
    const absVal = Math.abs(n).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return n < 0 ? `-${cur}${absVal}` : `${cur}${absVal}`;
  };

  const inRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  // Lookup maps for resolving device brand, model, color, and cost
  const deviceByIdMap = useMemo(() => {
    const map = new Map<string, (typeof devices)[number]>();
    devices.forEach((d) => map.set(d.id, d));
    return map;
  }, [devices]);

  const deviceByImeiMap = useMemo(() => {
    const map = new Map<string, (typeof devices)[number]>();
    devices.forEach((d) => {
      map.set(d.imei1.toLowerCase(), d);
      if (d.imei2) map.set(d.imei2.toLowerCase(), d);
    });
    return map;
  }, [devices]);

  const accessoryByIdMap = useMemo(() => {
    const map = new Map<string, (typeof accessories)[number]>();
    accessories.forEach((a) => map.set(a.id, a));
    return map;
  }, [accessories]);

  const resolveBrandForSaleItem = (item: SaleInvoice['items'][number]): string => {
    if (item.type === 'device') {
      const dev =
        deviceByIdMap.get(item.itemId) ||
        (item.imei ? deviceByImeiMap.get(item.imei.toLowerCase()) : undefined);
      if (dev?.brand) return dev.brand;
    } else {
      const acc = accessoryByIdMap.get(item.itemId);
      if (acc?.brand) return acc.brand;
    }
    const lowerName = item.name.toLowerCase();
    const matchedBrand = customBrands.find((b) => lowerName.startsWith(b.toLowerCase() + ' '));
    return matchedBrand || 'Other';
  };

  const resolveReturnUnitDetails = (
    item: ReturnLineItem | undefined,
    fallbackName: string,
    fallbackImei?: string
  ): {
    modelLabel: string;
    colorLabel: string;
    brand: string;
    costUnit: number;
    productCategory: ProductCategory;
  } => {
    const imeiKey = (
      item?.chassisNumber ||
      item?.serialNumber ||
      item?.imei ||
      fallbackImei ||
      ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    const dev =
      (item?.itemId ? deviceByIdMap.get(item.itemId) : undefined) ||
      (imeiKey ? deviceByImeiMap.get(imeiKey) : undefined);

    if (dev) {
      return {
        modelLabel: `${dev.brand} ${dev.modelName}${dev.variant ? ` (${dev.variant})` : ''}`,
        colorLabel: dev.color || '—',
        brand: dev.brand,
        costUnit: dev.purchaseCost,
        productCategory: resolveDeviceCategory(dev)
      };
    }

    const acc = item?.itemId ? accessoryByIdMap.get(item.itemId) : undefined;
    if (acc) {
      return {
        modelLabel: acc.name,
        colorLabel: acc.category || 'Accessory',
        brand: acc.brand || 'Accessory',
        costUnit: acc.costPrice,
        productCategory: resolveAccessoryCategory(acc)
      };
    }

    const rawName = item?.name || fallbackName;
    const matchedBrand =
      customBrands.find((b) => rawName.toLowerCase().includes(b.toLowerCase())) || 'Other';
    return {
      modelLabel: rawName,
      colorLabel: '—',
      brand: matchedBrand,
      costUnit: item?.unitPrice || 0,
      productCategory: item?.productCategory || 'mobile_phone'
    };
  };

  // Party & Brand filter option lists
  const partyOptions = useMemo(() => {
    const list: { value: string; label: string }[] = [];
    customers.forEach((c) => {
      list.push({ value: `customer:${c.id}`, label: `${c.name} (Customer)` });
    });
    suppliers.forEach((s) => {
      list.push({
        value: `supplier:${s.id}`,
        label: `${s.name} (${s.partyRole === 'dual' ? 'Dual Party' : 'Supplier'})`
      });
    });
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [customers, suppliers]);

  const brandOptions = useMemo(() => {
    const set = new Set<string>(customBrands);
    devices.forEach((d) => {
      if (d.brand) set.add(d.brand);
    });
    return Array.from(set).sort();
  }, [customBrands, devices]);

  const selectedPartyLabel = useMemo(() => {
    if (partyFilter === 'ALL') return 'All Parties';
    if (partyFilter === 'WALKIN') return 'Walk-in Customers';
    return partyOptions.find((p) => p.value === partyFilter)?.label || 'Filtered Party';
  }, [partyFilter, partyOptions]);

  const matchesParty = (
    pType?: 'walkin' | 'customer' | 'supplier',
    pId?: string,
    fallbackName?: string
  ): boolean => {
    if (partyFilter === 'ALL') return true;
    if (partyFilter === 'WALKIN') return !pType || pType === 'walkin';
    const [targetType, targetId] = partyFilter.split(':');
    if (pType === targetType && pId === targetId) return true;
    if (targetType === 'customer' && !pId && fallbackName) {
      const cust = customers.find((c) => c.id === targetId);
      return Boolean(cust && cust.name.toLowerCase() === fallbackName.toLowerCase());
    }
    return false;
  };

  // Invoice computation respecting Brand filter & avoiding double discount counting
  const computedInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return invoices
      .filter((inv) => {
        if (!inRange(inv.date)) return false;
        if (!matchesParty(inv.partyType, inv.partyId, inv.customerName)) return false;
        if (q) {
          const hit =
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.customerName.toLowerCase().includes(q) ||
            inv.items.some(
              (i) =>
                i.name.toLowerCase().includes(q) ||
                (i.imei && i.imei.toLowerCase().includes(q)) ||
                (i.chassisNumber && i.chassisNumber.toLowerCase().includes(q)) ||
                (i.serialNumber && i.serialNumber.toLowerCase().includes(q))
            );
          if (!hit) return false;
        }
        return true;
      })
      .map((inv) => {
        const isFullInvoice = brandFilter === 'ALL' && categoryFilter === 'ALL';
        const activeItems = isFullInvoice
          ? inv.items
          : inv.items.filter((it) => {
              if (brandFilter !== 'ALL' && resolveBrandForSaleItem(it) !== brandFilter) {
                return false;
              }
              if (categoryFilter !== 'ALL') {
                const cat = resolveSaleItemCategory(
                  it,
                  deviceByIdMap,
                  deviceByImeiMap,
                  accessoryByIdMap
                );
                if (cat !== categoryFilter) return false;
              }
              return true;
            });

        if (activeItems.length === 0) return null;

        const allLinesNetSum = inv.items.reduce((s, it) => s + it.total, 0);
        const lineNetSum = activeItems.reduce((s, it) => s + it.total, 0);
        const ratio = allLinesNetSum > 0 ? lineNetSum / allLinesNetSum : 0;

        const itemDiscSum = activeItems.reduce((s, it) => s + (it.discount || 0), 0);
        const allItemsDiscSum = inv.items.reduce((s, it) => s + (it.discount || 0), 0);
        const extraBillDisc = Math.max(0, (inv.discountAmount || 0) - allItemsDiscSum);
        const discount = +(
          itemDiscSum + (isFullInvoice ? extraBillDisc : extraBillDisc * ratio)
        ).toFixed(2);

        const saleAmount = isFullInvoice
          ? inv.grandTotal
          : Math.max(0, +(inv.grandTotal * ratio).toFixed(2));
        const grossBeforeDiscount = +(saleAmount + discount).toFixed(2);
        const cost = +activeItems
          .reduce((s, it) => s + (it.costPrice || 0) * it.quantity, 0)
          .toFixed(2);
        const units = activeItems.reduce((s, it) => s + it.quantity, 0);
        const profit = +(saleAmount - cost).toFixed(2);
        const marginPct = saleAmount > 0 ? +((profit / saleAmount) * 100).toFixed(1) : 0;

        let partyKey = 'walkin';
        let partyRoleLabel = 'Walk-in';
        if (inv.partyType === 'supplier' && inv.partyId) {
          partyKey = `supplier:${inv.partyId}`;
          const sup = suppliers.find((s) => s.id === inv.partyId);
          partyRoleLabel = sup?.partyRole === 'dual' ? 'Dual Party' : 'Supplier';
        } else if (inv.partyType === 'customer' && inv.partyId) {
          partyKey = `customer:${inv.partyId}`;
          partyRoleLabel = 'Customer';
        } else if (inv.customerName && inv.customerName !== 'Walk-in Customer') {
          partyKey = `name:${inv.customerName.toLowerCase()}`;
          partyRoleLabel = 'Customer';
        }

        return {
          inv,
          activeItems,
          units,
          grossBeforeDiscount,
          discount,
          saleAmount,
          cost,
          profit,
          marginPct,
          partyKey,
          partyRoleLabel
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [
    invoices,
    fromDate,
    toDate,
    partyFilter,
    brandFilter,
    categoryFilter,
    searchQuery,
    deviceByIdMap,
    deviceByImeiMap,
    accessoryByIdMap,
    suppliers,
    customers
  ]);

  // Filtered Sale Returns & Purchase Returns (with resolved Model, Color, Cost)
  const computedSaleReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return saleReturns
      .filter((sr) => {
        if (!inRange(sr.date)) return false;
        if (!matchesParty(sr.partyType, sr.partyId, sr.customerName)) return false;
        return true;
      })
      .map((sr) => {
        const lineItems: ReturnLineItem[] =
          sr.items && sr.items.length > 0
            ? sr.items
            : [
                {
                  itemType: sr.itemType,
                  itemId: '',
                  name: sr.itemName,
                  imei: sr.imei,
                  quantity: sr.quantity,
                  unitPrice: sr.refundAmount / Math.max(1, sr.quantity),
                  returnAmount: sr.refundAmount
                }
              ];

        const enriched = lineItems
          .map((it) => {
            const det = resolveReturnUnitDetails(it, sr.itemName, sr.imei);
            // Lookup original invoice item cost if device lookup didn't find cost
            let resolvedCost = det.costUnit * it.quantity;
            if (resolvedCost === 0 && sr.invoiceId) {
              const origInv = invoices.find(
                (inv) => inv.id === sr.invoiceId || inv.invoiceNumber === sr.invoiceNumber
              );
              const origItem = origInv?.items.find(
                (oi) => (it.imei && oi.imei === it.imei) || oi.itemId === it.itemId
              );
              if (origItem) resolvedCost = origItem.costPrice * it.quantity;
            }
            return {
              item: it,
              ...det,
              costTotal: +resolvedCost.toFixed(2)
            };
          })
          .filter(
            (x) =>
              (brandFilter === 'ALL' || x.brand === brandFilter) &&
              (categoryFilter === 'ALL' || x.productCategory === categoryFilter)
          );

        if (enriched.length === 0) return null;

        if (q) {
          const hit =
            (sr.returnNumber || sr.id).toLowerCase().includes(q) ||
            (sr.invoiceNumber || '').toLowerCase().includes(q) ||
            sr.customerName.toLowerCase().includes(q) ||
            enriched.some(
              (x) =>
                x.modelLabel.toLowerCase().includes(q) ||
                x.colorLabel.toLowerCase().includes(q) ||
                (x.item.imei && x.item.imei.toLowerCase().includes(q)) ||
                (x.item.chassisNumber && x.item.chassisNumber.toLowerCase().includes(q)) ||
                (x.item.serialNumber && x.item.serialNumber.toLowerCase().includes(q))
            );
          if (!hit) return null;
        }

        const totalRefund =
          brandFilter === 'ALL' && categoryFilter === 'ALL'
            ? sr.refundAmount
            : +enriched.reduce((s, x) => s + x.item.returnAmount, 0).toFixed(2);
        const totalCostCredit = +enriched.reduce((s, x) => s + x.costTotal, 0).toFixed(2);

        return {
          sr,
          lines: enriched,
          modelsText: enriched.map((x) => x.modelLabel).join(', '),
          colorsText: Array.from(new Set(enriched.map((x) => x.colorLabel))).join(', '),
          imeisText:
            enriched
              .map((x) => x.item.chassisNumber || x.item.serialNumber || x.item.imei)
              .filter(Boolean)
              .join(', ') ||
            sr.imei ||
            '—',
          totalRefund,
          totalCostCredit
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [saleReturns, fromDate, toDate, partyFilter, brandFilter, categoryFilter, searchQuery, invoices]);

  const computedPurchaseReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseReturns
      .filter((pr) => {
        if (!inRange(pr.date)) return false;
        if (!matchesParty('supplier', pr.supplierId, pr.supplierName)) return false;
        return true;
      })
      .map((pr) => {
        const lineItems: ReturnLineItem[] =
          pr.items && pr.items.length > 0
            ? pr.items
            : [
                {
                  itemType: pr.itemType,
                  itemId: '',
                  name: pr.itemName,
                  imei: pr.imei,
                  quantity: pr.quantity,
                  unitPrice: pr.returnAmount / Math.max(1, pr.quantity),
                  returnAmount: pr.returnAmount
                }
              ];

        const enriched = lineItems
          .map((it) => ({
            item: it,
            ...resolveReturnUnitDetails(it, pr.itemName, pr.imei)
          }))
          .filter(
            (x) =>
              (brandFilter === 'ALL' || x.brand === brandFilter) &&
              (categoryFilter === 'ALL' || x.productCategory === categoryFilter)
          );

        if (enriched.length === 0) return null;

        if (q) {
          const hit =
            (pr.returnNumber || pr.id).toLowerCase().includes(q) ||
            (pr.purchaseBillNumber || '').toLowerCase().includes(q) ||
            pr.supplierName.toLowerCase().includes(q) ||
            enriched.some(
              (x) =>
                x.modelLabel.toLowerCase().includes(q) ||
                x.colorLabel.toLowerCase().includes(q) ||
                (x.item.imei && x.item.imei.toLowerCase().includes(q)) ||
                (x.item.chassisNumber && x.item.chassisNumber.toLowerCase().includes(q)) ||
                (x.item.serialNumber && x.item.serialNumber.toLowerCase().includes(q))
            );
          if (!hit) return null;
        }

        const totalReturn =
          brandFilter === 'ALL' && categoryFilter === 'ALL'
            ? pr.returnAmount
            : +enriched.reduce((s, x) => s + x.item.returnAmount, 0).toFixed(2);

        return {
          pr,
          lines: enriched,
          modelsText: enriched.map((x) => x.modelLabel).join(', '),
          colorsText: Array.from(new Set(enriched.map((x) => x.colorLabel))).join(', '),
          imeisText:
            enriched
              .map((x) => x.item.chassisNumber || x.item.serialNumber || x.item.imei)
              .filter(Boolean)
              .join(', ') ||
            pr.imei ||
            '—',
          totalReturn
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [purchaseReturns, fromDate, toDate, partyFilter, brandFilter, categoryFilter, searchQuery]);

  // Filtered Scheme Income & Store Expenses for Overall P&L
  const schemePnlStats = useMemo(() => {
    const filteredClaims = schemeClaims.filter((c) => {
      if (!inRange(c.date)) return false;
      if (!matchesParty('supplier', c.supplierId, c.supplierName)) return false;
      if (
        brandFilter !== 'ALL' &&
        !(c.brandSummary || '').toLowerCase().includes(brandFilter.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
    const settledIncome = +filteredClaims
      .reduce((s, c) => s + c.totalClaimAmount, 0)
      .toFixed(2);

    const earnedUnclaimed = +schemeImeiEntries
      .filter((se) => {
        if (se.status !== 'activated') return false;
        if (!matchesParty('supplier', se.supplierId, se.supplierName)) return false;
        if (brandFilter !== 'ALL' && se.brand !== brandFilter) return false;
        return true;
      })
      .reduce((s, se) => s + se.schemeAmount, 0)
      .toFixed(2);

    const pendingPool = +schemeImeiEntries
      .filter((se) => {
        if (se.status !== 'pending') return false;
        if (!matchesParty('supplier', se.supplierId, se.supplierName)) return false;
        if (brandFilter !== 'ALL' && se.brand !== brandFilter) return false;
        return true;
      })
      .reduce((s, se) => s + se.schemeAmount, 0)
      .toFixed(2);

    return {
      settledIncome,
      settledClaimCount: filteredClaims.length,
      earnedUnclaimed,
      pendingPool
    };
  }, [schemeClaims, schemeImeiEntries, fromDate, toDate, partyFilter, brandFilter]);

  const storeExpensesList = useMemo(() => {
    if (partyFilter !== 'ALL' || brandFilter !== 'ALL' || categoryFilter !== 'ALL') return [];
    return cashBankTransactions.filter(
      (tx) => tx.type === 'out' && tx.category === 'expense' && inRange(tx.date)
    );
  }, [cashBankTransactions, fromDate, toDate, partyFilter, brandFilter, categoryFilter]);

  // Department / Category-Wise Sales, Stock & P&L Breakdown
  const categoryBreakdownRows = useMemo(() => {
    const map: Record<
      ProductCategory,
      {
        unitsInStock: number;
        stockCostVal: number;
        stockRetailVal: number;
        unitsSold: number;
        grossSales: number;
        returnsTotal: number;
        grossCogs: number;
        returnedCogs: number;
      }
    > = {
      mobile_phone: { unitsInStock: 0, stockCostVal: 0, stockRetailVal: 0, unitsSold: 0, grossSales: 0, returnsTotal: 0, grossCogs: 0, returnedCogs: 0 },
      accessory: { unitsInStock: 0, stockCostVal: 0, stockRetailVal: 0, unitsSold: 0, grossSales: 0, returnsTotal: 0, grossCogs: 0, returnedCogs: 0 },
      home_appliance: { unitsInStock: 0, stockCostVal: 0, stockRetailVal: 0, unitsSold: 0, grossSales: 0, returnsTotal: 0, grossCogs: 0, returnedCogs: 0 },
      ev_bike: { unitsInStock: 0, stockCostVal: 0, stockRetailVal: 0, unitsSold: 0, grossSales: 0, returnsTotal: 0, grossCogs: 0, returnedCogs: 0 }
    };

    devices
      .filter((d) => d.status === 'In Stock' && (brandFilter === 'ALL' || d.brand === brandFilter))
      .forEach((d) => {
        const cat = resolveDeviceCategory(d);
        map[cat].unitsInStock += 1;
        map[cat].stockCostVal += d.purchaseCost;
        map[cat].stockRetailVal += d.sellingPrice;
      });

    accessories
      .filter((a) => brandFilter === 'ALL' || a.brand === brandFilter)
      .forEach((a) => {
        const cat = resolveAccessoryCategory(a);
        map[cat].unitsInStock += a.stockQuantity;
        map[cat].stockCostVal += a.costPrice * a.stockQuantity;
        map[cat].stockRetailVal += a.retailPrice * a.stockQuantity;
      });

    computedInvoices.forEach(({ inv, activeItems, saleAmount }) => {
      const activeSum = activeItems.reduce((s, it) => s + it.total, 0);
      activeItems.forEach((it) => {
        const cat = resolveSaleItemCategory(it, deviceByIdMap, deviceByImeiMap, accessoryByIdMap);
        const share = activeSum > 0 ? saleAmount * (it.total / activeSum) : 0;
        map[cat].unitsSold += it.quantity;
        map[cat].grossSales += share;
        map[cat].grossCogs += (it.costPrice || 0) * it.quantity;
      });
    });

    computedSaleReturns.forEach(({ lines }) => {
      lines.forEach((ln) => {
        const cat = ln.productCategory;
        map[cat].returnsTotal += ln.item.returnAmount;
        map[cat].returnedCogs += ln.costTotal;
      });
    });

    return ALL_PRODUCT_CATEGORIES.map((cat) => {
      const row = map[cat];
      const netSales = +(row.grossSales - row.returnsTotal).toFixed(2);
      const netCogs = Math.max(0, +(row.grossCogs - row.returnedCogs).toFixed(2));
      const grossProfit = +(netSales - netCogs).toFixed(2);
      const marginPct = netSales > 0 ? +((grossProfit / netSales) * 100).toFixed(1) : 0;
      return {
        cat,
        meta: PRODUCT_CATEGORY_META[cat],
        ...row,
        netSales,
        netCogs,
        grossProfit,
        marginPct
      };
    });
  }, [
    devices,
    accessories,
    brandFilter,
    computedInvoices,
    computedSaleReturns,
    deviceByIdMap,
    deviceByImeiMap,
    accessoryByIdMap
  ]);

  // 1. OVERALL P&L STATS
  const overallPnl = useMemo(() => {
    const grossSales = +computedInvoices.reduce((s, r) => s + r.saleAmount, 0).toFixed(2);
    const totalDiscounts = +computedInvoices.reduce((s, r) => s + r.discount, 0).toFixed(2);
    const grossBeforeDiscount = +(grossSales + totalDiscounts).toFixed(2);
    const saleReturnsTotal = +computedSaleReturns
      .reduce((s, r) => s + r.totalRefund, 0)
      .toFixed(2);
    const netSales = +(grossSales - saleReturnsTotal).toFixed(2);

    const grossCogs = +computedInvoices.reduce((s, r) => s + r.cost, 0).toFixed(2);
    const returnedCogsCredit = +computedSaleReturns
      .reduce((s, r) => s + r.totalCostCredit, 0)
      .toFixed(2);
    const netCogs = Math.max(0, +(grossCogs - returnedCogsCredit).toFixed(2));
    const grossTradingProfit = +(netSales - netCogs).toFixed(2);

    const storeExpenses = +storeExpensesList
      .reduce((s, tx) => s + tx.amount, 0)
      .toFixed(2);

    const netProfit = +(
      grossTradingProfit +
      schemePnlStats.settledIncome -
      storeExpenses
    ).toFixed(2);

    const netMarginPct = netSales > 0 ? +((netProfit / netSales) * 100).toFixed(1) : 0;

    return {
      invoiceCount: computedInvoices.length,
      unitsSold: computedInvoices.reduce((s, r) => s + r.units, 0),
      grossBeforeDiscount,
      totalDiscounts,
      grossSales,
      saleReturnsTotal,
      netSales,
      grossCogs,
      returnedCogsCredit,
      netCogs,
      grossTradingProfit,
      schemeIncome: schemePnlStats.settledIncome,
      storeExpenses,
      netProfit,
      netMarginPct
    };
  }, [computedInvoices, computedSaleReturns, schemePnlStats, storeExpensesList]);

  // 3. PARTY-WISE P&L STATS
  const partyPnlRows = useMemo(() => {
    const map: Record<
      string,
      {
        partyKey: string;
        partyName: string;
        roleLabel: string;
        invoicesCount: number;
        unitsBought: number;
        grossBeforeDiscount: number;
        discountGiven: number;
        saleValue: number;
        returnsValue: number;
        netSaleValue: number;
        cost: number;
        netProfit: number;
      }
    > = {};

    computedInvoices.forEach((r) => {
      if (!map[r.partyKey]) {
        map[r.partyKey] = {
          partyKey: r.partyKey,
          partyName: r.inv.customerName,
          roleLabel: r.partyRoleLabel,
          invoicesCount: 0,
          unitsBought: 0,
          grossBeforeDiscount: 0,
          discountGiven: 0,
          saleValue: 0,
          returnsValue: 0,
          netSaleValue: 0,
          cost: 0,
          netProfit: 0
        };
      }
      const p = map[r.partyKey];
      p.invoicesCount += 1;
      p.unitsBought += r.units;
      p.grossBeforeDiscount += r.grossBeforeDiscount;
      p.discountGiven += r.discount;
      p.saleValue += r.saleAmount;
      p.cost += r.cost;
    });

    computedSaleReturns.forEach(({ sr, totalRefund, totalCostCredit }) => {
      let key = 'walkin';
      let roleLabel = 'Walk-in';
      if (sr.partyType === 'supplier' && sr.partyId) {
        key = `supplier:${sr.partyId}`;
        roleLabel = 'Dual Party';
      } else if (sr.partyType === 'customer' && sr.partyId) {
        key = `customer:${sr.partyId}`;
        roleLabel = 'Customer';
      } else if (sr.customerName && sr.customerName !== 'Walk-in Customer') {
        key = `name:${sr.customerName.toLowerCase()}`;
        roleLabel = 'Customer';
      }

      if (!map[key]) {
        map[key] = {
          partyKey: key,
          partyName: sr.customerName,
          roleLabel,
          invoicesCount: 0,
          unitsBought: 0,
          grossBeforeDiscount: 0,
          discountGiven: 0,
          saleValue: 0,
          returnsValue: 0,
          netSaleValue: 0,
          cost: 0,
          netProfit: 0
        };
      }
      map[key].returnsValue += totalRefund;
      map[key].cost = Math.max(0, map[key].cost - totalCostCredit);
    });

    return Object.values(map)
      .map((p) => {
        const netSaleValue = +(p.saleValue - p.returnsValue).toFixed(2);
        const netProfit = +(netSaleValue - p.cost).toFixed(2);
        const marginPct = netSaleValue > 0 ? +((netProfit / netSaleValue) * 100).toFixed(1) : 0;
        return { ...p, netSaleValue, netProfit, marginPct };
      })
      .sort((a, b) => b.netSaleValue - a.netSaleValue);
  }, [computedInvoices, computedSaleReturns]);

  // 4. DISCOUNT REPORTS
  const discountReportData = useMemo(() => {
    const discountedInvoices = computedInvoices.filter((r) => r.discount > 0);
    const totalDiscounts = +computedInvoices.reduce((s, r) => s + r.discount, 0).toFixed(2);
    const totalGrossBeforeDisc = +computedInvoices
      .reduce((s, r) => s + r.grossBeforeDiscount, 0)
      .toFixed(2);
    const avgDiscPct =
      totalGrossBeforeDisc > 0
        ? +((totalDiscounts / totalGrossBeforeDisc) * 100).toFixed(2)
        : 0;

    const partyDiscounts = partyPnlRows
      .filter((p) => p.discountGiven > 0)
      .map((p) => ({
        ...p,
        discPct:
          p.grossBeforeDiscount > 0
            ? +((p.discountGiven / p.grossBeforeDiscount) * 100).toFixed(2)
            : 0
      }))
      .sort((a, b) => b.discountGiven - a.discountGiven);

    return {
      discountedInvoices,
      totalDiscounts,
      totalGrossBeforeDisc,
      avgDiscPct,
      partyDiscounts,
      topDiscountParty: partyDiscounts[0] || null
    };
  }, [computedInvoices, partyPnlRows]);

  // Secondary Operational Tabs Stats (Stock, Khata, Cash/Bank)
  const stockStats = useMemo(() => {
    const inStockDevices = devices.filter((d) => {
      if (d.status !== 'In Stock') return false;
      if (brandFilter !== 'ALL' && d.brand !== brandFilter) return false;
      if (categoryFilter !== 'ALL' && resolveDeviceCategory(d) !== categoryFilter) return false;
      return true;
    });
    const filteredAccessories = accessories.filter((a) => {
      if (brandFilter !== 'ALL' && a.brand !== brandFilter) return false;
      if (categoryFilter !== 'ALL' && resolveAccessoryCategory(a) !== categoryFilter) return false;
      return true;
    });
    const nowMs = Date.now();
    const phoneCostVal = inStockDevices.reduce((s, d) => s + d.purchaseCost, 0);
    const phoneRetailVal = inStockDevices.reduce((s, d) => s + d.sellingPrice, 0);
    const accCostVal = filteredAccessories.reduce((s, a) => s + a.costPrice * a.stockQuantity, 0);
    const accRetailVal = filteredAccessories.reduce((s, a) => s + a.retailPrice * a.stockQuantity, 0);
    const totalAccQty = filteredAccessories.reduce((s, a) => s + a.stockQuantity, 0);
    const lowStockAccessories = filteredAccessories.filter(
      (a) => a.stockQuantity <= a.minReorderLevel
    );

    const agingDevices = inStockDevices
      .filter((d) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          d.brand.toLowerCase().includes(q) ||
          d.modelName.toLowerCase().includes(q) ||
          d.imei1.toLowerCase().includes(q) ||
          (d.chassisNumber && d.chassisNumber.toLowerCase().includes(q)) ||
          (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase().includes(q)) ||
          (d.serialNumber && d.serialNumber.toLowerCase().includes(q))
        );
      })
      .map((d) => {
        const pMs = new Date(d.purchaseDate).getTime();
        const daysInStock = Number.isNaN(pMs)
          ? 0
          : Math.max(0, Math.floor((nowMs - pMs) / 86400000));
        return { ...d, daysInStock };
      })
      .sort((a, b) => b.daysInStock - a.daysInStock);

    return {
      inStockCount: inStockDevices.length,
      soldCount: devices.filter((d) => d.status === 'Sold').length,
      totalAccQty,
      lowStockAccessories,
      totalCostVal: phoneCostVal + accCostVal,
      totalRetailVal: phoneRetailVal + accRetailVal,
      agingDevices
    };
  }, [devices, accessories, brandFilter, categoryFilter, searchQuery]);

  const khataStats = useMemo(() => {
    const custReceivables = customers
      .filter((c) => c.currentBalance > 0)
      .reduce((s, c) => s + c.currentBalance, 0);
    const custAdvances = customers
      .filter((c) => c.currentBalance < 0)
      .reduce((s, c) => s + Math.abs(c.currentBalance), 0);
    const supReceivables = suppliers
      .filter((sp) => sp.pendingBalance > 0)
      .reduce((s, sp) => s + sp.pendingBalance, 0);
    const supPayables = suppliers
      .filter((sp) => sp.pendingBalance < 0)
      .reduce((s, sp) => s + Math.abs(sp.pendingBalance), 0);

    return {
      totalReceivables: custReceivables + supReceivables,
      totalPayables: supPayables + custAdvances
    };
  }, [customers, suppliers]);

  const cashBankStats = useMemo(() => {
    const filteredTxs = cashBankTransactions.filter((t) => inRange(t.date));
    const cashBalance = cashBankTransactions
      .filter((t) => t.accountType === 'cash')
      .reduce((s, t) => s + (t.type === 'in' ? t.amount : -t.amount), 0);
    const bankBalance = cashBankTransactions
      .filter((t) => t.accountType === 'bank')
      .reduce((s, t) => s + (t.type === 'in' ? t.amount : -t.amount), 0);
    const periodIn = filteredTxs.filter((t) => t.type === 'in').reduce((s, t) => s + t.amount, 0);
    const periodOut = filteredTxs.filter((t) => t.type === 'out').reduce((s, t) => s + t.amount, 0);

    const categoryTotals: Record<string, { inAmt: number; outAmt: number }> = {};
    filteredTxs.forEach((t) => {
      if (!categoryTotals[t.category]) categoryTotals[t.category] = { inAmt: 0, outAmt: 0 };
      if (t.type === 'in') categoryTotals[t.category].inAmt += t.amount;
      if (t.type === 'out') categoryTotals[t.category].outAmt += t.amount;
    });

    return {
      cashBalance,
      bankBalance,
      periodIn,
      periodOut,
      categories: Object.entries(categoryTotals)
    };
  }, [cashBankTransactions, fromDate, toDate]);

  // -------------------------------------------------------------------------
  // STAFF COMMISSIONS REPORT DATA
  // -------------------------------------------------------------------------
  const commissionReportData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const invoiceRows = invoices
      .filter((inv) => {
        if (!inRange(inv.date)) return false;
        if (!matchesParty(inv.partyType, inv.partyId, inv.customerName)) return false;
        const staffId = inv.createdByUserId || 'USR-ADMIN';
        if (staffFilter !== 'ALL' && staffId !== staffFilter) return false;
        if (q) {
          const staffName = (inv.createdByName || inv.cashierName || 'Store Admin').toLowerCase();
          const hit =
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.customerName.toLowerCase().includes(q) ||
            staffName.includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .map((inv) => {
        const staffId = inv.createdByUserId || 'USR-ADMIN';
        const staffObj = staffUsers.find((u) => u.id === staffId);
        const staffName =
          inv.createdByName || staffObj?.name || inv.cashierName || 'Store Admin';

        const computed =
          inv.commissionEarned !== undefined
            ? {
                total: inv.commissionEarned,
                breakdown: inv.commissionBreakdown || []
              }
            : calculateInvoiceCommission({
                invoice: inv,
                rules: commissionRules,
                deviceById: deviceByIdMap,
                deviceByImei: deviceByImeiMap,
                accessoryById: accessoryByIdMap
              });

        const units = inv.items.reduce((s, it) => s + it.quantity, 0);
        return {
          inv,
          staffId,
          staffName,
          units,
          commissionTotal: computed.total,
          breakdown: computed.breakdown
        };
      });

    const filteredReturns = saleReturns.filter((sr) => {
      if (!inRange(sr.date)) return false;
      if (!matchesParty(sr.partyType, sr.partyId, sr.customerName)) return false;
      const linkedInv = sr.invoiceId
        ? invoices.find((i) => i.id === sr.invoiceId || i.invoiceNumber === sr.invoiceNumber)
        : undefined;
      const staffId = linkedInv?.createdByUserId || sr.createdByUserId || 'USR-ADMIN';
      if (staffFilter !== 'ALL' && staffId !== staffFilter) return false;
      return true;
    });

    const staffMap = new Map<
      string,
      {
        staffId: string;
        staffName: string;
        role: string;
        invoicesCount: number;
        unitsSold: number;
        salesTotal: number;
        grossCommission: number;
        returnsCount: number;
        returnDeduction: number;
        netCommission: number;
      }
    >();

    // Seed active staff so zero-activity staff still appear cleanly when not filtered
    staffUsers.forEach((u) => {
      if (staffFilter !== 'ALL' && u.id !== staffFilter) return;
      staffMap.set(u.id, {
        staffId: u.id,
        staffName: u.name,
        role: u.role,
        invoicesCount: 0,
        unitsSold: 0,
        salesTotal: 0,
        grossCommission: 0,
        returnsCount: 0,
        returnDeduction: 0,
        netCommission: 0
      });
    });

    invoiceRows.forEach((row) => {
      const existing = staffMap.get(row.staffId) || {
        staffId: row.staffId,
        staffName: row.staffName,
        role: row.inv.createdByRole || 'Staff',
        invoicesCount: 0,
        unitsSold: 0,
        salesTotal: 0,
        grossCommission: 0,
        returnsCount: 0,
        returnDeduction: 0,
        netCommission: 0
      };
      existing.invoicesCount += 1;
      existing.unitsSold += row.units;
      existing.salesTotal = +(existing.salesTotal + row.inv.grandTotal).toFixed(2);
      existing.grossCommission = +(existing.grossCommission + row.commissionTotal).toFixed(2);
      staffMap.set(row.staffId, existing);
    });

    filteredReturns.forEach((sr) => {
      const linkedInv = sr.invoiceId
        ? invoices.find((i) => i.id === sr.invoiceId || i.invoiceNumber === sr.invoiceNumber)
        : undefined;
      const staffId = linkedInv?.createdByUserId || sr.createdByUserId || 'USR-ADMIN';
      const staffObj = staffUsers.find((u) => u.id === staffId);
      const staffName =
        linkedInv?.createdByName || staffObj?.name || sr.createdByName || 'Store Admin';
      const existing = staffMap.get(staffId) || {
        staffId,
        staffName,
        role: staffObj?.role || 'Staff',
        invoicesCount: 0,
        unitsSold: 0,
        salesTotal: 0,
        grossCommission: 0,
        returnsCount: 0,
        returnDeduction: 0,
        netCommission: 0
      };
      const ded = sr.commissionDeducted || 0;
      existing.returnsCount += 1;
      existing.returnDeduction = +(existing.returnDeduction + ded).toFixed(2);
      staffMap.set(staffId, existing);
    });

    const staffSummary = Array.from(staffMap.values())
      .map((s) => ({
        ...s,
        netCommission: +(s.grossCommission - s.returnDeduction).toFixed(2)
      }))
      .sort((a, b) => b.netCommission - a.netCommission || b.salesTotal - a.salesTotal);

    const totalGrossCommission = +staffSummary
      .reduce((s, r) => s + r.grossCommission, 0)
      .toFixed(2);
    const totalReturnDeduction = +staffSummary
      .reduce((s, r) => s + r.returnDeduction, 0)
      .toFixed(2);
    const totalNetCommission = +(totalGrossCommission - totalReturnDeduction).toFixed(2);
    const totalCommissionSales = +staffSummary.reduce((s, r) => s + r.salesTotal, 0).toFixed(2);

    return {
      invoiceRows,
      staffSummary,
      totalGrossCommission,
      totalReturnDeduction,
      totalNetCommission,
      totalCommissionSales
    };
  }, [
    invoices,
    saleReturns,
    staffUsers,
    commissionRules,
    deviceByIdMap,
    deviceByImeiMap,
    accessoryByIdMap,
    fromDate,
    toDate,
    partyFilter,
    staffFilter,
    searchQuery
  ]);

  // -------------------------------------------------------------------------
  // RECOVERY & DUE LIST REPORT DATA
  // -------------------------------------------------------------------------
  const recoveryReportData = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const q = searchQuery.trim().toLowerCase();

    const scheduledAll = buildRecoveryDueList({
      customers,
      suppliers,
      invoices,
      today
    });

    const scheduled = scheduledAll.filter((item) => {
      if (!matchesParty(item.partyType, item.partyId, item.partyName)) return false;
      if (fromDate && item.dueDate < fromDate) return false;
      if (toDate && item.dueDate > toDate) return false;
      if (q) {
        const hit =
          item.partyName.toLowerCase().includes(q) ||
          item.phone.toLowerCase().includes(q) ||
          (item.invoiceNumber && item.invoiceNumber.toLowerCase().includes(q)) ||
          (item.promiseNote && item.promiseNote.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    const scheduledKeys = new Set(scheduledAll.map((s) => s.key));
    const unscheduledReceivables: {
      key: string;
      partyType: 'customer' | 'supplier';
      partyId: string;
      partyName: string;
      phone: string;
      isDualOrWholesale: boolean;
      receivableBalance: number;
    }[] = [];

    customers.forEach((c) => {
      if (c.currentBalance <= 0 || scheduledKeys.has(`customer:${c.id}`)) return;
      if (!matchesParty('customer', c.id, c.name)) return;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.phone.toLowerCase().includes(q)
      ) {
        return;
      }
      unscheduledReceivables.push({
        key: `customer:${c.id}`,
        partyType: 'customer',
        partyId: c.id,
        partyName: c.name,
        phone: c.phone,
        isDualOrWholesale: c.customerType === 'wholesale',
        receivableBalance: c.currentBalance
      });
    });

    suppliers.forEach((s) => {
      if (s.pendingBalance <= 0 || scheduledKeys.has(`supplier:${s.id}`)) return;
      if (!matchesParty('supplier', s.id, s.name)) return;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.phone.toLowerCase().includes(q)
      ) {
        return;
      }
      unscheduledReceivables.push({
        key: `supplier:${s.id}`,
        partyType: 'supplier',
        partyId: s.id,
        partyName: s.name,
        phone: s.phone,
        isDualOrWholesale: s.partyRole === 'dual',
        receivableBalance: s.pendingBalance
      });
    });

    unscheduledReceivables.sort((a, b) => b.receivableBalance - a.receivableBalance);

    const overdueTotal = +scheduled
      .filter((r) => r.status === 'overdue')
      .reduce((s, r) => s + r.receivableBalance, 0)
      .toFixed(2);
    const dueTodayTotal = +scheduled
      .filter((r) => r.status === 'due_today')
      .reduce((s, r) => s + r.receivableBalance, 0)
      .toFixed(2);
    const upcomingTotal = +scheduled
      .filter((r) => r.status === 'upcoming')
      .reduce((s, r) => s + r.receivableBalance, 0)
      .toFixed(2);
    const unscheduledTotal = +unscheduledReceivables
      .reduce((s, r) => s + r.receivableBalance, 0)
      .toFixed(2);

    const filteredScheduled =
      recoveryStatusFilter === 'ALL'
        ? scheduled
        : recoveryStatusFilter === 'unscheduled'
          ? []
          : scheduled.filter((r) => r.status === recoveryStatusFilter);

    return {
      today,
      scheduled,
      filteredScheduled,
      unscheduledReceivables,
      overdueTotal,
      dueTodayTotal,
      upcomingTotal,
      unscheduledTotal,
      totalRecoverable: +(overdueTotal + dueTodayTotal + upcomingTotal + unscheduledTotal).toFixed(2)
    };
  }, [
    customers,
    suppliers,
    invoices,
    fromDate,
    toDate,
    partyFilter,
    searchQuery,
    recoveryStatusFilter
  ]);

  const itemRuleChoices = useMemo(() => {
    const list: { key: string; label: string }[] = [];
    const seen = new Set<string>();
    productModels.forEach((m) => {
      const label = `${m.brand} ${m.modelName}${m.variant ? ` (${m.variant})` : ''}`;
      if (!seen.has(m.id)) {
        seen.add(m.id);
        list.push({ key: m.id, label });
      }
    });
    accessories.forEach((a) => {
      if (!seen.has(a.id)) {
        seen.add(a.id);
        list.push({ key: a.id, label: `${a.name}${a.brand ? ` (${a.brand})` : ''}` });
      }
    });
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [productModels, accessories]);

  const handleAddCommissionRuleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError('');
    const rateNum = parseFloat(ruleRateValue);
    if (!ruleLabel.trim()) {
      setRuleError('Please enter a rule label.');
      return;
    }
    if (isNaN(rateNum) || rateNum <= 0) {
      setRuleError('Commission value must be greater than zero.');
      return;
    }
    if (ruleScope === 'staff' && !ruleStaffId) {
      setRuleError('Please select a staff member for this rule.');
      return;
    }
    if (ruleScope === 'item' && !ruleItemKey) {
      setRuleError('Please select an item/model for this rule.');
      return;
    }
    const chosenItem = itemRuleChoices.find((i) => i.key === ruleItemKey);
    addCommissionRule({
      label: ruleLabel.trim(),
      scope: ruleScope,
      staffUserId:
        ruleScope === 'staff' || (ruleStaffId && ruleScope !== 'global') ? ruleStaffId : undefined,
      productCategory: ruleScope === 'category' ? ruleCategory : undefined,
      itemKey: ruleScope === 'item' ? ruleItemKey : undefined,
      itemLabel: ruleScope === 'item' ? chosenItem?.label : undefined,
      rateType: ruleRateType,
      rateValue: rateNum,
      isActive: true
    });
    setRuleLabel('');
    setRuleRateValue('');
    setRuleItemKey('');
    setIsRuleFormOpen(false);
  };

  // Download Standalone Escaped HTML Report for Active Tab
  const handleDownloadHtmlReport = () => {
    const tabTitleMap: Record<ReportTab, string> = {
      overall_pnl: 'Overall Profit & Loss (P&L) Statement',
      bill_pnl: 'Bill-Wise Profit & Loss Report',
      party_pnl: 'Party-Wise Profit & Loss Report',
      discounts: 'Discount Report (Overall & Party-Wise)',
      returns: 'Sale Return & Purchase Return Report',
      stock: 'Stock & IMEI Aging Report',
      khata: 'Party Ledgers & Balances Report',
      cashbank: 'Cash & Bank Summary Report',
      commissions: 'Sales Staff Commission & Incentive Report',
      recovery: 'Payment Recovery & Due Date Schedule'
    };

    const title = tabTitleMap[activeSubTab];
    let bodyHtml = '';

    if (activeSubTab === 'overall_pnl') {
      bodyHtml = `
        <div class="grid">
          <div class="kpi"><div class="lbl">Net Sales Revenue</div><div class="val">${escapeHtml(fmt(overallPnl.netSales))}</div></div>
          ${canViewCost ? `<div class="kpi"><div class="lbl">Cost of Goods Sold (Net)</div><div class="val">${escapeHtml(fmt(overallPnl.netCogs))}</div></div>` : ''}
          <div class="kpi"><div class="lbl">Scheme Income (Settled)</div><div class="val green">+${escapeHtml(fmt(overallPnl.schemeIncome))}</div></div>
          <div class="kpi"><div class="lbl">Store Expenses</div><div class="val red">-${escapeHtml(fmt(overallPnl.storeExpenses))}</div></div>
          ${canViewCost ? `<div class="kpi"><div class="lbl">Net Profit / Loss</div><div class="val ${overallPnl.netProfit >= 0 ? 'green' : 'red'}">${escapeHtml(fmt(overallPnl.netProfit))} (${overallPnl.netMarginPct}%)</div></div>` : ''}
        </div>
        <table>
          <thead><tr><th>Profit &amp; Loss Line Item</th><th class="right">Amount</th></tr></thead>
          <tbody>
            <tr><td>Gross Sales Before Discounts</td><td class="right">${escapeHtml(fmt(overallPnl.grossBeforeDiscount))}</td></tr>
            <tr><td>Less: Discounts Given to Customers</td><td class="right red">-${escapeHtml(fmt(overallPnl.totalDiscounts))}</td></tr>
            <tr><td><strong>Invoiced Sales Total (${overallPnl.invoiceCount} bills)</strong></td><td class="right"><strong>${escapeHtml(fmt(overallPnl.grossSales))}</strong></td></tr>
            <tr><td>Less: Sale Returns Deduction (${computedSaleReturns.length} returns)</td><td class="right red">-${escapeHtml(fmt(overallPnl.saleReturnsTotal))}</td></tr>
            <tr><td><strong>Total Net Sales</strong></td><td class="right"><strong>${escapeHtml(fmt(overallPnl.netSales))}</strong></td></tr>
            ${canViewCost ? `
              <tr><td>Less: Gross Cost of Sold IMEIs &amp; Items</td><td class="right">-${escapeHtml(fmt(overallPnl.grossCogs))}</td></tr>
              <tr><td>Add: Cost Credit of Restocked Sale Returns</td><td class="right green">+${escapeHtml(fmt(overallPnl.returnedCogsCredit))}</td></tr>
              <tr><td><strong>Gross Trading Profit</strong></td><td class="right"><strong>${escapeHtml(fmt(overallPnl.grossTradingProfit))}</strong></td></tr>
            ` : ''}
            <tr><td>Add: Brand Activation Scheme Income (Settled Claims)</td><td class="right green">+${escapeHtml(fmt(overallPnl.schemeIncome))}</td></tr>
            <tr><td>Less: Store Operating Expenses (${storeExpensesList.length} entries)</td><td class="right red">-${escapeHtml(fmt(overallPnl.storeExpenses))}</td></tr>
            ${canViewCost ? `
              <tr style="background:#f8fafc;"><td><strong>NET PROFIT / (LOSS)</strong></td><td class="right ${overallPnl.netProfit >= 0 ? 'green' : 'red'}"><strong>${escapeHtml(fmt(overallPnl.netProfit))}</strong></td></tr>
            ` : ''}
          </tbody>
        </table>
        <h3 style="margin-top:24px;">Category-Wise Sales, Stock &amp; Trading Profit (Itel Home Departments)</h3>
        <table>
          <thead>
            <tr>
              <th>Department</th>
              <th class="right">In Stock</th>
              <th class="right">Stock Retail</th>
              ${canViewCost ? '<th class="right">Stock Cost</th>' : ''}
              <th class="right">Sold Qty</th>
              <th class="right">Net Sales</th>
              ${canViewCost ? '<th class="right">Trading Profit</th><th class="right">Margin</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${categoryBreakdownRows
              .map(
                (c) => `<tr>
                  <td><strong>${escapeHtml(c.meta.label)}</strong></td>
                  <td class="right">${c.unitsInStock}</td>
                  <td class="right">${escapeHtml(fmt(c.stockRetailVal))}</td>
                  ${canViewCost ? `<td class="right">${escapeHtml(fmt(c.stockCostVal))}</td>` : ''}
                  <td class="right">${c.unitsSold}</td>
                  <td class="right">${escapeHtml(fmt(c.netSales))}</td>
                  ${
                    canViewCost
                      ? `<td class="right ${c.grossProfit >= 0 ? 'green' : 'red'}">${escapeHtml(fmt(c.grossProfit))}</td>
                         <td class="right">${c.marginPct}%</td>`
                      : ''
                  }
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'bill_pnl') {
      bodyHtml = `
        <table>
          <thead>
            <tr>
              <th>Date</th><th>Invoice #</th><th>Party Name</th><th class="right">Units</th>
              <th class="right">Discount</th><th class="right">Sale Amount</th>
              ${canViewCost ? '<th class="right">Purchase Cost</th><th class="right">Net Profit</th><th class="right">Margin %</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${computedInvoices
              .map(
                (r) => `<tr>
                  <td>${escapeHtml(r.inv.date)}</td>
                  <td>${escapeHtml(r.inv.invoiceNumber)}</td>
                  <td>${escapeHtml(r.inv.customerName)}</td>
                  <td class="right">${r.units}</td>
                  <td class="right">${escapeHtml(fmt(r.discount))}</td>
                  <td class="right">${escapeHtml(fmt(r.saleAmount))}</td>
                  ${
                    canViewCost
                      ? `<td class="right">${escapeHtml(fmt(r.cost))}</td>
                         <td class="right ${r.profit >= 0 ? 'green' : 'red'}">${escapeHtml(fmt(r.profit))}</td>
                         <td class="right">${r.marginPct}%</td>`
                      : ''
                  }
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'party_pnl') {
      bodyHtml = `
        <table>
          <thead>
            <tr>
              <th>Party Name</th><th>Type</th><th class="right">Bills</th><th class="right">Units</th>
              <th class="right">Discount</th><th class="right">Net Sales</th>
              ${canViewCost ? '<th class="right">Cost</th><th class="right">Net Profit</th><th class="right">Margin %</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${partyPnlRows
              .map(
                (p) => `<tr>
                  <td>${escapeHtml(p.partyName)}</td>
                  <td>${escapeHtml(p.roleLabel)}</td>
                  <td class="right">${p.invoicesCount}</td>
                  <td class="right">${p.unitsBought}</td>
                  <td class="right">${escapeHtml(fmt(p.discountGiven))}</td>
                  <td class="right">${escapeHtml(fmt(p.netSaleValue))}</td>
                  ${
                    canViewCost
                      ? `<td class="right">${escapeHtml(fmt(p.cost))}</td>
                         <td class="right ${p.netProfit >= 0 ? 'green' : 'red'}">${escapeHtml(fmt(p.netProfit))}</td>
                         <td class="right">${p.marginPct}%</td>`
                      : ''
                  }
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'discounts') {
      bodyHtml = `
        <div class="grid">
          <div class="kpi"><div class="lbl">Total Discounts Given</div><div class="val">${escapeHtml(fmt(discountReportData.totalDiscounts))}</div></div>
          <div class="kpi"><div class="lbl">Discounted Invoices</div><div class="val">${discountReportData.discountedInvoices.length}</div></div>
          <div class="kpi"><div class="lbl">Avg Discount Rate</div><div class="val">${discountReportData.avgDiscPct}%</div></div>
        </div>
        <h3>Party-Wise Discount Summary</h3>
        <table>
          <thead><tr><th>Party</th><th class="right">Gross Value</th><th class="right">Discount Given</th><th class="right">Net Sales</th><th class="right">Disc %</th></tr></thead>
          <tbody>
            ${discountReportData.partyDiscounts
              .map(
                (p) => `<tr>
                  <td>${escapeHtml(p.partyName)}</td>
                  <td class="right">${escapeHtml(fmt(p.grossBeforeDiscount))}</td>
                  <td class="right red">${escapeHtml(fmt(p.discountGiven))}</td>
                  <td class="right">${escapeHtml(fmt(p.saleValue))}</td>
                  <td class="right">${p.discPct}%</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'returns') {
      bodyHtml = `
        <h3>Sale Returns (${computedSaleReturns.length})</h3>
        <table>
          <thead><tr><th>Date</th><th>Return #</th><th>Invoice #</th><th>Party</th><th>Model</th><th>Color</th><th>IMEI(s)</th><th>Reason</th><th>Mode</th><th class="right">Refund</th></tr></thead>
          <tbody>
            ${computedSaleReturns
              .map(
                (r) => `<tr>
                  <td>${escapeHtml(r.sr.date)}</td>
                  <td>${escapeHtml(r.sr.returnNumber || r.sr.id)}</td>
                  <td>${escapeHtml(r.sr.invoiceNumber || '—')}</td>
                  <td>${escapeHtml(r.sr.customerName)}</td>
                  <td>${escapeHtml(r.modelsText)}</td>
                  <td>${escapeHtml(r.colorsText)}</td>
                  <td>${escapeHtml(r.imeisText)}</td>
                  <td>${escapeHtml(r.sr.reason)}</td>
                  <td>${escapeHtml(formatSettlementModeLabel(r.sr.refundMode))}</td>
                  <td class="right red">${escapeHtml(fmt(r.totalRefund))}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
        <h3 style="margin-top:24px;">Purchase Returns (${computedPurchaseReturns.length})</h3>
        <table>
          <thead><tr><th>Date</th><th>Return #</th><th>Bill #</th><th>Supplier</th><th>Model</th><th>Color</th><th>IMEI(s)</th><th>Reason</th><th>Settlement</th><th class="right">Amount</th></tr></thead>
          <tbody>
            ${computedPurchaseReturns
              .map(
                (r) => `<tr>
                  <td>${escapeHtml(r.pr.date)}</td>
                  <td>${escapeHtml(r.pr.returnNumber || r.pr.id)}</td>
                  <td>${escapeHtml(r.pr.purchaseBillNumber || '—')}</td>
                  <td>${escapeHtml(r.pr.supplierName)}</td>
                  <td>${escapeHtml(r.modelsText)}</td>
                  <td>${escapeHtml(r.colorsText)}</td>
                  <td>${escapeHtml(r.imeisText)}</td>
                  <td>${escapeHtml(r.pr.reason)}</td>
                  <td>${escapeHtml(formatSettlementModeLabel(r.pr.settlementMode || r.pr.refundStatus))}</td>
                  <td class="right green">${escapeHtml(fmt(r.totalReturn))}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'commissions') {
      bodyHtml = `
        <div class="grid">
          <div class="kpi"><div class="lbl">Sales Covered</div><div class="val">${escapeHtml(fmt(commissionReportData.totalCommissionSales))}</div></div>
          <div class="kpi"><div class="lbl">Gross Commission Earned</div><div class="val green">+${escapeHtml(fmt(commissionReportData.totalGrossCommission))}</div></div>
          <div class="kpi"><div class="lbl">Return Deductions</div><div class="val red">-${escapeHtml(fmt(commissionReportData.totalReturnDeduction))}</div></div>
          <div class="kpi"><div class="lbl">Net Payable Commission</div><div class="val">${escapeHtml(fmt(commissionReportData.totalNetCommission))}</div></div>
        </div>
        <h3>Staff-Wise Commission Summary</h3>
        <table>
          <thead>
            <tr>
              <th>Staff Member</th><th>Role</th><th class="right">Bills</th><th class="right">Units</th>
              <th class="right">Total Sales</th><th class="right">Gross Commission</th>
              <th class="right">Return Deduction</th><th class="right">Net Payable</th>
            </tr>
          </thead>
          <tbody>
            ${commissionReportData.staffSummary
              .map(
                (s) => `<tr>
                  <td><strong>${escapeHtml(s.staffName)}</strong></td>
                  <td>${escapeHtml(s.role)}</td>
                  <td class="right">${s.invoicesCount}</td>
                  <td class="right">${s.unitsSold}</td>
                  <td class="right">${escapeHtml(fmt(s.salesTotal))}</td>
                  <td class="right green">${escapeHtml(fmt(s.grossCommission))}</td>
                  <td class="right red">${s.returnDeduction > 0 ? '-' + escapeHtml(fmt(s.returnDeduction)) : '—'}</td>
                  <td class="right"><strong>${escapeHtml(fmt(s.netCommission))}</strong></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (activeSubTab === 'recovery') {
      bodyHtml = `
        <div class="grid">
          <div class="kpi"><div class="lbl">Overdue Receivables</div><div class="val red">${escapeHtml(fmt(recoveryReportData.overdueTotal))}</div></div>
          <div class="kpi"><div class="lbl">Due Today</div><div class="val">${escapeHtml(fmt(recoveryReportData.dueTodayTotal))}</div></div>
          <div class="kpi"><div class="lbl">Upcoming Scheduled</div><div class="val green">${escapeHtml(fmt(recoveryReportData.upcomingTotal))}</div></div>
          <div class="kpi"><div class="lbl">Total Recoverable</div><div class="val">${escapeHtml(fmt(recoveryReportData.totalRecoverable))}</div></div>
        </div>
        <h3>Scheduled Recovery Follow-Ups (${recoveryReportData.filteredScheduled.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Party Name</th><th>Phone</th><th>Due Date</th><th>Status</th><th>Note</th><th class="right">Receivable</th>
            </tr>
          </thead>
          <tbody>
            ${recoveryReportData.filteredScheduled
              .map(
                (r) => `<tr>
                  <td><strong>${escapeHtml(r.partyName)}</strong></td>
                  <td>${escapeHtml(r.phone)}</td>
                  <td>${escapeHtml(r.dueDate)}</td>
                  <td class="${r.status === 'overdue' ? 'red' : ''}">${escapeHtml(
                    r.status === 'overdue'
                      ? `${r.overdueDays}d Overdue`
                      : r.status === 'due_today'
                        ? 'Due Today'
                        : 'Upcoming'
                  )}</td>
                  <td>${escapeHtml(r.promiseNote || r.invoiceNumber || '—')}</td>
                  <td class="right"><strong>${escapeHtml(fmt(r.receivableBalance))}</strong></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else {
      bodyHtml = `<p>Summary exported for ${escapeHtml(title)}. Use Print on Stock/Ledgers/Cash tabs for detailed operational tables.</p>`;
    }

    const doc = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} - ${escapeHtml(shopSettings.shopName)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
  .sheet { max-width: 1120px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
  h1 { margin: 0 0 4px 0; font-size: 20px; }
  h3 { margin: 16px 0 8px 0; font-size: 14px; color: #0f172a; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
  .kpi .lbl { font-size: 11px; color: #475569; }
  .kpi .val { font-size: 16px; font-weight: 700; font-family: monospace; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px; text-align: left; }
  th { background: #f8fafc; color: #475569; font-weight: 600; }
  .right { text-align: right; font-family: monospace; }
  .green { color: #059669; }
  .red { color: #e11d48; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; padding: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <h1>${escapeHtml(shopSettings.shopName)} — ${escapeHtml(title)}</h1>
    <div class="meta">
      Period: ${escapeHtml(fromDate || 'Beginning')} to ${escapeHtml(toDate || 'Today')} ·
      Party: ${escapeHtml(selectedPartyLabel)} ·
      Category: ${escapeHtml(categoryFilter === 'ALL' ? 'All Categories' : PRODUCT_CATEGORY_META[categoryFilter].label)} ·
      Brand: ${escapeHtml(brandFilter === 'ALL' ? 'All Brands' : brandFilter)} ·
      Generated: ${escapeHtml(new Date().toLocaleString())}
    </div>
    ${bodyHtml}
  </div>
</body>
</html>`;

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSubTab}_report_${fromDate || 'all'}_to_${toDate || 'today'}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!canViewReports) {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-10 space-y-2 shadow-sm">
        <Lock className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="text-base font-bold text-[#0F172A]">Reports Access Restricted</h3>
        <p className="text-xs text-[#475569]">
          Your staff account does not have permission to view Store Accounting &amp; Business Reports.
        </p>
      </div>
    );
  }

  const tabs: {
    id: ReportTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overall_pnl', label: 'Overall P&L', icon: TrendingUp },
    { id: 'bill_pnl', label: 'Bill-Wise P&L', icon: Receipt },
    { id: 'party_pnl', label: 'Party-Wise P&L', icon: Users },
    { id: 'discounts', label: 'Discount Reports', icon: Percent },
    { id: 'returns', label: 'Sale & Purchase Returns', icon: RotateCcw },
    { id: 'stock', label: 'Stock & IMEI', icon: Smartphone },
    { id: 'khata', label: 'Party Ledgers', icon: Users },
    { id: 'cashbank', label: 'Cash & Bank', icon: Wallet },
    { id: 'commissions', label: 'Staff Commissions', icon: Award },
    { id: 'recovery', label: 'Recovery & Due List', icon: CalendarClock }
  ];

  return (
    <div className="space-y-5">
      {/* Header & Global Filters (Hidden in Print) */}
      <div className="no-print bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              <span>Accounting &amp; Business Reports</span>
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Profit &amp; Loss statements (IMEI COGS + Activation Scheme Income), Discounts, Sale &amp; Purchase Returns, and Operational Ledgers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCashClosing && (
              <button
                type="button"
                onClick={onOpenCashClosing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Daily Cash Closing</span>
              </button>
            )}

            {onOpenStockAudit && (
              <button
                type="button"
                onClick={onOpenStockAudit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Stock Audit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#475569]" />
              <span>Print Report</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtmlReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .html Report</span>
            </button>
          </div>
        </div>

        {/* Date, Party, Brand & Search Filters */}
        <div className="pt-3 border-t border-[#E2E8F0] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <DateRangeFilterBar
            fromDate={fromDate}
            toDate={toDate}
            onChange={({ fromDate: f, toDate: t }) => {
              setFromDate(f);
              setToDate(t);
            }}
            compact
          />

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            <select
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value)}
              aria-label="Filter by Party"
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 min-h-[42px] sm:min-h-0 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500 w-full sm:w-auto sm:max-w-[200px]"
            >
              <option value="ALL">All Parties</option>
              <option value="WALKIN">Walk-in Customers</option>
              {partyOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'ALL' | ProductCategory)
              }
              aria-label="Filter by Product Category"
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 min-h-[42px] sm:min-h-0 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500 w-full sm:w-auto"
            >
              <option value="ALL">All Categories</option>
              {ALL_PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PRODUCT_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>

            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              aria-label="Filter by Brand"
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 min-h-[42px] sm:min-h-0 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500 w-full sm:w-auto"
            >
              <option value="ALL">All Brands</option>
              {brandOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-auto sm:min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Invoice #, Party, IMEI..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 min-h-[42px] sm:min-h-0 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-0.5 border-t border-[#E2E8F0]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Printable Report Canvas */}
      <div className="printable-area space-y-5">
        {/* Print-Only Formal Header */}
        <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
          <div className="text-lg font-bold text-slate-900">
            {shopSettings.shopName} — {tabs.find((t) => t.id === activeSubTab)?.label}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            Period: {fromDate || 'Beginning'} to {toDate || 'Today'} · Party:{' '}
            {selectedPartyLabel} · Category:{' '}
            {categoryFilter === 'ALL'
              ? 'All Categories'
              : PRODUCT_CATEGORY_META[categoryFilter].label}{' '}
            · Brand: {brandFilter === 'ALL' ? 'All Brands' : brandFilter}
          </div>
        </div>

        {/* TAB 1: OVERALL PROFIT & LOSS (P&L) */}
        {activeSubTab === 'overall_pnl' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Total Net Sales</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {fmt(overallPnl.netSales)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {overallPnl.invoiceCount} bills · {overallPnl.unitsSold} units
                </div>
              </div>

              {canViewCost ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                  <div className="text-xs font-medium text-[#475569]">COGS (Exact IMEI Cost)</div>
                  <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                    {fmt(overallPnl.netCogs)}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-1">
                    Net of {fmt(overallPnl.returnedCogsCredit)} restocked returns
                  </div>
                </div>
              ) : (
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-center gap-2 text-xs text-[#475569]">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>COGS hidden for role</span>
                </div>
              )}

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-emerald-700">
                  Activation Scheme Income
                </div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  +{fmt(overallPnl.schemeIncome)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {schemePnlStats.settledClaimCount} settled claim(s)
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-rose-700">Store Expenses</div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  -{fmt(overallPnl.storeExpenses)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {storeExpensesList.length} Cash/Bank expense entries
                </div>
              </div>

              {canViewCost ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                  <div className="text-xs font-medium text-[#475569]">Net Profit / Loss</div>
                  <div
                    className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                      overallPnl.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {fmt(overallPnl.netProfit)}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-1">
                    Net Margin: <span className="font-mono font-semibold">{overallPnl.netMarginPct}%</span>
                  </div>
                </div>
              ) : (
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-center gap-2 text-xs text-[#475569]">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Net Profit hidden for role</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Formal P&L Statement */}
              <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm">
                <h3 className="text-sm font-bold text-[#0F172A] mb-3">
                  Income &amp; Expense Profit and Loss Statement
                </h3>
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-[#E2E8F0]">
                    <tr>
                      <td className="py-2.5 text-[#475569]">Gross Sales (Before Discounts)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#0F172A]">
                        {fmt(overallPnl.grossBeforeDiscount)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-rose-700">Less: Customer Discounts Given</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-rose-600">
                        -{fmt(overallPnl.totalDiscounts)}
                      </td>
                    </tr>
                    <tr className="bg-[#F8FAFC]">
                      <td className="py-2.5 font-semibold text-[#0F172A]">
                        Invoiced Sales Revenue ({overallPnl.invoiceCount} invoices)
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                        {fmt(overallPnl.grossSales)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-rose-700">
                        Less: Sale Returns Deduction ({computedSaleReturns.length} returns)
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-rose-600">
                        -{fmt(overallPnl.saleReturnsTotal)}
                      </td>
                    </tr>
                    <tr className="bg-[#F8FAFC]">
                      <td className="py-2.5 font-bold text-[#0F172A]">Total Net Sales</td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums text-indigo-700">
                        {fmt(overallPnl.netSales)}
                      </td>
                    </tr>

                    {canViewCost ? (
                      <>
                        <tr>
                          <td className="py-2.5 text-[#475569]">
                            Less: Purchase Cost of Sold IMEIs &amp; Accessories
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-rose-600">
                            -{fmt(overallPnl.grossCogs)}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 text-emerald-700">
                            Add: Restocked Sale Return Cost Credit
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-emerald-600">
                            +{fmt(overallPnl.returnedCogsCredit)}
                          </td>
                        </tr>
                        <tr className="bg-[#F8FAFC]">
                          <td className="py-2.5 font-bold text-[#0F172A]">Gross Trading Profit</td>
                          <td
                            className={`py-2.5 text-right font-mono font-bold tabular-nums ${
                              overallPnl.grossTradingProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {fmt(overallPnl.grossTradingProfit)}
                          </td>
                        </tr>
                      </>
                    ) : (
                      <tr>
                        <td colSpan={2} className="py-3 text-xs text-amber-700 bg-amber-50/60 px-3">
                          Cost of Goods Sold &amp; Profit lines are restricted for your active role.
                        </td>
                      </tr>
                    )}

                    <tr>
                      <td className="py-2.5 text-emerald-700">
                        Add: Brand Activation Scheme Income (Settled Claims)
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-600">
                        +{fmt(overallPnl.schemeIncome)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-rose-700">
                        Less: Store Operating Expenses (Cash &amp; Bank Book)
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-rose-600">
                        -{fmt(overallPnl.storeExpenses)}
                      </td>
                    </tr>

                    {canViewCost && (
                      <tr className="bg-slate-900 text-white">
                        <td className="py-3 px-3 font-bold rounded-bl-lg">
                          NET PROFIT / (LOSS)
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono font-bold text-sm tabular-nums rounded-br-lg ${
                            overallPnl.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {fmt(overallPnl.netProfit)} ({overallPnl.netMarginPct}%)
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Activation Scheme & Expense Memo */}
              <div className="space-y-4">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                  <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                    <BadgePercent className="w-4 h-4 text-indigo-600" />
                    <span>Activation Scheme Pool Memo</span>
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <span className="text-emerald-800 font-medium">Settled Income (Included)</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {fmt(schemePnlStats.settledIncome)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                      <span className="text-[#475569]">Earned Unclaimed (Activated)</span>
                      <span className="font-mono font-semibold text-indigo-600 tabular-nums">
                        {fmt(schemePnlStats.earnedUnclaimed)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                      <span className="text-[#475569]">Pending Activation Carry-Fwd</span>
                      <span className="font-mono font-semibold text-amber-600 tabular-nums">
                        {fmt(schemePnlStats.pendingPool)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0F172A]">Store Expenses Breakdown</h3>
                  {storeExpensesList.length === 0 ? (
                    <p className="text-xs text-[#475569]">
                      No operating expense entries recorded in this period/filter.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                      {storeExpensesList.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0] last:border-0"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-medium text-[#0F172A] truncate">
                              {ex.description}
                            </div>
                            <div className="text-[10px] font-mono text-[#475569]">{ex.date}</div>
                          </div>
                          <span className="font-mono font-semibold text-rose-600 tabular-nums shrink-0">
                            -{fmt(ex.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Category-Wise Sales, Stock & Trading Profit Breakdown */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Category-Wise Stock, Sales &amp; Trading Profit (Itel Home Departments)
                </h3>
                <span className="text-[11px] text-[#475569]">
                  Covers Mobile Phones, Accessories &amp; Gadgets, Home Appliances, and EV Bikes
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <th className="py-2.5 px-3 font-semibold">Department / Category</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Units In Stock</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Stock Retail Value</th>
                      {canViewCost && (
                        <th className="py-2.5 px-3 font-semibold text-right">Stock Cost Value</th>
                      )}
                      <th className="py-2.5 px-3 font-semibold text-right">Sold Qty</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Net Sales</th>
                      {canViewCost && (
                        <>
                          <th className="py-2.5 px-3 font-semibold text-right">COGS (Net)</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Trading Profit</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Margin %</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {categoryBreakdownRows.map((c) => (
                      <tr key={c.cat} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${c.meta.badgeClass}`}
                          >
                            {c.meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                          {c.unitsInStock}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                          {fmt(c.stockRetailVal)}
                        </td>
                        {canViewCost && (
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                            {fmt(c.stockCostVal)}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {c.unitsSold}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-indigo-700 tabular-nums">
                          {fmt(c.netSales)}
                        </td>
                        {canViewCost && (
                          <>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                              {fmt(c.netCogs)}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                                c.grossProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {fmt(c.grossProfit)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                              {c.marginPct}%
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BILL-WISE PROFIT & LOSS */}
        {activeSubTab === 'bill_pnl' && (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Bill-Wise Profit &amp; Loss ({computedInvoices.length} Invoices)
              </h3>
              <div className="text-xs font-mono text-[#475569]">
                Total Sales: <strong className="text-[#0F172A]">{fmt(overallPnl.grossSales)}</strong>
                {canViewCost && (
                  <>
                    {' · '}Cost:{' '}
                    <strong className="text-[#0F172A]">{fmt(overallPnl.grossCogs)}</strong>
                    {' · '}Gross Bill Profit:{' '}
                    <strong
                      className={
                        overallPnl.grossSales - overallPnl.grossCogs >= 0
                          ? 'text-emerald-600'
                          : 'text-rose-600'
                      }
                    >
                      {fmt(overallPnl.grossSales - overallPnl.grossCogs)}
                    </strong>
                  </>
                )}
              </div>
            </div>

            {computedInvoices.length === 0 ? (
              <p className="text-xs text-[#475569] py-6 text-center">
                No sale invoices match the selected filters.
              </p>
            ) : (
              <>
                {/* Mobile Card List (Bill-Wise P&L) */}
                <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {computedInvoices.map((r) => (
                    <div key={r.inv.id} className="py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-indigo-700">
                              {r.inv.invoiceNumber}
                            </span>
                            <span className="font-mono text-[11px] text-[#475569]">{r.inv.date}</span>
                          </div>
                          <div className="text-xs font-bold text-[#0F172A] truncate">
                            {r.inv.customerName}
                          </div>
                          <div className="text-[11px] text-[#475569] truncate">
                            {r.units} unit(s) · {r.activeItems.map((it) => it.name).join(', ')}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
                            {fmt(r.saleAmount)}
                          </div>
                          {canViewCost && (
                            <div
                              className={`font-mono font-bold text-xs tabular-nums ${
                                r.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {r.profit >= 0 ? '+' : ''}{fmt(r.profit)} ({r.marginPct}%)
                            </div>
                          )}
                        </div>
                      </div>
                      {(r.discount > 0 || canViewCost) && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#475569]">
                          <span>{r.discount > 0 ? `Disc: -${fmt(r.discount)}` : 'No discount'}</span>
                          {canViewCost && <span>Cost: {fmt(r.cost)}</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Table (Bill-Wise P&L) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                        <th className="py-2.5 px-3 font-semibold">Date</th>
                        <th className="py-2.5 px-3 font-semibold">Invoice #</th>
                        <th className="py-2.5 px-3 font-semibold">Party Name</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Units</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Discount</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Sale Amount</th>
                        {canViewCost && (
                          <>
                            <th className="py-2.5 px-3 font-semibold text-right">Purchase Cost</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Net Profit/Loss</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Margin %</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {computedInvoices.map((r) => (
                        <tr key={r.inv.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono text-[#475569] whitespace-nowrap">
                            {r.inv.date}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                            {r.inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#0F172A]">{r.inv.customerName}</div>
                            <div className="text-[10px] text-[#475569] truncate max-w-[220px]">
                              {r.activeItems.map((it) => it.name).join(', ')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono">{r.units}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-rose-600 tabular-nums">
                            {r.discount > 0 ? fmt(r.discount) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                            {fmt(r.saleAmount)}
                          </td>
                          {canViewCost && (
                            <>
                              <td className="py-2.5 px-3 text-right font-mono text-[#475569] tabular-nums">
                                {fmt(r.cost)}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                                  r.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {fmt(r.profit)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                                {r.marginPct}%
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: PARTY-WISE PROFIT & LOSS */}
        {activeSubTab === 'party_pnl' && (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Party-Wise Profit &amp; Loss ({partyPnlRows.length} Parties)
              </h3>
              <span className="text-xs text-[#475569]">
                Aggregated across Customers, Dual Parties &amp; Walk-ins (net of Sale Returns)
              </span>
            </div>

            {partyPnlRows.length === 0 ? (
              <p className="text-xs text-[#475569] py-6 text-center">
                No party sales recorded for the selected filters.
              </p>
            ) : (
              <>
                {/* Mobile Card List (Party-Wise P&L) */}
                <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {partyPnlRows.map((p) => (
                    <div key={p.partyKey} className="py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A]">{p.partyName}</div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#475569]">
                            <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold">
                              {p.roleLabel}
                            </span>
                            <span className="font-mono">{p.invoicesCount} bills · {p.unitsBought} units</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
                            {fmt(p.netSaleValue)}
                          </div>
                          {canViewCost && (
                            <div
                              className={`font-mono font-bold text-xs tabular-nums ${
                                p.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {p.netProfit >= 0 ? '+' : ''}{fmt(p.netProfit)} ({p.marginPct}%)
                            </div>
                          )}
                        </div>
                      </div>
                      {(p.discountGiven > 0 || canViewCost) && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#475569]">
                          <span>{p.discountGiven > 0 ? `Disc: -${fmt(p.discountGiven)}` : 'No discount'}</span>
                          {canViewCost && <span>Cost: {fmt(p.cost)}</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Table (Party-Wise P&L) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                        <th className="py-2.5 px-3 font-semibold">Party Name</th>
                        <th className="py-2.5 px-3 font-semibold">Type</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Invoices</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Units Bought</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Discount Given</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Net Sale Value</th>
                        {canViewCost && (
                          <>
                            <th className="py-2.5 px-3 font-semibold text-right">Cost</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Net Profit</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Margin %</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {partyPnlRows.map((p) => (
                        <tr key={p.partyKey} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{p.partyName}</td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold text-[#475569]">
                              {p.roleLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono">{p.invoicesCount}</td>
                          <td className="py-2.5 px-3 text-center font-mono">{p.unitsBought}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-rose-600 tabular-nums">
                            {p.discountGiven > 0 ? fmt(p.discountGiven) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                            {fmt(p.netSaleValue)}
                          </td>
                          {canViewCost && (
                            <>
                              <td className="py-2.5 px-3 text-right font-mono text-[#475569] tabular-nums">
                                {fmt(p.cost)}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                                  p.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {fmt(p.netProfit)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-[#475569] tabular-nums">
                                {p.marginPct}%
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: DISCOUNT REPORTS (OVERALL & PARTY-WISE) */}
        {activeSubTab === 'discounts' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Total Discounts Given</div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  {fmt(discountReportData.totalDiscounts)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Across {discountReportData.discountedInvoices.length} discounted bill(s)
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Avg Discount % of Sales</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {discountReportData.avgDiscPct}%
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Gross before disc: {fmt(discountReportData.totalGrossBeforeDisc)}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Discounted Parties</div>
                <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1">
                  {discountReportData.partyDiscounts.length}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Customers / dealers receiving discounts
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Highest Discount Party</div>
                <div className="text-sm font-bold text-[#0F172A] truncate mt-1">
                  {discountReportData.topDiscountParty?.partyName || '—'}
                </div>
                <div className="text-xs font-mono font-semibold text-rose-600 mt-1">
                  {discountReportData.topDiscountParty
                    ? fmt(discountReportData.topDiscountParty.discountGiven)
                    : fmt(0)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Party-Wise Discount Summary */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Party-Wise Discount Summary</h3>
                {discountReportData.partyDiscounts.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4">No party discounts given in this period.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-[#475569]">
                          <th className="pb-2 font-semibold">Party Name</th>
                          <th className="pb-2 font-semibold text-right">Gross Value</th>
                          <th className="pb-2 font-semibold text-right">Discount Given</th>
                          <th className="pb-2 font-semibold text-right">Disc %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {discountReportData.partyDiscounts.map((p) => (
                          <tr key={p.partyKey} className="hover:bg-slate-50">
                            <td className="py-2 font-semibold text-[#0F172A]">{p.partyName}</td>
                            <td className="py-2 text-right font-mono tabular-nums text-[#475569]">
                              {fmt(p.grossBeforeDiscount)}
                            </td>
                            <td className="py-2 text-right font-mono font-bold text-rose-600 tabular-nums">
                              {fmt(p.discountGiven)}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums">{p.discPct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Invoice-Level Discount Register */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Detailed Discount Invoice Register
                </h3>
                {discountReportData.discountedInvoices.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4">No discounted invoices found.</p>
                ) : (
                  <div className="overflow-x-auto max-h-[380px]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-[#475569]">
                          <th className="pb-2 font-semibold">Date &amp; Inv #</th>
                          <th className="pb-2 font-semibold">Party</th>
                          <th className="pb-2 font-semibold text-right">Discount</th>
                          <th className="pb-2 font-semibold text-right">Net Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {discountReportData.discountedInvoices.map((r) => (
                          <tr key={r.inv.id} className="hover:bg-slate-50">
                            <td className="py-2">
                              <div className="font-mono font-bold text-indigo-700">
                                {r.inv.invoiceNumber}
                              </div>
                              <div className="text-[10px] font-mono text-[#475569]">{r.inv.date}</div>
                            </td>
                            <td className="py-2 font-medium text-[#0F172A]">{r.inv.customerName}</td>
                            <td className="py-2 text-right font-mono font-bold text-rose-600 tabular-nums">
                              -{fmt(r.discount)}
                            </td>
                            <td className="py-2 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                              {fmt(r.saleAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SALE RETURN & PURCHASE RETURN REPORTS */}
        {activeSubTab === 'returns' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-rose-700 flex items-center gap-1">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Sale Returns Total</span>
                </div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  {fmt(computedSaleReturns.reduce((s, r) => s + r.totalRefund, 0))}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {computedSaleReturns.length} customer return(s)
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Purchase Returns Total</span>
                </div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  {fmt(computedPurchaseReturns.reduce((s, r) => s + r.totalReturn, 0))}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {computedPurchaseReturns.length} supplier return(s)
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Units Restocked (Sale Ret)</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {computedSaleReturns.reduce((s, r) => s + r.sr.quantity, 0)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">Returned to In-Stock</div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Units Sent Out (Pur Ret)</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {computedPurchaseReturns.reduce((s, r) => s + r.pr.quantity, 0)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">Returned to Suppliers</div>
              </div>
            </div>

            {/* Sale Returns Audit Table */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Sale Returns Audit Register ({computedSaleReturns.length})
              </h3>
              {computedSaleReturns.length === 0 ? (
                <p className="text-xs text-[#475569] py-4">
                  No sale returns match the selected filters.
                </p>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                    {computedSaleReturns.map((r) => (
                      <div key={r.sr.id} className="py-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-rose-700">
                                {r.sr.returnNumber || r.sr.id}
                              </span>
                              <span className="font-mono text-[11px] text-[#475569]">{r.sr.date}</span>
                            </div>
                            <div className="text-xs font-bold text-[#0F172A] truncate">
                              {r.sr.customerName}
                            </div>
                            <div className="text-[11px] text-[#475569] truncate">
                              {r.modelsText} {r.colorsText !== '—' ? `(${r.colorsText})` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono font-bold text-xs text-rose-600 tabular-nums">
                              {fmt(r.totalRefund)}
                            </div>
                            <span className="inline-flex px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold text-[#0F172A] mt-0.5">
                              {formatSettlementModeLabel(r.sr.refundMode)}
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-[#475569] flex flex-wrap justify-between gap-1">
                          <span className="font-mono">{r.imeisText}</span>
                          <span>{r.sr.reason}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Return #</th>
                          <th className="py-2.5 px-3 font-semibold">Ref Invoice #</th>
                          <th className="py-2.5 px-3 font-semibold">Party</th>
                          <th className="py-2.5 px-3 font-semibold">Model</th>
                          <th className="py-2.5 px-3 font-semibold">Color</th>
                          <th className="py-2.5 px-3 font-semibold">IMEI(s)</th>
                          <th className="py-2.5 px-3 font-semibold">Reason</th>
                          <th className="py-2.5 px-3 font-semibold">Refund Mode</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {computedSaleReturns.map((r) => (
                          <tr key={r.sr.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[#475569] whitespace-nowrap">
                              {r.sr.date}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-rose-700 whitespace-nowrap">
                              {r.sr.returnNumber || r.sr.id}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-indigo-700 whitespace-nowrap">
                              {r.sr.invoiceNumber || '—'}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#0F172A]">
                              {r.sr.customerName}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#0F172A]">{r.modelsText}</td>
                            <td className="py-2.5 px-3 text-[#475569]">{r.colorsText}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#0F172A]">
                              {r.imeisText}
                            </td>
                            <td className="py-2.5 px-3 text-[#475569]">{r.sr.reason}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold text-[#0F172A] whitespace-nowrap">
                                {formatSettlementModeLabel(r.sr.refundMode)}
                                {r.sr.bankName ? ` (${r.sr.bankName})` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 tabular-nums whitespace-nowrap">
                              {fmt(r.totalRefund)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Purchase Returns Audit Table */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Purchase Returns Audit Register ({computedPurchaseReturns.length})
              </h3>
              {computedPurchaseReturns.length === 0 ? (
                <p className="text-xs text-[#475569] py-4">
                  No purchase returns match the selected filters.
                </p>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                    {computedPurchaseReturns.map((r) => (
                      <div key={r.pr.id} className="py-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-emerald-700">
                                {r.pr.returnNumber || r.pr.id}
                              </span>
                              <span className="font-mono text-[11px] text-[#475569]">{r.pr.date}</span>
                            </div>
                            <div className="text-xs font-bold text-[#0F172A] truncate">
                              {r.pr.supplierName}
                            </div>
                            <div className="text-[11px] text-[#475569] truncate">
                              {r.modelsText} {r.colorsText !== '—' ? `(${r.colorsText})` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono font-bold text-xs text-emerald-600 tabular-nums">
                              {fmt(r.totalReturn)}
                            </div>
                            <span className="inline-flex px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold text-[#0F172A] mt-0.5">
                              {formatSettlementModeLabel(r.pr.settlementMode || r.pr.refundStatus)}
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-[#475569] flex flex-wrap justify-between gap-1">
                          <span className="font-mono">{r.imeisText}</span>
                          <span>{r.pr.reason}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Return #</th>
                          <th className="py-2.5 px-3 font-semibold">Ref Bill #</th>
                          <th className="py-2.5 px-3 font-semibold">Supplier</th>
                          <th className="py-2.5 px-3 font-semibold">Model</th>
                          <th className="py-2.5 px-3 font-semibold">Color</th>
                          <th className="py-2.5 px-3 font-semibold">IMEI(s)</th>
                          <th className="py-2.5 px-3 font-semibold">Reason</th>
                          <th className="py-2.5 px-3 font-semibold">Settlement</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {computedPurchaseReturns.map((r) => (
                          <tr key={r.pr.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[#475569] whitespace-nowrap">
                              {r.pr.date}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {r.pr.returnNumber || r.pr.id}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-indigo-700 whitespace-nowrap">
                              {r.pr.purchaseBillNumber || '—'}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#0F172A]">
                              {r.pr.supplierName}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#0F172A]">{r.modelsText}</td>
                            <td className="py-2.5 px-3 text-[#475569]">{r.colorsText}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#0F172A]">
                              {r.imeisText}
                            </td>
                            <td className="py-2.5 px-3 text-[#475569]">{r.pr.reason}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-semibold text-[#0F172A] whitespace-nowrap">
                                {formatSettlementModeLabel(r.pr.settlementMode || r.pr.refundStatus)}
                                {r.pr.bankName ? ` (${r.pr.bankName})` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                              {fmt(r.totalReturn)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: STOCK & IMEI / SERIALS */}
        {activeSubTab === 'stock' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Serialized Units In Stock</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {stockStats.inStockCount} units
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {stockStats.soldCount} historical units sold
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Retail Stock Valuation</div>
                <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1">
                  {fmt(stockStats.totalRetailVal)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Units + {stockStats.totalAccQty} batch items
                </div>
              </div>
              {canViewCost ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                  <div className="text-xs font-medium text-[#475569]">Cost Capital Invested</div>
                  <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                    {fmt(stockStats.totalCostVal)}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                    Est. Margin: {fmt(stockStats.totalRetailVal - stockStats.totalCostVal)}
                  </div>
                </div>
              ) : (
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-center gap-2 text-xs text-[#475569]">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Cost capital hidden</span>
                </div>
              )}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-amber-700">Low-Stock Batch Items</div>
                <div className="text-xl font-bold font-mono text-amber-600 tabular-nums mt-1">
                  {stockStats.lowStockAccessories.length} items
                </div>
                <div className="text-[11px] text-[#475569] mt-1">At or below reorder level</div>
              </div>
            </div>

            {/* Category Valuation Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {categoryBreakdownRows.map((c) => (
                <div
                  key={c.cat}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${c.meta.badgeClass}`}
                    >
                      {c.meta.label}
                    </span>
                    <span className="text-xs font-mono font-bold text-[#0F172A]">
                      {c.unitsInStock} pcs
                    </span>
                  </div>
                  <div className="text-sm font-bold font-mono text-indigo-600 tabular-nums">
                    Retail: {fmt(c.stockRetailVal)}
                  </div>
                  {canViewCost && (
                    <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                      Cost: {fmt(c.stockCostVal)}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Unit Days-in-Stock Aging (IMEI / Chassis / Serial)
                </h3>
                <span className="text-[11px] text-[#475569] font-mono">
                  {stockStats.agingDevices.length} In-Stock Units
                </span>
              </div>
              <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] max-h-[420px] overflow-y-auto">
                {stockStats.agingDevices.slice(0, 60).map((d) => {
                  const cat = resolveDeviceCategory(d);
                  const catMeta = PRODUCT_CATEGORY_META[cat];
                  const idInfo = getDeviceIdentifiers(d);
                  return (
                    <div key={d.id} className="py-3 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold border mb-1 ${catMeta.badgeClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                          <div className="text-xs font-bold text-[#0F172A]">
                            {d.brand} {d.modelName}
                          </div>
                          <div className="text-[11px] text-[#475569]">
                            {d.variant} · {d.color}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono font-bold text-xs ${
                              d.daysInStock >= 45
                                ? 'text-rose-600'
                                : d.daysInStock >= 20
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {d.daysInStock}d old
                          </span>
                          <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
                            {fmt(d.sellingPrice)}
                          </div>
                          {canViewCost && (
                            <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                              Cost: {fmt(d.purchaseCost)}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-[#475569] flex items-center justify-between gap-2">
                        <span>
                          {idInfo.primaryLabel}: {idInfo.primaryValue}
                        </span>
                        <span>{d.purchaseDate}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto max-h-[380px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-[#E2E8F0] text-[#475569]">
                      <th className="pb-2 font-semibold">Category</th>
                      <th className="pb-2 font-semibold">Model / Unit</th>
                      <th className="pb-2 font-semibold">IMEI / Chassis / Serial</th>
                      <th className="pb-2 font-semibold">Purchased</th>
                      <th className="pb-2 font-semibold text-right">Age</th>
                      {canViewCost && <th className="pb-2 font-semibold text-right">Cost</th>}
                      <th className="pb-2 font-semibold text-right">Retail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {stockStats.agingDevices.slice(0, 60).map((d) => {
                      const cat = resolveDeviceCategory(d);
                      const catMeta = PRODUCT_CATEGORY_META[cat];
                      const idInfo = getDeviceIdentifiers(d);
                      return (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </td>
                          <td className="py-2">
                            <div className="font-semibold text-[#0F172A]">
                              {d.brand} {d.modelName}
                            </div>
                            <div className="text-[11px] text-[#475569]">
                              {d.variant} · {d.color}
                            </div>
                          </td>
                          <td className="py-2 font-mono text-[11px] text-[#0F172A]">
                            <div>
                              {idInfo.primaryLabel}: {idInfo.primaryValue}
                            </div>
                            {idInfo.secondaryLabel && idInfo.secondaryValue && (
                              <div className="text-[10px] text-[#475569]">
                                {idInfo.secondaryLabel}: {idInfo.secondaryValue}
                              </div>
                            )}
                          </td>
                          <td className="py-2 font-mono text-[#475569]">{d.purchaseDate}</td>
                          <td className="py-2 text-right font-mono font-bold tabular-nums">
                            <span
                              className={
                                d.daysInStock >= 45
                                  ? 'text-rose-600'
                                  : d.daysInStock >= 20
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                              }
                            >
                              {d.daysInStock}d
                            </span>
                          </td>
                          {canViewCost && (
                            <td className="py-2 text-right font-mono tabular-nums">
                              {fmt(d.purchaseCost)}
                            </td>
                          )}
                          <td className="py-2 text-right font-mono font-semibold tabular-nums">
                            {fmt(d.sellingPrice)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: KHATA SUMMARY */}
        {activeSubTab === 'khata' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-emerald-700">
                  Total Receivables (You Will Get)
                </div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  {fmt(khataStats.totalReceivables)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-rose-700">
                  Total Payables (You Will Give)
                </div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  {fmt(khataStats.totalPayables)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Customers</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {customers.length}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Suppliers &amp; Dual Parties</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {suppliers.length}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Customer Ledger Balances</h3>
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2 font-semibold">Customer</th>
                        <th className="pb-2 font-semibold">Direction</th>
                        <th className="pb-2 font-semibold text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {customers.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-2 font-semibold text-[#0F172A]">{c.name}</td>
                          <td className="py-2 text-[11px]">
                            {c.currentBalance > 0
                              ? 'You Will Get'
                              : c.currentBalance < 0
                              ? 'You Will Give'
                              : 'Settled'}
                          </td>
                          <td
                            className={`py-2 text-right font-mono font-bold tabular-nums ${
                              c.currentBalance > 0
                                ? 'text-emerald-600'
                                : c.currentBalance < 0
                                ? 'text-rose-600'
                                : 'text-[#475569]'
                            }`}
                          >
                            {fmt(Math.abs(c.currentBalance))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Suppliers &amp; Dual Party Balances</h3>
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2 font-semibold">Supplier</th>
                        <th className="pb-2 font-semibold">Direction</th>
                        <th className="pb-2 font-semibold text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {suppliers.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2 font-semibold text-[#0F172A]">
                            {s.name}
                            {s.partyRole === 'dual' && (
                              <span className="ml-1.5 text-[10px] text-indigo-600">(Dual)</span>
                            )}
                          </td>
                          <td className="py-2 text-[11px]">
                            {s.pendingBalance > 0
                              ? 'You Will Get'
                              : s.pendingBalance < 0
                              ? 'You Will Give'
                              : 'Settled'}
                          </td>
                          <td
                            className={`py-2 text-right font-mono font-bold tabular-nums ${
                              s.pendingBalance > 0
                                ? 'text-emerald-600'
                                : s.pendingBalance < 0
                                ? 'text-rose-600'
                                : 'text-[#475569]'
                            }`}
                          >
                            {fmt(Math.abs(s.pendingBalance))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: CASH & BANK */}
        {activeSubTab === 'cashbank' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-emerald-700">Cash in Hand</div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  {fmt(cashBankStats.cashBalance)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-indigo-700">Total Bank &amp; Wallets</div>
                <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1">
                  {fmt(cashBankStats.bankBalance)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Period Inflows (+)</div>
                <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
                  {fmt(cashBankStats.periodIn)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Period Outflows (-)</div>
                <div className="text-xl font-bold font-mono text-rose-600 tabular-nums mt-1">
                  {fmt(cashBankStats.periodOut)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Linked Bank &amp; Wallet Accounts</h3>
                <div className="space-y-2.5">
                  {bankAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#0F172A]">{acc.accountName}</div>
                        <div className="text-[11px] text-[#475569] font-mono">
                          {acc.accountNumber}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                        {fmt(acc.currentBalance)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Inflows &amp; Outflows by Category</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2 font-semibold">Category</th>
                        <th className="pb-2 font-semibold text-right">Cash/Bank In</th>
                        <th className="pb-2 font-semibold text-right">Cash/Bank Out</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {cashBankStats.categories.map(([cat, vals]) => (
                        <tr key={cat} className="hover:bg-slate-50">
                          <td className="py-2 font-medium text-[#0F172A] capitalize">
                            {cat.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2 text-right font-mono text-emerald-600 tabular-nums">
                            {vals.inAmt > 0 ? fmt(vals.inAmt) : '—'}
                          </td>
                          <td className="py-2 text-right font-mono text-rose-600 tabular-nums">
                            {vals.outAmt > 0 ? fmt(vals.outAmt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: STAFF COMMISSIONS & INCENTIVE TRACKER */}
        {activeSubTab === 'commissions' && (
          <div className="space-y-5">
            {/* Staff Filter & Rule Trigger */}
            <div className="no-print bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-[#475569]">Filter Staff:</span>
                <select
                  value={staffFilter}
                  onChange={(e) => setStaffFilter(e.target.value)}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 min-h-[42px] sm:min-h-0 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All Sales Staff ({staffUsers.length})</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
              {canManageRules && (
                <button
                  type="button"
                  onClick={() => setIsRuleFormOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isRuleFormOpen ? 'Close Rule Form' : 'Add Commission Rule'}</span>
                </button>
              )}
            </div>

            {/* Commission KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs text-[#475569]">Attributed Sales Revenue</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] mt-1 tabular-nums">
                  {fmt(commissionReportData.totalCommissionSales)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {commissionReportData.invoiceRows.length} sale invoices
                </div>
              </div>
              <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs text-emerald-700">Gross Commission Earned</div>
                <div className="text-xl font-bold font-mono text-emerald-600 mt-1 tabular-nums">
                  +{fmt(commissionReportData.totalGrossCommission)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Based on active rules
                </div>
              </div>
              <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs text-rose-700">Sale Return Deductions</div>
                <div className="text-xl font-bold font-mono text-rose-600 mt-1 tabular-nums">
                  -{fmt(commissionReportData.totalReturnDeduction)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Auto-deducted on returns
                </div>
              </div>
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs font-semibold text-indigo-800">Net Payable Commission</div>
                <div className="text-xl font-bold font-mono text-indigo-700 mt-1 tabular-nums">
                  {fmt(commissionReportData.totalNetCommission)}
                </div>
                <div className="text-[11px] text-indigo-600 mt-1">
                  {commissionRules.filter((r) => r.isActive).length} active rules configured
                </div>
              </div>
            </div>

            {/* New Commission Rule Form (Admin / Manager) */}
            {canManageRules && isRuleFormOpen && (
              <form
                onSubmit={handleAddCommissionRuleSubmit}
                className="no-print bg-white border border-indigo-200 rounded-xl p-5 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Configure New Staff Commission / Incentive Rule
                  </h3>
                  <span className="text-[11px] text-[#475569]">
                    Priority: Staff+Item &rarr; Item &rarr; Staff+Category &rarr; Category &rarr; Staff &rarr; Global
                  </span>
                </div>

                {ruleError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                    {ruleError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Rule Title *
                    </label>
                    <input
                      type="text"
                      value={ruleLabel}
                      onChange={(e) => setRuleLabel(e.target.value)}
                      placeholder="e.g. EV Bike Flat Bonus"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Applies To (Scope)
                    </label>
                    <select
                      value={ruleScope}
                      onChange={(e) =>
                        setRuleScope(e.target.value as 'global' | 'category' | 'staff' | 'item')
                      }
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                    >
                      <option value="category">Product Category</option>
                      <option value="item">Specific Model / Accessory</option>
                      <option value="staff">Specific Staff Member (All Items)</option>
                      <option value="global">Global Store-Wide Default</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Rate Formula
                    </label>
                    <select
                      value={ruleRateType}
                      onChange={(e) => setRuleRateType(e.target.value as CommissionRateType)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                    >
                      <option value="fixed_per_unit">Fixed Amount per Unit ({cur})</option>
                      <option value="percent_of_sale">% of Net Sale Price</option>
                      <option value="percent_of_profit">% of Gross Profit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Value ({ruleRateType === 'fixed_per_unit' ? cur : '%'}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={ruleRateValue}
                      onChange={(e) => setRuleRateValue(e.target.value)}
                      placeholder={ruleRateType === 'fixed_per_unit' ? 'e.g. 500' : 'e.g. 2.5'}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs font-mono text-[#0F172A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {ruleScope !== 'global' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        {ruleScope === 'staff' ? 'Staff Member *' : 'Specific Staff (Optional)'}
                      </label>
                      <select
                        value={ruleStaffId}
                        onChange={(e) => setRuleStaffId(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                      >
                        <option value="">All Staff Members</option>
                        {staffUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {ruleScope === 'category' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Product Department
                      </label>
                      <select
                        value={ruleCategory}
                        onChange={(e) => setRuleCategory(e.target.value as ProductCategory)}
                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                      >
                        {ALL_PRODUCT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {PRODUCT_CATEGORY_META[cat].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {ruleScope === 'item' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                        Select Product Model / Accessory *
                      </label>
                      <select
                        value={ruleItemKey}
                        onChange={(e) => setRuleItemKey(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                      >
                        <option value="">-- Choose Model / Item --</option>
                        {itemRuleChoices.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsRuleFormOpen(false)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-[#475569] text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm"
                  >
                    Save Commission Rule
                  </button>
                </div>
              </form>
            )}

            {/* Staff Commission Summary Table */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Staff Commission Summary ({commissionReportData.staffSummary.length})
                </h3>
                <span className="text-[11px] text-[#475569]">
                  Auto-attributed to logged-in staff on every Sale &amp; Return
                </span>
              </div>
              <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                {commissionReportData.staffSummary.map((s) => (
                  <div key={s.staffId} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#0F172A]">{s.staffName}</div>
                        <div className="text-[11px] text-[#475569]">
                          {s.role} · {s.invoicesCount} bills · {s.unitsSold} units
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`font-mono font-bold text-xs tabular-nums ${
                            s.netCommission >= 0 ? 'text-indigo-700' : 'text-rose-600'
                          }`}
                        >
                          {fmt(s.netCommission)}
                        </div>
                        <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                          Sales: {fmt(s.salesTotal)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-emerald-600">Gross: +{fmt(s.grossCommission)}</span>
                      <span className="text-rose-600">
                        Deduct: {s.returnDeduction > 0 ? `-${fmt(s.returnDeduction)}` : '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#475569]">
                      <th className="pb-2.5 font-semibold">Staff Member</th>
                      <th className="pb-2.5 font-semibold">Role</th>
                      <th className="pb-2.5 font-semibold text-right">Bills</th>
                      <th className="pb-2.5 font-semibold text-right">Units</th>
                      <th className="pb-2.5 font-semibold text-right">Sales Volume</th>
                      <th className="pb-2.5 font-semibold text-right">Gross Commission</th>
                      <th className="pb-2.5 font-semibold text-right">Return Deduction</th>
                      <th className="pb-2.5 font-semibold text-right">Net Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {commissionReportData.staffSummary.map((s) => (
                      <tr key={s.staffId} className="hover:bg-slate-50">
                        <td className="py-2.5 font-semibold text-[#0F172A]">{s.staffName}</td>
                        <td className="py-2.5 text-[#475569]">{s.role}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {s.invoicesCount}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{s.unitsSold}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {fmt(s.salesTotal)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-emerald-600 tabular-nums">
                          +{fmt(s.grossCommission)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-rose-600 tabular-nums">
                          {s.returnDeduction > 0 ? `-${fmt(s.returnDeduction)}` : '—'}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono font-bold tabular-nums ${
                            s.netCommission >= 0 ? 'text-indigo-700' : 'text-rose-600'
                          }`}
                        >
                          {fmt(s.netCommission)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Active Rules Directory & Bill-Wise Commission Ledger */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Configured Commission Rules ({commissionRules.length})
                </h3>
                {commissionRules.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4 text-center">
                    No commission rules defined yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {commissionRules.map((rule) => {
                      const staffName = rule.staffUserId
                        ? staffUsers.find((u) => u.id === rule.staffUserId)?.name || rule.staffUserId
                        : null;
                      return (
                        <div
                          key={rule.id}
                          className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                            rule.isActive
                              ? 'bg-[#F8FAFC] border-[#E2E8F0]'
                              : 'bg-slate-50 border-slate-200 opacity-60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">{rule.label}</div>
                            <div className="text-[11px] text-[#475569] mt-0.5">
                              {rule.scope === 'global' && 'Global Store-Wide'}
                              {rule.scope === 'category' &&
                                rule.productCategory &&
                                PRODUCT_CATEGORY_META[rule.productCategory].label}
                              {rule.scope === 'item' && (rule.itemLabel || rule.itemKey)}
                              {rule.scope === 'staff' && 'All Items'}
                              {staffName ? ` · ${staffName}` : ''}
                            </div>
                            <div className="text-[11px] font-mono font-semibold text-indigo-600 mt-1">
                              {rule.rateType === 'fixed_per_unit'
                                ? `${fmt(rule.rateValue)} / unit`
                                : rule.rateType === 'percent_of_sale'
                                  ? `${rule.rateValue}% of Sale`
                                  : `${rule.rateValue}% of Profit`}
                            </div>
                          </div>
                          {canManageRules && (
                            <div className="no-print flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCommissionRule(rule.id, { isActive: !rule.isActive })
                                }
                                title={rule.isActive ? 'Pause Rule' : 'Activate Rule'}
                                className={`p-1.5 rounded-md border text-[11px] ${
                                  rule.isActive
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-slate-100 border-slate-200 text-slate-500'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCommissionRule(rule.id)}
                                title="Delete Rule"
                                className="p-1.5 rounded-md border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Bill-Wise Commission Breakdown ({commissionReportData.invoiceRows.length})
                </h3>
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Invoice #</th>
                        <th className="pb-2 font-semibold">Staff</th>
                        <th className="pb-2 font-semibold">Customer</th>
                        <th className="pb-2 font-semibold text-right">Sale</th>
                        <th className="pb-2 font-semibold text-right">Commission</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {commissionReportData.invoiceRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#475569]">
                            No matching invoices in selected period.
                          </td>
                        </tr>
                      ) : (
                        commissionReportData.invoiceRows.map((r) => (
                          <tr key={r.inv.id} className="hover:bg-slate-50">
                            <td className="py-2 font-mono text-[#475569]">{r.inv.date}</td>
                            <td className="py-2 font-mono font-semibold text-[#0F172A]">
                              {r.inv.invoiceNumber}
                            </td>
                            <td className="py-2 font-medium text-indigo-700">{r.staffName}</td>
                            <td className="py-2 text-[#475569]">{r.inv.customerName}</td>
                            <td className="py-2 text-right font-mono tabular-nums">
                              {fmt(r.inv.grandTotal)}
                            </td>
                            <td className="py-2 text-right font-mono font-bold text-emerald-600 tabular-nums">
                              +{fmt(r.commissionTotal)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 10: RECOVERY & DUE LIST */}
        {activeSubTab === 'recovery' && (
          <div className="space-y-5">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs font-semibold text-rose-700">Overdue Receivables</div>
                <div className="text-xl font-bold font-mono text-rose-600 mt-1 tabular-nums">
                  {fmt(recoveryReportData.overdueTotal)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {recoveryReportData.scheduled.filter((r) => r.status === 'overdue').length} parties past due
                </div>
              </div>
              <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs font-semibold text-amber-700">Due Today ({recoveryReportData.today})</div>
                <div className="text-xl font-bold font-mono text-amber-600 mt-1 tabular-nums">
                  {fmt(recoveryReportData.dueTodayTotal)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {recoveryReportData.scheduled.filter((r) => r.status === 'due_today').length} scheduled today
                </div>
              </div>
              <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs font-semibold text-emerald-700">Upcoming Scheduled</div>
                <div className="text-xl font-bold font-mono text-emerald-600 mt-1 tabular-nums">
                  {fmt(recoveryReportData.upcomingTotal)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {recoveryReportData.scheduled.filter((r) => r.status === 'upcoming').length} future promises
                </div>
              </div>
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 shadow-sm">
                <div className="text-xs font-semibold text-indigo-800">Total Recoverable Market</div>
                <div className="text-xl font-bold font-mono text-indigo-700 mt-1 tabular-nums">
                  {fmt(recoveryReportData.totalRecoverable)}
                </div>
                <div className="text-[11px] text-indigo-600 mt-1">
                  Incl. {recoveryReportData.unscheduledReceivables.length} without due date
                </div>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="no-print bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-sm flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-semibold text-[#475569] mr-1 shrink-0">Filter:</span>
              {[
                { id: 'ALL', label: `All Scheduled (${recoveryReportData.scheduled.length})` },
                {
                  id: 'overdue',
                  label: `Overdue (${
                    recoveryReportData.scheduled.filter((r) => r.status === 'overdue').length
                  })`
                },
                {
                  id: 'due_today',
                  label: `Due Today (${
                    recoveryReportData.scheduled.filter((r) => r.status === 'due_today').length
                  })`
                },
                {
                  id: 'upcoming',
                  label: `Upcoming (${
                    recoveryReportData.scheduled.filter((r) => r.status === 'upcoming').length
                  })`
                },
                {
                  id: 'unscheduled',
                  label: `Receivable Without Due Date (${recoveryReportData.unscheduledReceivables.length})`
                }
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() =>
                    setRecoveryStatusFilter(
                      pill.id as 'ALL' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled'
                    )
                  }
                  className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    recoveryStatusFilter === pill.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Scheduled Recovery Table */}
            {recoveryStatusFilter !== 'unscheduled' && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Scheduled Payment Recovery List ({recoveryReportData.filteredScheduled.length})
                </h3>

                {/* Mobile Card List (Scheduled Recovery) */}
                <div className="md:hidden divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {recoveryReportData.filteredScheduled.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#475569]">
                      No scheduled recoveries match the selected filters.
                    </div>
                  ) : (
                    recoveryReportData.filteredScheduled.map((r) => {
                      const storeContact = resolveStoreWhatsAppContact(shopSettings);
                      const msg = appendWhatsAppStoreFooter(
                        `Hello ${r.partyName}, gentle payment reminder from ${storeContact.storeName}. Your pending balance is ${fmt(
                          r.receivableBalance
                        )} (Due Date: ${r.dueDate}). Kindly clear at your earliest convenience. Thank you!`,
                        shopSettings
                      );
                      const waUrl = buildWhatsAppShareUrl(r.phone, msg);
                      return (
                        <div key={r.key} className="py-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F172A]">
                                {r.partyName}
                              </div>
                              <div className="text-[11px] font-mono text-[#475569]">
                                {r.phone || '—'} · Due: {r.dueDate}
                              </div>
                              {(r.promiseNote || r.invoiceNumber) && (
                                <div className="text-[11px] text-[#475569] truncate">
                                  {r.promiseNote || r.invoiceNumber}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-sm text-rose-600 tabular-nums">
                                {fmt(r.receivableBalance)}
                              </div>
                              {r.status === 'overdue' && (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 mt-0.5">
                                  {r.overdueDays}d Overdue
                                </span>
                              )}
                              {r.status === 'due_today' && (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 mt-0.5">
                                  Due Today
                                </span>
                              )}
                              {r.status === 'upcoming' && (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mt-0.5">
                                  Upcoming
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2 no-print">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp Reminder</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(msg);
                                setCopiedRecoveryKey(r.key);
                                setTimeout(() => setCopiedRecoveryKey(null), 1800);
                              }}
                              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-lg"
                              title="Copy Reminder Text"
                            >
                              {copiedRecoveryKey === r.key ? (
                                <Check className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (Scheduled Recovery) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2.5 font-semibold">Party Name</th>
                        <th className="pb-2.5 font-semibold">Phone</th>
                        <th className="pb-2.5 font-semibold">Due Date</th>
                        <th className="pb-2.5 font-semibold">Status</th>
                        <th className="pb-2.5 font-semibold">Invoice / Promise Note</th>
                        <th className="pb-2.5 font-semibold text-right">Receivable Balance</th>
                        <th className="pb-2.5 font-semibold text-right no-print">Reminder</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {recoveryReportData.filteredScheduled.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#475569]">
                            No scheduled recoveries match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        recoveryReportData.filteredScheduled.map((r) => {
                          const storeContact = resolveStoreWhatsAppContact(shopSettings);
                          const msg = appendWhatsAppStoreFooter(
                            `Hello ${r.partyName}, gentle payment reminder from ${storeContact.storeName}. Your pending balance is ${fmt(
                              r.receivableBalance
                            )} (Due Date: ${r.dueDate}). Kindly clear at your earliest convenience. Thank you!`,
                            shopSettings
                          );
                          const waUrl = buildWhatsAppShareUrl(r.phone, msg);
                          return (
                            <tr key={r.key} className="hover:bg-slate-50">
                              <td className="py-2.5 font-semibold text-[#0F172A]">
                                {r.partyName}
                                <span className="ml-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-[#475569]">
                                  {r.partyType === 'supplier'
                                    ? 'Dual Party'
                                    : r.isDualOrWholesale
                                      ? 'Wholesale'
                                      : 'Retail'}
                                </span>
                              </td>
                              <td className="py-2.5 font-mono text-[#475569]">{r.phone || '—'}</td>
                              <td className="py-2.5 font-mono text-[#0F172A]">{r.dueDate}</td>
                              <td className="py-2.5">
                                {r.status === 'overdue' && (
                                  <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                    {r.overdueDays}d Overdue
                                  </span>
                                )}
                                {r.status === 'due_today' && (
                                  <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    Due Today
                                  </span>
                                )}
                                {r.status === 'upcoming' && (
                                  <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Upcoming
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-[#475569]">
                                {r.promiseNote || r.invoiceNumber || '—'}
                              </td>
                              <td className="py-2.5 text-right font-mono font-bold text-rose-600 tabular-nums">
                                {fmt(r.receivableBalance)}
                              </td>
                              <td className="py-2.5 text-right no-print">
                                <div className="inline-flex items-center gap-1.5">
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md text-[11px] font-semibold"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>WhatsApp</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(msg);
                                      setCopiedRecoveryKey(r.key);
                                      setTimeout(() => setCopiedRecoveryKey(null), 1800);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-md text-[11px] font-medium"
                                    title="Copy Reminder Text"
                                  >
                                    {copiedRecoveryKey === r.key ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Unscheduled Receivables (Shown on 'ALL' or 'unscheduled' filter) */}
            {(recoveryStatusFilter === 'unscheduled' ||
              (recoveryStatusFilter === 'ALL' &&
                recoveryReportData.unscheduledReceivables.length > 0)) && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Receivable Parties Without Scheduled Due Date (
                    {recoveryReportData.unscheduledReceivables.length})
                  </h3>
                  <span className="text-[11px] text-[#475569]">
                    Set a Due Date inside Customer / Supplier Ledgers to add to schedule
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="pb-2 font-semibold">Party Name</th>
                        <th className="pb-2 font-semibold">Type</th>
                        <th className="pb-2 font-semibold">Phone</th>
                        <th className="pb-2 font-semibold text-right">Receivable Balance</th>
                        <th className="pb-2 font-semibold text-right no-print">Reminder</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {recoveryReportData.unscheduledReceivables.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-[#475569]">
                            All receivable balances have scheduled due dates.
                          </td>
                        </tr>
                      ) : (
                        recoveryReportData.unscheduledReceivables.map((r) => {
                          const storeContact = resolveStoreWhatsAppContact(shopSettings);
                          const msg = appendWhatsAppStoreFooter(
                            `Hello ${r.partyName}, payment reminder from ${storeContact.storeName}. Your pending account balance is ${fmt(
                              r.receivableBalance
                            )}. Kindly share a payment date. Thank you!`,
                            shopSettings
                          );
                          const waUrl = buildWhatsAppShareUrl(r.phone, msg);
                          return (
                            <tr key={r.key} className="hover:bg-slate-50">
                              <td className="py-2 font-semibold text-[#0F172A]">{r.partyName}</td>
                              <td className="py-2 text-[#475569]">
                                {r.partyType === 'supplier'
                                  ? 'Dual Party'
                                  : r.isDualOrWholesale
                                    ? 'Wholesale'
                                    : 'Retail'}
                              </td>
                              <td className="py-2 font-mono text-[#475569]">{r.phone || '—'}</td>
                              <td className="py-2 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                                {fmt(r.receivableBalance)}
                              </td>
                              <td className="py-2 text-right no-print">
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md text-[11px] font-semibold"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </a>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
