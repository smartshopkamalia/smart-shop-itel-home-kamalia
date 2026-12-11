import React from 'react';
import {
  Smartphone,
  Receipt,
  Wrench,
  DollarSign,
  TrendingUp,
  ArrowUpRight,
  Users,
  Truck,
  ShoppingBag,
  BarChart3,
  HardDriveDownload,
  Lock,
  Zap,
  Tv,
  Headphones,
  Layers,
  CalendarClock,
  MessageCircle,
  Copy,
  Check,
  Activity,
  AlertTriangle,
  Flame,
  Hourglass,
  HeartHandshake
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { ProductCategory, SaleInvoice } from '../types/inventory';
import {
  ALL_PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveAccessoryCategory,
  resolveSaleItemCategory
} from '../utils/categoryHelpers';
import { buildRecoveryDueList, buildWhatsAppShareUrl } from '../utils/businessHelpers';
import { analyzeStockMovement } from '../utils/stockMovementHelpers';
import { buildCustomerCareQueue } from '../utils/customerCareHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';

interface DashboardViewProps {
  setActiveTab: (tab: string) => void;
  onOpenAddDevice: () => void;
  onOpenNewPurchase: () => void;
  onOpenNewRepair: () => void;
  onOpenScanner: () => void;
  onViewInvoice: (invoice: SaleInvoice) => void;
  onOpenInstallModal?: () => void;
  onOpenBackupModal?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  setActiveTab,
  onOpenAddDevice,
  onOpenNewPurchase,
  onOpenNewRepair,
  onOpenBackupModal
}) => {
  const {
    productModels,
    devices,
    accessories,
    repairs,
    invoices,
    saleReturns,
    purchaseBills,
    customers,
    suppliers,
    cashBankTransactions,
    customerCareFollowUps,
    shopSettings,
    currentUser,
    hasPermission
  } = useInventory();

  const canCreateSales = hasPermission('createSales');
  const canViewSales = hasPermission('viewSales');
  const canCreatePurchases = hasPermission('createPurchases');
  const canEditInventory = hasPermission('editInventory');
  const canViewInventory = hasPermission('viewInventory');
  const canViewCost = hasPermission('viewCostAndProfit');
  const canViewKhata = hasPermission('viewKhata');
  const canViewCashBank = hasPermission('viewCashBank');
  const canViewReports = hasPermission('viewReports');
  const canBackup = hasPermission('exportBackup');
  const [copiedRecoveryKey, setCopiedRecoveryKey] = React.useState<string | null>(null);

  const today = new Date().toISOString().split('T')[0];

  const recoveryDueList = React.useMemo(
    () =>
      buildRecoveryDueList({
        customers,
        suppliers,
        invoices,
        today
      }),
    [customers, suppliers, invoices, today]
  );

  const todayAndOverdueList = React.useMemo(
    () => recoveryDueList.filter((item) => item.status === 'overdue' || item.status === 'due_today'),
    [recoveryDueList]
  );

  const totalDueTodayOrOverdue = React.useMemo(
    () => todayAndOverdueList.reduce((s, r) => s + r.receivableBalance, 0),
    [todayAndOverdueList]
  );

  // Today's Snapshot
  const todayInvoices = invoices.filter((i) => i.date === today);
  const todaySalesTotal = todayInvoices.reduce((s, i) => s + i.grandTotal, 0);
  const todayPurchases = purchaseBills.filter((b) => b.date === today);
  const todayPurchasesTotal = todayPurchases.reduce((s, b) => s + b.grandTotal, 0);

  // Core Inventory & Revenue Metrics
  const inStockDevices = devices.filter((d) => d.status === 'In Stock');
  const inventoryCostValue =
    inStockDevices.reduce((sum, d) => sum + d.purchaseCost, 0) +
    accessories.reduce((sum, a) => sum + a.costPrice * a.stockQuantity, 0);
  const inventoryRetailValue =
    inStockDevices.reduce((sum, d) => sum + d.sellingPrice, 0) +
    accessories.reduce((sum, a) => sum + a.retailPrice * a.stockQuantity, 0);
  const totalSalesRevenue = invoices.reduce((sum, inv) => sum + inv.grandTotal, 0);

  // Cash & Bank Balances
  const cashInHand = cashBankTransactions
    .filter((t) => t.accountType === 'cash')
    .reduce((sum, t) => sum + (t.type === 'in' ? t.amount : -t.amount), 0);
  const bankBalance = cashBankTransactions
    .filter((t) => t.accountType === 'bank')
    .reduce((sum, t) => sum + (t.type === 'in' ? t.amount : -t.amount), 0);

  // Party Khata Totals (Unified Net Balance: > 0 = You Will Get [Green], < 0 = You Will Give [Red])
  const totalReceivable =
    customers
      .filter((c) => c.currentBalance > 0)
      .reduce((sum, c) => sum + c.currentBalance, 0) +
    suppliers
      .filter((s) => s.pendingBalance > 0)
      .reduce((sum, s) => sum + s.pendingBalance, 0);
  const totalPayable =
    customers
      .filter((c) => c.currentBalance < 0)
      .reduce((sum, c) => sum + Math.abs(c.currentBalance), 0) +
    suppliers
      .filter((s) => s.pendingBalance < 0)
      .reduce((sum, s) => sum + Math.abs(s.pendingBalance), 0);

  // Repairs
  const activeRepairs = repairs.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Cancelled'
  );
  const readyRepairs = repairs.filter((r) => r.status === 'Ready For Pickup');
  const lowStockCount = accessories.filter(
    (a) => a.stockQuantity <= a.minReorderLevel
  ).length;

  const cur = shopSettings.currencySymbol;

  // Department / Category Breakdown for Itel Home Store
  const categoryBreakdown = React.useMemo(() => {
    const devById = new Map(devices.map((d) => [d.id, d]));
    const devByImei = new Map<string, (typeof devices)[number]>();
    devices.forEach((d) => {
      devByImei.set(d.imei1.toLowerCase(), d);
      if (d.imei2) devByImei.set(d.imei2.toLowerCase(), d);
    });
    const accById = new Map(accessories.map((a) => [a.id, a]));

    const map: Record<
      ProductCategory,
      {
        unitsInStock: number;
        retailStockValue: number;
        costStockValue: number;
        salesRevenue: number;
        salesCost: number;
        unitsSold: number;
      }
    > = {
      mobile_phone: { unitsInStock: 0, retailStockValue: 0, costStockValue: 0, salesRevenue: 0, salesCost: 0, unitsSold: 0 },
      accessory: { unitsInStock: 0, retailStockValue: 0, costStockValue: 0, salesRevenue: 0, salesCost: 0, unitsSold: 0 },
      home_appliance: { unitsInStock: 0, retailStockValue: 0, costStockValue: 0, salesRevenue: 0, salesCost: 0, unitsSold: 0 },
      ev_bike: { unitsInStock: 0, retailStockValue: 0, costStockValue: 0, salesRevenue: 0, salesCost: 0, unitsSold: 0 }
    };

    inStockDevices.forEach((d) => {
      const cat = resolveDeviceCategory(d);
      map[cat].unitsInStock += 1;
      map[cat].retailStockValue += d.sellingPrice;
      map[cat].costStockValue += d.purchaseCost;
    });

    accessories.forEach((a) => {
      const cat = resolveAccessoryCategory(a);
      map[cat].unitsInStock += a.stockQuantity;
      map[cat].retailStockValue += a.retailPrice * a.stockQuantity;
      map[cat].costStockValue += a.costPrice * a.stockQuantity;
    });

    invoices.forEach((inv) => {
      const lineSum = inv.items.reduce((s, it) => s + it.total, 0);
      inv.items.forEach((it) => {
        const cat = resolveSaleItemCategory(it, devById, devByImei, accById);
        const share = lineSum > 0 ? inv.grandTotal * (it.total / lineSum) : it.total;
        map[cat].salesRevenue += share;
        map[cat].salesCost += (it.costPrice || 0) * it.quantity;
        map[cat].unitsSold += it.quantity;
      });
    });

    return ALL_PRODUCT_CATEGORIES.map((cat) => ({
      cat,
      meta: PRODUCT_CATEGORY_META[cat],
      ...map[cat],
      profit: map[cat].salesRevenue - map[cat].salesCost
    }));
  }, [devices, accessories, inStockDevices, invoices]);

  const stockMovement = React.useMemo(
    () =>
      analyzeStockMovement({
        productModels,
        devices,
        accessories,
        invoices,
        saleReturns,
        purchaseBills,
        config: shopSettings.stockAgingConfig,
        today
      }),
    [
      productModels,
      devices,
      accessories,
      invoices,
      saleReturns,
      purchaseBills,
      shopSettings.stockAgingConfig,
      today
    ]
  );

  const customerCareQueue = React.useMemo(
    () =>
      buildCustomerCareQueue({
        invoices,
        customerCareFollowUps,
        shopSettings,
        today
      }),
    [invoices, customerCareFollowUps, shopSettings, today]
  );

  return (
    <div className="space-y-6">
      {/* Executive Welcome & Primary Action Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-sm">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight truncate">
            {shopSettings.shopName}
          </h2>
          <p className="text-xs text-[#475569] mt-0.5 truncate">
            {currentUser
              ? `Signed in as ${currentUser.name} (${currentUser.role}) · Executive Store Summary`
              : 'Executive Store Summary'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canCreateSales && (
            <button
              type="button"
              onClick={() => setActiveTab('pos')}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Open POS Checkout</span>
            </button>
          )}

          {canCreatePurchases && (
            <button
              type="button"
              onClick={onOpenNewPurchase}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" />
              <span>New Purchase Bill</span>
            </button>
          )}
        </div>
      </div>

      {/* Today's Activity Summary */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            Today&apos;s Store Snapshot ({today})
          </h3>
          {canViewReports && (
            <button
              type="button"
              onClick={() => setActiveTab('reports:overall_pnl')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 shrink-0"
            >
              <span>Detailed Analytics</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[#475569]">Today&apos;s Sales Revenue</div>
            <div className="text-lg font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {canViewSales
                ? `${cur}${todaySalesTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                : 'Restricted'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              {canViewSales ? `${todayInvoices.length} invoice(s) today` : 'Sales history restricted'}
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[#475569]">Today&apos;s Stock Purchases</div>
            <div className="text-lg font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {hasPermission('viewPurchases')
                ? `${cur}${todayPurchasesTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                : 'Restricted'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              {hasPermission('viewPurchases')
                ? `${todayPurchases.length} purchase bill(s) today`
                : 'Purchase module restricted'}
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[#475569]">Counter & Bank Liquidity</div>
            <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
              {canViewCashBank
                ? `${cur}${(cashInHand + bankBalance).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                : 'Restricted'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              {canViewCashBank ? 'Combined Cash + Bank' : 'Cash book restricted'}
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[#475569]">Workshop & Low Stock</div>
            <div className="text-lg font-bold font-mono text-sky-700 tabular-nums mt-0.5">
              {activeRepairs.length} Repairs · {lowStockCount} Low
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              {readyRepairs.length} ready for pickup
            </div>
          </div>
        </div>
      </div>

      {/* Cash, Bank & Khata Balances */}
      {(canViewCashBank || canViewKhata) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {canViewCashBank && (
            <>
              <div
                onClick={() => setActiveTab('cashbank')}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-slate-300 transition-all flex items-center justify-between group shadow-sm"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-emerald-600">
                    Cash in Hand
                  </div>
                  <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums">
                    {cur}{cashInHand.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    Cash Drawer / Counter · Open Book
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>

              <div
                onClick={() => setActiveTab('cashbank')}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-slate-300 transition-all flex items-center justify-between group shadow-sm"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-indigo-600">
                    Bank &amp; Mobile Wallets
                  </div>
                  <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums">
                    {cur}{bankBalance.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    Accounts & Wallets · Open Book
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 group-hover:scale-105 transition-transform">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>
            </>
          )}

          {canViewKhata && (
            <>
              <div
                onClick={() => setActiveTab('customers')}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-emerald-300 transition-all flex items-center justify-between group shadow-sm"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Receivables (You Will Get)</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums">
                    {cur}{totalReceivable.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    {customers.length} Customers · Open Ledger
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>

              <div
                onClick={() => setActiveTab('suppliers')}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-rose-300 transition-all flex items-center justify-between group shadow-sm"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5" />
                    <span>Payables (You Will Give)</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-rose-600 tabular-nums">
                    {cur}{totalPayable.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    {suppliers.length} Suppliers · Payables
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 group-hover:scale-105 transition-transform">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* High-Level KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canViewInventory && (
          <div
            onClick={() => setActiveTab('devices')}
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-slate-300 transition-all group shadow-sm"
          >
            <div className="flex items-center justify-between text-[#475569] mb-2">
              <span className="text-xs font-medium">Units in Stock</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                <Smartphone className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums">
              {inStockDevices.length}
            </div>
            <div className="flex items-center justify-between mt-2 text-[11px] text-[#475569]">
              <span>
                {devices.filter((d) => d.status === 'Sold').length} sold
                {lowStockCount > 0 ? ` · ${lowStockCount} low batch` : ''}
              </span>
              <span className="text-indigo-600 font-medium flex items-center">
                Inventory <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>
        )}

        {canViewInventory && (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#475569] mb-2">
              <span className="text-xs font-medium">Stock Retail Valuation</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums">
              {cur}
              {inventoryRetailValue.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}
            </div>
            <div className="flex items-center justify-between mt-2 text-[11px] text-[#475569]">
              {canViewCost ? (
                <>
                  <span>
                    Cost: {cur}
                    {inventoryCostValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                  <span className="text-emerald-600 font-semibold">
                    +{Math.round(((inventoryRetailValue - inventoryCostValue) / (inventoryCostValue || 1)) * 100)}% Margin
                  </span>
                </>
              ) : (
                <span className="flex items-center gap-1 text-[#475569]">
                  <Lock className="w-3 h-3" /> Cost & margin hidden for role
                </span>
              )}
            </div>
          </div>
        )}

        {(canViewSales || canCreateSales || canViewInventory) && (
          <div
            onClick={() => setActiveTab('repairs')}
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-slate-300 transition-all group shadow-sm"
          >
            <div className="flex items-center justify-between text-[#475569] mb-2">
              <span className="text-xs font-medium">Active Repair Jobs</span>
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                <Wrench className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums">
              {activeRepairs.length}
            </div>
            <div className="flex items-center justify-between mt-2 text-[11px] text-[#475569]">
              <span className="text-amber-600 font-medium">{readyRepairs.length} ready for pickup</span>
              <span className="text-sky-600 font-medium flex items-center">
                Repairs <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>
        )}

        {canViewSales && (
          <div
            onClick={() => setActiveTab('invoices')}
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 cursor-pointer hover:border-slate-300 transition-all group shadow-sm"
          >
            <div className="flex items-center justify-between text-[#475569] mb-2">
              <span className="text-xs font-medium">Total Invoiced Sales</span>
              <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums">
              {cur}
              {totalSalesRevenue.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}
            </div>
            <div className="flex items-center justify-between mt-2 text-[11px] text-[#475569]">
              <span>{invoices.length} total bills</span>
              <span className="text-violet-600 font-medium flex items-center">
                Sales History <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Itel Home Store · Department / Category Breakdown */}
      {(canViewInventory || canViewSales) && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                <span>Store Departments · Category Stock &amp; Sales</span>
              </h3>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Live stock valuation and invoiced sales across Mobile Phones, Accessories, Home Appliances, and EV Bikes
              </p>
            </div>
            {canViewReports && (
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 whitespace-nowrap"
              >
                <span>Category P&amp;L</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {categoryBreakdown.map(({ cat, meta, unitsInStock, retailStockValue, costStockValue, salesRevenue, unitsSold, profit }) => {
              const Icon =
                cat === 'mobile_phone'
                  ? Smartphone
                  : cat === 'ev_bike'
                  ? Zap
                  : cat === 'home_appliance'
                  ? Tv
                  : Headphones;
              const targetTab = cat === 'accessory' ? 'accessories' : 'devices';

              return (
                <div
                  key={cat}
                  onClick={() => setActiveTab(canViewInventory ? targetTab : 'reports')}
                  className="p-3.5 bg-[#F8FAFC] hover:bg-white border border-[#E2E8F0] hover:border-indigo-300 rounded-xl cursor-pointer transition-all space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}
                    >
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                    <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                      {unitsInStock} in stock
                    </span>
                  </div>

                  <div className="space-y-1 pt-1 border-t border-[#E2E8F0]">
                    {canViewInventory && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#475569]">Stock Retail:</span>
                        <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                          {cur}{retailStockValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    )}
                    {canViewInventory && canViewCost && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#475569]">Stock Cost:</span>
                        <span className="font-mono text-[#475569] tabular-nums">
                          {cur}{costStockValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    )}
                    {canViewSales && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#475569]">Sales ({unitsSold} sold):</span>
                        <span className="font-mono font-semibold text-indigo-600 tabular-nums">
                          {cur}{salesRevenue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    )}
                    {canViewSales && canViewCost && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#475569]">Est. Gross Profit:</span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {cur}{profit.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stock Movement & Dead Stock Summary Card */}
      {(canViewInventory || canViewReports) && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-rose-600" />
                <span>Stock Movement &amp; Dead Stock Capital Alert</span>
              </h3>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Thresholds: Slow {stockMovement.config.slowMovingDays}–
                {stockMovement.config.deadStockDays - 1}d · Dead{' '}
                {stockMovement.config.deadStockDays}+ days unsold
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('stock_movement')}
              className="px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <span>Open Dead Stock &amp; Movement</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div
              onClick={() => setActiveTab('stock_movement')}
              className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/50 cursor-pointer hover:border-rose-300 transition-colors"
            >
              <div className="flex items-center justify-between text-rose-700 font-semibold">
                <span>Cash Locked in Dead Stock</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-xl font-bold font-mono text-rose-700 tabular-nums mt-1">
                {canViewCost
                  ? `${cur}${stockMovement.summary.deadBlockedCapital.toLocaleString('en-US', {
                      maximumFractionDigits: 0
                    })}`
                  : `${stockMovement.summary.deadTotalUnitsCount} Units`}
              </div>
              <div className="text-[11px] text-rose-800 mt-0.5">
                {stockMovement.summary.deadTotalUnitsCount} unit(s) unsold{' '}
                {stockMovement.config.deadStockDays}+ days
              </div>
            </div>

            <div
              onClick={() => setActiveTab('stock_movement')}
              className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer hover:border-amber-300 transition-colors"
            >
              <div className="flex items-center justify-between text-amber-800 font-semibold">
                <span>Slow-Moving Stock</span>
                <Hourglass className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-bold font-mono text-amber-800 tabular-nums mt-1">
                {canViewCost
                  ? `${cur}${stockMovement.summary.slowBlockedCapital.toLocaleString('en-US', {
                      maximumFractionDigits: 0
                    })}`
                  : `${stockMovement.summary.slowTotalUnitsCount} Units`}
              </div>
              <div className="text-[11px] text-amber-900 mt-0.5">
                {stockMovement.summary.slowTotalUnitsCount} unit(s) losing momentum
              </div>
            </div>

            <div
              onClick={() => setActiveTab('stock_movement')}
              className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer hover:border-emerald-300 transition-colors"
            >
              <div className="flex items-center justify-between text-emerald-700 font-semibold">
                <span>
                  Fast-Moving (
                  {stockMovement.config.analysisWindowDays === 0
                    ? 'All Time'
                    : `${stockMovement.config.analysisWindowDays}d`}
                  )
                </span>
                <Flame className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
                {stockMovement.summary.totalUnitsSoldInWindow} Units Sold
              </div>
              <div className="text-[11px] text-emerald-800 mt-0.5 truncate">
                {stockMovement.summary.topRunningItem
                  ? `Top: ${stockMovement.summary.topRunningItem.name} (${stockMovement.summary.topRunningItem.soldQtyInWindow} sold)`
                  : `${stockMovement.summary.runningInStockUnitsCount} healthy units in stock`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Today's Recovery & Due List */}
      {canViewKhata && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                <span>Today&apos;s Recovery &amp; Due List</span>
              </h3>
              <p className="text-[11px] text-[#475569] mt-0.5">
                {todayAndOverdueList.length > 0
                  ? `${todayAndOverdueList.length} overdue / due-today party receivables totaling ${cur}${totalDueTodayOrOverdue.toLocaleString()}`
                  : recoveryDueList.length > 0
                  ? `${recoveryDueList.length} upcoming scheduled recovery follow-ups`
                  : 'Set credit due dates in POS or Party Ledger to track daily recoveries'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canViewReports && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Full Recovery Report</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {recoveryDueList.length === 0 ? (
            <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs text-[#475569] flex items-center justify-between gap-3">
              <span>No pending recovery due dates scheduled yet.</span>
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg font-semibold whitespace-nowrap"
              >
                Open Customer Ledgers
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {recoveryDueList.slice(0, 6).map((item) => {
                const storeContact = resolveStoreWhatsAppContact(shopSettings);
                const reminderText = appendWhatsAppStoreFooter(
                  `Hello ${item.partyName}, friendly reminder from ${storeContact.storeName}: your pending balance of ${cur}${item.receivableBalance.toLocaleString()} is ${
                    item.status === 'overdue'
                      ? `overdue by ${item.overdueDays} day(s) (Due ${item.dueDate})`
                      : item.status === 'due_today'
                      ? `due today (${item.dueDate})`
                      : `due on ${item.dueDate}`
                  }. Please arrange payment at your earliest convenience. Thank you.`,
                  shopSettings
                );
                const waUrl = buildWhatsAppShareUrl(item.phone, reminderText);
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-xl border space-y-2 ${
                      item.status === 'overdue'
                        ? 'bg-rose-50/60 border-rose-200'
                        : item.status === 'due_today'
                        ? 'bg-amber-50/70 border-amber-200'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] truncate">
                          {item.partyName}
                        </div>
                        <div className="text-[11px] text-[#475569] font-mono">
                          {item.phone || 'No Phone'} · Due: {item.dueDate}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 whitespace-nowrap border ${
                          item.status === 'overdue'
                            ? 'bg-rose-100 text-rose-700 border-rose-300'
                            : item.status === 'due_today'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {item.status === 'overdue'
                          ? `${item.overdueDays}d Overdue`
                          : item.status === 'due_today'
                          ? 'Due Today'
                          : 'Upcoming'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-black/5">
                      <div>
                        <div className="text-[10px] text-[#475569]">Receivable</div>
                        <div className="font-mono font-bold text-sm text-emerald-700 tabular-nums">
                          {cur}{item.receivableBalance.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Send WhatsApp Payment Reminder"
                          className="px-2.5 py-1.5 min-h-[40px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(reminderText);
                            setCopiedRecoveryKey(item.key);
                            setTimeout(() => setCopiedRecoveryKey(null), 1600);
                          }}
                          title="Copy Reminder Message"
                          className="p-2 sm:p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-md"
                        >
                          {copiedRecoveryKey === item.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveTab(item.partyType === 'customer' ? 'customers' : 'suppliers')
                          }
                          title="Open Party Ledger"
                          className="px-2.5 py-1.5 min-h-[40px] sm:min-h-0 bg-white hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-md text-[11px] font-semibold"
                        >
                          Ledger
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 30-Day Customer Care & Repeat Visit Tracker Card */}
      {(canViewSales || canCreateSales || canViewKhata) && (
        <div
          onClick={() => setActiveTab('customer_care')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('customer_care');
            }
          }}
          className="bg-white border border-[#E2E8F0] hover:border-indigo-300 rounded-xl p-4 sm:p-5 shadow-xs cursor-pointer transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] tabular-nums">
                30-Day Customer Care: {customerCareQueue.counts.pending} Due
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                {customerCareQueue.counts.pending > 0
                  ? `${customerCareQueue.counts.pending} completed sale(s) reached 30+ days and are ready for a friendly WhatsApp check-in & repeat visit invite.`
                  : 'All eligible 30+ day customers have been followed up or reviewed.'}
                {customerCareQueue.counts.followedUp > 0
                  ? ` · ${customerCareQueue.counts.followedUp} followed up`
                  : ''}
              </p>
            </div>
          </div>
          <span className="w-full sm:w-auto px-4 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0">
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Open Customer Care</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </div>
      )}

      {/* Clean Navigation Card to Dedicated Reports Hub */}
      {canViewReports && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Detailed Store Analytics & Reports Hub
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                View Sales Profit & Payment Breakdowns, Purchase Summaries, Brand Stock & IMEI Aging, Ledger Balances, and Cash & Bank Reports inside the Reports section.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className="w-full sm:w-auto px-4 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>View Full Reports</span>
          </button>
        </div>
      )}
    </div>
  );
};
