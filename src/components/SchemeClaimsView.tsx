import React, { useMemo, useState } from 'react';
import {
  BadgePercent,
  CheckCircle2,
  Clock,
  Barcode,
  Search,
  Building2,
  Banknote,
  Wallet,
  Plus,
  X,
  RotateCcw,
  FileCheck2,
  AlertCircle,
  Lock,
  Calendar,
  Percent,
  Settings2,
  Trash2,
  SlidersHorizontal
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  MonthlyBackupClaimRecord,
  ProductCategory,
  SchemeImeiEntry,
  SchemeImeiStatus
} from '../types/inventory';
import {
  PRODUCT_CATEGORY_META,
  resolveAccessoryCategory,
  resolveDeviceCategory
} from '../utils/categoryHelpers';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';

type SchemeTab = 'pool' | 'claims' | 'backup';

export const SchemeClaimsView: React.FC = () => {
  const {
    schemeImeiEntries,
    schemeClaims,
    purchaseBills,
    devices,
    accessories,
    customBrands,
    invoices,
    saleReturns,
    suppliers,
    bankAccounts,
    shopSettings,
    hasPermission,
    activateSchemeImeis,
    activateSchemeByImei,
    revertSchemeImeisToPending,
    enrollPurchaseBillInScheme,
    settleSchemeClaim,
    monthlyBackupConfig,
    monthlyBackupClaims,
    updateMonthlyBackupConfig,
    settleMonthlyBackupRebate,
    deleteMonthlyBackupClaim
  } = useInventory();

  const canView = hasPermission('viewPurchases') || hasPermission('viewKhata');
  const canManageScheme = hasPermission('createPurchases') || hasPermission('editKhata');

  const cur = shopSettings.currencySymbol;
  const fmt = (n: number) =>
    `${cur}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const todayStr = new Date().toISOString().split('T')[0];

  const [activeTab, setActiveTab] = useState<SchemeTab>('pool');
  const [scanImei, setScanImei] = useState('');
  const [activationDate, setActivationDate] = useState(todayStr);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Pool filters
  const [searchQuery, setSearchQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SchemeImeiStatus>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Settle Claim Modal state
  const [claimModalData, setClaimModalData] = useState<{
    supplierId: string;
    entryIds: string[];
  } | null>(null);
  const [claimDate, setClaimDate] = useState(todayStr);
  const [settlementMode, setSettlementMode] = useState<'khata' | 'cash' | 'bank'>('khata');
  const [selectedBank, setSelectedBank] = useState<string>(
    bankAccounts[0]?.accountName || 'EasyPaisa'
  );
  const [claimNotes, setClaimNotes] = useState('');

  // Enroll Past Purchase Bill Modal state
  const [isEnrollOpen, setIsEnrollOpen] = useState(false);
  const [enrollBillId, setEnrollBillId] = useState('');
  const [enrollPercent, setEnrollPercent] = useState('4');

  // Monthly 2% Backup / Rebate state
  const currentMonthStr = todayStr.slice(0, 7);
  const [backupMonth, setBackupMonth] = useState<string>(currentMonthStr);
  const [isBackupConfigOpen, setIsBackupConfigOpen] = useState<boolean>(false);
  const [isBackupSettleOpen, setIsBackupSettleOpen] = useState<boolean>(false);
  const [backupSupplierId, setBackupSupplierId] = useState<string>(
    monthlyBackupConfig.defaultSupplierId || suppliers[0]?.id || ''
  );
  const [backupSettleMode, setBackupSettleMode] = useState<'khata' | 'cash' | 'bank'>('khata');
  const [backupSettleBank, setBackupSettleBank] = useState<string>(
    bankAccounts[0]?.accountName || 'EasyPaisa'
  );
  const [backupSettleDate, setBackupSettleDate] = useState<string>(todayStr);
  const [backupSettleAmount, setBackupSettleAmount] = useState<string>('');
  const [backupSettleNotes, setBackupSettleNotes] = useState<string>('');
  const [deleteBackupTarget, setDeleteBackupTarget] =
    useState<MonthlyBackupClaimRecord | null>(null);

  // Overall Stats (Split Pool: Activated vs Pending vs Claimed)
  const stats = useMemo(() => {
    let pendingCount = 0;
    let pendingAmt = 0;
    let activatedCount = 0;
    let activatedAmt = 0;
    let claimedCount = 0;
    let claimedAmt = 0;

    schemeImeiEntries.forEach((se) => {
      if (se.status === 'pending') {
        pendingCount += 1;
        pendingAmt += se.schemeAmount;
      } else if (se.status === 'activated') {
        activatedCount += 1;
        activatedAmt += se.schemeAmount;
      } else if (se.status === 'claimed') {
        claimedCount += 1;
        claimedAmt += se.schemeAmount;
      }
    });

    return {
      pendingCount,
      pendingAmt: +pendingAmt.toFixed(2),
      activatedCount,
      activatedAmt: +activatedAmt.toFixed(2),
      claimedCount,
      claimedAmt: +claimedAmt.toFixed(2)
    };
  }, [schemeImeiEntries]);

  // Group Ready-to-Claim (Activated) IMEIs by Distributor
  const distributorClaimPools = useMemo(() => {
    const map: Record<
      string,
      {
        supplierId: string;
        supplierName: string;
        entries: SchemeImeiEntry[];
        totalAmount: number;
        brands: string[];
      }
    > = {};

    schemeImeiEntries.forEach((se) => {
      if (se.status !== 'activated') return;
      if (!map[se.supplierId]) {
        map[se.supplierId] = {
          supplierId: se.supplierId,
          supplierName: se.supplierName,
          entries: [],
          totalAmount: 0,
          brands: []
        };
      }
      map[se.supplierId].entries.push(se);
      map[se.supplierId].totalAmount = +(
        map[se.supplierId].totalAmount + se.schemeAmount
      ).toFixed(2);
      if (!map[se.supplierId].brands.includes(se.brand)) {
        map[se.supplierId].brands.push(se.brand);
      }
    });

    return Object.values(map).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [schemeImeiEntries]);

  // Unique dropdown values
  const distinctSuppliers = useMemo(() => {
    const map = new Map<string, string>();
    schemeImeiEntries.forEach((se) => map.set(se.supplierId, se.supplierName));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [schemeImeiEntries]);

  const distinctBrands = useMemo(
    () => Array.from(new Set(schemeImeiEntries.map((se) => se.brand))).sort(),
    [schemeImeiEntries]
  );

  const distinctMonths = useMemo(
    () =>
      Array.from(
        new Set(
          schemeImeiEntries
            .map((se) => se.activatedMonth)
            .filter((m): m is string => Boolean(m))
        )
      ).sort((a, b) => b.localeCompare(a)),
    [schemeImeiEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schemeImeiEntries.filter((se) => {
      if (statusFilter !== 'ALL' && se.status !== statusFilter) return false;
      if (supplierFilter !== 'ALL' && se.supplierId !== supplierFilter) return false;
      if (brandFilter !== 'ALL' && se.brand !== brandFilter) return false;
      if (monthFilter !== 'ALL' && se.activatedMonth !== monthFilter) return false;
      if (!q) return true;
      return (
        se.imei1.toLowerCase().includes(q) ||
        (se.imei2 && se.imei2.toLowerCase().includes(q)) ||
        se.brand.toLowerCase().includes(q) ||
        se.modelName.toLowerCase().includes(q) ||
        se.purchaseBillNumber.toLowerCase().includes(q) ||
        se.supplierName.toLowerCase().includes(q)
      );
    });
  }, [schemeImeiEntries, statusFilter, supplierFilter, brandFilter, monthFilter, searchQuery]);

  // Selection summary
  const selectedPendingIds = useMemo(() => {
    const set = new Set(selectedIds);
    return schemeImeiEntries
      .filter((se) => set.has(se.id) && se.status === 'pending')
      .map((se) => se.id);
  }, [selectedIds, schemeImeiEntries]);

  const selectedActivatedEntries = useMemo(() => {
    const set = new Set(selectedIds);
    return schemeImeiEntries.filter((se) => set.has(se.id) && se.status === 'activated');
  }, [selectedIds, schemeImeiEntries]);

  const selectedActivatedSupplierIds = useMemo(
    () => Array.from(new Set(selectedActivatedEntries.map((se) => se.supplierId))),
    [selectedActivatedEntries]
  );

  // Past purchase bills eligible for retroactive enrollment
  const enrollableBills = useMemo(() => {
    const enrolledImeis = new Set(schemeImeiEntries.map((se) => se.imei1));
    const returnedImeis = new Set(
      devices.filter((d) => d.status === 'Returned to Supplier').map((d) => d.imei1)
    );
    return purchaseBills
      .map((bill) => {
        let eligibleUnits = 0;
        let eligibleCost = 0;
        bill.items.forEach((it) => {
          if (it.itemType !== 'device') return;
          const imeis =
            it.imeiEntries && it.imeiEntries.length > 0
              ? it.imeiEntries.map((u) => u.imei1)
              : it.imeis;
          imeis.forEach((im) => {
            if (!enrolledImeis.has(im) && !returnedImeis.has(im)) {
              eligibleUnits += 1;
              eligibleCost += it.unitCostPrice;
            }
          });
        });
        return { bill, eligibleUnits, eligibleCost };
      })
      .filter((x) => x.eligibleUnits > 0);
  }, [purchaseBills, schemeImeiEntries, devices]);

  const bankWalletOptions = useMemo(() => {
    const names = new Set<string>(['EasyPaisa', 'JazzCash', 'Bank Transfer']);
    bankAccounts.forEach((b) => names.add(b.accountName));
    return Array.from(names);
  }, [bankAccounts]);

  // Available brands for Monthly Backup rule filter
  const availableBackupBrands = useMemo(() => {
    const set = new Set<string>(customBrands);
    devices.forEach((d) => {
      if (d.brand) set.add(d.brand);
    });
    accessories.forEach((a) => {
      if (a.brand) set.add(a.brand);
    });
    set.add('Itel');
    set.add('Itel Home');
    return Array.from(set).sort();
  }, [customBrands, devices, accessories]);

  // Live Monthly Backup / Rebate Calculation for `backupMonth`
  const monthlyBackupCalc = useMemo(() => {
    const deviceById = new Map(devices.map((d) => [d.id, d]));
    const accById = new Map(accessories.map((a) => [a.id, a]));

    const brandsLower = (monthlyBackupConfig.eligibleBrands || []).map((b) =>
      b.trim().toLowerCase()
    );
    const catsSet = new Set<ProductCategory>(monthlyBackupConfig.eligibleCategories || []);
    const keywords = (monthlyBackupConfig.eligibleKeywords || '')
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    const hasAnyFilter =
      brandsLower.length > 0 || catsSet.size > 0 || keywords.length > 0;

    const itemMatchesRule = (params: {
      itemType: 'device' | 'accessory' | 'repair';
      itemId?: string;
      name: string;
      productCategory?: ProductCategory;
    }) => {
      if (monthlyBackupConfig.scope === 'total_net_sales') return true;
      if (params.itemType === 'repair') return false;
      if (!hasAnyFilter) return false;

      const dev = params.itemId ? deviceById.get(params.itemId) : undefined;
      const acc = params.itemId ? accById.get(params.itemId) : undefined;

      const resolvedCat: ProductCategory =
        params.productCategory ||
        (dev
          ? resolveDeviceCategory(dev)
          : acc
          ? resolveAccessoryCategory(acc)
          : params.itemType === 'accessory'
          ? 'accessory'
          : 'mobile_phone');

      const resolvedBrand = (dev?.brand || acc?.brand || '').trim().toLowerCase();
      const nameLower = (params.name || '').toLowerCase();

      if (catsSet.size > 0 && !catsSet.has(resolvedCat)) {
        return false;
      }
      if (brandsLower.length > 0) {
        const brandHit =
          (resolvedBrand && brandsLower.includes(resolvedBrand)) ||
          brandsLower.some((b) => nameLower.includes(b));
        if (!brandHit) return false;
      }
      if (keywords.length > 0) {
        const kwHit = keywords.some((kw) => nameLower.includes(kw));
        if (!kwHit) return false;
      }
      return true;
    };

    let grossEligibleSales = 0;
    let eligibleReturns = 0;
    let grossUnits = 0;
    let returnedUnits = 0;

    invoices.forEach((inv) => {
      if (!inv.date.startsWith(backupMonth)) return;
      if (monthlyBackupConfig.scope === 'total_net_sales') {
        const netExTax = Math.max(0, inv.grandTotal - (inv.taxAmount || 0));
        grossEligibleSales += netExTax;
        grossUnits += inv.items.reduce((s, it) => s + it.quantity, 0);
      } else {
        const invDiscountRatio =
          inv.subtotal > 0
            ? Math.max(0, (inv.subtotal - (inv.discountAmount || 0)) / inv.subtotal)
            : 1;
        inv.items.forEach((it) => {
          if (
            itemMatchesRule({
              itemType: it.type,
              itemId: it.itemId,
              name: it.name,
              productCategory: it.productCategory
            })
          ) {
            grossEligibleSales += it.total * invDiscountRatio;
            grossUnits += it.quantity;
          }
        });
      }
    });

    saleReturns.forEach((sr) => {
      if (!sr.date.startsWith(backupMonth)) return;
      if (monthlyBackupConfig.scope === 'total_net_sales') {
        eligibleReturns += sr.refundAmount;
        returnedUnits += sr.quantity;
      } else if (sr.items && sr.items.length > 0) {
        sr.items.forEach((rit) => {
          if (
            itemMatchesRule({
              itemType: rit.itemType,
              itemId: rit.itemId,
              name: rit.name,
              productCategory: rit.productCategory
            })
          ) {
            eligibleReturns += rit.returnAmount;
            returnedUnits += rit.quantity;
          }
        });
      } else if (
        itemMatchesRule({
          itemType: sr.itemType,
          name: sr.itemName
        })
      ) {
        eligibleReturns += sr.refundAmount;
        returnedUnits += sr.quantity;
      }
    });

    grossEligibleSales = +grossEligibleSales.toFixed(2);
    eligibleReturns = +eligibleReturns.toFixed(2);
    const netEligibleSales = Math.max(0, +(grossEligibleSales - eligibleReturns).toFixed(2));
    const eligibleUnitsCount = Math.max(0, grossUnits - returnedUnits);
    const pct = Math.max(0, monthlyBackupConfig.rebatePercent || 0);
    const calculatedBackupAmount = +((netEligibleSales * pct) / 100).toFixed(2);

    const monthClaims = monthlyBackupClaims.filter((c) => c.month === backupMonth);
    const settledAmount = +monthClaims.reduce((s, c) => s + c.claimAmount, 0).toFixed(2);

    let status: 'settled' | 'ready' | 'accruing' | 'empty' = 'accruing';
    if (monthClaims.length > 0) {
      status = 'settled';
    } else if (backupMonth < currentMonthStr && calculatedBackupAmount > 0) {
      status = 'ready';
    } else if (backupMonth >= currentMonthStr) {
      status = 'accruing';
    } else {
      status = 'empty';
    }

    const scopeSummaryParts: string[] = [];
    if (monthlyBackupConfig.scope === 'total_net_sales') {
      scopeSummaryParts.push('Total Monthly Net Sales');
    } else {
      if (monthlyBackupConfig.eligibleBrands.length > 0) {
        scopeSummaryParts.push(`Brands: ${monthlyBackupConfig.eligibleBrands.join(', ')}`);
      }
      if (monthlyBackupConfig.eligibleCategories.length > 0) {
        scopeSummaryParts.push(
          `Categories: ${monthlyBackupConfig.eligibleCategories
            .map((c) => PRODUCT_CATEGORY_META[c].shortLabel)
            .join(', ')}`
        );
      }
      if (monthlyBackupConfig.eligibleKeywords?.trim()) {
        scopeSummaryParts.push(`Keywords: ${monthlyBackupConfig.eligibleKeywords.trim()}`);
      }
      if (scopeSummaryParts.length === 0) {
        scopeSummaryParts.push('No brands/categories selected');
      }
    }

    return {
      grossEligibleSales,
      eligibleReturns,
      netEligibleSales,
      eligibleUnitsCount,
      pct,
      calculatedBackupAmount,
      monthClaims,
      settledAmount,
      status,
      scopeSummary: scopeSummaryParts.join(' · ')
    };
  }, [
    invoices,
    saleReturns,
    devices,
    accessories,
    backupMonth,
    currentMonthStr,
    monthlyBackupConfig,
    monthlyBackupClaims
  ]);

  const totalSettledBackupAmount = useMemo(
    () => +monthlyBackupClaims.reduce((s, c) => s + c.claimAmount, 0).toFixed(2),
    [monthlyBackupClaims]
  );

  if (!canView) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2 shadow-sm">
        <Lock className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="text-base font-bold text-[#0F172A]">Access Restricted</h3>
        <p className="text-xs text-[#475569]">
          Your active role does not have permission to view Brand Activation Schemes &amp; Claims.
        </p>
      </div>
    );
  }

  const handleScanActivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageScheme) return;
    const res = activateSchemeByImei(scanImei, activationDate);
    if (res.ok && res.entry) {
      setFeedback({
        type: 'success',
        message: `Activated ${res.entry.brand} ${res.entry.modelName} (IMEI ${res.entry.imei1}) — ${fmt(res.entry.schemeAmount)} added to Earned Claimable Pool.`
      });
      setScanImei('');
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Could not activate IMEI.'
      });
    }
  };

  const handleToggleSelectAllVisible = () => {
    const selectable = filteredEntries.filter((se) => se.status !== 'claimed').map((se) => se.id);
    const allSelected =
      selectable.length > 0 && selectable.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !selectable.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...selectable])));
    }
  };

  const handleToggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkActivate = () => {
    if (!canManageScheme || selectedPendingIds.length === 0) return;
    const res = activateSchemeImeis(selectedPendingIds, activationDate);
    if (res.ok) {
      setFeedback({
        type: 'success',
        message: `Marked ${res.count} phone(s) as Activated on ${activationDate}.`
      });
      setSelectedIds([]);
    }
  };

  const handleBulkRevert = () => {
    if (!canManageScheme || selectedActivatedEntries.length === 0) return;
    const res = revertSchemeImeisToPending(selectedActivatedEntries.map((e) => e.id));
    if (res.ok) {
      setFeedback({
        type: 'success',
        message: `Reverted ${res.count} unit(s) back to Pending Activation Pool.`
      });
      setSelectedIds([]);
    }
  };

  const openClaimModalFor = (supplierId: string, entryIds: string[]) => {
    if (!canManageScheme || entryIds.length === 0) return;
    setClaimModalData({ supplierId, entryIds });
    setClaimDate(todayStr);
    setSettlementMode('khata');
    setSelectedBank(bankAccounts[0]?.accountName || 'EasyPaisa');
    setClaimNotes('');
  };

  const modalTargetEntries = useMemo(() => {
    if (!claimModalData) return [];
    const set = new Set(claimModalData.entryIds);
    return schemeImeiEntries.filter(
      (se) =>
        set.has(se.id) &&
        se.supplierId === claimModalData.supplierId &&
        se.status === 'activated'
    );
  }, [claimModalData, schemeImeiEntries]);

  const modalSupplier = useMemo(
    () => suppliers.find((s) => s.id === claimModalData?.supplierId),
    [suppliers, claimModalData]
  );

  const modalTotalClaim = useMemo(
    () => +modalTargetEntries.reduce((s, e) => s + e.schemeAmount, 0).toFixed(2),
    [modalTargetEntries]
  );

  const handleConfirmClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimModalData || modalTargetEntries.length === 0) return;
    const res = settleSchemeClaim({
      supplierId: claimModalData.supplierId,
      entryIds: modalTargetEntries.map((x) => x.id),
      settlementMode,
      bankName: settlementMode === 'bank' ? selectedBank : undefined,
      claimDate,
      notes: claimNotes
    });
    if (res.ok && res.claim) {
      setFeedback({
        type: 'success',
        message: `Claim #${res.claim.claimNumber} settled (${fmt(res.claim.totalClaimAmount)}) with ${res.claim.supplierName} for ${res.claim.unitCount} unit(s).`
      });
      setClaimModalData(null);
      setSelectedIds([]);
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Failed to settle scheme claim.'
      });
    }
  };

  const handleConfirmEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollBillId) return;
    const pct = parseFloat(enrollPercent);
    const res = enrollPurchaseBillInScheme(enrollBillId, pct);
    if (res.ok) {
      setFeedback({
        type: 'success',
        message: `Enrolled ${res.count} smartphone IMEI(s) into the ${pct}% Brand Activation Scheme pool.`
      });
      setIsEnrollOpen(false);
      setEnrollBillId('');
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Could not enroll purchase bill.'
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
            <BadgePercent className="w-5 h-5 text-indigo-600" />
            <span>Brand Activation Scheme &amp; Claim Tracker</span>
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Track distributor activation margins (e.g. 4%) per IMEI — unactivated units carry forward automatically across months until activated &amp; claimed.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canManageScheme && enrollableBills.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEnrollBillId(enrollableBills[0]?.bill.id || '');
                setEnrollPercent('4');
                setIsEnrollOpen(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Enroll Past Purchase Bill</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 hover:bg-black/5 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3 Split Pool KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700">
              Earned / Claimable Pool (Activated)
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 tabular-nums mt-2">
            {fmt(stats.activatedAmt)}
          </div>
          <div className="text-xs text-[#475569] mt-1">
            <span className="font-mono font-semibold text-[#0F172A]">{stats.activatedCount}</span>{' '}
            activated unit(s) ready to settle with distributors
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700">
              Pending Activation Pool (Carry-Forward)
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600 tabular-nums mt-2">
            {fmt(stats.pendingAmt)}
          </div>
          <div className="text-xs text-[#475569] mt-1">
            <span className="font-mono font-semibold text-[#0F172A]">{stats.pendingCount}</span>{' '}
            unit(s) waiting for SIM / brand activation
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-700">
              Settled / Claimed Scheme Income
            </span>
            <FileCheck2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-indigo-600 tabular-nums mt-2">
            {fmt(stats.claimedAmt)}
          </div>
          <div className="text-xs text-[#475569] mt-1">
            <span className="font-mono font-semibold text-[#0F172A]">{stats.claimedCount}</span>{' '}
            unit(s) settled across {schemeClaims.length} claim(s)
          </div>
        </div>
      </div>

      {/* Quick IMEI Activation Scanner Bar */}
      {canManageScheme && (
        <form
          onSubmit={handleScanActivate}
          className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] shrink-0">
            <Barcode className="w-4 h-4 text-indigo-600" />
            <span>Quick IMEI Activation:</span>
          </div>
          <div className="relative flex-1">
            <input
              type="text"
              value={scanImei}
              onChange={(e) => setScanImei(e.target.value)}
              placeholder="Scan or type IMEI 1 / IMEI 2 to mark phone Activated..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-[#475569] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#475569]" />
              Date
            </span>
            <input
              type="date"
              value={activationDate}
              onChange={(e) => setActivationDate(e.target.value)}
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={!scanImei.trim()}
            className="w-full md:w-auto px-4 py-2 min-h-[44px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            Mark Activated
          </button>
        </form>
      )}

      {/* Distributor Ready-to-Claim Strip */}
      {distributorClaimPools.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ready to Claim by Distributor</span>
            </h3>
            <span className="text-[11px] text-[#475569]">
              Click to credit Distributor Ledger or record Cash/Bank receipt
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {distributorClaimPools.map((pool) => (
              <div
                key={pool.supplierId}
                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#0F172A] truncate">
                    {pool.supplierName}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                    {pool.entries.length} unit(s) · {pool.brands.join(', ')}
                  </div>
                  <div className="font-mono font-bold text-sm text-emerald-600 tabular-nums mt-1">
                    {fmt(pool.totalAmount)}
                  </div>
                </div>
                {canManageScheme && (
                  <button
                    type="button"
                    onClick={() =>
                      openClaimModalFor(
                        pool.supplierId,
                        pool.entries.map((e) => e.id)
                      )
                    }
                    className="px-3 py-2 min-h-[44px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    Claim / Settle
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('pool')}
            className={`px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'pool'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            IMEI Activation Pool ({schemeImeiEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('claims')}
            className={`px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'claims'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Claim Settlement History ({schemeClaims.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'backup'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>Monthly {monthlyBackupConfig.rebatePercent}% Backup / Rebate</span>
            {monthlyBackupCalc.status === 'ready' && (
              <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                Ready
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: IMEI ACTIVATION POOL */}
      {activeTab === 'pool' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[210px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search IMEI, model, bill #..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Distributors</option>
                {distinctSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Brands</option>
                {distinctBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Activation Months</option>
                {distinctMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg self-start lg:self-auto overflow-x-auto max-w-full">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'activated', label: 'Activated' },
                  { id: 'claimed', label: 'Settled' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bulk Action Bar */}
          {canManageScheme && selectedIds.length > 0 && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-indigo-900">
                {selectedIds.length} unit(s) selected
                {selectedPendingIds.length > 0 && ` · ${selectedPendingIds.length} Pending`}
                {selectedActivatedEntries.length > 0 &&
                  ` · ${selectedActivatedEntries.length} Activated (${fmt(
                    selectedActivatedEntries.reduce((s, e) => s + e.schemeAmount, 0)
                  )})`}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedPendingIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkActivate}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    Mark {selectedPendingIds.length} Activated
                  </button>
                )}

                {selectedActivatedEntries.length > 0 && (
                  <>
                    {selectedActivatedSupplierIds.length === 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          openClaimModalFor(
                            selectedActivatedSupplierIds[0],
                            selectedActivatedEntries.map((e) => e.id)
                          )
                        }
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Claim / Settle Selected ({selectedActivatedEntries.length})
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-800 bg-amber-100 px-2.5 py-1 rounded-md">
                        Select activated units from 1 distributor to claim together
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={handleBulkRevert}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                    >
                      Revert to Pending
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 rounded-lg"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-sm overflow-hidden">
            {filteredEntries.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <BadgePercent className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-[#0F172A]">
                  No Scheme IMEIs Found
                </div>
                <p className="text-xs text-[#475569] max-w-md mx-auto">
                  Enable &ldquo;Wholesale Brand Activation Scheme&rdquo; when saving a Purchase Bill, or click &ldquo;Enroll Past Purchase Bill&rdquo; above to track activation margins on existing bills.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (IMEI Activation Pool) */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {filteredEntries.map((entry) => {
                    const isSelected = selectedIds.includes(entry.id);
                    return (
                      <div
                        key={entry.id}
                        className={`p-3.5 space-y-2.5 ${isSelected ? 'bg-indigo-50/40' : ''}`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            disabled={entry.status === 'claimed'}
                            checked={isSelected}
                            onChange={() => handleToggleOne(entry.id)}
                            aria-label={`Select IMEI ${entry.imei1}`}
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0F172A]">
                                  {entry.brand} {entry.modelName}
                                </div>
                                <div className="text-[11px] text-[#475569]">
                                  {entry.variant}
                                  {entry.color ? ` · ${entry.color}` : ''}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
                                  {fmt(entry.schemeAmount)}
                                </div>
                                <div className="text-[10px] font-mono font-semibold text-indigo-700">
                                  {entry.schemePercent}% of {fmt(entry.unitCostPrice)}
                                </div>
                              </div>
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded">
                                {entry.imei1}
                              </span>
                              <span className="text-[#475569] truncate">
                                {entry.supplierName} · #{entry.purchaseBillNumber}
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                              <div>
                                {entry.status === 'pending' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
                                    <Clock className="w-3 h-3" />
                                    Pending Activation
                                  </span>
                                )}
                                {entry.status === 'activated' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Activated · {entry.activatedDate}
                                  </span>
                                )}
                                {entry.status === 'claimed' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-semibold">
                                    <FileCheck2 className="w-3 h-3" />
                                    Settled · {entry.claimedDate}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {canManageScheme && entry.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = activateSchemeImeis([entry.id], activationDate);
                                      if (res.ok) {
                                        setFeedback({
                                          type: 'success',
                                          message: `Activated IMEI ${entry.imei1} (${fmt(entry.schemeAmount)} claimable).`
                                        });
                                      }
                                    }}
                                    className="px-3 min-h-[40px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    Activate
                                  </button>
                                )}
                                {canManageScheme && entry.status === 'activated' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openClaimModalFor(entry.supplierId, [entry.id])}
                                      className="px-3 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors"
                                    >
                                      Claim
                                    </button>
                                    <button
                                      type="button"
                                      title="Revert to Pending"
                                      onClick={() => revertSchemeImeisToPending([entry.id])}
                                      className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (IMEI Activation Pool) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                        <th className="py-3 px-3 w-9">
                          <input
                            type="checkbox"
                            checked={
                              filteredEntries.some((se) => se.status !== 'claimed') &&
                              filteredEntries
                                .filter((se) => se.status !== 'claimed')
                                .every((se) => selectedIds.includes(se.id))
                            }
                            onChange={handleToggleSelectAllVisible}
                            aria-label="Select all visible scheme IMEIs"
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </th>
                        <th className="py-3 px-3 font-semibold">Device Model</th>
                        <th className="py-3 px-3 font-semibold">IMEI</th>
                        <th className="py-3 px-3 font-semibold">Distributor &amp; Bill</th>
                        <th className="py-3 px-3 font-semibold text-right">Purchase Cost</th>
                        <th className="py-3 px-3 font-semibold text-center">Scheme %</th>
                        <th className="py-3 px-3 font-semibold text-right">Scheme Amt</th>
                        <th className="py-3 px-3 font-semibold">Status &amp; Date</th>
                        <th className="py-3 px-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredEntries.map((entry) => {
                        const isSelected = selectedIds.includes(entry.id);
                        return (
                          <tr
                            key={entry.id}
                            className={`hover:bg-slate-50 transition-colors ${
                              isSelected ? 'bg-indigo-50/40' : ''
                            }`}
                          >
                            <td className="py-3 px-3">
                              <input
                                type="checkbox"
                                disabled={entry.status === 'claimed'}
                                checked={isSelected}
                                onChange={() => handleToggleOne(entry.id)}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-[#0F172A]">
                                {entry.brand} {entry.modelName}
                              </div>
                              <div className="text-[11px] text-[#475569]">
                                {entry.variant}
                                {entry.color ? ` · ${entry.color}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#0F172A]">
                              <div>{entry.imei1}</div>
                              {entry.imei2 && (
                                <div className="text-[10px] text-[#475569]">{entry.imei2}</div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-[#0F172A]">{entry.supplierName}</div>
                              <div className="text-[11px] text-[#475569] font-mono">
                                #{entry.purchaseBillNumber} · {entry.purchaseDate}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                              {fmt(entry.unitCostPrice)}
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-semibold text-indigo-700">
                              {entry.schemePercent}%
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                              {fmt(entry.schemeAmount)}
                            </td>
                            <td className="py-3 px-3">
                              {entry.status === 'pending' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold whitespace-nowrap">
                                  <Clock className="w-3 h-3" />
                                  Pending Activation
                                </span>
                              )}
                              {entry.status === 'activated' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold whitespace-nowrap">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Activated
                                  </span>
                                  <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                    {entry.activatedDate}
                                  </div>
                                </div>
                              )}
                              {entry.status === 'claimed' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-semibold whitespace-nowrap">
                                    <FileCheck2 className="w-3 h-3" />
                                    Claim Settled
                                  </span>
                                  <div className="text-[10px] font-mono text-[#475569] mt-0.5">
                                    {entry.claimedDate}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              {canManageScheme && entry.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = activateSchemeImeis([entry.id], activationDate);
                                    if (res.ok) {
                                      setFeedback({
                                        type: 'success',
                                        message: `Activated IMEI ${entry.imei1} (${fmt(entry.schemeAmount)} claimable).`
                                      });
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap"
                                >
                                  Activate
                                </button>
                              )}
                              {canManageScheme && entry.status === 'activated' && (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openClaimModalFor(entry.supplierId, [entry.id])}
                                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap"
                                  >
                                    Claim
                                  </button>
                                  <button
                                    type="button"
                                    title="Revert to Pending"
                                    onClick={() => revertSchemeImeisToPending([entry.id])}
                                    className="p-1 text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                              {entry.status === 'claimed' && (
                                <span className="text-[11px] font-mono text-[#475569]">Settled</span>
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
        </div>
      )}

      {/* TAB 2: CLAIM SETTLEMENT HISTORY */}
      {activeTab === 'claims' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-sm overflow-hidden">
          {schemeClaims.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileCheck2 className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-[#0F172A]">No Claims Settled Yet</div>
              <p className="text-xs text-[#475569]">
                Once activated IMEIs are claimed with a distributor, the full audit trail appears here.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card List (Claims History) */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {schemeClaims.map((claim) => (
                  <div key={claim.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-indigo-700">
                            {claim.claimNumber}
                          </span>
                          <span className="font-mono text-[11px] text-[#475569]">{claim.date}</span>
                        </div>
                        <div className="text-xs font-bold text-[#0F172A] mt-0.5">
                          {claim.supplierName}
                        </div>
                        {claim.brandSummary && (
                          <div className="text-[11px] text-[#475569]">{claim.brandSummary}</div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-emerald-600 tabular-nums">
                          +{fmt(claim.totalClaimAmount)}
                        </div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold mt-0.5">
                          {claim.settlementMode === 'khata'
                            ? 'Ledger Credit'
                            : claim.settlementMode === 'cash'
                            ? 'Cash in Hand'
                            : claim.bankName || 'Bank / Wallet'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="font-semibold text-[#0F172A] mr-1">
                        {claim.unitCount} unit(s):
                      </span>
                      {claim.imeis.slice(0, 3).map((im) => (
                        <span
                          key={im}
                          className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded font-mono text-[#475569]"
                        >
                          {im}
                        </span>
                      ))}
                      {claim.imeis.length > 3 && (
                        <span className="text-[#475569] font-mono">
                          +{claim.imeis.length - 3} more
                        </span>
                      )}
                    </div>
                    {claim.notes && (
                      <div className="text-[11px] text-[#475569]">{claim.notes}</div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table (Claims History) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Claim #</th>
                      <th className="py-3 px-4 font-semibold">Distributor</th>
                      <th className="py-3 px-4 font-semibold">Units &amp; IMEIs</th>
                      <th className="py-3 px-4 font-semibold">Settlement Mode</th>
                      <th className="py-3 px-4 font-semibold text-right">Claim Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {schemeClaims.map((claim) => (
                      <tr key={claim.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                          {claim.date}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {claim.claimNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{claim.supplierName}</div>
                          {claim.brandSummary && (
                            <div className="text-[11px] text-[#475569]">{claim.brandSummary}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">
                            {claim.unitCount} unit(s)
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {claim.imeis.slice(0, 4).map((im) => (
                              <span
                                key={im}
                                className="px-1.5 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded font-mono text-[10px] text-[#475569]"
                              >
                                {im}
                              </span>
                            ))}
                            {claim.imeis.length > 4 && (
                              <span className="text-[10px] text-[#475569] font-mono">
                                +{claim.imeis.length - 4} more
                              </span>
                            )}
                          </div>
                          {claim.notes && (
                            <div className="text-[11px] text-[#475569] mt-1">{claim.notes}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                            {claim.settlementMode === 'khata'
                              ? 'Distributor Ledger Credit'
                              : claim.settlementMode === 'cash'
                              ? 'Cash in Hand'
                              : claim.bankName || 'Bank / Wallet'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                          +{fmt(claim.totalClaimAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: MONTHLY 2% SALES / ITEM BACKUP (REBATE) TRACKER */}
      {activeTab === 'backup' && (
        <div className="space-y-5">
          {/* Month Picker, Status & Action Header */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#475569] mb-1">
                  Select Rebate Month
                </label>
                <input
                  type="month"
                  value={backupMonth}
                  onChange={(e) => setBackupMonth(e.target.value || currentMonthStr)}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-[#0F172A] focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase text-[#475569] mb-1">
                  Month Rebate Status
                </div>
                {monthlyBackupCalc.status === 'settled' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Settled ({fmt(monthlyBackupCalc.settledAmount)})
                    </span>
                  </span>
                )}
                {monthlyBackupCalc.status === 'ready' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>Ready to Claim (Month Completed)</span>
                  </span>
                )}
                {monthlyBackupCalc.status === 'accruing' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Accruing (In-Month)</span>
                  </span>
                )}
                {monthlyBackupCalc.status === 'empty' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-[#E2E8F0] text-[#475569] text-xs font-semibold">
                    <span>No Eligible Sales in {backupMonth}</span>
                  </span>
                )}
              </div>

              <div className="hidden sm:block pl-3 border-l border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-[#475569]">Active Rule</div>
                <div className="text-xs font-semibold text-[#0F172A] mt-0.5">
                  <span className="font-mono text-indigo-700">{monthlyBackupCalc.pct}%</span> on{' '}
                  {monthlyBackupCalc.scopeSummary}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              {canManageScheme && (
                <button
                  type="button"
                  onClick={() => setIsBackupConfigOpen((p) => !p)}
                  className="px-3 py-2 min-h-[44px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{isBackupConfigOpen ? 'Hide Rebate Rules' : 'Configure % & Scope'}</span>
                </button>
              )}

              {canManageScheme && (
                <button
                  type="button"
                  disabled={monthlyBackupCalc.calculatedBackupAmount <= 0}
                  onClick={() => {
                    setBackupSupplierId(
                      monthlyBackupConfig.defaultSupplierId || suppliers[0]?.id || ''
                    );
                    setBackupSettleMode('khata');
                    setBackupSettleBank(bankAccounts[0]?.accountName || 'EasyPaisa');
                    setBackupSettleDate(todayStr);
                    setBackupSettleAmount(String(monthlyBackupCalc.calculatedBackupAmount));
                    setBackupSettleNotes(
                      `${monthlyBackupCalc.pct}% Monthly Backup Rebate for ${backupMonth}`
                    );
                    setIsBackupSettleOpen(true);
                  }}
                  className="px-4 py-2 min-h-[44px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Settle / Post {monthlyBackupCalc.pct}% Backup to Ledger
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Configurable Rebate Rule Panel */}
          {isBackupConfigOpen && canManageScheme && (
            <div className="bg-white border border-indigo-200 rounded-xl p-5 shadow-sm space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Monthly Backup / Rebate Rule Configuration
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBackupConfigOpen(false)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Done
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-[#475569] mb-1">
                    Backup / Rebate Percentage (%)
                  </label>
                  <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      value={monthlyBackupConfig.rebatePercent}
                      onChange={(e) =>
                        updateMonthlyBackupConfig({
                          rebatePercent: Math.max(0, parseFloat(e.target.value) || 0)
                        })
                      }
                      className="w-full bg-transparent font-mono font-bold text-[#0F172A] focus:outline-none tabular-nums"
                    />
                    <span className="font-mono font-bold text-[#475569]">%</span>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">
                    Rebate Calculation Scope
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <button
                      type="button"
                      onClick={() => updateMonthlyBackupConfig({ scope: 'total_net_sales' })}
                      className={`py-1.5 px-2 rounded-md font-semibold transition-colors ${
                        monthlyBackupConfig.scope === 'total_net_sales'
                          ? 'bg-indigo-600 text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Total Net Sales
                    </button>
                    <button
                      type="button"
                      onClick={() => updateMonthlyBackupConfig({ scope: 'filtered' })}
                      className={`py-1.5 px-2 rounded-md font-semibold transition-colors ${
                        monthlyBackupConfig.scope === 'filtered'
                          ? 'bg-indigo-600 text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Brands / Items
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#475569] mb-1">
                    Default Company / Distributor Ledger
                  </label>
                  <select
                    value={monthlyBackupConfig.defaultSupplierId || ''}
                    onChange={(e) =>
                      updateMonthlyBackupConfig({
                        defaultSupplierId: e.target.value || undefined
                      })
                    }
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="">-- Select Default Company Account --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {monthlyBackupConfig.scope === 'filtered' && (
                <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
                  <div>
                    <div className="font-semibold text-[#0F172A] mb-1.5">
                      Eligible Brands (leave all unchecked to allow any brand)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableBackupBrands.map((b) => {
                        const active = monthlyBackupConfig.eligibleBrands.includes(b);
                        return (
                          <button
                            key={b}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? monthlyBackupConfig.eligibleBrands.filter((x) => x !== b)
                                : [...monthlyBackupConfig.eligibleBrands, b];
                              updateMonthlyBackupConfig({ eligibleBrands: next });
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {b}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <div className="font-semibold text-[#0F172A] mb-1.5">
                        Eligible Categories (leave unchecked to allow all)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            'mobile_phone',
                            'home_appliance',
                            'ev_bike',
                            'accessory'
                          ] as ProductCategory[]
                        ).map((cat) => {
                          const checked =
                            monthlyBackupConfig.eligibleCategories.includes(cat);
                          return (
                            <label
                              key={cat}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? monthlyBackupConfig.eligibleCategories.filter(
                                        (x) => x !== cat
                                      )
                                    : [...monthlyBackupConfig.eligibleCategories, cat];
                                  updateMonthlyBackupConfig({ eligibleCategories: next });
                                }}
                                className="rounded border-slate-300 text-indigo-600"
                              />
                              <span className="text-[11px] font-semibold text-[#0F172A]">
                                {PRODUCT_CATEGORY_META[cat].label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#0F172A] mb-1.5">
                        Item Keywords (Optional, comma-separated)
                      </label>
                      <input
                        type="text"
                        value={monthlyBackupConfig.eligibleKeywords || ''}
                        onChange={(e) =>
                          updateMonthlyBackupConfig({ eligibleKeywords: e.target.value })
                        }
                        placeholder="e.g. Itel Home, LED TV, Fan"
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Monthly KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-[#475569]">
                Eligible Net Sales ({backupMonth})
              </div>
              <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1.5">
                {fmt(monthlyBackupCalc.netEligibleSales)}
              </div>
              <div className="text-[11px] text-[#475569] mt-1 font-mono tabular-nums">
                Gross {fmt(monthlyBackupCalc.grossEligibleSales)} − Returns{' '}
                {fmt(monthlyBackupCalc.eligibleReturns)}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-[#475569]">
                Eligible Units Sold ({backupMonth})
              </div>
              <div className="text-xl font-bold font-mono text-indigo-700 tabular-nums mt-1.5">
                {monthlyBackupCalc.eligibleUnitsCount}
              </div>
              <div className="text-[11px] text-[#475569] mt-1">
                Net units after sale returns
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-emerald-700">
                Accrued {monthlyBackupCalc.pct}% Backup Earned
              </div>
              <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1.5">
                {fmt(monthlyBackupCalc.calculatedBackupAmount)}
              </div>
              <div className="text-[11px] text-[#475569] mt-1">
                {monthlyBackupCalc.status === 'settled'
                  ? `Settled: ${fmt(monthlyBackupCalc.settledAmount)}`
                  : monthlyBackupCalc.status === 'ready'
                  ? 'Month ended — ready to post to Ledger'
                  : 'Accruing live with each sale'}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-indigo-700">
                All-Time Settled Backup Rebates
              </div>
              <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1.5">
                {fmt(totalSettledBackupAmount)}
              </div>
              <div className="text-[11px] text-[#475569] mt-1">
                Across {monthlyBackupClaims.length} monthly settlement(s)
              </div>
            </div>
          </div>

          {/* Settled Monthly Backup Claim History */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A]">
                Monthly Backup / Rebate Settlement History ({monthlyBackupClaims.length})
              </span>
              <span className="text-[11px] text-[#475569]">
                Posted directly to Company Ledger or Cash/Bank Book
              </span>
            </div>

            {monthlyBackupClaims.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Percent className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-[#0F172A]">
                  No Monthly Backup Rebates Settled Yet
                </div>
                <p className="text-xs text-[#475569] max-w-md mx-auto">
                  Select a month above and click &ldquo;Settle / Post {monthlyBackupCalc.pct}% Backup to Ledger&rdquo; at month-end to credit the rebate to your Company / Supplier Ledger or Cash/Bank Book.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (Monthly Backup Rebate History) */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {monthlyBackupClaims.map((rec) => (
                    <div key={rec.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-xs text-indigo-700">
                            {rec.claimNumber} · {rec.month} ({rec.rebatePercent}%)
                          </div>
                          <div className="text-xs font-bold text-[#0F172A] mt-0.5">
                            {rec.supplierName}
                          </div>
                          <div className="text-[11px] font-mono text-[#475569]">
                            Settled: {rec.date}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-sm text-emerald-600 tabular-nums">
                            +{fmt(rec.claimAmount)}
                          </div>
                          <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold mt-0.5">
                            {rec.settlementMode === 'khata'
                              ? 'Ledger Credit'
                              : rec.settlementMode === 'cash'
                              ? 'Cash in Hand'
                              : rec.bankName || 'Bank'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                        <div className="min-w-0 text-[11px] text-[#475569] truncate">
                          {rec.scopeSummary} · Net {fmt(rec.netEligibleSales)} ({rec.eligibleUnitsCount} units)
                        </div>
                        {canManageScheme && (
                          <button
                            type="button"
                            onClick={() => setDeleteBackupTarget(rec)}
                            title="Reverse & Delete Backup Settlement"
                            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-rose-600 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (Monthly Backup Rebate History) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Claim # / Month</th>
                        <th className="py-3 px-4 font-semibold">Settled Date</th>
                        <th className="py-3 px-4 font-semibold">Company / Supplier</th>
                        <th className="py-3 px-4 font-semibold">Scope &amp; Volume</th>
                        <th className="py-3 px-4 font-semibold">Settlement</th>
                        <th className="py-3 px-4 font-semibold text-right">Rebate Amount</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {monthlyBackupClaims.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-indigo-700">
                              {rec.claimNumber}
                            </div>
                            <div className="text-[11px] font-mono text-[#475569]">
                              Month: {rec.month} ({rec.rebatePercent}%)
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[#475569] whitespace-nowrap">
                            {rec.date}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#0F172A]">
                            {rec.supplierName}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="text-[11px] text-[#0F172A] truncate">
                              {rec.scopeSummary}
                            </div>
                            <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                              Net Sales {fmt(rec.netEligibleSales)} · {rec.eligibleUnitsCount} units
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                              {rec.settlementMode === 'khata'
                                ? 'Company Ledger Credit'
                                : rec.settlementMode === 'cash'
                                ? 'Cash in Hand'
                                : rec.bankName || 'Bank'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                            +{fmt(rec.claimAmount)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canManageScheme && (
                              <button
                                type="button"
                                onClick={() => setDeleteBackupTarget(rec)}
                                title="Reverse & Delete Backup Settlement"
                                className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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

      {/* SETTLE SCHEME CLAIM MODAL */}
      {claimModalData && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleConfirmClaim}
            className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] flex flex-col pb-safe shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Claim / Settle Activation Scheme
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Post earned activation claim to Distributor Ledger or Cash &amp; Bank Book
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimModalData(null)}
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-[#475569]">Distributor / Supplier</div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {modalSupplier?.name || modalTargetEntries[0]?.supplierName}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-0.5">
                    {modalTargetEntries.length} activated unit(s)
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-emerald-700 font-semibold">Total Claim Amount</div>
                  <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums">
                    {fmt(modalTotalClaim)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  IMEIs Included ({modalTargetEntries.length})
                </label>
                <div className="max-h-24 overflow-y-auto p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex flex-wrap gap-1.5">
                  {modalTargetEntries.map((item) => (
                    <span
                      key={item.id}
                      className="px-2 py-0.5 bg-white border border-[#E2E8F0] rounded font-mono text-[10px] text-[#0F172A]"
                    >
                      {item.modelName} · {item.imei1} ({fmt(item.schemeAmount)})
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                  Settlement Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSettlementMode('khata')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      settlementMode === 'khata'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Distributor Ledger</div>
                    <div className="text-[10px] opacity-80">Reduce Payable</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettlementMode('cash')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      settlementMode === 'cash'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                    }`}
                  >
                    <Banknote className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Cash in Hand</div>
                    <div className="text-[10px] opacity-80">Direct Cash In</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettlementMode('bank')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      settlementMode === 'bank'
                        ? 'bg-sky-50 border-sky-500 text-sky-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                    }`}
                  >
                    <Wallet className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Bank / Wallet</div>
                    <div className="text-[10px] opacity-80">Direct Bank In</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Claim Settlement Date
                  </label>
                  <input
                    type="date"
                    required
                    value={claimDate}
                    onChange={(e) => setClaimDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                {settlementMode === 'bank' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Bank / Mobile Wallet Account
                    </label>
                    <select
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    >
                      {bankWalletOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Reference / Distributor Credit Note # (Optional)
                </label>
                <input
                  type="text"
                  value={claimNotes}
                  onChange={(e) => setClaimNotes(e.target.value)}
                  placeholder="e.g. Nov 2026 Vivo Activation CN-992"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setClaimModalData(null)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modalTargetEntries.length === 0}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
              >
                Confirm Claim ({fmt(modalTotalClaim)})
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ENROLL PAST PURCHASE BILL MODAL */}
      {isEnrollOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleConfirmEnroll}
            className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] flex flex-col pb-safe shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Enroll Purchase Bill in Scheme
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Add un-enrolled smartphone IMEIs from a past bill into tracking
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEnrollOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Select Purchase Bill
                </label>
                <select
                  value={enrollBillId}
                  onChange={(e) => setEnrollBillId(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  {enrollableBills.map(({ bill, eligibleUnits }) => (
                    <option key={bill.id} value={bill.id}>
                      #{bill.billNumber} · {bill.supplierName} ({bill.date}) — {eligibleUnits} IMEI(s)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Activation Scheme %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="50"
                  required
                  value={enrollPercent}
                  onChange={(e) => setEnrollPercent(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              {(() => {
                const chosen = enrollableBills.find((x) => x.bill.id === enrollBillId);
                const pct = parseFloat(enrollPercent) || 0;
                if (!chosen) return null;
                return (
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg flex items-center justify-between">
                    <span className="text-indigo-900 font-medium">
                      {chosen.eligibleUnits} unit(s) eligible
                    </span>
                    <span className="font-mono font-bold text-indigo-700">
                      Est. Pool: {fmt((chosen.eligibleCost * pct) / 100)}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsEnrollOpen(false)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!enrollBillId}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
              >
                Enroll IMEIs
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SETTLE MONTHLY BACKUP / REBATE MODAL */}
      {isBackupSettleOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(backupSettleAmount) || 0;
              const res = settleMonthlyBackupRebate({
                month: backupMonth,
                supplierId: backupSupplierId,
                rebatePercent: monthlyBackupCalc.pct,
                scope: monthlyBackupConfig.scope,
                scopeSummary: monthlyBackupCalc.scopeSummary,
                grossEligibleSales: monthlyBackupCalc.grossEligibleSales,
                eligibleReturns: monthlyBackupCalc.eligibleReturns,
                netEligibleSales: monthlyBackupCalc.netEligibleSales,
                eligibleUnitsCount: monthlyBackupCalc.eligibleUnitsCount,
                claimAmount: amt,
                settlementMode: backupSettleMode,
                bankName: backupSettleMode === 'bank' ? backupSettleBank : undefined,
                claimDate: backupSettleDate,
                notes: backupSettleNotes
              });
              if (res.ok && res.claim) {
                setFeedback({
                  type: 'success',
                  message: `Posted Monthly Backup #${res.claim.claimNumber} (${fmt(
                    res.claim.claimAmount
                  )}) to ${res.claim.supplierName}.`
                });
                setIsBackupSettleOpen(false);
              } else {
                setFeedback({
                  type: 'error',
                  message: res.error || 'Failed to settle monthly backup rebate.'
                });
              }
            }}
            className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] flex flex-col pb-safe shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Settle Monthly {monthlyBackupCalc.pct}% Backup / Rebate ({backupMonth})
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Post accrued monthly rebate to Company Ledger or Cash/Bank Book
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBackupSettleOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {monthlyBackupCalc.monthClaims.length > 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px]">
                  Note: {fmt(monthlyBackupCalc.settledAmount)} has already been settled for{' '}
                  <strong>{backupMonth}</strong>. Confirm only if posting an additional/adjusted rebate.
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Company / Distributor Ledger Account *
                </label>
                <select
                  value={backupSupplierId}
                  onChange={(e) => setBackupSupplierId(e.target.value)}
                  required
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="">-- Select Company / Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                  Settlement Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setBackupSettleMode('khata')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      backupSettleMode === 'khata'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    <Building2 className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Company Ledger</div>
                    <div className="text-[10px] opacity-80">Reduce Payable</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBackupSettleMode('cash')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      backupSettleMode === 'cash'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    <Banknote className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Cash in Hand</div>
                    <div className="text-[10px] opacity-80">Direct Cash In</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBackupSettleMode('bank')}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      backupSettleMode === 'bank'
                        ? 'bg-sky-50 border-sky-500 text-sky-800'
                        : 'bg-white border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    <Wallet className="w-4 h-4 mb-1" />
                    <div className="font-bold text-[11px]">Bank / Wallet</div>
                    <div className="text-[10px] opacity-80">Direct Bank In</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Rebate Amount ({cur}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={backupSettleAmount}
                    onChange={(e) => setBackupSettleAmount(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Settlement Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={backupSettleDate}
                    onChange={(e) => setBackupSettleDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A]"
                  />
                </div>
              </div>

              {backupSettleMode === 'bank' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Bank / Wallet Account
                  </label>
                  <select
                    value={backupSettleBank}
                    onChange={(e) => setBackupSettleBank(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                  >
                    {bankWalletOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Reference / Credit Note # (Optional)
                </label>
                <input
                  type="text"
                  value={backupSettleNotes}
                  onChange={(e) => setBackupSettleNotes(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsBackupSettleOpen(false)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!backupSupplierId || (parseFloat(backupSettleAmount) || 0) <= 0}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 rounded-lg shadow-sm"
              >
                Post Backup Rebate
              </button>
            </div>
          </form>
        </div>
      )}

      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteBackupTarget)}
        title="Reverse Monthly Backup Settlement"
        itemLabel={
          deleteBackupTarget
            ? `${deleteBackupTarget.claimNumber} (${deleteBackupTarget.month} · ${deleteBackupTarget.supplierName})`
            : ''
        }
        warningText="Reversing this monthly backup settlement safely removes the linked Ledger credit or Cash/Bank entry."
        onCancel={() => setDeleteBackupTarget(null)}
        onConfirm={() => {
          if (deleteBackupTarget) {
            const res = deleteMonthlyBackupClaim(deleteBackupTarget.id);
            setFeedback(
              res.ok
                ? {
                    type: 'success',
                    message: `Reversed Monthly Backup Claim #${deleteBackupTarget.claimNumber}.`
                  }
                : { type: 'error', message: res.error || 'Could not reverse backup claim.' }
            );
          }
          setDeleteBackupTarget(null);
        }}
      />
    </div>
  );
};
