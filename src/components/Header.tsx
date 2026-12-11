import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Barcode,
  ShoppingCart,
  Smartphone,
  UserCheck,
  Cloud,
  RefreshCw,
  WifiOff,
  BellRing,
  Building2,
  ChevronDown,
  Check,
  Plus,
  LogOut
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenImeiLookup: (imei?: string) => void;
  onOpenScanner: () => void;
  onOpenSwitchUser: () => void;
  onToggleMobileMenu?: () => void;
  onOpenInstallModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenImeiLookup,
  onOpenScanner,
  onOpenSwitchUser,
  onToggleMobileMenu,
  onOpenInstallModal
}) => {
  const {
    cart,
    cartTotal,
    shopSettings,
    findItemByImeiOrBarcode,
    currentUser,
    hasPermission,
    cloudSyncStatus,
    isBrowserOnline,
    hasPendingCloudWrites,
    stockArrivalAlerts,
    openArrivalAlertModal,
    firms,
    activeFirmId,
    activeFirm,
    isSuperAdmin,
    isFirmLoading,
    switchActiveFirm,
    logoutUser
  } = useInventory();
  const [quickSearch, setQuickSearch] = useState('');
  const [isFirmMenuOpen, setIsFirmMenuOpen] = useState(false);
  const firmMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isFirmMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (firmMenuRef.current && !firmMenuRef.current.contains(e.target as Node)) {
        setIsFirmMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFirmMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isFirmMenuOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;

    const result = findItemByImeiOrBarcode(quickSearch);
    if (result.device) {
      onOpenImeiLookup(result.device.imei1);
    } else {
      onOpenImeiLookup(quickSearch.trim());
    }
  };

  const getBreadcrumbTitle = () => {
    if (activeTab.startsWith('reports')) {
      if (activeTab === 'reports:bill_pnl') return 'Reports · Bill-Wise & Party P&L';
      if (activeTab === 'reports:discounts') return 'Reports · Discount Reports';
      if (activeTab === 'reports:returns') return 'Reports · Sale & Purchase Returns';
      if (activeTab === 'reports:commissions') return 'Reports · Staff Commissions';
      return 'Reports · Overall Profit & Loss';
    }
    if (activeTab.startsWith('settings')) {
      if (activeTab === 'settings:firms') return 'Settings · Manage Firms & Branches';
      if (activeTab === 'settings:print') return 'Settings · Print Settings';
      if (activeTab === 'settings:backup') return 'Settings · Accounting & Backup';
      if (activeTab === 'settings:users') return 'Settings · Staff, Shifts & Audit Log';
      return 'Settings · General Settings';
    }

    switch (activeTab) {
      case 'dashboard':
        return 'Store Overview';
      case 'devices':
        return 'All Items / Inventory';
      case 'accessories':
        return 'Accessories & Spares';
      case 'wholesale_catalog':
        return 'Items · Wholesale Rate & Catalog PDF';
      case 'pos':
        return 'Sale Invoice / POS';
      case 'quotations':
        return 'Quotations & Estimates';
      case 'demand_list':
        return 'Sales · Customer Demand List';
      case 'customer_care':
        return 'Sales · 30-Day Customer Care';
      case 'sale_return':
        return 'Sales · Sale Return';
      case 'repairs':
        return 'Service & Repair Tickets';
      case 'purchases':
        return 'Purchases · Purchase Bills';
      case 'purchase_orders':
        return 'Purchases · Purchase Orders (PO)';
      case 'purchase_returns':
        return 'Purchases · Purchase Return';
      case 'schemes':
        return 'Scheme & Claims (4% / 2%)';
      case 'invoices':
        return 'Sales & Invoices History';
      case 'customers':
        return 'Parties · Customer Ledger';
      case 'suppliers':
        return 'Parties · Suppliers & Dual Ledger';
      case 'recovery_list':
        return "Parties · Today's Recovery & Due List";
      case 'cashbank':
        return 'Cash & Bank Book / Expenses';
      case 'cash_closing':
        return 'Daily Cash Closing (Z-Report)';
      case 'stock_movement':
        return 'Stock Movement & Dead Stock';
      case 'stock_audit':
        return 'Stock Audit & Variance';
      case 'warranty_claims':
        return 'Warranty & Replacement Claims';
      default:
        return 'Store Workspace';
    }
  };

  const visibleFirms = firms.filter((f) => f.isActive !== false || f.id === activeFirmId);

  return (
    <header className="no-print h-14 md:h-16 border-b border-[#E2E8F0] bg-white sticky top-0 z-30 px-2.5 sm:px-4 md:px-6 flex items-center justify-between gap-1.5 sm:gap-2.5 md:gap-3 pt-safe">
      {/* Zone 1: Mobile Drawer Toggle, Brand, Active Firm Switcher & Breadcrumb */}
      <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle Navigation Menu"
          className="min-w-[44px] min-h-[44px] text-[#475569] hover:text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg md:hidden flex items-center justify-center transition-colors border border-[#E2E8F0] shrink-0"
        >
          <div className="w-5 h-5 flex flex-col justify-center items-center gap-1">
            <span className="w-4 h-0.5 bg-[#475569] rounded-full"></span>
            <span className="w-4 h-0.5 bg-[#475569] rounded-full"></span>
            <span className="w-4 h-0.5 bg-[#475569] rounded-full"></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          title="Return to Dashboard"
          className="hidden sm:flex items-center gap-2 hover:opacity-85 transition-opacity text-left shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold shadow-sm shrink-0">
            <Smartphone className="w-4 h-4 text-white" />
          </div>
          <span className="font-extrabold text-sm md:text-base tracking-tight text-[#0F172A] whitespace-nowrap hidden xl:inline">
            CellularPOS
          </span>
        </button>

        {/* Firm / Branch Selector (Interactive for Super Admin, Static Badge for Branch Staff) */}
        {isSuperAdmin ? (
          <div className="relative" ref={firmMenuRef}>
            <button
              type="button"
              onClick={() => setIsFirmMenuOpen((prev) => !prev)}
              title={`Active Firm: ${activeFirm.firmName} (${activeFirm.branchCode}) — Click to switch branch`}
              className="min-h-[38px] flex items-center gap-1.5 px-2 sm:px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50/70 border border-[#E2E8F0] hover:border-indigo-300 rounded-lg text-xs font-semibold text-[#0F172A] transition-colors max-w-[140px] sm:max-w-[210px]"
            >
              {isFirmLoading ? (
                <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
              ) : (
                <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              )}
              <span className="truncate hidden sm:inline">{activeFirm.firmName}</span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                {activeFirm.branchCode}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#475569] shrink-0 transition-transform ${
                  isFirmMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isFirmMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-72 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 overflow-hidden">
                <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  <span>Switch Firm / Branch</span>
                  <span className="font-mono text-indigo-700">{visibleFirms.length}</span>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-[#E2E8F0]/60">
                  {visibleFirms.map((firm) => {
                    const isCurrent = firm.id === activeFirmId;
                    return (
                      <button
                        key={firm.id}
                        type="button"
                        onClick={() => {
                          switchActiveFirm(firm.id);
                          setIsFirmMenuOpen(false);
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                          isCurrent
                            ? 'bg-indigo-50/80 text-indigo-900'
                            : 'hover:bg-slate-50 text-[#0F172A]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{firm.firmName}</div>
                          <div className="text-[10px] text-[#475569] font-mono truncate">
                            {firm.branchCode}
                            {firm.phone ? ` · ${firm.phone}` : ''}
                          </div>
                        </div>
                        {isCurrent && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                <div className="p-2 bg-[#F8FAFC] border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFirmMenuOpen(false);
                      setActiveTab('settings:firms');
                    }}
                    className="w-full py-2 px-3 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Manage Firms / Branches</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            title={`Branch Locked: ${activeFirm.firmName} (${activeFirm.branchCode})`}
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs font-semibold text-[#0F172A] max-w-[130px] sm:max-w-[200px]"
          >
            <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="truncate hidden sm:inline">{activeFirm.firmName}</span>
            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#475569] border border-[#E2E8F0] shrink-0">
              {activeFirm.branchCode}
            </span>
          </div>
        )}

        <span className="text-slate-300 hidden xl:inline">/</span>
        <h1 className="text-xs sm:text-sm font-semibold text-[#475569] truncate hidden 2xl:inline">
          {getBreadcrumbTitle()}
        </h1>
      </div>

      {/* Zone 2: Global Rapid IMEI / Serial / Chassis / Barcode Lookup */}
      <div className="flex-1 max-w-md mx-0.5 sm:mx-2 min-w-0">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="w-4 h-4 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="IMEI, Serial or SKU..."
            className="w-full min-h-[40px] md:min-h-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 sm:pl-9 pr-11 sm:pr-24 py-1.5 text-xs sm:text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenScanner}
              title="Open Barcode / Camera Scanner"
              aria-label="Open Barcode Scanner"
              className="min-w-[34px] min-h-[34px] md:min-w-0 md:min-h-0 px-1.5 py-1 text-[11px] font-mono font-medium text-[#475569] hover:text-indigo-600 bg-white hover:bg-indigo-50 border border-[#E2E8F0] rounded transition-colors flex items-center justify-center gap-1"
            >
              <Barcode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Scan</span>
            </button>
            <button
              type="submit"
              className="hidden sm:inline-flex px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors"
            >
              Track
            </button>
          </div>
        </form>
      </div>

      {/* Zone 3: Cloud Sync, App Install, POS Checkout CTA & Active Staff Switcher */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (hasPermission('exportBackup') || hasPermission('manageSettingsAndUsers')) {
              setActiveTab('settings:backup');
            }
          }}
          title={`${activeFirm.firmName} (${activeFirm.branchCode}) Cloud Sync — ${
            cloudSyncStatus === 'error'
              ? 'Sync issue detected; click to inspect'
              : cloudSyncStatus === 'offline_queued' || (!isBrowserOnline && hasPendingCloudWrites)
              ? 'Offline: local changes queued for automatic sync'
              : cloudSyncStatus === 'offline_cached' || !isBrowserOnline
              ? 'Offline: reading from local IndexedDB cache'
              : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
              ? 'Syncing live with branch cloud database'
              : 'Connected & synced live for this firm'
          }`}
          className={`min-h-[44px] md:min-h-[38px] min-w-[44px] md:min-w-0 flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
            cloudSyncStatus === 'error'
              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
              : cloudSyncStatus === 'offline_queued' || (!isBrowserOnline && hasPendingCloudWrites)
              ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
              : cloudSyncStatus === 'offline_cached' || !isBrowserOnline
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
              ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
          }`}
        >
          {cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting' ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : cloudSyncStatus === 'offline_queued' ||
            cloudSyncStatus === 'offline_cached' ||
            !isBrowserOnline ? (
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Cloud className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden xl:inline">
            {cloudSyncStatus === 'error'
              ? 'Sync Issue'
              : cloudSyncStatus === 'offline_queued' || (!isBrowserOnline && hasPendingCloudWrites)
              ? 'Offline · Queued'
              : cloudSyncStatus === 'offline_cached' || !isBrowserOnline
              ? 'Offline'
              : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
              ? 'Syncing...'
              : 'Synced'}
          </span>
        </button>

        <PWAInstallButton onOpenInstallGuide={onOpenInstallModal} variant="header" label="Install App" />

        {stockArrivalAlerts.length > 0 && (
          <button
            type="button"
            onClick={openArrivalAlertModal}
            title="Stock Arrival Alert — Customers waiting for newly arrived stock"
            className="min-h-[44px] md:min-h-[38px] min-w-[44px] md:min-w-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors whitespace-nowrap"
          >
            <BellRing className="w-4 h-4 md:w-3.5 md:h-3.5 animate-pulse shrink-0" />
            <span className="hidden sm:inline">Alerts</span>
            <span className="bg-white text-emerald-700 font-bold px-1.5 py-0.2 text-[10px] rounded-full">
              {stockArrivalAlerts.length}
            </span>
          </button>
        )}

        {hasPermission('createSales') && (
          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className={`relative min-h-[44px] md:min-h-[38px] min-w-[44px] md:min-w-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
              cart.length > 0
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
            }`}
          >
            <ShoppingCart className={`w-4 h-4 md:w-3.5 md:h-3.5 ${cart.length > 0 ? 'text-white' : 'text-indigo-600'}`} />
            <span className="hidden sm:inline">POS Sale</span>
            {cart.length > 0 && (
              <span className="bg-white text-indigo-700 font-bold px-1.5 py-0.2 text-[10px] rounded-full">
                {cartTotal.itemCount}
              </span>
            )}
            {cart.length > 0 && (
              <span className="font-mono tabular-nums text-indigo-50 hidden md:inline">
                {shopSettings.currencySymbol}
                {cartTotal.grandTotal}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSwitchUser}
          title="Switch Active Staff User / End Shift"
          className="hidden sm:flex min-h-[38px] items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] text-xs font-semibold rounded-lg border border-[#E2E8F0] transition-colors whitespace-nowrap"
        >
          <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="hidden md:inline max-w-[110px] truncate">
            {currentUser ? currentUser.name : 'Sign In'}
          </span>
          {currentUser && (
            <span className="text-[10px] font-mono text-[#475569] hidden lg:inline">
              ({currentUser.role})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={logoutUser}
          title="Logout immediately and return to Login Screen"
          className="min-h-[40px] md:min-h-[38px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] sm:text-xs font-bold rounded-lg border border-rose-200 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
};
