import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Smartphone,
  Headphones,
  Receipt,
  Wrench,
  FileSpreadsheet,
  Truck,
  Users,
  Wallet,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  BarChart3,
  BadgePercent,
  Calculator,
  ClipboardCheck,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  FileText,
  ClipboardList,
  Search,
  CalendarClock,
  Printer,
  Database,
  Shield,
  Award,
  TrendingUp,
  Activity,
  BellPlus,
  HeartHandshake,
  Building2,
  LogOut,
  UserCheck
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { analyzeStockMovement } from '../utils/stockMovementHelpers';
import { buildCustomerCareQueue } from '../utils/customerCareHelpers';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenImeiLookup?: () => void;
  isOpenOnMobile?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenSwitchUser?: () => void;
}

interface NavChild {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | null;
  badgeColor?: string;
  visible: boolean;
  onClick?: () => void;
}

interface NavGroup {
  groupId: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  children: NavChild[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenImeiLookup,
  isOpenOnMobile = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  onOpenSwitchUser
}) => {
  const {
    productModels,
    devices,
    accessories,
    invoices,
    saleReturns,
    purchaseBills,
    repairs,
    purchaseOrders,
    quotations,
    schemeImeiEntries,
    warrantyClaims,
    demandEntries,
    stockArrivalAlerts,
    customerCareFollowUps,
    currentUser,
    hasPermission,
    shopSettings,
    isSuperAdmin,
    activeFirm,
    logoutUser
  } = useInventory();

  const inStockDevices = devices.filter((d) => d.status === 'In Stock').length;
  const lowStockCount = accessories.filter((a) => a.stockQuantity <= a.minReorderLevel).length;
  const deadStockBadgeCount = React.useMemo(
    () =>
      analyzeStockMovement({
        productModels,
        devices,
        accessories,
        invoices,
        saleReturns,
        purchaseBills,
        config: shopSettings.stockAgingConfig
      }).summary.deadTotalUnitsCount,
    [productModels, devices, accessories, invoices, saleReturns, purchaseBills, shopSettings.stockAgingConfig]
  );
  const pendingRepairs = repairs.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Cancelled'
  ).length;
  const activatedSchemeCount = schemeImeiEntries.filter((se) => se.status === 'activated').length;
  const pendingWarrantyClaims = warrantyClaims.filter((c) => c.status === 'Pending Claim').length;
  const openPoCount = purchaseOrders.filter(
    (po) => po.status === 'Ordered' || po.status === 'Partially Received'
  ).length;
  const openQuoteCount = quotations.filter(
    (q) => q.status === 'Draft' || q.status === 'Sent'
  ).length;
  const pendingDemandCount = demandEntries.filter(
    (d) => d.status === 'Pending / Waiting'
  ).length;
  const dueCustomerCareCount = React.useMemo(
    () =>
      buildCustomerCareQueue({
        invoices,
        customerCareFollowUps,
        shopSettings
      }).counts.pending,
    [invoices, customerCareFollowUps, shopSettings]
  );

  const groups: NavGroup[] = [
    {
      groupId: 'sales',
      label: 'Sales',
      icon: Receipt,
      children: [
        {
          id: 'pos',
          label: 'Sale Invoice / POS',
          icon: Receipt,
          badge: 'POS',
          badgeColor: 'text-indigo-700 bg-indigo-50 border border-indigo-200',
          visible: hasPermission('createSales')
        },
        {
          id: 'invoices',
          label: 'Sales & Invoices',
          icon: FileSpreadsheet,
          visible: hasPermission('viewSales')
        },
        {
          id: 'sale_return',
          label: 'Sale Return',
          icon: RotateCcw,
          visible: hasPermission('viewSales')
        },
        {
          id: 'quotations',
          label: 'Quotations / Estimates',
          icon: FileText,
          badge: openQuoteCount > 0 ? `${openQuoteCount}` : null,
          visible: hasPermission('viewSales') || hasPermission('createSales')
        },
        {
          id: 'demand_list',
          label: 'Demand List & Alerts',
          icon: BellPlus,
          badge:
            stockArrivalAlerts.length > 0
              ? `${stockArrivalAlerts.length} arrived`
              : pendingDemandCount > 0
              ? `${pendingDemandCount}`
              : null,
          badgeColor:
            stockArrivalAlerts.length > 0
              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
              : 'text-amber-700 bg-amber-50 border border-amber-200',
          visible:
            hasPermission('createSales') ||
            hasPermission('viewSales') ||
            hasPermission('viewInventory') ||
            hasPermission('createPurchases')
        },
        {
          id: 'customer_care',
          label: '30-Day Customer Care',
          icon: HeartHandshake,
          badge: dueCustomerCareCount > 0 ? `${dueCustomerCareCount} due` : null,
          badgeColor: 'text-indigo-700 bg-indigo-50 border border-indigo-200',
          visible:
            hasPermission('viewSales') ||
            hasPermission('createSales') ||
            hasPermission('viewKhata')
        }
      ]
    },
    {
      groupId: 'purchases',
      label: 'Purchases',
      icon: ShoppingBag,
      children: [
        {
          id: 'purchases',
          label: 'Purchase Bill',
          icon: ShoppingBag,
          visible: hasPermission('viewPurchases')
        },
        {
          id: 'purchase_returns',
          label: 'Purchase Return',
          icon: RotateCcw,
          visible: hasPermission('viewPurchases')
        },
        {
          id: 'purchase_orders',
          label: 'Purchase Orders (PO)',
          icon: ClipboardList,
          badge: openPoCount > 0 ? `${openPoCount}` : null,
          badgeColor: 'text-amber-700 bg-amber-50 border border-amber-200',
          visible: hasPermission('viewPurchases')
        }
      ]
    },
    {
      groupId: 'items',
      label: 'Items & Stock',
      icon: Smartphone,
      children: [
        {
          id: 'devices',
          label: 'All Items / Inventory',
          icon: Smartphone,
          badge: inStockDevices > 0 ? `${inStockDevices}` : null,
          visible: hasPermission('viewInventory')
        },
        {
          id: 'accessories',
          label: 'Accessories & Spares',
          icon: Headphones,
          badge: lowStockCount > 0 ? `${lowStockCount} low` : null,
          badgeColor: 'text-amber-700 bg-amber-50 border border-amber-200',
          visible: hasPermission('viewInventory')
        },
        {
          id: 'wholesale_catalog',
          label: 'Wholesale Rate & Catalog PDF',
          icon: FileSpreadsheet,
          badge: 'PDF',
          badgeColor: 'text-indigo-700 bg-indigo-50 border border-indigo-200',
          visible: hasPermission('viewInventory') || hasPermission('viewSales') || hasPermission('createSales')
        },
        {
          id: 'imei_tracker',
          label: 'IMEI / Serial / Chassis Tracker',
          icon: Search,
          visible: hasPermission('viewInventory'),
          onClick: () => {
            onOpenImeiLookup?.();
            onCloseMobile?.();
          }
        },
        {
          id: 'stock_movement',
          label: 'Stock Movement & Dead Stock',
          icon: Activity,
          badge: deadStockBadgeCount > 0 ? `${deadStockBadgeCount} dead` : null,
          badgeColor: 'text-rose-700 bg-rose-50 border border-rose-200',
          visible: hasPermission('viewInventory') || hasPermission('viewReports')
        },
        {
          id: 'stock_audit',
          label: 'Stock Audit & Variance',
          icon: ClipboardCheck,
          visible: hasPermission('viewInventory') || hasPermission('viewReports')
        },
        {
          id: 'schemes',
          label: 'Scheme & Claims',
          icon: BadgePercent,
          badge: activatedSchemeCount > 0 ? `${activatedSchemeCount}` : null,
          badgeColor: 'text-emerald-700 bg-emerald-50 border border-emerald-200',
          visible: hasPermission('viewPurchases') || hasPermission('viewKhata')
        },
        {
          id: 'repairs',
          label: 'Repair Tickets',
          icon: Wrench,
          badge: pendingRepairs > 0 ? `${pendingRepairs}` : null,
          badgeColor: 'text-sky-700 bg-sky-50 border border-sky-200',
          visible:
            hasPermission('viewSales') ||
            hasPermission('createSales') ||
            hasPermission('viewInventory')
        },
        {
          id: 'warranty_claims',
          label: 'Warranty & DOA Claims',
          icon: ShieldAlert,
          badge: pendingWarrantyClaims > 0 ? `${pendingWarrantyClaims}` : null,
          badgeColor: 'text-amber-700 bg-amber-50 border border-amber-200',
          visible: hasPermission('viewInventory') || hasPermission('viewPurchases')
        }
      ]
    },
    {
      groupId: 'parties',
      label: 'Parties & Ledgers',
      icon: Users,
      children: [
        {
          id: 'customers',
          label: 'All Parties / Customer Ledger',
          icon: Users,
          visible: hasPermission('viewKhata')
        },
        {
          id: 'suppliers',
          label: 'Suppliers & Dual Ledger',
          icon: Truck,
          visible: hasPermission('viewKhata')
        },
        {
          id: 'recovery_list',
          label: "Today's Recovery & Due List",
          icon: CalendarClock,
          visible: hasPermission('viewKhata') || hasPermission('viewReports')
        }
      ]
    },
    {
      groupId: 'cash',
      label: 'Cash, Bank & Closing',
      icon: Wallet,
      children: [
        {
          id: 'cashbank',
          label: 'Cash & Bank Book / Expenses',
          icon: Wallet,
          visible: hasPermission('viewCashBank')
        },
        {
          id: 'cash_closing',
          label: 'Daily Cash Closing (Z-Report)',
          icon: Calculator,
          visible:
            hasPermission('viewCashBank') ||
            hasPermission('recordCashBank') ||
            hasPermission('viewReports')
        }
      ]
    },
    {
      groupId: 'reports',
      label: 'Reports',
      icon: BarChart3,
      children: [
        {
          id: 'reports:overall_pnl',
          label: 'Overall Profit & Loss',
          icon: TrendingUp,
          visible: hasPermission('viewReports')
        },
        {
          id: 'reports:bill_pnl',
          label: 'Bill-Wise & Party P&L',
          icon: BarChart3,
          visible: hasPermission('viewReports')
        },
        {
          id: 'reports:discounts',
          label: 'Discount Reports',
          icon: BadgePercent,
          visible: hasPermission('viewReports')
        },
        {
          id: 'reports:returns',
          label: 'Sale & Purchase Returns',
          icon: RotateCcw,
          visible: hasPermission('viewReports')
        },
        {
          id: 'reports:commissions',
          label: 'Staff Commissions',
          icon: Award,
          visible: hasPermission('viewReports')
        }
      ]
    },
    {
      groupId: 'settings',
      label: 'Settings',
      icon: Settings,
      children: [
        {
          id: 'settings:firms',
          label: 'Manage Firms / Branches',
          icon: Building2,
          badge: activeFirm.branchCode,
          badgeColor: 'text-indigo-700 bg-indigo-50 border border-indigo-200',
          visible: isSuperAdmin
        },
        {
          id: 'settings:store',
          label: 'General Settings',
          icon: Settings,
          visible: hasPermission('manageSettingsAndUsers')
        },
        {
          id: 'settings:print',
          label: 'Print Settings',
          icon: Printer,
          visible: hasPermission('manageSettingsAndUsers')
        },
        {
          id: 'settings:backup',
          label: 'Accounting & Backup',
          icon: Database,
          visible: hasPermission('exportBackup') || hasPermission('manageSettingsAndUsers')
        },
        {
          id: 'settings:users',
          label: 'Staff, Shifts & Audit Log',
          icon: Shield,
          visible: hasPermission('manageSettingsAndUsers')
        }
      ]
    }
  ]
    .map((g) => ({
      ...g,
      children: g.children.filter((c) => c.visible)
    }))
    .filter((g) => g.children.length > 0);

  // Determine which group owns the activeTab
  const activeGroupId =
    groups.find((g) => g.children.some((c) => c.id === activeTab))?.groupId || 'sales';

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    sales: true,
    purchases: false,
    items: false,
    parties: false,
    cash: false,
    reports: false,
    settings: false
  });

  useEffect(() => {
    if (activeGroupId) {
      setOpenGroups((prev) => ({ ...prev, [activeGroupId]: true }));
    }
  }, [activeGroupId]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleSelectTab = (item: NavChild) => {
    if (item.onClick) {
      item.onClick();
      return;
    }
    setActiveTab(item.id);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  return (
    <>
      {isOpenOnMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden animate-fade-in"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 md:static w-[84vw] max-w-[300px] ${
          isCollapsed ? 'md:w-[76px]' : 'md:w-64'
        } bg-white border-r border-[#E2E8F0] flex flex-col shrink-0 select-none transition-all duration-300 ease-in-out ${
          isOpenOnMobile ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Top Shop Info & Collapse Toggle */}
        <div
          className={`p-3.5 border-b border-[#E2E8F0] flex items-center ${
            isCollapsed ? 'justify-between md:justify-center' : 'justify-between'
          } gap-2`}
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className={`flex items-center gap-2.5 min-w-0 text-left rounded-xl p-1 -m-1 hover:bg-slate-50 transition-colors cursor-pointer group ${
              isCollapsed ? 'md:justify-center' : 'flex-1'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Smartphone className="w-5 h-5 text-white" />
            </div>
            <div className={`overflow-hidden flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
              <div className="font-bold text-sm text-[#0F172A] truncate tracking-tight">
                {shopSettings.shopName || activeFirm.firmName || 'Smart Shop - Kamalia'}
              </div>
              <div className="text-[11px] text-[#475569] truncate">
                {currentUser
                  ? `${activeFirm.branchCode} · ${currentUser.name} (${currentUser.role})`
                  : 'Terminal Locked'}
              </div>
            </div>
            {!isCollapsed && (
              <span className="hidden md:inline-flex p-1 text-[#475569] group-hover:text-[#0F172A] group-hover:bg-slate-100 rounded-md transition-colors shrink-0">
                <PanelLeftClose className="w-4 h-4" />
              </span>
            )}
          </button>

          {isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand Sidebar"
              className="hidden md:sr-only"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close Sidebar"
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg"
          >
            ✕
          </button>
        </div>

        {/* Full-Height Scrollable Grouped Navigation */}
        <nav className="flex-1 min-h-0 px-2.5 py-3 pb-safe space-y-2 overflow-y-auto">
          {/* Pinned Dashboard */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              onCloseMobile?.();
            }}
            title="Dashboard"
            className={`w-full min-h-[44px] md:min-h-[42px] flex items-center ${
              isCollapsed ? 'justify-between md:justify-center md:px-0' : 'justify-between'
            } px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'dashboard'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[#0F172A] hover:bg-slate-100'
            }`}
          >
            <div className={`flex items-center gap-2.5 ${isCollapsed ? 'md:gap-0' : ''}`}>
              <LayoutDashboard
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'dashboard' ? 'text-white' : 'text-indigo-600'
                }`}
              />
              <span className={isCollapsed ? 'md:hidden' : ''}>Dashboard</span>
            </div>
          </button>

          {/* Vyapar-style Collapsible Sections */}
          {groups.map((group) => {
            const GroupIcon = group.icon;
            const hasActiveChild = group.children.some((c) => c.id === activeTab);
            const isExpanded = Boolean(openGroups[group.groupId]);

            if (isCollapsed) {
              const firstChild = group.children[0];
              return (
                <button
                  key={group.groupId}
                  type="button"
                  title={group.label}
                  onClick={() => handleSelectTab(firstChild)}
                  className={`hidden md:flex w-full min-h-[42px] items-center justify-center rounded-lg transition-colors ${
                    hasActiveChild
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  <GroupIcon className="w-4 h-4 shrink-0" />
                </button>
              );
            }

            return (
              <div key={group.groupId} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.groupId)}
                  className={`w-full min-h-[44px] md:min-h-[40px] px-2.5 py-2 rounded-lg flex items-center justify-between text-xs font-bold transition-colors ${
                    hasActiveChild
                      ? 'text-indigo-700 bg-indigo-50/70'
                      : 'text-[#334155] hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <GroupIcon
                      className={`w-4 h-4 shrink-0 ${
                        hasActiveChild ? 'text-indigo-600' : 'text-[#475569]'
                      }`}
                    />
                    <span className="truncate">{group.label}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="pl-3 ml-2 border-l border-[#E2E8F0] space-y-0.5 py-0.5">
                    {group.children.map((item) => {
                      const ChildIcon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectTab(item)}
                          className={`w-full min-h-[44px] md:min-h-[38px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            isActive
                              ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                              : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ChildIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-white' : 'text-[#64748B]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : item.badgeColor ||
                                    'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Session Footer: Quick Switch User & Instant Logout */}
        <div className="border-t border-[#E2E8F0] p-2.5 bg-[#F8FAFC] space-y-1.5 shrink-0 pb-safe">
          {onOpenSwitchUser && !isCollapsed && (
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                onOpenSwitchUser();
              }}
              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-[#E2E8F0] rounded-lg text-xs font-semibold text-[#0F172A] flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{currentUser?.name || 'Switch Staff'}</span>
              </span>
              <span className="text-[10px] font-mono text-[#475569] shrink-0">Switch</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              logoutUser();
            }}
            title="Logout"
            className={`w-full min-h-[40px] ${
              isCollapsed ? 'md:px-0 md:justify-center' : 'justify-center'
            } px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className={isCollapsed ? 'md:hidden' : ''}>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
};
