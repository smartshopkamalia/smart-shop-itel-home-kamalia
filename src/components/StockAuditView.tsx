import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Barcode,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Printer,
  Download,
  Save,
  History,
  Trash2,
  Eye,
  X,
  Plus,
  ShieldCheck,
  Search,
  Lock
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  AuditItemClassification,
  ProductCategory,
  StockAuditBatchRow,
  StockAuditSessionRecord,
  StockAuditUnlistedBatchRow,
  StockAuditUnitRow
} from '../types/inventory';
import {
  ALL_PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_META,
  getDeviceIdentifiers,
  resolveAccessoryCategory,
  resolveDeviceCategory
} from '../utils/categoryHelpers';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface StockAuditViewProps {
  onBackToInventory?: () => void;
}

export const StockAuditView: React.FC<StockAuditViewProps> = ({ onBackToInventory }) => {
  const {
    devices,
    accessories,
    customBrands,
    stockAudits,
    saveStockAuditSession,
    postStockAuditAdjustment,
    deleteStockAuditSession,
    shopSettings,
    hasPermission
  } = useInventory();

  const canEditInventory = hasPermission('editInventory');
  const canViewCost = hasPermission('viewCostAndProfit');
  const canDelete = hasPermission('editDeleteRecords') || hasPermission('editInventory');

  const todayStr = new Date().toISOString().split('T')[0];
  const cur = shopSettings.currencySymbol;

  const [subTab, setSubTab] = useState<'session' | 'history'>('session');

  // Audit Scope
  const [auditDate, setAuditDate] = useState<string>(todayStr);
  const [scopeCategory, setScopeCategory] = useState<'ALL' | ProductCategory>('ALL');
  const [scopeBrand, setScopeBrand] = useState<string>('ALL');
  const [auditTitle, setAuditTitle] = useState<string>('Full Physical Stock Count');
  const [auditNotes, setAuditNotes] = useState<string>('');

  // Scanning & Counting State
  const [scanInput, setScanInput] = useState<string>('');
  const [bulkPasteInput, setBulkPasteInput] = useState<string>('');
  const [showBulkPaste, setShowBulkPaste] = useState<boolean>(false);
  const [scanToast, setScanToast] = useState<{
    type: 'matched' | 'excess' | 'info' | 'error';
    message: string;
  } | null>(null);

  // Scanned identifiers (lowercased primary keys) & unlisted entries
  const [foundDeviceIds, setFoundDeviceIds] = useState<string[]>([]);
  const [excessUnitScans, setExcessUnitScans] = useState<StockAuditUnitRow[]>([]);

  // Batch counts keyed by accessory.id
  const [batchCountInputs, setBatchCountInputs] = useState<Record<string, string>>({});
  const [unlistedBatchRows, setUnlistedBatchRows] = useState<StockAuditUnlistedBatchRow[]>([]);

  // New unlisted batch item inputs
  const [unlistedName, setUnlistedName] = useState('');
  const [unlistedCode, setUnlistedCode] = useState('');
  const [unlistedQty, setUnlistedQty] = useState('1');
  const [unlistedCost, setUnlistedCost] = useState('0');
  const [unlistedRetail, setUnlistedRetail] = useState('0');

  // Filter & Search within Reconciliation View
  const [classFilter, setClassFilter] = useState<'all' | AuditItemClassification>('all');
  const [tableSearch, setTableSearch] = useState<string>('');

  // Saved / History / Modals
  const [viewingAudit, setViewingAudit] = useState<StockAuditSessionRecord | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<StockAuditSessionRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StockAuditSessionRecord | null>(null);
  const [lastSavedAudit, setLastSavedAudit] = useState<StockAuditSessionRecord | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fmt = (n: number) => {
    const absVal = Math.abs(n).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return n < 0 ? `-${cur}${absVal}` : `${cur}${absVal}`;
  };

  const brandOptions = useMemo(() => {
    const set = new Set<string>(customBrands);
    devices.forEach((d) => {
      if (d.brand) set.add(d.brand);
    });
    accessories.forEach((a) => {
      if (a.brand) set.add(a.brand);
    });
    return Array.from(set).sort();
  }, [customBrands, devices, accessories]);

  // System Devices in Audit Scope (status === 'In Stock')
  const scopedSystemDevices = useMemo(() => {
    return devices.filter((d) => {
      if (d.status !== 'In Stock') return false;
      const cat = resolveDeviceCategory(d);
      if (scopeCategory !== 'ALL' && cat !== scopeCategory) return false;
      if (scopeBrand !== 'ALL' && d.brand.toLowerCase() !== scopeBrand.toLowerCase()) return false;
      return true;
    });
  }, [devices, scopeCategory, scopeBrand]);

  // System Batch Accessories/Appliances in Audit Scope
  const scopedSystemAccessories = useMemo(() => {
    return accessories.filter((a) => {
      const cat = resolveAccessoryCategory(a);
      if (scopeCategory !== 'ALL' && cat !== scopeCategory) return false;
      if (scopeBrand !== 'ALL' && (a.brand || '').toLowerCase() !== scopeBrand.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [accessories, scopeCategory, scopeBrand]);

  // Initialize batch counts when scope changes (preserve existing inputs for items still in scope)
  useEffect(() => {
    setBatchCountInputs((prev) => {
      const next: Record<string, string> = {};
      scopedSystemAccessories.forEach((acc) => {
        next[acc.id] = prev[acc.id] !== undefined ? prev[acc.id] : '0';
      });
      return next;
    });
  }, [scopedSystemAccessories]);

  const foundSet = useMemo(() => new Set(foundDeviceIds), [foundDeviceIds]);

  // Process a single scanned code (IMEI / Chassis / Serial / Accessory Barcode / SKU)
  const processScannedToken = (rawToken: string): 'matched' | 'excess' | 'batch' | 'duplicate' | 'empty' => {
    const clean = rawToken.trim();
    if (!clean) return 'empty';
    const lower = clean.toLowerCase();

    // 1. Check scoped In-Stock Serialized Devices
    const matchedInScope = scopedSystemDevices.find(
      (d) =>
        d.imei1.toLowerCase() === lower ||
        (d.imei2 && d.imei2.toLowerCase() === lower) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === lower) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === lower) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === lower) ||
        d.barcode.toLowerCase() === lower
    );

    if (matchedInScope) {
      if (foundSet.has(matchedInScope.id)) {
        return 'duplicate';
      }
      setFoundDeviceIds((prev) => (prev.includes(matchedInScope.id) ? prev : [...prev, matchedInScope.id]));
      return 'matched';
    }

    // 2. Check scoped Batch Accessories/Appliances by Barcode or SKU (+1 increment)
    const matchedAcc = scopedSystemAccessories.find(
      (a) => a.barcode.toLowerCase() === lower || a.sku.toLowerCase() === lower
    );
    if (matchedAcc) {
      setBatchCountInputs((prev) => {
        const curQty = Math.max(0, parseInt(prev[matchedAcc.id] || '0', 10) || 0);
        return { ...prev, [matchedAcc.id]: String(curQty + 1) };
      });
      return 'batch';
    }

    // 3. Check ALL devices in database (e.g., Sold, Audit Missing, Returned, or out-of-scope)
    const anyDevice = devices.find(
      (d) =>
        d.imei1.toLowerCase() === lower ||
        (d.imei2 && d.imei2.toLowerCase() === lower) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === lower) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === lower) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === lower) ||
        d.barcode.toLowerCase() === lower
    );

    const alreadyExcess = excessUnitScans.some(
      (u) =>
        u.identifier.toLowerCase() === lower ||
        (anyDevice && u.deviceId === anyDevice.id)
    );
    if (alreadyExcess) return 'duplicate';

    if (anyDevice) {
      const ids = getDeviceIdentifiers(anyDevice);
      const excessRow: StockAuditUnitRow = {
        id: `EXC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deviceId: anyDevice.id,
        productCategory: resolveDeviceCategory(anyDevice),
        brand: anyDevice.brand,
        modelName: anyDevice.modelName,
        variant: anyDevice.variant,
        color: anyDevice.color,
        identifier: ids.primaryValue,
        secondaryIdentifier: ids.secondaryValue,
        systemStatus: anyDevice.status,
        classification: 'excess',
        costPrice: anyDevice.purchaseCost,
        retailPrice: anyDevice.sellingPrice,
        shelfNote: `System status: ${anyDevice.status}`
      };
      setExcessUnitScans((prev) => [excessRow, ...prev]);
      return 'excess';
    }

    // 4. Completely Unlisted Identifier
    const unlistedRow: StockAuditUnitRow = {
      id: `UNL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productCategory:
        scopeCategory === 'ev_bike'
          ? 'ev_bike'
          : scopeCategory === 'home_appliance'
          ? 'home_appliance'
          : 'mobile_phone',
      brand: scopeBrand !== 'ALL' ? scopeBrand : 'Unlisted',
      modelName: 'Unlisted Physical Unit',
      variant: '',
      color: '',
      identifier: clean,
      systemStatus: 'Not in System',
      classification: 'excess',
      costPrice: 0,
      retailPrice: 0,
      shelfNote: 'Found physically — no system record'
    };
    setExcessUnitScans((prev) => [unlistedRow, ...prev]);
    return 'excess';
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = scanInput.trim();
    if (!token) return;
    const outcome = processScannedToken(token);
    if (outcome === 'matched') {
      setScanToast({
        type: 'matched',
        message: `Matched in System Stock: ${token}`
      });
    } else if (outcome === 'batch') {
      setScanToast({
        type: 'info',
        message: `Batch Item Scanned (+1 counted): ${token}`
      });
    } else if (outcome === 'excess') {
      setScanToast({
        type: 'excess',
        message: `Flagged as Unlisted / Excess: ${token}`
      });
    } else if (outcome === 'duplicate') {
      setScanToast({
        type: 'info',
        message: `Already scanned in this session: ${token}`
      });
    }
    setScanInput('');
  };

  const handleBulkPasteScan = () => {
    const tokens = bulkPasteInput
      .split(/[\n,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    let matched = 0;
    let excess = 0;
    let batch = 0;
    let dup = 0;

    // Deduplicate within bulk paste while preserving local tracking
    const localFound = new Set(foundDeviceIds);
    const localExcessIds = new Set(excessUnitScans.map((u) => u.identifier.toLowerCase()));
    const nextFoundIds: string[] = [];
    const nextExcessRows: StockAuditUnitRow[] = [];
    const batchDelta: Record<string, number> = {};

    tokens.forEach((raw) => {
      const lower = raw.toLowerCase();
      const matchedInScope = scopedSystemDevices.find(
        (d) =>
          d.imei1.toLowerCase() === lower ||
          (d.imei2 && d.imei2.toLowerCase() === lower) ||
          (d.chassisNumber && d.chassisNumber.toLowerCase() === lower) ||
          (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === lower) ||
          (d.serialNumber && d.serialNumber.toLowerCase() === lower) ||
          d.barcode.toLowerCase() === lower
      );

      if (matchedInScope) {
        if (localFound.has(matchedInScope.id)) {
          dup += 1;
        } else {
          localFound.add(matchedInScope.id);
          nextFoundIds.push(matchedInScope.id);
          matched += 1;
        }
        return;
      }

      const matchedAcc = scopedSystemAccessories.find(
        (a) => a.barcode.toLowerCase() === lower || a.sku.toLowerCase() === lower
      );
      if (matchedAcc) {
        batchDelta[matchedAcc.id] = (batchDelta[matchedAcc.id] || 0) + 1;
        batch += 1;
        return;
      }

      const anyDevice = devices.find(
        (d) =>
          d.imei1.toLowerCase() === lower ||
          (d.imei2 && d.imei2.toLowerCase() === lower) ||
          (d.chassisNumber && d.chassisNumber.toLowerCase() === lower) ||
          (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === lower) ||
          (d.serialNumber && d.serialNumber.toLowerCase() === lower) ||
          d.barcode.toLowerCase() === lower
      );

      if (localExcessIds.has(lower)) {
        dup += 1;
        return;
      }
      localExcessIds.add(lower);
      excess += 1;

      if (anyDevice) {
        const ids = getDeviceIdentifiers(anyDevice);
        nextExcessRows.push({
          id: `EXC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          deviceId: anyDevice.id,
          productCategory: resolveDeviceCategory(anyDevice),
          brand: anyDevice.brand,
          modelName: anyDevice.modelName,
          variant: anyDevice.variant,
          color: anyDevice.color,
          identifier: ids.primaryValue,
          secondaryIdentifier: ids.secondaryValue,
          systemStatus: anyDevice.status,
          classification: 'excess',
          costPrice: anyDevice.purchaseCost,
          retailPrice: anyDevice.sellingPrice,
          shelfNote: `System status: ${anyDevice.status}`
        });
      } else {
        nextExcessRows.push({
          id: `UNL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productCategory:
            scopeCategory === 'ev_bike'
              ? 'ev_bike'
              : scopeCategory === 'home_appliance'
              ? 'home_appliance'
              : 'mobile_phone',
          brand: scopeBrand !== 'ALL' ? scopeBrand : 'Unlisted',
          modelName: 'Unlisted Physical Unit',
          variant: '',
          color: '',
          identifier: raw,
          systemStatus: 'Not in System',
          classification: 'excess',
          costPrice: 0,
          retailPrice: 0,
          shelfNote: 'Found physically — no system record'
        });
      }
    });

    if (nextFoundIds.length > 0) {
      setFoundDeviceIds((prev) => [...prev, ...nextFoundIds]);
    }
    if (nextExcessRows.length > 0) {
      setExcessUnitScans((prev) => [...nextExcessRows, ...prev]);
    }
    if (Object.keys(batchDelta).length > 0) {
      setBatchCountInputs((prev) => {
        const updated = { ...prev };
        Object.entries(batchDelta).forEach(([accId, delta]) => {
          const curVal = Math.max(0, parseInt(updated[accId] || '0', 10) || 0);
          updated[accId] = String(curVal + delta);
        });
        return updated;
      });
    }

    setScanToast({
      type: excess > 0 ? 'excess' : 'matched',
      message: `Bulk Processed ${tokens.length} code(s): ${matched} matched unit(s), ${batch} batch scan(s), ${excess} excess/unlisted, ${dup} duplicate(s).`
    });
    setBulkPasteInput('');
    setShowBulkPaste(false);
  };

  const handleToggleUnitFound = (deviceId: string) => {
    setFoundDeviceIds((prev) =>
      prev.includes(deviceId) ? prev.filter((id) => id !== deviceId) : [...prev, deviceId]
    );
  };

  const handleMarkAllUnitsFound = () => {
    setFoundDeviceIds(scopedSystemDevices.map((d) => d.id));
  };

  const handlePrefillBatchMatched = () => {
    const next: Record<string, string> = {};
    scopedSystemAccessories.forEach((acc) => {
      next[acc.id] = String(acc.stockQuantity);
    });
    setBatchCountInputs(next);
  };

  const handleResetAuditSession = () => {
    setFoundDeviceIds([]);
    setExcessUnitScans([]);
    setUnlistedBatchRows([]);
    const next: Record<string, string> = {};
    scopedSystemAccessories.forEach((acc) => {
      next[acc.id] = '0';
    });
    setBatchCountInputs(next);
    setScanToast(null);
    setActionMessage(null);
    setLastSavedAudit(null);
  };

  const handleAddUnlistedBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlistedName.trim()) return;
    const qty = Math.max(1, parseInt(unlistedQty, 10) || 1);
    const cost = Math.max(0, parseFloat(unlistedCost) || 0);
    const retail = Math.max(0, parseFloat(unlistedRetail) || 0);
    setUnlistedBatchRows((prev) => [
      {
        id: `UBAT-${Date.now()}`,
        name: unlistedName.trim(),
        barcodeOrSku: unlistedCode.trim() || 'NO-SKU',
        countedQty: qty,
        estimatedCost: cost,
        estimatedRetail: retail
      },
      ...prev
    ]);
    setUnlistedName('');
    setUnlistedCode('');
    setUnlistedQty('1');
    setUnlistedCost('0');
    setUnlistedRetail('0');
  };

  // Build Unit Reconciliation Rows
  const unitRows: StockAuditUnitRow[] = useMemo(() => {
    const systemRows: StockAuditUnitRow[] = scopedSystemDevices.map((d) => {
      const ids = getDeviceIdentifiers(d);
      const isFound = foundSet.has(d.id);
      return {
        id: `UNIT-${d.id}`,
        deviceId: d.id,
        productCategory: resolveDeviceCategory(d),
        brand: d.brand,
        modelName: d.modelName,
        variant: d.variant,
        color: d.color,
        identifier: ids.primaryValue,
        secondaryIdentifier: ids.secondaryValue,
        systemStatus: d.status,
        classification: isFound ? 'matched' : 'missing',
        costPrice: d.purchaseCost,
        retailPrice: d.sellingPrice
      };
    });

    return [...excessUnitScans, ...systemRows];
  }, [scopedSystemDevices, foundSet, excessUnitScans]);

  // Build Batch Reconciliation Rows
  const batchRows: StockAuditBatchRow[] = useMemo(() => {
    return scopedSystemAccessories.map((acc) => {
      const countedQty = Math.max(0, parseInt(batchCountInputs[acc.id] || '0', 10) || 0);
      const varianceQty = countedQty - acc.stockQuantity;
      const classification: AuditItemClassification =
        varianceQty === 0 ? 'matched' : varianceQty < 0 ? 'missing' : 'excess';

      return {
        id: `BAT-${acc.id}`,
        accessoryId: acc.id,
        productCategory: resolveAccessoryCategory(acc),
        name: acc.name,
        brand: acc.brand || 'Generic',
        sku: acc.sku,
        barcode: acc.barcode,
        locationShelf: acc.locationShelf,
        systemQty: acc.stockQuantity,
        countedQty,
        varianceQty,
        classification,
        costPrice: acc.costPrice,
        retailPrice: acc.retailPrice
      };
    });
  }, [scopedSystemAccessories, batchCountInputs]);

  // Compute Reconciliation Summary
  const auditSummary = useMemo(() => {
    let systemUnitsCount = 0;
    let countedUnitsCount = 0;
    let matchedUnitsCount = 0;
    let missingUnitsCount = 0;
    let excessUnitsCount = 0;
    let shortageCostValue = 0;
    let shortageRetailValue = 0;
    let excessCostValue = 0;
    let excessRetailValue = 0;

    unitRows.forEach((u) => {
      if (u.classification === 'matched') {
        systemUnitsCount += 1;
        countedUnitsCount += 1;
        matchedUnitsCount += 1;
      } else if (u.classification === 'missing') {
        systemUnitsCount += 1;
        missingUnitsCount += 1;
        shortageCostValue += u.costPrice;
        shortageRetailValue += u.retailPrice;
      } else {
        countedUnitsCount += 1;
        excessUnitsCount += 1;
        excessCostValue += u.costPrice;
        excessRetailValue += u.retailPrice;
      }
    });

    batchRows.forEach((b) => {
      systemUnitsCount += b.systemQty;
      countedUnitsCount += b.countedQty;
      matchedUnitsCount += Math.min(b.systemQty, b.countedQty);
      if (b.varianceQty < 0) {
        const miss = Math.abs(b.varianceQty);
        missingUnitsCount += miss;
        shortageCostValue += miss * b.costPrice;
        shortageRetailValue += miss * b.retailPrice;
      } else if (b.varianceQty > 0) {
        excessUnitsCount += b.varianceQty;
        excessCostValue += b.varianceQty * b.costPrice;
        excessRetailValue += b.varianceQty * b.retailPrice;
      }
    });

    unlistedBatchRows.forEach((ub) => {
      countedUnitsCount += ub.countedQty;
      excessUnitsCount += ub.countedQty;
      excessCostValue += ub.countedQty * ub.estimatedCost;
      excessRetailValue += ub.countedQty * ub.estimatedRetail;
    });

    return {
      systemUnitsCount,
      countedUnitsCount,
      matchedUnitsCount,
      missingUnitsCount,
      excessUnitsCount,
      shortageCostValue: +shortageCostValue.toFixed(2),
      shortageRetailValue: +shortageRetailValue.toFixed(2),
      excessCostValue: +excessCostValue.toFixed(2),
      excessRetailValue: +excessRetailValue.toFixed(2),
      netVarianceCostValue: +(excessCostValue - shortageCostValue).toFixed(2),
      netVarianceRetailValue: +(excessRetailValue - shortageRetailValue).toFixed(2)
    };
  }, [unitRows, batchRows, unlistedBatchRows]);

  const filteredUnitRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return unitRows.filter((u) => {
      if (classFilter !== 'all' && u.classification !== classFilter) return false;
      if (!q) return true;
      return (
        u.brand.toLowerCase().includes(q) ||
        u.modelName.toLowerCase().includes(q) ||
        u.identifier.toLowerCase().includes(q) ||
        (u.secondaryIdentifier && u.secondaryIdentifier.toLowerCase().includes(q))
      );
    });
  }, [unitRows, classFilter, tableSearch]);

  const filteredBatchRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return batchRows.filter((b) => {
      if (classFilter !== 'all' && b.classification !== classFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.brand.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        b.barcode.toLowerCase().includes(q) ||
        b.locationShelf.toLowerCase().includes(q)
      );
    });
  }, [batchRows, classFilter, tableSearch]);

  const handleSaveAudit = () => {
    const saved = saveStockAuditSession({
      date: auditDate,
      scopeCategory,
      scopeBrand,
      title:
        auditTitle.trim() ||
        `${
          scopeCategory === 'ALL'
            ? 'All Stock'
            : PRODUCT_CATEGORY_META[scopeCategory].label
        } Audit`,
      unitRows,
      batchRows,
      unlistedBatchRows,
      summary: auditSummary,
      adjustmentPosted: false,
      notes: auditNotes.trim() || undefined
    });
    setLastSavedAudit(saved);
    setActionMessage({
      type: 'success',
      message: `Saved Audit Report ${saved.auditNumber} (${saved.summary.matchedUnitsCount} matched, ${saved.summary.missingUnitsCount} missing, ${saved.summary.excessUnitsCount} excess).`
    });
  };

  const downloadAuditHtmlReport = (audit: {
    auditNumber?: string;
    date: string;
    title: string;
    scopeCategory: 'ALL' | ProductCategory;
    scopeBrand: string;
    unitRows: StockAuditUnitRow[];
    batchRows: StockAuditBatchRow[];
    unlistedBatchRows: StockAuditUnlistedBatchRow[];
    summary: StockAuditSessionRecord['summary'];
    adjustmentPosted?: boolean;
    notes?: string;
    auditedByName?: string;
  }) => {
    const missingUnits = audit.unitRows.filter((u) => u.classification === 'missing');
    const excessUnits = audit.unitRows.filter((u) => u.classification === 'excess');
    const batchDiscrepancies = audit.batchRows.filter((b) => b.varianceQty !== 0);

    const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(shopSettings.shopName)} - Stock Audit (${escapeHtml(audit.auditNumber || audit.date)})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 28px; color: #0f172a; }
  h1 { margin: 0; font-size: 20px; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  .meta { color: #475569; font-size: 12px; margin: 6px 0 18px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .kpi .lbl { font-size: 11px; color: #475569; }
  .kpi .val { font-size: 16px; font-weight: 700; margin-top: 4px; font-family: monospace; }
  .green { color: #059669; }
  .red { color: #dc2626; }
  .amber { color: #d97706; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  .right { text-align: right; font-family: monospace; }
</style>
</head>
<body>
  <h1>${escapeHtml(shopSettings.shopName)} — Physical Stock Audit &amp; Reconciliation Report</h1>
  <div class="meta">
    Audit #: <strong>${escapeHtml(audit.auditNumber || 'LIVE-SESSION')}</strong> &middot;
    Title: <strong>${escapeHtml(audit.title)}</strong> &middot;
    Date: <strong>${escapeHtml(audit.date)}</strong> &middot;
    Scope: <strong>${escapeHtml(
      audit.scopeCategory === 'ALL'
        ? 'All Categories'
        : PRODUCT_CATEGORY_META[audit.scopeCategory].label
    )} / ${escapeHtml(audit.scopeBrand)}</strong>
    ${audit.auditedByName ? ` &middot; Audited By: <strong>${escapeHtml(audit.auditedByName)}</strong>` : ''}
    ${audit.adjustmentPosted ? ' &middot; <strong class="green">Stock Adjustment Posted</strong>' : ''}
  </div>

  <div class="kpis">
    <div class="kpi"><div class="lbl">System Stock Units</div><div class="val">${audit.summary.systemUnitsCount}</div></div>
    <div class="kpi"><div class="lbl">Physical Counted Units</div><div class="val">${audit.summary.countedUnitsCount}</div></div>
    <div class="kpi"><div class="lbl">Matched Units</div><div class="val green">${audit.summary.matchedUnitsCount}</div></div>
    <div class="kpi"><div class="lbl">Missing / Excess</div><div class="val red">${audit.summary.missingUnitsCount} Missing / <span class="amber">${audit.summary.excessUnitsCount} Excess</span></div></div>
  </div>

  ${
    canViewCost
      ? `<p style="font-size:12px;">
           Shortage Value (Cost / Retail): <strong class="red">${escapeHtml(fmt(audit.summary.shortageCostValue))}</strong> / ${escapeHtml(fmt(audit.summary.shortageRetailValue))}
           &nbsp;&middot;&nbsp;
           Excess Value (Cost / Retail): <strong class="amber">${escapeHtml(fmt(audit.summary.excessCostValue))}</strong> / ${escapeHtml(fmt(audit.summary.excessRetailValue))}
         </p>`
      : ''
  }

  <h2>1. Missing / Shortage Serialized Units (${missingUnits.length})</h2>
  ${
    missingUnits.length === 0
      ? '<p style="font-size:12px;color:#059669;">No missing serialized units.</p>'
      : `<table>
          <thead><tr><th>Category</th><th>Model</th><th>IMEI / Chassis / Serial</th>${
            canViewCost ? '<th class="right">Cost</th>' : ''
          }<th class="right">Retail</th></tr></thead>
          <tbody>
            ${missingUnits
              .map(
                (u) => `<tr>
                  <td>${escapeHtml(PRODUCT_CATEGORY_META[u.productCategory].label)}</td>
                  <td>${escapeHtml(u.brand)} ${escapeHtml(u.modelName)} ${escapeHtml(u.variant)}</td>
                  <td style="font-family:monospace;">${escapeHtml(u.identifier)}</td>
                  ${canViewCost ? `<td class="right">${escapeHtml(fmt(u.costPrice))}</td>` : ''}
                  <td class="right">${escapeHtml(fmt(u.retailPrice))}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
  }

  <h2>2. Unlisted / Excess Serialized Units (${excessUnits.length})</h2>
  ${
    excessUnits.length === 0
      ? '<p style="font-size:12px;color:#475569;">No excess or unlisted serialized units scanned.</p>'
      : `<table>
          <thead><tr><th>Model / Note</th><th>Scanned Code</th><th>System Status</th></tr></thead>
          <tbody>
            ${excessUnits
              .map(
                (u) => `<tr>
                  <td>${escapeHtml(u.brand)} ${escapeHtml(u.modelName)}</td>
                  <td style="font-family:monospace;">${escapeHtml(u.identifier)}</td>
                  <td>${escapeHtml(u.systemStatus)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
  }

  <h2>3. Batch Accessories &amp; Appliances Count Variance (${batchDiscrepancies.length} discrepant / ${audit.batchRows.length} total)</h2>
  <table>
    <thead>
      <tr>
        <th>Item Name</th><th>SKU / Barcode</th><th class="right">System Qty</th>
        <th class="right">Physical Qty</th><th class="right">Variance</th><th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${audit.batchRows
        .map(
          (b) => `<tr>
            <td>${escapeHtml(b.name)}</td>
            <td style="font-family:monospace;">${escapeHtml(b.sku)} / ${escapeHtml(b.barcode)}</td>
            <td class="right">${b.systemQty}</td>
            <td class="right">${b.countedQty}</td>
            <td class="right ${b.varianceQty === 0 ? 'green' : b.varianceQty < 0 ? 'red' : 'amber'}">${
            b.varianceQty > 0 ? `+${b.varianceQty}` : b.varianceQty
          }</td>
            <td>${
              b.classification === 'matched'
                ? 'Matched'
                : b.classification === 'missing'
                ? 'Missing / Shortage'
                : 'Excess'
            }</td>
          </tr>`
        )
        .join('')}
      ${audit.unlistedBatchRows
        .map(
          (ub) => `<tr>
            <td>${escapeHtml(ub.name)} (Unlisted)</td>
            <td style="font-family:monospace;">${escapeHtml(ub.barcodeOrSku)}</td>
            <td class="right">0</td>
            <td class="right">${ub.countedQty}</td>
            <td class="right amber">+${ub.countedQty}</td>
            <td>Unlisted / Excess</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>
  ${audit.notes ? `<p style="margin-top:14px;font-size:12px;"><strong>Audit Notes:</strong> ${escapeHtml(audit.notes)}</p>` : ''}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Stock_Audit_${audit.date}_${(audit.auditNumber || 'Session').replace(/[^A-Za-z0-9_-]/g, '')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderClassificationBadge = (c: AuditItemClassification) => {
    if (c === 'matched') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          Matched
        </span>
      );
    }
    if (c === 'missing') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Missing / Shortage
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <TrendingUp className="w-3 h-3" />
        Unlisted / Excess
      </span>
    );
  };

  const hasVarianceToAdjust = (audit: StockAuditSessionRecord) =>
    !audit.adjustmentPosted &&
    (audit.unitRows.some((u) => u.classification === 'missing' && u.deviceId) ||
      audit.unitRows.some(
        (u) =>
          u.classification === 'excess' &&
          u.deviceId &&
          (u.systemStatus === 'Audit Missing' || u.systemStatus === 'Returned')
      ) ||
      audit.batchRows.some((b) => b.accessoryId && b.varianceQty !== 0));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-indigo-600" />
            <span>Physical Stock Audit &amp; Reconciliation</span>
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Scan IMEIs, Chassis/Serial numbers, and count Accessories/Appliances to catch missing or excess stock across all departments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSubTab('session')}
              className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded-md font-semibold transition-colors whitespace-nowrap ${
                subTab === 'session'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Active Audit Session
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded-md font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit Reports ({stockAudits.length})</span>
            </button>
          </div>

          {onBackToInventory && (
            <button
              type="button"
              onClick={onBackToInventory}
              className="px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              Inventory
            </button>
          )}
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 no-print ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionMessage.message}</span>
            {lastSavedAudit && canEditInventory && hasVarianceToAdjust(lastSavedAudit) && (
              <button
                type="button"
                onClick={() => setAdjustTarget(lastSavedAudit)}
                className="ml-2 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-semibold"
              >
                Post Stock Adjustment (Admin)
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'session' && (
        <div className="space-y-5">
          {/* Scope & Session Toolbar */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-4 no-print">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Audit Title
                </label>
                <input
                  type="text"
                  value={auditTitle}
                  onChange={(e) => setAuditTitle(e.target.value)}
                  placeholder="e.g. Monthly Full Counter Audit"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Audit Date
                </label>
                <input
                  type="date"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Category Scope
                </label>
                <select
                  value={scopeCategory}
                  onChange={(e) => setScopeCategory(e.target.value as 'ALL' | ProductCategory)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="ALL">All Categories (Full Store)</option>
                  {ALL_PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {PRODUCT_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Brand Scope
                </label>
                <select
                  value={scopeBrand}
                  onChange={(e) => setScopeBrand(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="ALL">All Brands</option>
                  {brandOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Scanner Bar */}
            <div className="pt-3 border-t border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <form onSubmit={handleScanSubmit} className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Barcode className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-indigo-600" />
                  <input
                    type="text"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Scan or type IMEI, Chassis, Serial, SKU, or Barcode and press Enter..."
                    className="w-full bg-[#F8FAFC] border border-indigo-200 rounded-lg pl-9 pr-3 py-2 min-h-[44px] sm:min-h-0 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 sm:flex-none px-4 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm whitespace-nowrap"
                  >
                    Scan / Check
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkPaste((p) => !p)}
                    className="flex-1 sm:flex-none px-3 py-2 min-h-[44px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold rounded-lg whitespace-nowrap"
                  >
                    {showBulkPaste ? 'Hide Bulk Paste' : 'Bulk Paste IMEIs'}
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetAuditSession}
                  className="px-3 py-2 min-h-[44px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#475569] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
                >
                  Reset Session
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 text-[#475569]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadAuditHtmlReport({
                      date: auditDate,
                      title: auditTitle,
                      scopeCategory,
                      scopeBrand,
                      unitRows,
                      batchRows,
                      unlistedBatchRows,
                      summary: auditSummary,
                      notes: auditNotes
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .html</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAudit}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Audit Report</span>
                </button>
              </div>
            </div>

            {showBulkPaste && (
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2">
                <div className="text-[11px] font-semibold text-[#475569]">
                  Paste multiple IMEIs, Chassis Numbers, Serial Numbers, or Accessory Barcodes (one per line or comma-separated):
                </div>
                <textarea
                  rows={3}
                  value={bulkPasteInput}
                  onChange={(e) => setBulkPasteInput(e.target.value)}
                  placeholder="359012345678901&#10;359012345678902&#10;YAD-CHS-001"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleBulkPasteScan}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                  >
                    Process Pasted Codes
                  </button>
                </div>
              </div>
            )}

            {scanToast && (
              <div
                className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${
                  scanToast.type === 'matched'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : scanToast.type === 'excess'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                }`}
              >
                <span>{scanToast.message}</span>
                <button type="button" onClick={() => setScanToast(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Printable Audit Canvas */}
          <div className="printable-area space-y-5">
            <div className="hidden print-only border-b border-slate-300 pb-3 mb-3">
              <div className="text-lg font-bold text-slate-900">
                {shopSettings.shopName} — Physical Stock Audit Report
              </div>
              <div className="text-xs text-slate-600">
                {auditTitle} · Date: {auditDate} · Scope:{' '}
                {scopeCategory === 'ALL'
                  ? 'All Categories'
                  : PRODUCT_CATEGORY_META[scopeCategory].label}{' '}
                / {scopeBrand}
              </div>
            </div>

            {/* 4-Card KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">System Expected Stock</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {auditSummary.systemUnitsCount} units
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {scopedSystemDevices.length} serialized ·{' '}
                  {scopedSystemAccessories.reduce((s, a) => s + a.stockQuantity, 0)} batch pcs
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Physical Counted Total</div>
                <div className="text-xl font-bold font-mono text-indigo-700 tabular-nums mt-1">
                  {auditSummary.countedUnitsCount} units
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  {auditSummary.matchedUnitsCount} matched in system
                </div>
              </div>

              <div
                className={`border rounded-xl p-4 shadow-sm ${
                  auditSummary.missingUnitsCount === 0
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="text-xs font-medium text-[#475569]">
                  Missing / Shortage
                </div>
                <div
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    auditSummary.missingUnitsCount === 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {auditSummary.missingUnitsCount} units
                </div>
                <div className="text-[11px] text-[#475569] mt-1 font-mono tabular-nums">
                  {canViewCost
                    ? `Cost: ${fmt(auditSummary.shortageCostValue)} · Retail: ${fmt(
                        auditSummary.shortageRetailValue
                      )}`
                    : `Retail Value: ${fmt(auditSummary.shortageRetailValue)}`}
                </div>
              </div>

              <div
                className={`border rounded-xl p-4 shadow-sm ${
                  auditSummary.excessUnitsCount === 0
                    ? 'bg-white border-[#E2E8F0]'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="text-xs font-medium text-[#475569]">
                  Unlisted / Excess
                </div>
                <div
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    auditSummary.excessUnitsCount === 0 ? 'text-[#0F172A]' : 'text-amber-800'
                  }`}
                >
                  {auditSummary.excessUnitsCount} units
                </div>
                <div className="text-[11px] text-[#475569] mt-1 font-mono tabular-nums">
                  {canViewCost
                    ? `Cost: ${fmt(auditSummary.excessCostValue)} · Retail: ${fmt(
                        auditSummary.excessRetailValue
                      )}`
                    : `Retail Value: ${fmt(auditSummary.excessRetailValue)}`}
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'all', label: 'All Items' },
                    { id: 'matched', label: 'Matched' },
                    { id: 'missing', label: 'Missing / Shortage' },
                    { id: 'excess', label: 'Unlisted / Excess' }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setClassFilter(tab.id)}
                    className={`px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      classFilter === tab.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search model, IMEI, serial, SKU..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            {/* SECTION 1: SERIALIZED UNITS (IMEIs / EV Bikes / Serialized Appliances) */}
            {(scopeCategory === 'ALL' ||
              scopeCategory === 'mobile_phone' ||
              scopeCategory === 'ev_bike' ||
              scopeCategory === 'home_appliance') && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
                      1. Serialized Units Audit — Phones (IMEI), EV Bikes (Chassis/Motor), Appliances (Serial)
                    </h3>
                    <p className="text-[11px] text-[#475569]">
                      Scan each unit or mark found manually; unscanned In-Stock units appear as Missing / Shortage.
                    </p>
                  </div>
                  {scopedSystemDevices.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllUnitsFound}
                      className="px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-[11px] font-semibold no-print"
                    >
                      Mark All {scopedSystemDevices.length} In-Stock Found
                    </button>
                  )}
                </div>

                {/* Mobile Card List (Serialized Units Audit) */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {filteredUnitRows.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#475569]">
                      No serialized units match the current scope/filter.
                    </div>
                  ) : (
                    filteredUnitRows.map((u) => (
                      <div
                        key={u.id}
                        className={`p-3.5 space-y-2 ${
                          u.classification === 'missing'
                            ? 'bg-rose-50/30'
                            : u.classification === 'excess'
                            ? 'bg-amber-50/30'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-[#475569]">
                              {PRODUCT_CATEGORY_META[u.productCategory].label} · {u.systemStatus}
                            </span>
                            <div className="text-xs font-bold text-[#0F172A]">
                              {u.brand} {u.modelName}
                            </div>
                            {(u.variant || u.color) && (
                              <div className="text-[11px] text-[#475569]">
                                {[u.variant, u.color].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            {renderClassificationBadge(u.classification)}
                          </div>
                        </div>

                        <div className="font-mono text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
                          <div>{u.identifier}</div>
                          {u.secondaryIdentifier && (
                            <div className="text-[10px] text-[#475569]">{u.secondaryIdentifier}</div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-[11px] font-mono tabular-nums text-[#475569]">
                            {canViewCost && <span>Cost: {fmt(u.costPrice)} · </span>}
                            <span>Retail: <strong className="text-[#0F172A]">{fmt(u.retailPrice)}</strong></span>
                          </div>
                          <div className="no-print shrink-0">
                            {u.classification === 'excess' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExcessUnitScans((prev) => prev.filter((row) => row.id !== u.id))
                                }
                                className="px-3 min-h-[44px] bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-semibold"
                              >
                                Remove
                              </button>
                            ) : (
                              u.deviceId && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUnitFound(u.deviceId!)}
                                  className={`px-3.5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                                    u.classification === 'matched'
                                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                      : 'bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-indigo-50'
                                  }`}
                                >
                                  {u.classification === 'matched' ? 'Found ✓' : 'Mark Found'}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (Serialized Units Audit) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Department</th>
                        <th className="py-2.5 px-3">Brand &amp; Model</th>
                        <th className="py-2.5 px-3">Primary Identifier (IMEI / Chassis / Serial)</th>
                        <th className="py-2.5 px-3">System Status</th>
                        {canViewCost && <th className="py-2.5 px-3 text-right">Cost</th>}
                        <th className="py-2.5 px-3 text-right">Retail</th>
                        <th className="py-2.5 px-3">Audit Status</th>
                        <th className="py-2.5 px-3 text-right no-print">Verify</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredUnitRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={canViewCost ? 8 : 7}
                            className="text-center py-8 text-[#475569]"
                          >
                            No serialized units match the current scope/filter.
                          </td>
                        </tr>
                      ) : (
                        filteredUnitRows.map((u) => (
                          <tr
                            key={u.id}
                            className={
                              u.classification === 'missing'
                                ? 'bg-rose-50/30 hover:bg-rose-50/50'
                                : u.classification === 'excess'
                                ? 'bg-amber-50/30 hover:bg-amber-50/50'
                                : 'hover:bg-slate-50'
                            }
                          >
                            <td className="py-2.5 px-3 text-[11px] font-medium text-[#475569]">
                              {PRODUCT_CATEGORY_META[u.productCategory].label}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#0F172A]">
                                {u.brand} {u.modelName}
                              </div>
                              {(u.variant || u.color) && (
                                <div className="text-[11px] text-[#475569]">
                                  {[u.variant, u.color].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-xs font-semibold text-[#0F172A]">
                              <div>{u.identifier}</div>
                              {u.secondaryIdentifier && (
                                <div className="text-[10px] text-[#475569]">
                                  {u.secondaryIdentifier}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-[#475569]">
                              {u.systemStatus}
                            </td>
                            {canViewCost && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(u.costPrice)}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {fmt(u.retailPrice)}
                            </td>
                            <td className="py-2.5 px-3">
                              {renderClassificationBadge(u.classification)}
                            </td>
                            <td className="py-2.5 px-3 text-right no-print">
                              {u.classification === 'excess' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExcessUnitScans((prev) =>
                                      prev.filter((row) => row.id !== u.id)
                                    )
                                  }
                                  className="px-2 py-1 text-[11px] text-rose-600 hover:bg-rose-50 rounded font-semibold"
                                >
                                  Remove
                                </button>
                              ) : (
                                u.deviceId && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUnitFound(u.deviceId!)}
                                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                      u.classification === 'matched'
                                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                        : 'bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-indigo-50'
                                    }`}
                                  >
                                    {u.classification === 'matched' ? 'Found ✓' : 'Mark Found'}
                                  </button>
                                )
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SECTION 2: BATCH ITEMS (ACCESSORIES & BATCH APPLIANCES) */}
            {(scopeCategory === 'ALL' ||
              scopeCategory === 'accessory' ||
              scopeCategory === 'home_appliance') && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
                      2. Batch Stock Count — Accessories &amp; Batch Appliances
                    </h3>
                    <p className="text-[11px] text-[#475569]">
                      Enter physical shelf counts or scan barcodes (+1 per scan) to check against system quantities.
                    </p>
                  </div>

                  {scopedSystemAccessories.length > 0 && (
                    <div className="flex items-center gap-2 no-print">
                      <button
                        type="button"
                        onClick={handlePrefillBatchMatched}
                        className="px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-[11px] font-semibold"
                      >
                        Match All System Qtys
                      </button>
                    </div>
                  )}
                </div>

                {/* Mobile Card List (Batch Stock Count) */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {filteredBatchRows.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#475569]">
                      No batch items match the current scope/filter.
                    </div>
                  ) : (
                    filteredBatchRows.map((b) => {
                      const unitVal = canViewCost ? b.costPrice : b.retailPrice;
                      const valDiff = b.varianceQty * unitVal;
                      const currentValStr = batchCountInputs[b.accessoryId || ''] ?? String(b.countedQty);
                      const currentQtyNum = Math.max(0, parseInt(currentValStr, 10) || 0);
                      return (
                        <div
                          key={b.id}
                          className={`p-3.5 space-y-2.5 ${
                            b.classification === 'missing'
                              ? 'bg-rose-50/30'
                              : b.classification === 'excess'
                              ? 'bg-amber-50/30'
                              : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F172A]">{b.name}</div>
                              <div className="text-[11px] text-[#475569]">
                                {b.brand} · {PRODUCT_CATEGORY_META[b.productCategory].label}
                              </div>
                              <div className="font-mono text-[10px] text-[#475569] mt-0.5">
                                {b.sku} · {b.barcode} · Shelf: {b.locationShelf || 'Main Rack'}
                              </div>
                            </div>
                            <div className="shrink-0">
                              {renderClassificationBadge(b.classification)}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                            <div className="text-[11px] font-mono">
                              <span className="text-[#475569]">Sys: </span>
                              <strong className="text-[#0F172A]">{b.systemQty}</strong>
                              <span className="mx-1.5 text-slate-300">|</span>
                              <span
                                className={`font-bold ${
                                  b.varianceQty === 0
                                    ? 'text-emerald-600'
                                    : b.varianceQty < 0
                                    ? 'text-rose-600'
                                    : 'text-amber-700'
                                }`}
                              >
                                Var: {b.varianceQty > 0 ? `+${b.varianceQty}` : b.varianceQty} ({valDiff > 0 ? '+' : ''}{fmt(valDiff)})
                              </span>
                            </div>

                            <div className="inline-flex items-center gap-1 no-print shrink-0">
                              <button
                                type="button"
                                aria-label={`Decrease count for ${b.name}`}
                                onClick={() => {
                                  if (!b.accessoryId) return;
                                  setBatchCountInputs((prev) => ({
                                    ...prev,
                                    [b.accessoryId!]: String(Math.max(0, currentQtyNum - 1))
                                  }));
                                }}
                                className="w-10 h-11 flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm font-bold text-[#0F172A]"
                              >
                                −
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={currentValStr}
                                onChange={(e) => {
                                  if (!b.accessoryId) return;
                                  setBatchCountInputs((prev) => ({
                                    ...prev,
                                    [b.accessoryId!]: e.target.value
                                  }));
                                }}
                                className="w-16 h-11 bg-white border border-[#E2E8F0] rounded-lg px-2 text-center font-mono font-bold text-sm text-[#0F172A] focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                aria-label={`Increase count for ${b.name}`}
                                onClick={() => {
                                  if (!b.accessoryId) return;
                                  setBatchCountInputs((prev) => ({
                                    ...prev,
                                    [b.accessoryId!]: String(currentQtyNum + 1)
                                  }));
                                }}
                                className="w-10 h-11 flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm font-bold text-[#0F172A]"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (Batch Stock Count) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Item &amp; Brand</th>
                        <th className="py-2.5 px-3">SKU / Barcode &amp; Shelf</th>
                        <th className="py-2.5 px-3 text-right">System Qty</th>
                        <th className="py-2.5 px-3 text-right">Physical Counted</th>
                        <th className="py-2.5 px-3 text-right">Variance</th>
                        <th className="py-2.5 px-3 text-right">Variance Value</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredBatchRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-8 text-[#475569]">
                            No batch items match the current scope/filter.
                          </td>
                        </tr>
                      ) : (
                        filteredBatchRows.map((b) => {
                          const unitVal = canViewCost ? b.costPrice : b.retailPrice;
                          const valDiff = b.varianceQty * unitVal;
                          return (
                            <tr
                              key={b.id}
                              className={
                                b.classification === 'missing'
                                  ? 'bg-rose-50/30 hover:bg-rose-50/50'
                                  : b.classification === 'excess'
                                  ? 'bg-amber-50/30 hover:bg-amber-50/50'
                                  : 'hover:bg-slate-50'
                              }
                            >
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-[#0F172A]">{b.name}</div>
                                <div className="text-[11px] text-[#475569]">
                                  {b.brand} · {PRODUCT_CATEGORY_META[b.productCategory].label}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-mono text-[11px] text-[#0F172A]">
                                  {b.sku} · {b.barcode}
                                </div>
                                <div className="text-[11px] text-[#475569]">
                                  Shelf: {b.locationShelf || 'Main Rack'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                                {b.systemQty}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  value={batchCountInputs[b.accessoryId || ''] ?? String(b.countedQty)}
                                  onChange={(e) => {
                                    if (!b.accessoryId) return;
                                    setBatchCountInputs((prev) => ({
                                      ...prev,
                                      [b.accessoryId!]: e.target.value
                                    }));
                                  }}
                                  className="w-24 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1 text-right font-mono font-bold text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 no-print"
                                />
                                <span className="hidden print-only font-mono font-bold tabular-nums">
                                  {b.countedQty}
                                </span>
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                                  b.varianceQty === 0
                                    ? 'text-emerald-600'
                                    : b.varianceQty < 0
                                    ? 'text-rose-600'
                                    : 'text-amber-700'
                                }`}
                              >
                                {b.varianceQty > 0 ? `+${b.varianceQty}` : b.varianceQty}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                  valDiff === 0
                                    ? 'text-[#475569]'
                                    : valDiff < 0
                                    ? 'text-rose-600 font-semibold'
                                    : 'text-amber-700 font-semibold'
                                }`}
                              >
                                {valDiff > 0 ? '+' : ''}
                                {fmt(valDiff)}
                              </td>
                              <td className="py-2.5 px-3">
                                {renderClassificationBadge(b.classification)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Add Unlisted Physical Batch Item */}
                <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3 no-print">
                  <div className="text-xs font-bold text-[#0F172A]">
                    Found Unlisted Batch Items on Shelf (Not in System)? Add to Excess List:
                  </div>
                  <form
                    onSubmit={handleAddUnlistedBatch}
                    className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                        Item Name
                      </label>
                      <input
                        type="text"
                        value={unlistedName}
                        onChange={(e) => setUnlistedName(e.target.value)}
                        placeholder="e.g. Unrecorded Type-C Cable"
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                        Barcode / SKU
                      </label>
                      <input
                        type="text"
                        value={unlistedCode}
                        onChange={(e) => setUnlistedCode(e.target.value)}
                        placeholder="Optional"
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                        Counted Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={unlistedQty}
                        onChange={(e) => setUnlistedQty(e.target.value)}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                        Est. Retail ({cur})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={unlistedRetail}
                        onChange={(e) => setUnlistedRetail(e.target.value)}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Excess</span>
                    </button>
                  </form>

                  {unlistedBatchRows.length > 0 && (
                    <div className="space-y-1 pt-2">
                      {unlistedBatchRows.map((ub) => (
                        <div
                          key={ub.id}
                          className="flex items-center justify-between bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs"
                        >
                          <div>
                            <strong className="text-[#0F172A]">{ub.name}</strong>{' '}
                            <span className="font-mono text-[#475569]">({ub.barcodeOrSku})</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-amber-800">
                              +{ub.countedQty} pcs
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setUnlistedBatchRows((prev) =>
                                  prev.filter((r) => r.id !== ub.id)
                                )
                              }
                              className="text-rose-600 hover:underline font-semibold"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm no-print">
              <label className="block text-xs font-bold text-[#0F172A] mb-1.5">
                Audit Remarks / Findings Notes
              </label>
              <textarea
                rows={2}
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="Notes on missing units, shelf misplacements, or follow-up actions..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* AUDIT HISTORY TAB */}
      {subTab === 'history' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Saved Physical Stock Audit Reports ({stockAudits.length})
              </h3>
              <p className="text-xs text-[#475569]">
                Review past stock counts, export `.html` audit statements, or post Admin inventory adjustments.
              </p>
            </div>
          </div>

          {/* Mobile Card List (Audit History) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {stockAudits.length === 0 ? (
              <div className="text-center py-10 px-4 text-xs text-[#475569]">
                No saved Stock Audit reports yet. Run a physical count and click &ldquo;Save Audit Report&rdquo;.
              </div>
            ) : (
              stockAudits.map((aud) => (
                <div key={aud.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-[#0F172A]">
                          {aud.auditNumber}
                        </span>
                        <span className="font-mono text-[11px] text-[#475569]">{aud.date}</span>
                      </div>
                      <div className="text-xs font-bold text-[#0F172A] mt-0.5">{aud.title}</div>
                      <div className="text-[11px] text-[#475569]">
                        {aud.scopeCategory === 'ALL'
                          ? 'All Categories'
                          : PRODUCT_CATEGORY_META[aud.scopeCategory].label}{' '}
                        · {aud.scopeBrand} · By {aud.auditedByName}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[9px] text-[#475569] uppercase">Sys</div>
                      <div className="font-bold text-[#0F172A]">{aud.summary.systemUnitsCount}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#475569] uppercase">Count</div>
                      <div className="font-bold text-indigo-700">{aud.summary.countedUnitsCount}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#475569] uppercase">Match</div>
                      <div className="font-bold text-emerald-600">{aud.summary.matchedUnitsCount}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#475569] uppercase">Miss/Exc</div>
                      <div className="font-bold">
                        <span className="text-rose-600">{aud.summary.missingUnitsCount}</span>/
                        <span className="text-amber-700">{aud.summary.excessUnitsCount}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div>
                      {aud.adjustmentPosted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" />
                          Posted
                        </span>
                      ) : hasVarianceToAdjust(aud) ? (
                        canEditInventory ? (
                          <button
                            type="button"
                            onClick={() => setAdjustTarget(aud)}
                            className="px-3 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap"
                          >
                            Post Adjustment
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                            <Lock className="w-3 h-3" />
                            Admin Only
                          </span>
                        )
                      ) : (
                        <span className="text-[11px] text-[#475569]">No Adjustment Needed</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingAudit(aud)}
                        title="View Audit Details"
                        className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-indigo-600 rounded-lg"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadAuditHtmlReport(aud)}
                        title="Download .html Audit Report"
                        className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-emerald-600 rounded-lg"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(aud)}
                          title="Delete Audit Record"
                          className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (Audit History) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Date &amp; Audit #</th>
                  <th className="py-2.5 px-3">Audit Title &amp; Scope</th>
                  <th className="py-2.5 px-3 text-right">System</th>
                  <th className="py-2.5 px-3 text-right">Counted</th>
                  <th className="py-2.5 px-3 text-right">Matched</th>
                  <th className="py-2.5 px-3 text-right">Missing / Excess</th>
                  <th className="py-2.5 px-3">Adjustment</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {stockAudits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-[#475569]">
                      No saved Stock Audit reports yet. Run a physical count and click &ldquo;Save Audit Report&rdquo;.
                    </td>
                  </tr>
                ) : (
                  stockAudits.map((aud) => (
                    <tr key={aud.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-[#0F172A]">{aud.auditNumber}</div>
                        <div className="text-[11px] font-mono text-[#475569]">{aud.date}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0F172A]">{aud.title}</div>
                        <div className="text-[11px] text-[#475569]">
                          {aud.scopeCategory === 'ALL'
                            ? 'All Categories'
                            : PRODUCT_CATEGORY_META[aud.scopeCategory].label}{' '}
                          · {aud.scopeBrand} · By {aud.auditedByName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {aud.summary.systemUnitsCount}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-indigo-700">
                        {aud.summary.countedUnitsCount}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-600">
                        {aud.summary.matchedUnitsCount}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                        <span className="text-rose-600">{aud.summary.missingUnitsCount} miss</span>
                        {' / '}
                        <span className="text-amber-700">{aud.summary.excessUnitsCount} exc</span>
                      </td>
                      <td className="py-3 px-3">
                        {aud.adjustmentPosted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3" />
                            Posted
                          </span>
                        ) : hasVarianceToAdjust(aud) ? (
                          canEditInventory ? (
                            <button
                              type="button"
                              onClick={() => setAdjustTarget(aud)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-semibold whitespace-nowrap"
                            >
                              Post Adjustment
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                              <Lock className="w-3 h-3" />
                              Admin Only
                            </span>
                          )
                        ) : (
                          <span className="text-[11px] text-[#475569]">No Adjustment Needed</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingAudit(aud)}
                            title="View Audit Details"
                            className="p-1.5 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadAuditHtmlReport(aud)}
                            title="Download .html Audit Report"
                            className="p-1.5 text-[#475569] hover:text-emerald-600 hover:bg-emerald-50 rounded"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(aud)}
                              title="Delete Audit Record"
                              className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Historical Audit Detail Modal */}
      {viewingAudit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col pb-safe shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white shrink-0 no-print">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {viewingAudit.auditNumber} — {viewingAudit.title}
                  </h3>
                  <p className="text-xs text-[#475569]">
                    Date: {viewingAudit.date} · Audited by {viewingAudit.auditedByName} (
                    {viewingAudit.auditedByRole})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingAudit(null)}
                  className="sm:hidden p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEditInventory && hasVarianceToAdjust(viewingAudit) && (
                  <button
                    type="button"
                    onClick={() => setAdjustTarget(viewingAudit)}
                    className="px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                  >
                    Post Stock Adjustment
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadAuditHtmlReport(viewingAudit)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .html</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingAudit(null)}
                  className="hidden sm:flex p-1.5 text-[#475569] hover:text-[#0F172A] rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 printable-area">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">System Expected</div>
                  <div className="font-mono font-bold text-sm text-[#0F172A]">
                    {viewingAudit.summary.systemUnitsCount} units
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Physical Counted</div>
                  <div className="font-mono font-bold text-sm text-indigo-700">
                    {viewingAudit.summary.countedUnitsCount} units
                  </div>
                </div>
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg">
                  <div className="text-rose-800">Missing / Shortage</div>
                  <div className="font-mono font-bold text-sm text-rose-700">
                    {viewingAudit.summary.missingUnitsCount} units (
                    {fmt(
                      canViewCost
                        ? viewingAudit.summary.shortageCostValue
                        : viewingAudit.summary.shortageRetailValue
                    )}
                    )
                  </div>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="text-amber-800">Unlisted / Excess</div>
                  <div className="font-mono font-bold text-sm text-amber-800">
                    {viewingAudit.summary.excessUnitsCount} units (
                    {fmt(
                      canViewCost
                        ? viewingAudit.summary.excessCostValue
                        : viewingAudit.summary.excessRetailValue
                    )}
                    )
                  </div>
                </div>
              </div>

              {viewingAudit.unitRows.some((u) => u.classification !== 'matched') && (
                <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#0F172A]">
                    Serialized Discrepancies (Missing &amp; Excess Units)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white border-b border-[#E2E8F0] text-[#475569]">
                        <tr>
                          <th className="py-2 px-3">Model</th>
                          <th className="py-2 px-3">Identifier</th>
                          <th className="py-2 px-3">System Status</th>
                          <th className="py-2 px-3">Classification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {viewingAudit.unitRows
                          .filter((u) => u.classification !== 'matched')
                          .map((u) => (
                            <tr key={u.id}>
                              <td className="py-2 px-3 font-semibold">
                                {u.brand} {u.modelName}
                              </td>
                              <td className="py-2 px-3 font-mono">{u.identifier}</td>
                              <td className="py-2 px-3">{u.systemStatus}</td>
                              <td className="py-2 px-3">
                                {renderClassificationBadge(u.classification)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {viewingAudit.batchRows.some((b) => b.varianceQty !== 0) && (
                <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#0F172A]">
                    Batch Count Variances
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white border-b border-[#E2E8F0] text-[#475569]">
                        <tr>
                          <th className="py-2 px-3">Item</th>
                          <th className="py-2 px-3 text-right">System</th>
                          <th className="py-2 px-3 text-right">Counted</th>
                          <th className="py-2 px-3 text-right">Variance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {viewingAudit.batchRows
                          .filter((b) => b.varianceQty !== 0)
                          .map((b) => (
                            <tr key={b.id}>
                              <td className="py-2 px-3 font-semibold">{b.name}</td>
                              <td className="py-2 px-3 text-right font-mono">{b.systemQty}</td>
                              <td className="py-2 px-3 text-right font-mono">{b.countedQty}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold">
                                {b.varianceQty > 0 ? `+${b.varianceQty}` : b.varianceQty}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin Stock Adjustment Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(adjustTarget)}
        title="Confirm Admin Stock Adjustment"
        itemLabel={adjustTarget ? `${adjustTarget.auditNumber} — ${adjustTarget.title}` : ''}
        warningText="Missing In-Stock IMEIs/Units will be marked 'Audit Missing', previously 'Audit Missing' units physically found will be restored to 'In Stock', and batch Accessory/Appliance stock counts will be updated."
        onCancel={() => setAdjustTarget(null)}
        onConfirm={() => {
          if (adjustTarget) {
            const res = postStockAuditAdjustment(adjustTarget.id);
            setAdjustTarget(null);
            if (res.ok) {
              setActionMessage({
                type: 'success',
                message: res.summary || 'Stock adjustment posted.'
              });
              setLastSavedAudit(null);
              if (viewingAudit?.id === adjustTarget.id) {
                setViewingAudit((prev) =>
                  prev ? { ...prev, adjustmentPosted: true } : prev
                );
              }
            } else {
              setActionMessage({
                type: 'error',
                message: res.error || 'Could not post stock adjustment.'
              });
            }
          }
        }}
      />

      {/* Delete Audit Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Stock Audit Report"
        itemLabel={deleteTarget ? `${deleteTarget.auditNumber} (${deleteTarget.date})` : ''}
        warningText="Deleting this saved Stock Audit report does not revert existing inventory quantities."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteStockAuditSession(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
