/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { DevicesView } from './components/DevicesView';
import { AccessoriesView } from './components/AccessoriesView';
import { PosView } from './components/PosView';
import { RepairsView } from './components/RepairsView';
import { InvoicesView } from './components/InvoicesView';
import { PurchasesView } from './components/PurchasesView';
import { SuppliersView } from './components/SuppliersView';
import { CustomersView } from './components/CustomersView';
import { CashBankView } from './components/CashBankView';
import { DailyCashClosingView } from './components/DailyCashClosingView';
import { StockAuditView } from './components/StockAuditView';
import { StockMovementView } from './components/StockMovementView';
import { ReportsView, ReportTab } from './components/ReportsView';
import { SchemeClaimsView } from './components/SchemeClaimsView';
import { WarrantyClaimsView } from './components/WarrantyClaimsView';
import { SettingsView, SettingsTab } from './components/SettingsView';
import { QuotationsView } from './components/QuotationsView';
import { DemandListView } from './components/DemandListView';
import { CustomerCareView } from './components/CustomerCareView';
import { WholesaleCatalogBuilderView } from './components/WholesaleCatalogBuilderView';

// Modals
import { InvoiceModal } from './components/InvoiceModal';
import { PurchaseBillModal } from './components/PurchaseBillModal';
import { NewPurchaseBillModal } from './components/NewPurchaseBillModal';
import { NewPurchaseOrderModal } from './components/NewPurchaseOrderModal';
import { PurchaseOrderModal } from './components/PurchaseOrderModal';
import { ImeiLookupModal } from './components/ImeiLookupModal';
import { AddDeviceModal } from './components/AddDeviceModal';
import { AddAccessoryModal } from './components/AddAccessoryModal';
import { NewRepairModal } from './components/NewRepairModal';
import { RepairDetailModal } from './components/RepairDetailModal';
import { DeviceLabelModal } from './components/DeviceLabelModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { InstallModal } from './components/InstallModal';
import { SaleReturnModal } from './components/SaleReturnModal';
import { PurchaseReturnModal } from './components/PurchaseReturnModal';
import { ReturnSlipModal } from './components/ReturnSlipModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { UserLoginSwitchModal } from './components/UserLoginSwitchModal';
import { StockArrivalAlertModal } from './components/StockArrivalAlertModal';

import {
  DeviceItem,
  ProductModel,
  PurchaseBill,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  RepairTicket,
  SaleInvoice,
  SaleReturn
} from './types/inventory';
import { BottomNav } from './components/BottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StartupLoginScreen } from './components/StartupLoginScreen';

function AppContent() {
  const {
    currentUser,
    hasPermission,
    isSuperAdmin,
    isFirmLoading,
    activeFirm
  } = useInventory();

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [pendingPosQuotation, setPendingPosQuotation] = useState<Quotation | null>(null);

  // Modals state
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<ProductModel | null>(null);
  const [isAddAccessoryOpen, setIsAddAccessoryOpen] = useState(false);
  const [isNewRepairOpen, setIsNewRepairOpen] = useState(false);
  const [isNewPurchaseOpen, setIsNewPurchaseOpen] = useState(false);
  const [purchasePreselectedModelId, setPurchasePreselectedModelId] = useState<string | null>(null);
  const [isNewPOOpen, setIsNewPOOpen] = useState(false);
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null);
  const [activePurchaseOrder, setActivePurchaseOrder] = useState<PurchaseOrder | null>(null);
  const [convertingPO, setConvertingPO] = useState<PurchaseOrder | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isSwitchUserOpen, setIsSwitchUserOpen] = useState(false);
  const [isSaleReturnOpen, setIsSaleReturnOpen] = useState(false);
  const [saleReturnInvoiceId, setSaleReturnInvoiceId] = useState<string | null>(null);
  const [isPurchaseReturnOpen, setIsPurchaseReturnOpen] = useState(false);
  const [purchaseReturnBillId, setPurchaseReturnBillId] = useState<string | null>(null);
  const [purchaseReturnSupplierId, setPurchaseReturnSupplierId] = useState<string | null>(null);

  const [activeInvoice, setActiveInvoice] = useState<SaleInvoice | null>(null);
  const [activePurchaseBill, setActivePurchaseBill] = useState<PurchaseBill | null>(null);
  const [activeReturnSlip, setActiveReturnSlip] = useState<{
    saleReturn?: SaleReturn;
    purchaseReturn?: PurchaseReturn;
  } | null>(null);
  const [selectedDeviceForLabel, setSelectedDeviceForLabel] = useState<DeviceItem | null>(null);
  const [selectedRepairTicket, setSelectedRepairTicket] = useState<RepairTicket | null>(null);
  const [imeiLookupData, setImeiLookupData] = useState<{ isOpen: boolean; initialImei?: string }>({
    isOpen: false
  });

  // Redirect to dashboard if active user lacks permission for the currently viewed tab
  useEffect(() => {
    if (!currentUser) return;
    if (
      (activeTab === 'pos' && !hasPermission('createSales')) ||
      ((activeTab === 'invoices' || activeTab === 'sale_return') && !hasPermission('viewSales')) ||
      (activeTab === 'quotations' && !hasPermission('viewSales') && !hasPermission('createSales')) ||
      (activeTab === 'demand_list' &&
        !hasPermission('createSales') &&
        !hasPermission('viewSales') &&
        !hasPermission('viewInventory') &&
        !hasPermission('createPurchases')) ||
      (activeTab === 'customer_care' &&
        !hasPermission('viewSales') &&
        !hasPermission('createSales') &&
        !hasPermission('viewKhata')) ||
      ((activeTab === 'purchases' ||
        activeTab === 'purchase_orders' ||
        activeTab === 'purchase_returns') &&
        !hasPermission('viewPurchases')) ||
      (activeTab === 'schemes' && !hasPermission('viewPurchases') && !hasPermission('viewKhata')) ||
      ((activeTab === 'devices' || activeTab === 'accessories') && !hasPermission('viewInventory')) ||
      (activeTab === 'wholesale_catalog' &&
        !hasPermission('viewInventory') &&
        !hasPermission('viewSales') &&
        !hasPermission('createSales')) ||
      (activeTab === 'repairs' &&
        !hasPermission('viewSales') &&
        !hasPermission('createSales') &&
        !hasPermission('viewInventory')) ||
      ((activeTab === 'customers' || activeTab === 'suppliers') && !hasPermission('viewKhata')) ||
      (activeTab === 'recovery_list' && !hasPermission('viewKhata') && !hasPermission('viewReports')) ||
      (activeTab === 'cashbank' && !hasPermission('viewCashBank')) ||
      (activeTab === 'cash_closing' &&
        !hasPermission('viewCashBank') &&
        !hasPermission('recordCashBank') &&
        !hasPermission('viewReports')) ||
      (activeTab === 'stock_audit' &&
        !hasPermission('viewInventory') &&
        !hasPermission('viewReports')) ||
      (activeTab === 'stock_movement' &&
        !hasPermission('viewInventory') &&
        !hasPermission('viewReports')) ||
      (activeTab === 'warranty_claims' &&
        !hasPermission('viewInventory') &&
        !hasPermission('viewPurchases')) ||
      ((activeTab === 'reports' || activeTab.startsWith('reports:')) && !hasPermission('viewReports')) ||
      (activeTab === 'settings:firms' && !isSuperAdmin) ||
      (activeTab === 'settings:backup' &&
        !hasPermission('exportBackup') &&
        !hasPermission('manageSettingsAndUsers')) ||
      ((activeTab === 'settings' ||
        activeTab === 'settings:store' ||
        activeTab === 'settings:print' ||
        activeTab === 'settings:users' ||
        activeTab === 'settings:shifts' ||
        activeTab === 'settings:audit' ||
        activeTab === 'settings:period_lock') &&
        !hasPermission('manageSettingsAndUsers'))
    ) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab, isSuperAdmin]);

  const handleOpenImeiLookup = (imei?: string) => {
    setImeiLookupData({ isOpen: true, initialImei: imei || '' });
  };

  const handleScanResult = (code: string) => {
    handleOpenImeiLookup(code);
  };

  const handleSaleComplete = (invoice: SaleInvoice) => {
    setActiveInvoice(invoice);
  };

  const handleOpenAddModel = () => {
    if (!hasPermission('editInventory')) return;
    setEditingModel(null);
    setIsAddDeviceOpen(true);
  };

  const handleOpenEditModel = (model: ProductModel) => {
    if (!hasPermission('editInventory')) return;
    setEditingModel(model);
    setIsAddDeviceOpen(true);
  };

  const handleOpenPurchaseStock = (modelId?: string) => {
    if (!hasPermission('createPurchases')) return;
    setConvertingPO(null);
    setPurchasePreselectedModelId(modelId || null);
    setIsNewPurchaseOpen(true);
  };

  const handleOpenNewPurchaseOrder = () => {
    if (!hasPermission('createPurchases')) return;
    setEditingPO(null);
    setIsNewPOOpen(true);
  };

  const handleConvertPOToBill = (order: PurchaseOrder) => {
    if (!hasPermission('createPurchases')) return;
    setPurchasePreselectedModelId(null);
    setConvertingPO(order);
    setIsNewPurchaseOpen(true);
  };

  const handleOpenSaleReturn = (invoiceId?: string) => {
    if (!hasPermission('createSales')) return;
    setSaleReturnInvoiceId(invoiceId || null);
    setIsSaleReturnOpen(true);
  };

  const handleOpenPurchaseReturn = (billId?: string, supplierId?: string) => {
    if (!hasPermission('createPurchases')) return;
    setPurchaseReturnBillId(billId || null);
    setPurchaseReturnSupplierId(supplierId || null);
    setIsPurchaseReturnOpen(true);
  };

  const handleConvertQuotationToPos = (quotation: Quotation) => {
    if (!hasPermission('createSales')) return;
    setPendingPosQuotation(quotation);
    setActiveTab('pos');
  };

  const isPurchasesView =
    activeTab === 'purchases' ||
    activeTab === 'purchase_orders' ||
    activeTab === 'purchase_returns';
  const purchasesSubTab: 'bills' | 'orders' | 'returns' =
    activeTab === 'purchase_orders'
      ? 'orders'
      : activeTab === 'purchase_returns'
      ? 'returns'
      : 'bills';

  const isInvoicesView = activeTab === 'invoices' || activeTab === 'sale_return';
  const invoicesSubTab: 'invoices' | 'returns' =
    activeTab === 'sale_return' ? 'returns' : 'invoices';

  const isReportsView =
    activeTab === 'reports' || activeTab.startsWith('reports:') || activeTab === 'recovery_list';
  const reportsSubTab: ReportTab =
    activeTab === 'recovery_list'
      ? 'recovery'
      : activeTab.startsWith('reports:')
      ? (activeTab.split(':')[1] as ReportTab)
      : 'overall_pnl';

  const isSettingsView = activeTab === 'settings' || activeTab.startsWith('settings:');
  const settingsSubTab: SettingsTab = activeTab.startsWith('settings:')
    ? (activeTab.split(':')[1] as SettingsTab)
    : 'store';

  const isWorkspaceOpen =
    activeTab === 'pos' ||
    isNewPurchaseOpen ||
    isNewPOOpen ||
    isAddDeviceOpen ||
    isNewRepairOpen ||
    isAddAccessoryOpen ||
    isSaleReturnOpen ||
    isPurchaseReturnOpen;

  const isAuthenticated = Boolean(currentUser);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsSwitchUserOpen(false);
      setIsMobileMenuOpen(false);
      setIsBackupModalOpen(false);
      setIsInstallModalOpen(false);
      setIsAddDeviceOpen(false);
      setEditingModel(null);
      setIsAddAccessoryOpen(false);
      setIsNewRepairOpen(false);
      setIsNewPurchaseOpen(false);
      setPurchasePreselectedModelId(null);
      setIsNewPOOpen(false);
      setEditingPO(null);
      setActivePurchaseOrder(null);
      setConvertingPO(null);
      setIsScannerOpen(false);
      setIsSaleReturnOpen(false);
      setSaleReturnInvoiceId(null);
      setIsPurchaseReturnOpen(false);
      setPurchaseReturnBillId(null);
      setPurchaseReturnSupplierId(null);
      setActiveInvoice(null);
      setActivePurchaseBill(null);
      setActiveReturnSlip(null);
      setSelectedDeviceForLabel(null);
      setSelectedRepairTicket(null);
      setImeiLookupData({ isOpen: false });
      setPendingPosQuotation(null);
      setActiveTab('dashboard');
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <StartupLoginScreen />;
  }

  return (
    <div dir="ltr" className="flex h-[100dvh] bg-[#F8FAFC] text-[#0F172A] overflow-hidden font-sans">
      {/* Sidebar Navigation (Hidden when any Full-Screen Workspace is open) */}
      {!isWorkspaceOpen && (
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenImeiLookup={() => handleOpenImeiLookup('')}
          isOpenOnMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          onOpenSwitchUser={() => setIsSwitchUserOpen(true)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header (Hidden when any Full-Screen Workspace is open) */}
        {!isWorkspaceOpen && (
          <Header
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onOpenImeiLookup={handleOpenImeiLookup}
            onOpenScanner={() => setIsScannerOpen(true)}
            onOpenSwitchUser={() => setIsSwitchUserOpen(true)}
            onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            onOpenInstallModal={() => setIsInstallModalOpen(true)}
          />
        )}

        {/* Viewport Canvas */}
        <main
          className={
            activeTab === 'pos'
              ? 'relative flex-1 min-h-0 overflow-hidden bg-[#F8FAFC]'
              : 'relative flex-1 min-h-0 p-3 md:p-6 overflow-y-auto overflow-x-hidden bg-[#F8FAFC] pb-20 md:pb-8'
          }
        >
          {isFirmLoading && (
            <div className="fixed inset-0 z-[90] bg-white/75 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl px-6 py-4 shadow-lg flex items-center gap-3 text-xs">
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
                <div>
                  <div className="font-bold text-[#0F172A]">
                    Loading {activeFirm.firmName} ({activeFirm.branchCode})...
                  </div>
                  <div className="text-[11px] text-[#475569] mt-0.5">
                    Syncing isolated stock, invoices, ledgers &amp; cashbook
                  </div>
                </div>
              </div>
            </div>
          )}
          <div className={activeTab === 'pos' ? 'w-full h-full' : 'max-w-7xl mx-auto min-w-0'}>
            {activeTab === 'dashboard' && (
              <DashboardView
                setActiveTab={setActiveTab}
                onOpenAddDevice={handleOpenAddModel}
                onOpenNewPurchase={() => handleOpenPurchaseStock()}
                onOpenNewRepair={() => setIsNewRepairOpen(true)}
                onOpenScanner={() => setIsScannerOpen(true)}
                onViewInvoice={(inv) => setActiveInvoice(inv)}
                onOpenInstallModal={() => setIsInstallModalOpen(true)}
                onOpenBackupModal={() => setIsBackupModalOpen(true)}
              />
            )}

            {activeTab === 'devices' && (
              <DevicesView
                onOpenAddDevice={handleOpenAddModel}
                onOpenEditModel={handleOpenEditModel}
                onOpenPurchaseStock={handleOpenPurchaseStock}
                onOpenLabelModal={(dev) => setSelectedDeviceForLabel(dev)}
                onOpenImeiLookup={(imei) => handleOpenImeiLookup(imei)}
                onOpenStockAudit={() => setActiveTab('stock_audit')}
                setActiveTab={setActiveTab}
              />
            )}

            {activeTab === 'accessories' && (
              <AccessoriesView
                onOpenAddAccessory={() => setIsAddAccessoryOpen(true)}
                onOpenStockAudit={() => setActiveTab('stock_audit')}
                setActiveTab={setActiveTab}
              />
            )}

            {activeTab === 'pos' && (
              <PosView
                onSaleComplete={handleSaleComplete}
                onOpenScanner={() => setIsScannerOpen(true)}
                onOpenSaleReturn={() => handleOpenSaleReturn()}
                onBackToDashboard={() => setActiveTab('dashboard')}
                pendingQuotation={pendingPosQuotation}
                onQuotationLoaded={() => setPendingPosQuotation(null)}
                disableEsc={Boolean(
                  activeInvoice ||
                    isScannerOpen ||
                    imeiLookupData.isOpen ||
                    isSaleReturnOpen ||
                    activeReturnSlip
                )}
              />
            )}

            {activeTab === 'quotations' && (
              <QuotationsView
                onConvertToPos={handleConvertQuotationToPos}
                onOpenWholesaleCatalog={() => setActiveTab('wholesale_catalog')}
              />
            )}

            {activeTab === 'wholesale_catalog' && (
              <WholesaleCatalogBuilderView onBack={() => setActiveTab('devices')} />
            )}

            {activeTab === 'demand_list' && (
              <DemandListView onOpenNewPurchase={() => handleOpenPurchaseStock()} />
            )}

            {activeTab === 'customer_care' && (
              <CustomerCareView onViewInvoice={(inv) => setActiveInvoice(inv)} />
            )}

            {activeTab === 'repairs' && (
              <RepairsView
                onOpenNewRepair={() => setIsNewRepairOpen(true)}
                onOpenRepairDetail={(ticket) => setSelectedRepairTicket(ticket)}
              />
            )}

            {isPurchasesView && (
              <PurchasesView
                initialSubTab={purchasesSubTab}
                onOpenNewPurchase={() => handleOpenPurchaseStock()}
                onViewPurchaseBill={(bill) => setActivePurchaseBill(bill)}
                onOpenPurchaseReturn={handleOpenPurchaseReturn}
                onViewPurchaseReturn={(pr) => setActiveReturnSlip({ purchaseReturn: pr })}
                onOpenNewPurchaseOrder={handleOpenNewPurchaseOrder}
                onEditPurchaseOrder={(order) => {
                  setEditingPO(order);
                  setIsNewPOOpen(true);
                }}
                onViewPurchaseOrder={(order) => setActivePurchaseOrder(order)}
                onConvertPOToBill={handleConvertPOToBill}
              />
            )}

            {isInvoicesView && (
              <InvoicesView
                initialSubTab={invoicesSubTab}
                onViewInvoice={(inv) => setActiveInvoice(inv)}
                onOpenSaleReturn={handleOpenSaleReturn}
                onViewSaleReturn={(sr) => setActiveReturnSlip({ saleReturn: sr })}
              />
            )}

            {activeTab === 'customers' && <CustomersView />}

            {activeTab === 'suppliers' && (
              <SuppliersView onOpenNewPurchase={() => handleOpenPurchaseStock()} />
            )}

            {activeTab === 'cashbank' && (
              <CashBankView onOpenCashClosing={() => setActiveTab('cash_closing')} />
            )}

            {activeTab === 'cash_closing' && (
              <DailyCashClosingView onBackToCashBank={() => setActiveTab('cashbank')} />
            )}

            {activeTab === 'stock_audit' && (
              <StockAuditView onBackToInventory={() => setActiveTab('devices')} />
            )}

            {activeTab === 'stock_movement' && (
              <StockMovementView
                onOpenImeiLookup={(imei) => handleOpenImeiLookup(imei)}
                onOpenPurchaseStock={handleOpenPurchaseStock}
                setActiveTab={setActiveTab}
              />
            )}

            {activeTab === 'schemes' && <SchemeClaimsView />}

            {activeTab === 'warranty_claims' && <WarrantyClaimsView />}

            {isReportsView && (
              <ReportsView
                initialSubTab={reportsSubTab}
                onOpenCashClosing={() => setActiveTab('cash_closing')}
                onOpenStockAudit={() => setActiveTab('stock_audit')}
              />
            )}

            {isSettingsView && (
              <SettingsView
                initialSubTab={settingsSubTab}
                onOpenInstallModal={() => setIsInstallModalOpen(true)}
                onOpenSwitchUser={() => setIsSwitchUserOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Global Interactive Modals */}
      <BackupRestoreModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
      />

      <UserLoginSwitchModal
        isOpen={isSwitchUserOpen}
        onClose={() => setIsSwitchUserOpen(false)}
      />

      <InstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />
      <InvoiceModal
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
      />

      <NewPurchaseBillModal
        isOpen={isNewPurchaseOpen}
        preselectedModelId={purchasePreselectedModelId}
        sourcePurchaseOrder={convertingPO}
        onClose={() => {
          setIsNewPurchaseOpen(false);
          setPurchasePreselectedModelId(null);
          setConvertingPO(null);
        }}
        onBillSaved={(bill) => setActivePurchaseBill(bill)}
      />

      <NewPurchaseOrderModal
        isOpen={isNewPOOpen}
        editingOrder={editingPO}
        onClose={() => {
          setIsNewPOOpen(false);
          setEditingPO(null);
        }}
        onOrderSaved={(order) => setActivePurchaseOrder(order)}
      />

      <PurchaseOrderModal
        order={activePurchaseOrder}
        onClose={() => setActivePurchaseOrder(null)}
        onConvertToBill={handleConvertPOToBill}
      />

      <PurchaseBillModal
        bill={activePurchaseBill}
        onClose={() => setActivePurchaseBill(null)}
      />

      <ImeiLookupModal
        isOpen={imeiLookupData.isOpen}
        initialImei={imeiLookupData.initialImei}
        onClose={() => setImeiLookupData({ isOpen: false })}
        onOpenLabelModal={(dev) => setSelectedDeviceForLabel(dev)}
        onViewInvoice={(inv) => setActiveInvoice(inv)}
        onViewPurchaseBill={(bill) => setActivePurchaseBill(bill)}
        onViewSaleReturn={(sr) => setActiveReturnSlip({ saleReturn: sr })}
        onViewPurchaseReturn={(pr) => setActiveReturnSlip({ purchaseReturn: pr })}
        setActiveTab={setActiveTab}
      />

      <AddDeviceModal
        isOpen={isAddDeviceOpen}
        editingModel={editingModel}
        onClose={() => {
          setIsAddDeviceOpen(false);
          setEditingModel(null);
        }}
      />

      <AddAccessoryModal
        isOpen={isAddAccessoryOpen}
        onClose={() => setIsAddAccessoryOpen(false)}
      />

      <NewRepairModal
        isOpen={isNewRepairOpen}
        onClose={() => setIsNewRepairOpen(false)}
      />

      <RepairDetailModal
        ticket={selectedRepairTicket}
        isOpen={Boolean(selectedRepairTicket)}
        onClose={() => setSelectedRepairTicket(null)}
      />

      <DeviceLabelModal
        device={selectedDeviceForLabel}
        isOpen={Boolean(selectedDeviceForLabel)}
        onClose={() => setSelectedDeviceForLabel(null)}
      />

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanResult={handleScanResult}
      />

      <SaleReturnModal
        isOpen={isSaleReturnOpen}
        preselectedInvoiceId={saleReturnInvoiceId}
        onClose={() => {
          setIsSaleReturnOpen(false);
          setSaleReturnInvoiceId(null);
        }}
        onReturnSaved={(sr) => setActiveReturnSlip({ saleReturn: sr })}
      />

      <PurchaseReturnModal
        isOpen={isPurchaseReturnOpen}
        preselectedBillId={purchaseReturnBillId}
        preselectedSupplierId={purchaseReturnSupplierId}
        onClose={() => {
          setIsPurchaseReturnOpen(false);
          setPurchaseReturnBillId(null);
          setPurchaseReturnSupplierId(null);
        }}
        onReturnSaved={(pr) => setActiveReturnSlip({ purchaseReturn: pr })}
      />

      <ReturnSlipModal
        saleReturn={activeReturnSlip?.saleReturn}
        purchaseReturn={activeReturnSlip?.purchaseReturn}
        onClose={() => setActiveReturnSlip(null)}
      />

      <StockArrivalAlertModal
        onOpenDemandList={() => setActiveTab('demand_list')}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Mobile Bottom Navigation Bar */}
      {!isWorkspaceOpen && (
        <BottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <InventoryProvider>
        <AppContent />
      </InventoryProvider>
    </ErrorBoundary>
  );
}
