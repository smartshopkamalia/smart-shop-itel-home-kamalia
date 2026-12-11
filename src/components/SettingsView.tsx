import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Settings,
  Building,
  Save,
  Download,
  CheckCircle2,
  Smartphone,
  Database,
  FileSpreadsheet,
  Wrench,
  Headphones,
  Check,
  FileText,
  Trash2,
  Shield,
  Clock,
  Activity,
  Lock,
  Unlock,
  Calendar,
  AlertCircle,
  Printer,
  Archive,
  UserCheck,
  Cloud,
  RefreshCw,
  Upload,
  LogOut,
  WifiOff,
  QrCode,
  Gift,
  Star,
  Building2
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useInventory } from '../context/InventoryContext';
import { BackupRestorePanel } from './BackupRestorePanel';
import { StaffUsersPanel } from './StaffUsersPanel';
import { ChangeAdminPasswordCard } from './ChangeAdminPasswordCard';
import { FirmsManagementPanel } from './FirmsManagementPanel';
import { ShiftLogPanel, AuditLogPanel } from './ShiftAndAuditPanels';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import {
  CounterQrStandeeModal,
  normalizeQrTargetUrl,
  PLATFORM_META
} from './CounterQrStandeeModal';
import { resolveStoreWhatsAppContact } from '../utils/whatsappMessageHelpers';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveAccessoryCategory
} from '../utils/categoryHelpers';
import { formatPeriodMonthLabel } from '../utils/businessHelpers';
import { DEFAULT_PRINT_CONFIG, DEFAULT_REVIEW_QR_CONFIG } from '../data/initialData';
import {
  CounterQrLayout,
  PrintConfig,
  ReviewQrConfig,
  ReviewQrPlatform
} from '../types/inventory';

export type SettingsTab = 'firms' | 'backup' | 'print' | 'users' | 'shifts' | 'audit' | 'period_lock' | 'store';

interface SettingsViewProps {
  initialSubTab?: SettingsTab;
  onOpenInstallModal?: () => void;
  onOpenSwitchUser?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSubTab,
  onOpenInstallModal,
  onOpenSwitchUser
}) => {
  const {
    devices,
    accessories,
    repairs,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    customers,
    suppliers,
    cashBankTransactions,
    lockedPeriods,
    lockAccountingPeriod,
    unlockAccountingPeriod,
    shopSettings,
    updateShopSettings,
    clearDatabaseToZero,
    logActivity,
    currentUser,
    hasPermission,
    logoutUser,
    firms,
    activeFirmId,
    activeFirm,
    isSuperAdmin,
    cloudSyncStatus,
    isBrowserOnline,
    hasPendingCloudWrites,
    cloudPersistenceEnabled,
    cloudSyncError,
    cloudLastSyncedAt,
    cloudRecordCount,
    pullCloudDataNow,
    pushLocalDataToCloud
  } = useInventory();

  const [cloudActionFeedback, setCloudActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isCloudActionBusy, setIsCloudActionBusy] = useState(false);

  const canManageUsers = hasPermission('manageSettingsAndUsers');
  const canBackup = hasPermission('exportBackup');
  const canClearAll = hasPermission('manageSettingsAndUsers') && hasPermission('editDeleteRecords');
  const canViewCost = hasPermission('viewCostAndProfit');

  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>(() => {
    if (!canManageUsers && canBackup) return 'backup';
    if (initialSubTab === 'firms' && !isSuperAdmin) return 'store';
    return initialSubTab || 'backup';
  });

  useEffect(() => {
    if (initialSubTab) {
      if (initialSubTab === 'firms' && !isSuperAdmin) {
        setActiveSubTab('store');
      } else {
        setActiveSubTab(initialSubTab);
      }
    }
  }, [initialSubTab, isSuperAdmin]);

  useEffect(() => {
    if (activeSubTab === 'firms' && !isSuperAdmin) {
      setActiveSubTab('store');
    }
  }, [activeSubTab, isSuperAdmin]);

  // Fiscal Period Lock & Yearly Closing controls
  const [lockMonthInput, setLockMonthInput] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [lockNoteInput, setLockNoteInput] = useState<string>('');
  const [periodLockFeedback, setPeriodLockFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [unlockMonthTarget, setUnlockMonthTarget] = useState<string | null>(null);
  const [closingYear, setClosingYear] = useState<string>(() =>
    String(new Date().getFullYear())
  );

  const [shopName, setShopName] = useState(shopSettings.shopName);
  const [branchCode, setBranchCode] = useState(shopSettings.branchCode || activeFirm.branchCode || '');
  const [headerText, setHeaderText] = useState(shopSettings.headerText || '');
  const [tagline, setTagline] = useState(shopSettings.tagline);
  const [phone, setPhone] = useState(shopSettings.phone);
  const [email, setEmail] = useState(shopSettings.email);
  const [address, setAddress] = useState(shopSettings.address);
  const [taxNumber, setTaxNumber] = useState(shopSettings.taxNumber);
  const [currencySymbol, setCurrencySymbol] = useState(shopSettings.currencySymbol);
  const [taxRatePercent, setTaxRatePercent] = useState(shopSettings.taxRatePercent.toString());

  const buildMergedPrintConfig = (raw?: Partial<PrintConfig>): PrintConfig => {
    const merged: PrintConfig = {
      ...DEFAULT_PRINT_CONFIG,
      ...(raw || {})
    };
    return {
      ...merged,
      invoiceHeaderTitle:
        typeof merged.invoiceHeaderTitle === 'string' && merged.invoiceHeaderTitle.trim().length > 0
          ? merged.invoiceHeaderTitle.trim()
          : DEFAULT_PRINT_CONFIG.invoiceHeaderTitle,
      footerNote:
        typeof merged.footerNote === 'string' && merged.footerNote.trim().length > 0
          ? merged.footerNote.trim()
          : DEFAULT_PRINT_CONFIG.footerNote
    };
  };

  // Print Settings state
  const [printCfg, setPrintCfg] = useState<PrintConfig>(() =>
    buildMergedPrintConfig(shopSettings.printConfig)
  );
  const lastPropPrintCfgJsonRef = useRef<string>(
    JSON.stringify(buildMergedPrintConfig(shopSettings.printConfig))
  );
  const [printSavedSuccess, setPrintSavedSuccess] = useState(false);

  const lastPropStoreInfoJsonRef = useRef<string>(
    JSON.stringify({
      shopName: shopSettings.shopName,
      branchCode: shopSettings.branchCode || activeFirm.branchCode || '',
      headerText: shopSettings.headerText || '',
      tagline: shopSettings.tagline,
      phone: shopSettings.phone,
      email: shopSettings.email,
      address: shopSettings.address,
      taxNumber: shopSettings.taxNumber,
      currencySymbol: shopSettings.currencySymbol,
      taxRatePercent: shopSettings.taxRatePercent
    })
  );

  useEffect(() => {
    const nextStoreInfo = {
      shopName: shopSettings.shopName,
      branchCode: shopSettings.branchCode || activeFirm.branchCode || '',
      headerText: shopSettings.headerText || '',
      tagline: shopSettings.tagline,
      phone: shopSettings.phone,
      email: shopSettings.email,
      address: shopSettings.address,
      taxNumber: shopSettings.taxNumber,
      currencySymbol: shopSettings.currencySymbol,
      taxRatePercent: shopSettings.taxRatePercent
    };
    const nextJson = JSON.stringify(nextStoreInfo);
    if (nextJson !== lastPropStoreInfoJsonRef.current) {
      lastPropStoreInfoJsonRef.current = nextJson;
      setShopName(nextStoreInfo.shopName);
      setBranchCode(nextStoreInfo.branchCode);
      setHeaderText(nextStoreInfo.headerText);
      setTagline(nextStoreInfo.tagline);
      setPhone(nextStoreInfo.phone);
      setEmail(nextStoreInfo.email);
      setAddress(nextStoreInfo.address);
      setTaxNumber(nextStoreInfo.taxNumber);
      setCurrencySymbol(nextStoreInfo.currencySymbol);
      setTaxRatePercent(nextStoreInfo.taxRatePercent.toString());
    }
  }, [
    shopSettings.shopName,
    shopSettings.branchCode,
    shopSettings.headerText,
    activeFirm.branchCode,
    shopSettings.tagline,
    shopSettings.phone,
    shopSettings.email,
    shopSettings.address,
    shopSettings.taxNumber,
    shopSettings.currencySymbol,
    shopSettings.taxRatePercent
  ]);

  useEffect(() => {
    const merged = buildMergedPrintConfig(shopSettings.printConfig);
    const nextJson = JSON.stringify(merged);
    if (nextJson !== lastPropPrintCfgJsonRef.current) {
      lastPropPrintCfgJsonRef.current = nextJson;
      setPrintCfg(merged);
    }
  }, [shopSettings.printConfig]);

  // Review & Social QR Standee settings state
  const [reviewQrCfg, setReviewQrCfg] = useState<ReviewQrConfig>(() => ({
    ...DEFAULT_REVIEW_QR_CONFIG,
    ...(shopSettings.reviewQrConfig || {})
  }));
  const [qrSavedSuccess, setQrSavedSuccess] = useState(false);
  const [isCounterQrOpen, setIsCounterQrOpen] = useState(false);

  useEffect(() => {
    setReviewQrCfg({
      ...DEFAULT_REVIEW_QR_CONFIG,
      ...(shopSettings.reviewQrConfig || {})
    });
  }, [shopSettings.reviewQrConfig]);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [clearFeedback, setClearFeedback] = useState<string | null>(null);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers) return;
    const nextStoreInfo = {
      shopName: shopName.trim(),
      branchCode: branchCode.trim().toUpperCase() || activeFirm.branchCode,
      headerText: headerText.trim(),
      tagline: tagline.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      taxNumber: taxNumber.trim(),
      currencySymbol: currencySymbol.trim() || '$',
      taxRatePercent: parseFloat(taxRatePercent) || 0
    };
    lastPropStoreInfoJsonRef.current = JSON.stringify(nextStoreInfo);
    updateShopSettings(nextStoreInfo);

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleSavePrintSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers) return;
    const normalizedPrintCfg = buildMergedPrintConfig(printCfg);
    lastPropPrintCfgJsonRef.current = JSON.stringify(normalizedPrintCfg);
    setPrintCfg(normalizedPrintCfg);
    updateShopSettings({ printConfig: normalizedPrintCfg });
    setPrintSavedSuccess(true);
    setTimeout(() => setPrintSavedSuccess(false), 2500);
  };

  const handleSaveReviewQrSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers) return;
    updateShopSettings({
      reviewQrConfig: {
        ...reviewQrCfg,
        googleReviewUrl: reviewQrCfg.googleReviewUrl.trim(),
        facebookUrl: reviewQrCfg.facebookUrl.trim(),
        tiktokUrl: reviewQrCfg.tiktokUrl.trim(),
        customUrl: (reviewQrCfg.customUrl || '').trim(),
        rewardNote: reviewQrCfg.rewardNote.trim(),
        ctaHeadline: (reviewQrCfg.ctaHeadline || '').trim(),
        ctaSubtitle: (reviewQrCfg.ctaSubtitle || '').trim()
      }
    });
    setQrSavedSuccess(true);
    setTimeout(() => setQrSavedSuccess(false), 2500);
  };

  const livePreviewStoreContact = useMemo(
    () =>
      resolveStoreWhatsAppContact({
        ...shopSettings,
        shopName: shopName.trim() || shopSettings.shopName,
        address: address.trim() || shopSettings.address,
        phone: phone.trim() || shopSettings.phone
      }),
    [shopSettings, shopName, address, phone]
  );

  const liveActiveQrUrl = useMemo(() => {
    const raw =
      reviewQrCfg.activePlatform === 'google_review'
        ? reviewQrCfg.googleReviewUrl
        : reviewQrCfg.activePlatform === 'facebook'
        ? reviewQrCfg.facebookUrl
        : reviewQrCfg.activePlatform === 'tiktok'
        ? reviewQrCfg.tiktokUrl
        : reviewQrCfg.customUrl || '';
    return normalizeQrTargetUrl(raw);
  }, [reviewQrCfg]);

  const yearlySummary = useMemo(() => {
    const prefix = `${closingYear}-`;
    const yrInvoices = invoices.filter((i) => i.date.startsWith(prefix));
    const yrPurchases = purchaseBills.filter((b) => b.date.startsWith(prefix));
    const yrSaleReturns = saleReturns.filter((sr) => sr.date.startsWith(prefix));
    const yrPurchaseReturns = purchaseReturns.filter((pr) => pr.date.startsWith(prefix));
    const yrCashBank = cashBankTransactions.filter((t) => t.date.startsWith(prefix));
    const salesTotal = yrInvoices.reduce((s, i) => s + i.grandTotal, 0);
    const purchasesTotal = yrPurchases.reduce((s, b) => s + b.grandTotal, 0);
    const lockedCount = lockedPeriods.filter((lp) => lp.month.startsWith(prefix)).length;
    const totalReceivables =
      customers.filter((c) => c.currentBalance > 0).reduce((s, c) => s + c.currentBalance, 0) +
      suppliers.filter((s) => s.pendingBalance > 0).reduce((sum, s) => sum + s.pendingBalance, 0);
    const totalPayables =
      customers.filter((c) => c.currentBalance < 0).reduce((s, c) => s + Math.abs(c.currentBalance), 0) +
      suppliers.filter((s) => s.pendingBalance < 0).reduce((sum, s) => sum + Math.abs(s.pendingBalance), 0);
    return {
      invoiceCount: yrInvoices.length,
      salesTotal,
      purchaseCount: yrPurchases.length,
      purchasesTotal,
      saleReturnsCount: yrSaleReturns.length,
      purchaseReturnsCount: yrPurchaseReturns.length,
      cashBankCount: yrCashBank.length,
      lockedCount,
      totalReceivables,
      totalPayables,
      yrInvoices,
      yrPurchases,
      yrSaleReturns,
      yrPurchaseReturns,
      yrCashBank
    };
  }, [
    closingYear,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    cashBankTransactions,
    lockedPeriods,
    customers,
    suppliers
  ]);

  const handleDownloadYearlyArchive = () => {
    const archivePayload = {
      appName: shopSettings.shopName,
      archiveType: 'Fiscal Year Closing Archive',
      fiscalYear: closingYear,
      exportedAt: new Date().toISOString(),
      summary: {
        salesInvoices: yearlySummary.invoiceCount,
        salesTotal: yearlySummary.salesTotal,
        purchaseBills: yearlySummary.purchaseCount,
        purchasesTotal: yearlySummary.purchasesTotal,
        saleReturns: yearlySummary.saleReturnsCount,
        purchaseReturns: yearlySummary.purchaseReturnsCount,
        cashBankTransactions: yearlySummary.cashBankCount,
        closingReceivables: yearlySummary.totalReceivables,
        closingPayables: yearlySummary.totalPayables
      },
      records: {
        invoices: yearlySummary.yrInvoices,
        purchaseBills: yearlySummary.yrPurchases,
        saleReturns: yearlySummary.yrSaleReturns,
        purchaseReturns: yearlySummary.yrPurchaseReturns,
        cashBankTransactions: yearlySummary.yrCashBank
      }
    };
    const blob = new Blob([JSON.stringify(archivePayload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fiscal_archive_${closingYear}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    logActivity({
      module: 'Period Lock',
      action: 'Exported Fiscal Year Archive',
      referenceId: closingYear,
      summary: `Exported ${closingYear} Fiscal Year Archive (${yearlySummary.invoiceCount} sales, ${yearlySummary.purchaseCount} purchases)`
    });
    setPeriodLockFeedback({
      type: 'success',
      message: `Downloaded ${closingYear} Fiscal Year Closing Archive JSON.`
    });
  };

  const handleLockFullYear = () => {
    if (!canManageUsers) return;
    let newlyLocked = 0;
    for (let m = 1; m <= 12; m++) {
      const monthKey = `${closingYear}-${String(m).padStart(2, '0')}`;
      const res = lockAccountingPeriod(monthKey, `Year-End Closing ${closingYear}`);
      if (res.ok) newlyLocked += 1;
    }
    setPeriodLockFeedback({
      type: 'success',
      message:
        newlyLocked > 0
          ? `Year-End Closing applied: locked ${newlyLocked} month(s) in ${closingYear}.`
          : `All 12 months of ${closingYear} are already locked.`
    });
  };

  const escapeCsvCell = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const triggerCsvDownload = (
    filename: string,
    headers: string[],
    rows: (string | number | undefined | null)[][]
  ) => {
    const csvContent =
      '\uFEFF' +
      [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((row) => row.map(escapeCsvCell).join(','))
      ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportDevicesCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    const headers = [
      'Unit ID',
      'Department / Category',
      'Brand',
      'Model Name',
      'Storage & Variant',
      'Color',
      'IMEI 1 / Primary ID',
      'IMEI 2',
      'Chassis Number',
      'Motor / Battery Serial',
      'Serial Number',
      'Condition',
      'Battery Health (%)',
      ...(canViewCost ? ['Purchase Cost'] : []),
      'Selling Price',
      'Status',
      'Supplier',
      'Purchase Date',
      'Warranty (Months)',
      'Barcode',
      'Sold Date',
      'Sold Invoice ID',
      'Notes'
    ];

    const rows = devices.map((d) => {
      const cat = resolveDeviceCategory(d);
      return [
        d.id,
        PRODUCT_CATEGORY_META[cat].label,
        d.brand,
        d.modelName,
        d.variant,
        d.color,
        d.imei1,
        d.imei2 || '',
        d.chassisNumber || '',
        d.motorOrBatterySerial || '',
        d.serialNumber || '',
        d.condition,
        d.batteryHealth !== undefined ? d.batteryHealth : '',
        ...(canViewCost ? [d.purchaseCost.toFixed(2)] : []),
        d.sellingPrice.toFixed(2),
        d.status,
        d.supplierName || d.supplierId || '',
        d.purchaseDate,
        d.warrantyMonths,
        d.barcode,
        d.soldDate || '',
        d.soldInvoiceId || '',
        d.notes || ''
      ];
    });

    triggerCsvDownload(`unit_inventory_${today}.csv`, headers, rows);
    setExportFeedback(`Exported ${devices.length} unit records to CSV`);
    setTimeout(() => setExportFeedback(null), 3000);
  };

  const handleExportAccessoriesCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    const headers = [
      'Item ID',
      'Department',
      'Item Name',
      'Brand',
      'Category',
      'SKU',
      'Barcode',
      'Compatible Models',
      'Stock Quantity',
      'Min Reorder Level',
      ...(canViewCost ? ['Cost Price'] : []),
      'Retail Price',
      'Warranty (Months)',
      'Shelf Location'
    ];

    const rows = accessories.map((a) => [
      a.id,
      PRODUCT_CATEGORY_META[resolveAccessoryCategory(a)].label,
      a.name,
      a.brand,
      a.category,
      a.sku,
      a.barcode,
      a.compatibleModels,
      a.stockQuantity,
      a.minReorderLevel,
      ...(canViewCost ? [a.costPrice.toFixed(2)] : []),
      a.retailPrice.toFixed(2),
      a.warrantyMonths ?? '',
      a.locationShelf
    ]);

    triggerCsvDownload(`accessories_appliances_batch_${today}.csv`, headers, rows);
    setExportFeedback(`Exported ${accessories.length} accessories & batch appliances to CSV`);
    setTimeout(() => setExportFeedback(null), 3000);
  };

  const handleExportRepairsCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    const headers = [
      'Ticket ID',
      'Customer Name',
      'Customer Phone',
      'Customer Email',
      'Device Model',
      'IMEI or Serial',
      'Device Passcode',
      'Physical Condition',
      'Problem Description',
      'Diagnosis Notes',
      'Estimated Cost',
      'Advance Paid',
      'Final Cost',
      'Service Status',
      'Assigned Technician',
      'Parts Consumed',
      'Date Received',
      'Date Completed',
      'Warranty (Days)'
    ];

    const rows = repairs.map((r) => [
      r.id,
      r.customerName,
      r.customerPhone,
      r.customerEmail || '',
      r.deviceModel,
      r.imeiOrSerial,
      r.devicePasscode || '',
      r.deviceCondition || '',
      r.problemDescription,
      r.diagnosisNotes || '',
      r.estimatedCost.toFixed(2),
      r.advancePaid.toFixed(2),
      r.finalCost !== undefined ? r.finalCost.toFixed(2) : '',
      r.status,
      r.technician,
      r.partsUsed.map((p) => `${p.name} (Qty: ${p.quantity})`).join('; '),
      r.dateReceived,
      r.dateCompleted || '',
      r.warrantyDays
    ]);

    triggerCsvDownload(`repair_service_records_${today}.csv`, headers, rows);
    setExportFeedback(`Exported ${repairs.length} repair job records to CSV`);
    setTimeout(() => setExportFeedback(null), 3000);
  };

  const handleExportMasterInventoryCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    const headers = [
      'Department / Category',
      'Item Code / ID',
      'Name / Model',
      'Brand / Sub-Category',
      'Variant / Specification',
      'Identifier 1 (IMEI / Chassis / SKU)',
      'Identifier 2 (Motor / Serial / Barcode)',
      'Stock Quantity',
      'Condition / Shelf',
      ...(canViewCost ? ['Cost Basis'] : []),
      'Retail Price',
      'Current Status'
    ];

    const deviceRows = devices.map((d) => {
      const cat = resolveDeviceCategory(d);
      return [
        PRODUCT_CATEGORY_META[cat].label,
        d.id,
        `${d.brand} ${d.modelName}`,
        d.brand,
        `${d.variant} - ${d.color}`,
        d.chassisNumber || d.imei1,
        d.motorOrBatterySerial || d.serialNumber || d.barcode,
        d.status === 'In Stock' ? 1 : 0,
        d.condition,
        ...(canViewCost ? [d.purchaseCost.toFixed(2)] : []),
        d.sellingPrice.toFixed(2),
        d.status
      ];
    });

    const accessoryRows = accessories.map((a) => [
      PRODUCT_CATEGORY_META[resolveAccessoryCategory(a)].label,
      a.id,
      a.name,
      `${a.brand} · ${a.category}`,
      `For: ${a.compatibleModels}`,
      a.sku,
      a.barcode,
      a.stockQuantity,
      `Shelf ${a.locationShelf}`,
      ...(canViewCost ? [a.costPrice.toFixed(2)] : []),
      a.retailPrice.toFixed(2),
      a.stockQuantity > a.minReorderLevel
        ? 'In Stock'
        : a.stockQuantity > 0
        ? 'Low Stock'
        : 'Out of Stock'
    ]);

    triggerCsvDownload(
      `master_store_inventory_${today}.csv`,
      headers,
      [...deviceRows, ...accessoryRows]
    );
    setExportFeedback(
      `Exported complete master inventory (${devices.length + accessories.length} items) to CSV`
    );
    setTimeout(() => setExportFeedback(null), 3000);
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    ...(isSuperAdmin
      ? [{ id: 'firms' as const, label: `Manage Firms / Branches (${firms.length})`, icon: Building2 }]
      : []),
    ...(canManageUsers
      ? [
          { id: 'store' as const, label: 'General Settings', icon: Building },
          { id: 'print' as const, label: 'Print Settings', icon: Printer }
        ]
      : []),
    ...(canBackup || canManageUsers
      ? [{ id: 'backup' as const, label: 'Accounting & Backup', icon: Database }]
      : []),
    ...(canManageUsers
      ? [
          {
            id: 'period_lock' as const,
            label: `Period Lock & Year-End (${lockedPeriods.length})`,
            icon: Lock
          },
          { id: 'users' as const, label: 'Staff & Roles', icon: Shield },
          { id: 'shifts' as const, label: 'Shift Log', icon: Clock },
          { id: 'audit' as const, label: 'Activity Audit Log', icon: Activity }
        ]
      : [])
  ];

  return (
    <div className="space-y-6 max-w-6xl">
      <div className={isCounterQrOpen ? 'space-y-6 print:hidden' : 'space-y-6'}>
      {/* Top Header + Navigation Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-600" />
            <span>Settings, Staff Access, Audit Logs & Data Backups</span>
          </h2>
          <p className="text-xs text-[#475569] mt-1">
            Manage JSON backups & restores, staff role permissions, shift attendance, activity audit trails, and store profile settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB: MANAGE FIRMS / BRANCHES (SUPER ADMIN ONLY) */}
      {activeSubTab === 'firms' && isSuperAdmin && <FirmsManagementPanel />}

      {/* TAB 1: CLOUD SYNC, BACKUP, RESTORE & CSV EXPORTS */}
      {activeSubTab === 'backup' && (
        <div className="space-y-6">
          {/* Firebase Real-Time Shared Store Cloud Sync */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isBrowserOnline && cloudSyncStatus !== 'error'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  <Cloud className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] flex flex-wrap items-center gap-2">
                    <span>Shared Store Cloud Sync (Auto-Synced Across All Devices)</span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                        cloudSyncStatus === 'error'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : cloudSyncStatus === 'offline_queued' ||
                            (!isBrowserOnline && hasPendingCloudWrites)
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : cloudSyncStatus === 'offline_cached' || !isBrowserOnline
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {cloudSyncStatus === 'error'
                        ? 'Sync Error'
                        : cloudSyncStatus === 'offline_queued' ||
                          (!isBrowserOnline && hasPendingCloudWrites)
                        ? 'Offline · Changes Queued'
                        : cloudSyncStatus === 'offline_cached' || !isBrowserOnline
                        ? 'Offline · Cached Data Active'
                        : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
                        ? 'Syncing...'
                        : 'Live Sync Active'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Every laptop, counter PC, and mobile browser opening this store URL connects directly to the shared store cloud database—no Google sign-in or separate links needed. Offline cache keeps billing working if internet drops and syncs automatically when back online.
                  </p>
                </div>
              </div>

              <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-lg whitespace-nowrap self-start sm:self-auto">
                Always Connected
              </span>
            </div>

            {/* Offline Persistence & Connectivity Status Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center gap-2.5">
                <Database
                  className={`w-4 h-4 shrink-0 ${
                    cloudPersistenceEnabled ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[#475569]">Firestore Offline Cache</div>
                  <div className="font-semibold text-[#0F172A] truncate mt-0.5">
                    {cloudPersistenceEnabled ? 'IndexedDB Multi-Tab Active' : 'Memory Fallback'}
                  </div>
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center gap-2.5">
                {isBrowserOnline ? (
                  <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-[#475569]">Network Connectivity</div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      isBrowserOnline ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isBrowserOnline ? 'Online' : 'Offline Mode'}
                  </div>
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center gap-2.5">
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${
                    hasPendingCloudWrites
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[#475569]">Offline Write Queue</div>
                  <div className="font-semibold text-[#0F172A] truncate mt-0.5">
                    {hasPendingCloudWrites ? 'Pending Auto-Sync' : 'All Changes Synced'}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg min-w-0">
                  <div className="text-[#475569]">Isolated Firm Cloud Path ({activeFirm.branchCode})</div>
                  <div className="font-mono font-bold text-[#0F172A] truncate mt-0.5">
                    firms/{activeFirmId}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Synced Cloud Records</div>
                  <div className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5">
                    {cloudRecordCount} documents
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Last Synced</div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">
                    {cloudLastSyncedAt ? new Date(cloudLastSyncedAt).toLocaleTimeString() : 'Connecting...'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isCloudActionBusy || !isBrowserOnline}
                  onClick={async () => {
                    setIsCloudActionBusy(true);
                    setCloudActionFeedback(null);
                    const res = await pullCloudDataNow();
                    setIsCloudActionBusy(false);
                    setCloudActionFeedback(
                      res.ok
                        ? { type: 'success', message: 'Pulled latest store data from Firebase Cloud.' }
                        : { type: 'error', message: res.error || 'Failed to pull from cloud.' }
                    );
                  }}
                  className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCloudActionBusy ? 'animate-spin' : ''}`} />
                  <span>Pull Latest from Cloud</span>
                </button>

                <button
                  type="button"
                  disabled={isCloudActionBusy}
                  onClick={async () => {
                    setIsCloudActionBusy(true);
                    setCloudActionFeedback(null);
                    const res = await pushLocalDataToCloud();
                    setIsCloudActionBusy(false);
                    setCloudActionFeedback(
                      res.ok
                        ? {
                            type: 'success',
                            message: isBrowserOnline
                              ? 'Uploaded local store data to Firebase Cloud.'
                              : 'Saved changes to offline IndexedDB queue — will sync automatically when back online.'
                          }
                        : { type: 'error', message: res.error || 'Failed to upload to cloud.' }
                    );
                  }}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold rounded-lg flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isBrowserOnline ? 'Push Local Data to Cloud' : 'Queue Local Data for Sync'}</span>
                </button>
              </div>
            </div>

            {(cloudSyncError || cloudActionFeedback) && (
              <div
                className={`p-3 rounded-lg border text-xs font-medium ${
                  cloudActionFeedback?.type === 'success' && !cloudSyncError
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {cloudSyncError || cloudActionFeedback?.message}
              </div>
            )}
          </div>

          <BackupRestorePanel />

          {/* CSV Spreadsheet Exports */}
          {canBackup && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      CSV Spreadsheet Exports (Excel / Google Sheets)
                    </h3>
                    <p className="text-[11px] text-[#475569]">
                      UTF-8 BOM formatted inventory & service spreadsheets
                    </p>
                  </div>
                </div>
                {exportFeedback && (
                  <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" /> {exportFeedback}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                        Phones & Devices Inventory
                      </span>
                      <span className="font-mono text-[10px] text-[#475569] bg-white px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                        {devices.length} records
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] mt-1">
                      Full smartphone inventory including IMEI 1 & 2, serials, condition, and sold history.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportDevicesCsv}
                    className="w-full py-2 px-3 bg-white hover:bg-indigo-50 text-indigo-600 font-semibold rounded-lg border border-[#E2E8F0] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Phones CSV</span>
                  </button>
                </div>

                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-sky-600" />
                        Repair & Service Records
                      </span>
                      <span className="font-mono text-[10px] text-[#475569] bg-white px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                        {repairs.length} records
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] mt-1">
                      Complete service log with customer details, diagnostic notes, parts used, and statuses.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportRepairsCsv}
                    className="w-full py-2 px-3 bg-white hover:bg-sky-50 text-sky-700 font-semibold rounded-lg border border-[#E2E8F0] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Repair Records CSV</span>
                  </button>
                </div>

                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <Headphones className="w-3.5 h-3.5 text-amber-600" />
                        Accessories & Spare Parts
                      </span>
                      <span className="font-mono text-[10px] text-[#475569] bg-white px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                        {accessories.length} records
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] mt-1">
                      Accessories catalog with SKUs, barcodes, compatibility, stock counts, and shelf locations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportAccessoriesCsv}
                    className="w-full py-2 px-3 bg-white hover:bg-amber-50 text-amber-700 font-semibold rounded-lg border border-[#E2E8F0] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Accessories CSV</span>
                  </button>
                </div>

                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-emerald-600" />
                        Master Store Inventory
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-semibold">
                        {devices.length + accessories.length} total items
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] mt-1">
                      Unified catalog combining both smartphones and accessories into a single spreadsheet.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportMasterInventoryCsv}
                    className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg border border-emerald-200 flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Master Inventory CSV</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Yearly Closing & Fiscal Archive Quick Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Archive className="w-4 h-4 text-indigo-600" />
                <span>Yearly Closing &amp; Fiscal Period Lock</span>
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Archive year-end transactions ({closingYear}) or lock completed fiscal months against accidental edits. Currently{' '}
                <strong className="font-mono text-[#0F172A]">{lockedPeriods.length}</strong> month(s) locked.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadYearlyArchive}
                className="px-3.5 py-2 bg-white hover:bg-indigo-50 text-indigo-700 font-semibold text-xs rounded-lg border border-indigo-200 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export {closingYear} Archive</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('period_lock')}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Manage Locks &amp; Year-End</span>
              </button>
            </div>
          </div>

          {/* Code-Protected Factory Zero Reset */}
          {canClearAll && (
            <div className="bg-white border border-rose-200 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-rose-800">
                  Reset Store Database to Zero (Protected)
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Clears all phones, accessories, bills, party ledgers, and cash entries to zero while keeping staff accounts intact. Download a JSON backup first.
                </p>
                {clearFeedback && (
                  <p className="text-xs font-semibold text-emerald-700 mt-1.5">
                    {clearFeedback}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsClearModalOpen(true)}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-lg border border-rose-200 flex items-center gap-1.5 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Clear All Data to Zero</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB: PRINT SETTINGS (CUSTOM FIELDS & TERMS) */}
      {activeSubTab === 'print' && (
        <form
          onSubmit={handleSavePrintSettings}
          className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5 shadow-sm text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Printer className="w-4 h-4 text-indigo-600" />
                <span>Invoice Print Layout, Visible Fields &amp; Terms</span>
              </h3>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Tick which fields appear on printed A4 Invoices and 80mm Thermal POS receipts, and customize your warranty terms.
              </p>
            </div>
            {printSavedSuccess && (
              <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Print Settings Saved!
              </span>
            )}
          </div>

          {!canManageUsers && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Only an Admin can modify store print preferences.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[#475569] font-semibold mb-1">
                Default Print Format
              </label>
              <select
                value={printCfg.defaultFormat}
                disabled={!canManageUsers}
                onChange={(e) =>
                  setPrintCfg((prev) => ({
                    ...prev,
                    defaultFormat: e.target.value as 'a4' | 'thermal'
                  }))
                }
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] disabled:opacity-60"
              >
                <option value="a4">Full Corporate Invoice (A4)</option>
                <option value="thermal">POS Thermal Slip (80mm)</option>
              </select>
            </div>

            <div>
              <label className="block text-[#475569] font-semibold mb-1">
                Invoice Document Heading
              </label>
              <input
                type="text"
                value={printCfg.invoiceHeaderTitle}
                disabled={!canManageUsers}
                onChange={(e) =>
                  setPrintCfg((prev) => ({ ...prev, invoiceHeaderTitle: e.target.value }))
                }
                placeholder="TAX INVOICE"
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-[#475569] font-semibold mb-1">
                Thermal Receipt Footer Note
              </label>
              <input
                type="text"
                value={printCfg.footerNote}
                disabled={!canManageUsers}
                onChange={(e) =>
                  setPrintCfg((prev) => ({ ...prev, footerNote: e.target.value }))
                }
                placeholder="Thank you for shopping with us!"
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <div className="font-bold text-[#0F172A] mb-2">
              Select Visible Fields on Printed Bills (Tick to Show)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                [
                  { key: 'showTagline', label: 'Store Tagline / Subtitle' },
                  { key: 'showAddress', label: 'Store Physical Address' },
                  { key: 'showPhoneEmail', label: 'Store Phone & Email' },
                  { key: 'showTaxNumber', label: 'Store Tax / GST Number' },
                  { key: 'showCreatedBy', label: 'Cashier / Staff Name' },
                  { key: 'showCustomerPhone', label: 'Customer Phone Number' },
                  { key: 'showCustomerEmail', label: 'Customer Email Address' },
                  { key: 'showCustomerGst', label: 'Customer Tax / GSTIN' },
                  { key: 'showIdentifiers', label: 'IMEI / Chassis / Motor / Serial' },
                  { key: 'showWarrantyColumn', label: 'Warranty Column / Duration' },
                  { key: 'showDiscountColumn', label: 'Line Item Discount Column' },
                  { key: 'showTaxRow', label: 'Sales Tax Summary Row' },
                  { key: 'showTradeInDetails', label: 'Trade-In / Exchange Details' },
                  { key: 'showTermsAndConditions', label: 'Warranty Terms & Conditions' },
                  { key: 'showSignatures', label: 'Customer & Store Signatures' }
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(printCfg[item.key])}
                    disabled={!canManageUsers}
                    onChange={(e) =>
                      setPrintCfg((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked
                      }))
                    }
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-medium text-[#0F172A]">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#0F172A] mb-1">
              Invoice Warranty Terms &amp; Conditions (One clause per line)
            </label>
            <textarea
              rows={4}
              value={printCfg.termsAndConditions}
              disabled={!canManageUsers}
              onChange={(e) =>
                setPrintCfg((prev) => ({ ...prev, termsAndConditions: e.target.value }))
              }
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          {canManageUsers && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Print Settings</span>
              </button>
            </div>
          )}
        </form>
      )}

      {activeSubTab === 'print' && (
        <div className="bg-white border border-indigo-200 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Printable Counter QR Standee / Review &amp; Social Reward Card
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Print an A6 counter card, 2-sided tent standee, or half-page poster for Google Reviews, Facebook, or TikTok rewards.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSubTab('store')}
              className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] font-semibold text-xs rounded-lg"
            >
              Configure QR Links
            </button>
            <button
              type="button"
              onClick={() => setIsCounterQrOpen(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Counter QR Card</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: USERS, ROLES & PERMISSIONS */}
      {activeSubTab === 'users' && (
        <StaffUsersPanel onOpenSwitchModal={() => onOpenSwitchUser?.()} />
      )}

      {/* TAB 3: SHIFT & ONLINE ATTENDANCE LOG */}
      {activeSubTab === 'shifts' && <ShiftLogPanel />}

      {/* TAB 4: ACTIVITY & SALES AUDIT LOG */}
      {activeSubTab === 'audit' && <AuditLogPanel />}

      {/* TAB 5: FISCAL ACCOUNTING PERIOD LOCK */}
      {activeSubTab === 'period_lock' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  <span>Accounting Period / Fiscal Month Lock</span>
                </h3>
                <p className="text-xs text-[#475569] mt-1">
                  Lock completed accounting months to make past sales, purchases, returns, cash/bank entries, and party ledgers read-only against accidental edits or deletions.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono font-semibold text-[#0F172A]">
                {lockedPeriods.length} Locked Month{lockedPeriods.length === 1 ? '' : 's'}
              </span>
            </div>

            {!canManageUsers ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Only Admin users can lock or unlock fiscal accounting months.</span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const res = lockAccountingPeriod(lockMonthInput, lockNoteInput);
                  if (res.ok) {
                    setPeriodLockFeedback({
                      type: 'success',
                      message: `Locked ${formatPeriodMonthLabel(lockMonthInput)}. All transactions in this month are now read-only.`
                    });
                    setLockNoteInput('');
                  } else {
                    setPeriodLockFeedback({
                      type: 'error',
                      message: res.error || 'Unable to lock period.'
                    });
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[#475569] font-semibold mb-1">
                    Select Month (YYYY-MM)
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] pointer-events-none" />
                    <input
                      type="month"
                      required
                      value={lockMonthInput}
                      onChange={(e) => setLockMonthInput(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-2.5 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-[#475569] font-semibold mb-1">
                    Audit / Closing Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={lockNoteInput}
                    onChange={(e) => setLockNoteInput(e.target.value)}
                    placeholder="e.g. Monthly Tax Filing & Partner Settlement Completed"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Fiscal Month</span>
                  </button>
                </div>
              </form>
            )}

            {periodLockFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 font-medium ${
                  periodLockFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {periodLockFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{periodLockFeedback.message}</span>
              </div>
            )}
          </div>

          {/* Yearly Closing & Fiscal Archive */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Archive className="w-4 h-4 text-indigo-600" />
                  <span>Yearly Closing &amp; Fiscal Year Archive</span>
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Review annual turnover, export a standalone year-end fiscal archive file, and lock all 12 months of the selected fiscal year.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <label className="font-semibold text-[#475569]">Fiscal Year:</label>
                <select
                  value={closingYear}
                  onChange={(e) => setClosingYear(e.target.value)}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 font-mono font-bold text-[#0F172A]"
                >
                  {Array.from({ length: 5 }).map((_, i) => {
                    const yr = String(new Date().getFullYear() - i);
                    return (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div className="text-[#475569]">{closingYear} Sales ({yearlySummary.invoiceCount})</div>
                <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums mt-0.5">
                  {shopSettings.currencySymbol}
                  {yearlySummary.salesTotal.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div className="text-[#475569]">{closingYear} Purchases ({yearlySummary.purchaseCount})</div>
                <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums mt-0.5">
                  {shopSettings.currencySymbol}
                  {yearlySummary.purchasesTotal.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div className="text-[#475569]">Closing Receivables / Payables</div>
                <div className="font-mono font-bold text-xs mt-0.5 tabular-nums">
                  <span className="text-emerald-700">
                    +{shopSettings.currencySymbol}
                    {yearlySummary.totalReceivables.toLocaleString()}
                  </span>{' '}
                  /{' '}
                  <span className="text-rose-700">
                    -{shopSettings.currencySymbol}
                    {yearlySummary.totalPayables.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div className="text-[#475569]">Months Locked in {closingYear}</div>
                <div className="font-mono font-bold text-sm text-indigo-700 tabular-nums mt-0.5">
                  {yearlySummary.lockedCount} / 12
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleDownloadYearlyArchive}
                className="px-4 py-2 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-xs rounded-lg flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {closingYear} Fiscal Archive (.json)</span>
              </button>
              {canManageUsers && (
                <button
                  type="button"
                  onClick={handleLockFullYear}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Close &amp; Lock Full Year {closingYear}</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Locked Fiscal Periods History
              </h4>
              <span className="text-[11px] text-[#475569]">
                Admin-only unlock requires confirmation code
              </span>
            </div>

            {lockedPeriods.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#475569]">
                <Unlock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-[#0F172A]">No Fiscal Months Locked</p>
                <p className="mt-1">
                  All accounting periods are currently open for posting and edits.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">Fiscal Month</th>
                      <th className="py-2.5 px-4">Period Activity</th>
                      <th className="py-2.5 px-4">Locked By</th>
                      <th className="py-2.5 px-4">Audit Note</th>
                      <th className="py-2.5 px-4 text-right">Status / Unlock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {lockedPeriods.map((lp) => {
                      const invCount = invoices.filter((i) => i.date.startsWith(lp.month)).length;
                      const pbCount = purchaseBills.filter((b) => b.date.startsWith(lp.month)).length;
                      const cbCount = cashBankTransactions.filter((t) =>
                        t.date.startsWith(lp.month)
                      ).length;

                      return (
                        <tr key={lp.month} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#0F172A]">
                              {formatPeriodMonthLabel(lp.month)}
                            </div>
                            <div className="text-[11px] font-mono text-[#475569]">{lp.month}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#475569]">
                            {invCount} Sale{invCount === 1 ? '' : 's'} · {pbCount} Purchase
                            {pbCount === 1 ? '' : 's'} · {cbCount} Cash/Bank
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#0F172A]">
                              {lp.lockedByName || 'Store Admin'}
                            </div>
                            <div className="text-[10px] font-mono text-[#475569]">
                              {new Date(lp.lockedAt).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#475569]">{lp.note || '—'}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold mr-2">
                              <Lock className="w-3 h-3" /> Read-Only
                            </span>
                            {canManageUsers && (
                              <button
                                type="button"
                                onClick={() => setUnlockMonthTarget(lp.month)}
                                className="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-md text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>Unlock</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: STORE PROFILE, ACTIVE STAFF & APP */}
      {activeSubTab === 'store' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Active User / Switch User & Role Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] flex flex-wrap items-center gap-2">
                    <span className="truncate">
                      {currentUser ? currentUser.name : 'Terminal Locked'}
                    </span>
                    {currentUser && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {currentUser.role}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Switch active staff operator, shift cashier, or Store Admin permissions.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                {onOpenSwitchUser && (
                  <button
                    type="button"
                    onClick={onOpenSwitchUser}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Switch User</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={logoutUser}
                  className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Lock / Sign Out</span>
                </button>
              </div>
            </div>

            {/* Mobile & Desktop App (PWA) Installation Card */}
            <div className="bg-white border border-emerald-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] flex flex-wrap items-center gap-2">
                    <span>Install Mobile & Desktop App</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      PWA Ready
                    </span>
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Add CellularPOS to your Android, iPhone, or desktop home screen for standalone app mode and offline access.
                  </p>
                </div>
              </div>

              {onOpenInstallModal && (
                <button
                  type="button"
                  onClick={onOpenInstallModal}
                  className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap self-stretch sm:self-auto shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Install App / Guide</span>
                </button>
              )}
            </div>
          </div>

          {isSuperAdmin && <ChangeAdminPasswordCard />}

          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Firm / Branch Profile &amp; Invoice Header ({activeFirm.branchCode})
                </h3>
              </div>
              {savedSuccess && (
                <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Settings Saved!
                </span>
              )}
            </div>

            {!canManageUsers && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Only an Admin can modify store legal details and tax rates.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Firm / Branch Legal Name
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                  required
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Branch Code
                </label>
                <input
                  type="text"
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                  disabled={!canManageUsers || !isSuperAdmin}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold uppercase text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Invoice &amp; Thermal Header Banner Text
                </label>
                <input
                  type="text"
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  disabled={!canManageUsers}
                  placeholder="e.g. OFFICIAL AUTHORIZED DEALER"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Tagline / Business Subtitle
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Official Support Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Store Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#475569] font-medium mb-1">
                  Store Physical Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Tax Registration / GSTIN / VAT ID
                </label>
                <input
                  type="text"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  disabled={!canManageUsers}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Currency Symbol
                  </label>
                  <input
                    type="text"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    disabled={!canManageUsers}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono font-bold focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Sales Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={taxRatePercent}
                    onChange={(e) => setTaxRatePercent(e.target.value)}
                    disabled={!canManageUsers}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            {canManageUsers && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Update Store Details</span>
                </button>
              </div>
            )}
          </form>

          {/* Review & Social Follow QR Code + Reward Note + Printable Counter QR Card */}
          <form
            onSubmit={handleSaveReviewQrSettings}
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5 shadow-sm"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Review &amp; Social Follow QR Code + Reward Note
                  </h3>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Configure your Google Review, Facebook, or TikTok links and customer reward note, then print a counter-ready QR Standee Card.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {qrSavedSuccess && (
                  <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> QR &amp; Reward Saved!
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsCounterQrOpen(true)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Counter QR Card</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Links, Reward Note & Standee Options */}
              <div className="lg:col-span-7 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[#475569] font-semibold mb-1.5">
                    Primary Counter QR Platform
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      ['google_review', 'facebook', 'tiktok', 'custom'] as ReviewQrPlatform[]
                    ).map((plat) => (
                      <button
                        key={plat}
                        type="button"
                        disabled={!canManageUsers}
                        onClick={() =>
                          setReviewQrCfg((prev) => ({ ...prev, activePlatform: plat }))
                        }
                        className={`px-3 py-2 rounded-lg font-semibold border text-center transition-colors disabled:opacity-60 ${
                          reviewQrCfg.activePlatform === plat
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-slate-100'
                        }`}
                      >
                        {PLATFORM_META[plat].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Google Review Link
                    </label>
                    <input
                      type="url"
                      value={reviewQrCfg.googleReviewUrl}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({
                          ...prev,
                          googleReviewUrl: e.target.value
                        }))
                      }
                      disabled={!canManageUsers}
                      placeholder="https://g.page/r/.../review"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Facebook Page Link
                    </label>
                    <input
                      type="url"
                      value={reviewQrCfg.facebookUrl}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({ ...prev, facebookUrl: e.target.value }))
                      }
                      disabled={!canManageUsers}
                      placeholder="https://facebook.com/yourstore"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      TikTok Profile Link
                    </label>
                    <input
                      type="url"
                      value={reviewQrCfg.tiktokUrl}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({ ...prev, tiktokUrl: e.target.value }))
                      }
                      disabled={!canManageUsers}
                      placeholder="https://tiktok.com/@yourstore"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Custom Promo / Store Link (Optional)
                    </label>
                    <input
                      type="url"
                      value={reviewQrCfg.customUrl || ''}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({ ...prev, customUrl: e.target.value }))
                      }
                      disabled={!canManageUsers}
                      placeholder="https://yourwebsite.com/offer"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Standee Call-to-Action Headline
                    </label>
                    <input
                      type="text"
                      value={reviewQrCfg.ctaHeadline || ''}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({ ...prev, ctaHeadline: e.target.value }))
                      }
                      disabled={!canManageUsers}
                      placeholder="Rate Us & Claim Your Reward!"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Default Counter Standee Layout
                    </label>
                    <select
                      value={reviewQrCfg.cardLayout || 'a6_standee'}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({
                          ...prev,
                          cardLayout: e.target.value as CounterQrLayout
                        }))
                      }
                      disabled={!canManageUsers}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                    >
                      <option value="a6_standee">A6 Counter Card (Desk Standee)</option>
                      <option value="counter_tent">Counter Tent Card (2-Sided Fold)</option>
                      <option value="half_page">Half-Page Promo Poster (A5)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Customer Reward / Promo Note (Shown on Counter Standee)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewQrCfg.rewardNote}
                    onChange={(e) =>
                      setReviewQrCfg((prev) => ({ ...prev, rewardNote: e.target.value }))
                    }
                    disabled={!canManageUsers}
                    placeholder="e.g. Show your 5-star Google review or social follow at the counter to claim a FREE screen protector or instant discount!"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewQrCfg.showStorePhone ?? true}
                      disabled={!canManageUsers}
                      onChange={(e) =>
                        setReviewQrCfg((prev) => ({
                          ...prev,
                          showStorePhone: e.target.checked
                        }))
                      }
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span>Display Store Contact Phone on Standee Card</span>
                  </label>

                  {canManageUsers && (
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save QR &amp; Reward Settings</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Column: Live Standee Mini Preview */}
              <div className="lg:col-span-5">
                <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <span>Live Standee Preview</span>
                    <span className="text-indigo-700">
                      {PLATFORM_META[reviewQrCfg.activePlatform].label}
                    </span>
                  </div>

                  <div className="bg-white border-2 border-slate-900 rounded-xl p-4 text-center space-y-2.5 shadow-xs">
                    <div className="border-b border-slate-200 pb-2">
                      <div className="text-sm font-black text-slate-900 truncate">
                        {livePreviewStoreContact.storeName}
                      </div>
                      <div className="text-[10px] text-slate-600 truncate">
                        {livePreviewStoreContact.storeAddress}
                        {(reviewQrCfg.showStorePhone ?? true) &&
                        livePreviewStoreContact.storePhone
                          ? ` · ${livePreviewStoreContact.storePhone}`
                          : ''}
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-[10px] font-extrabold text-amber-800">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      <span>{PLATFORM_META[reviewQrCfg.activePlatform].badgeText}</span>
                    </div>

                    <div className="text-xs font-extrabold text-slate-900 leading-snug">
                      {reviewQrCfg.ctaHeadline?.trim() ||
                        PLATFORM_META[reviewQrCfg.activePlatform].defaultHeadline}
                    </div>

                    <div className="inline-flex p-2 bg-white border-2 border-slate-900 rounded-xl">
                      {liveActiveQrUrl ? (
                        <QRCodeSVG
                          value={liveActiveQrUrl}
                          size={128}
                          bgColor="#FFFFFF"
                          fgColor="#0F172A"
                          level="H"
                        />
                      ) : (
                        <div className="w-32 h-32 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center p-2 text-center gap-1">
                          <QrCode className="w-7 h-7 text-slate-400" />
                          <span className="text-[10px] font-semibold text-slate-500">
                            Enter {PLATFORM_META[reviewQrCfg.activePlatform].label} URL to preview QR
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-2 bg-amber-50 border border-amber-300 rounded-lg text-[10px] font-bold text-slate-900 flex items-start gap-1.5 text-left">
                      <Gift className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {reviewQrCfg.rewardNote?.trim() ||
                          DEFAULT_REVIEW_QR_CONFIG.rewardNote}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCounterQrOpen(true)}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Open &amp; Print Counter QR Card</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Code-Protected Clear Database Modal */}
      <DeleteConfirmCodeModal
        isOpen={isClearModalOpen}
        title="Clear All Store Data to Zero"
        itemLabel="All Phones, Accessories, Purchase Bills, Sales, Returns & Party Ledgers"
        warningText="This action permanently wipes all transactional data in this browser. Make sure you have downloaded a JSON backup before proceeding."
        details={[
          { label: 'Phones / Models', value: `${devices.length} units` },
          { label: 'Accessories', value: `${accessories.length} items` },
          { label: 'Repairs', value: `${repairs.length} tickets` }
        ]}
        onCancel={() => setIsClearModalOpen(false)}
        onConfirm={() => {
          clearDatabaseToZero();
          setIsClearModalOpen(false);
          setClearFeedback('All store transactional and inventory data has been reset to zero.');
        }}
      />

      {/* Code-Protected Admin Fiscal Period Unlock Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(unlockMonthTarget)}
        title="Unlock Closed Fiscal Period"
        itemLabel={unlockMonthTarget ? formatPeriodMonthLabel(unlockMonthTarget) : ''}
        warningText="Unlocking this fiscal period allows staff with edit permissions to add, edit, or delete historical records in this month again."
        onCancel={() => setUnlockMonthTarget(null)}
        onConfirm={() => {
          if (unlockMonthTarget) {
            const res = unlockAccountingPeriod(unlockMonthTarget);
            if (res.ok) {
              setPeriodLockFeedback({
                type: 'success',
                message: `Unlocked ${formatPeriodMonthLabel(unlockMonthTarget)}. Period is now open.`
              });
            } else {
              setPeriodLockFeedback({
                type: 'error',
                message: res.error || 'Could not unlock period.'
              });
            }
          }
          setUnlockMonthTarget(null);
        }}
      />
      </div>

      <CounterQrStandeeModal
        isOpen={isCounterQrOpen}
        onClose={() => setIsCounterQrOpen(false)}
        shopSettings={{
          ...shopSettings,
          shopName: shopName.trim() || shopSettings.shopName,
          tagline: tagline.trim() || shopSettings.tagline,
          address: address.trim() || shopSettings.address,
          phone: phone.trim() || shopSettings.phone
        }}
        qrConfig={reviewQrCfg}
      />
    </div>
  );
};
