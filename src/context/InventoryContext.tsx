import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  ProductModel,
  DeviceItem,
  AccessoryItem,
  Supplier,
  Customer,
  LedgerEntry,
  RepairTicket,
  SaleInvoice,
  ShopSettings,
  CartItem,
  PaymentMethod,
  CashBankTransaction,
  BankAccount,
  PurchaseBill,
  SaleReturn,
  PurchaseReturn,
  ReturnLineItem,
  UserRole,
  UserPermissions,
  StaffUser,
  ShiftSession,
  ActivityLogEntry,
  ActivityModule,
  BackupFilePayload,
  BackupValidationResult,
  PartyRole,
  SchemeImeiEntry,
  SchemeClaimRecord,
  PurchaseImeiEntry,
  UnitTrackedCategory,
  PurchaseOrder,
  PurchaseOrderStatus,
  MonthlyBackupConfig,
  MonthlyBackupClaimRecord,
  DailyCashClosingRecord,
  DailyClosingAccountRow,
  CashDenominationEntry,
  StockAuditSessionRecord,
  ProductCategory,
  TradeInDetail,
  SellerVerificationRecord,
  CommissionRule,
  WarrantyClaimRecord,
  WarrantyClaimStatus,
  WarrantyClaimSource,
  ComboBundle,
  AccountingPeriodLock,
  Quotation,
  QuotationStatus,
  PriceChangeLogEntry,
  DemandCategoryOption,
  DemandEntry,
  DemandStatus,
  StockArrivalAlertItem,
  CustomerCareFollowUpRecord,
  FirmBranch
} from '../types/inventory';
import {
  calculateInvoiceCommission,
  calculateReturnCommissionDeduction,
  formatPeriodMonthLabel
} from '../utils/businessHelpers';
import {
  ArrivedStockDescriptor,
  findMatchingDemandsForArrivedBatch
} from '../utils/demandMatchingHelpers';
import {
  isUsedPhoneDevice,
  resolveAccessoryCategory,
  resolveDeviceCategory
} from '../utils/categoryHelpers';
import {
  DEFAULT_DEVICE_BRANDS,
  DEFAULT_PRINT_CONFIG,
  DEFAULT_PRIMARY_FIRM,
  DEFAULT_PRIMARY_FIRM_ID,
  DEFAULT_REVIEW_QR_CONFIG,
  SUPER_ADMIN_FIRM_SCOPE,
  initialProductModels,
  initialDevices,
  initialAccessories,
  initialSuppliers,
  initialCustomers,
  initialLedgerEntries,
  initialRepairs,
  initialInvoices,
  initialShopSettings,
  initialCashBankTransactions,
  initialBankAccounts,
  initialPurchaseBills,
  initialSaleReturns,
  initialPurchaseReturns,
  initialMonthlyBackupConfig
} from '../data/initialData';
import {
  db,
  firestorePersistenceEnabled,
  isOfflineFirestoreError,
  testConnection,
  waitForPendingWrites
} from '../firebase';
import {
  buildFirmWorkspacePayload,
  CloudStoreSnapshot,
  commitRecordDiffBatches,
  createFirmWorkspaceDoc,
  deleteFirmWorkspaceDoc,
  deleteStaffAccountDoc,
  ensureFirmWorkspaceExists,
  fetchAllFirmCloudData,
  firmBranchToShopSettings,
  FIRESTORE_COLLECTION_KEYS,
  FirestoreCollectionKey,
  flattenSnapshotRecords,
  generateSafeFirmId,
  subscribeToFirmCloudStore,
  subscribeToFirmsRegistry,
  subscribeToStaffAccountsDirectory,
  updateFirmProfileMetadataDoc,
  updateFirmWorkspaceDoc,
  upsertStaffAccountDoc
} from '../utils/firestoreSync';

interface CheckoutPayload {
  partyType?: 'walkin' | 'customer' | 'supplier';
  partyId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGst?: string;
  paymentMethod: PaymentMethod;
  paidAmount?: number;
  paymentDetails?: {
    cashAmount?: number;
    cardOrUpiAmount?: number;
    bankAmount?: number;
    bankName?: string;
  };
  priceMode?: 'retail' | 'wholesale';
  tradeInItems?: TradeInDetail[];
  dueDate?: string;
  notes?: string;
  cashierName?: string;
}

export const ROLE_PERMISSION_TEMPLATES: Record<UserRole, UserPermissions> = {
  Admin: {
    viewSales: true,
    createSales: true,
    editDeleteSales: true,
    viewPurchases: true,
    createPurchases: true,
    editDeletePurchases: true,
    viewInventory: true,
    editInventory: true,
    viewKhata: true,
    editKhata: true,
    viewCostAndProfit: true,
    viewCashBank: true,
    recordCashBank: true,
    viewReports: true,
    exportBackup: true,
    editDeleteRecords: true,
    manageSettingsAndUsers: true
  },
  Manager: {
    viewSales: true,
    createSales: true,
    editDeleteSales: false,
    viewPurchases: true,
    createPurchases: true,
    editDeletePurchases: false,
    viewInventory: true,
    editInventory: true,
    viewKhata: true,
    editKhata: true,
    viewCostAndProfit: false,
    viewCashBank: false,
    recordCashBank: false,
    viewReports: false,
    exportBackup: false,
    editDeleteRecords: false,
    manageSettingsAndUsers: false
  },
  Cashier: {
    viewSales: true,
    createSales: true,
    editDeleteSales: false,
    viewPurchases: false,
    createPurchases: false,
    editDeletePurchases: false,
    viewInventory: true,
    editInventory: false,
    viewKhata: true,
    editKhata: false,
    viewCostAndProfit: false,
    viewCashBank: false,
    recordCashBank: false,
    viewReports: false,
    exportBackup: false,
    editDeleteRecords: false,
    manageSettingsAndUsers: false
  },
  Accountant: {
    viewSales: true,
    createSales: false,
    editDeleteSales: false,
    viewPurchases: true,
    createPurchases: true,
    editDeletePurchases: true,
    viewInventory: true,
    editInventory: false,
    viewKhata: true,
    editKhata: true,
    viewCostAndProfit: true,
    viewCashBank: true,
    recordCashBank: true,
    viewReports: true,
    exportBackup: true,
    editDeleteRecords: true,
    manageSettingsAndUsers: false
  },
  Salesman: {
    viewSales: true,
    createSales: true,
    editDeleteSales: false,
    viewPurchases: false,
    createPurchases: false,
    editDeletePurchases: false,
    viewInventory: true,
    editInventory: false,
    viewKhata: false,
    editKhata: false,
    viewCostAndProfit: false,
    viewCashBank: false,
    recordCashBank: false,
    viewReports: false,
    exportBackup: false,
    editDeleteRecords: false,
    manageSettingsAndUsers: false
  },
  'Sales Staff': {
    viewSales: true,
    createSales: true,
    editDeleteSales: false,
    viewPurchases: false,
    createPurchases: false,
    editDeletePurchases: false,
    viewInventory: true,
    editInventory: false,
    viewKhata: true,
    editKhata: false,
    viewCostAndProfit: false,
    viewCashBank: false,
    recordCashBank: false,
    viewReports: false,
    exportBackup: false,
    editDeleteRecords: false,
    manageSettingsAndUsers: false
  }
};

const DEFAULT_STAFF_USERS: StaffUser[] = [
  {
    id: 'USR-ADMIN',
    name: 'Store Admin',
    username: 'admin',
    pin: '1234',
    role: 'Admin',
    phone: '0300-0000001',
    firmId: SUPER_ADMIN_FIRM_SCOPE,
    isSuperAdmin: true,
    isActive: true,
    permissions: { ...ROLE_PERMISSION_TEMPLATES.Admin },
    createdAt: '2026-01-01'
  },
  {
    id: 'USR-CASHIER',
    name: 'Bilal Ahmed',
    username: 'cashier',
    pin: '1111',
    role: 'Cashier',
    phone: '0300-0000002',
    isActive: true,
    permissions: { ...ROLE_PERMISSION_TEMPLATES.Cashier },
    createdAt: '2026-01-01'
  },
  {
    id: 'USR-ACCOUNTANT',
    name: 'Usman Tariq',
    username: 'accountant',
    pin: '2222',
    role: 'Accountant',
    phone: '0300-0000003',
    isActive: true,
    permissions: { ...ROLE_PERMISSION_TEMPLATES.Accountant },
    createdAt: '2026-01-01'
  },
  {
    id: 'USR-SALES',
    name: 'Hamza Khan',
    username: 'sales',
    pin: '3333',
    role: 'Sales Staff',
    phone: '0300-0000004',
    isActive: true,
    permissions: { ...ROLE_PERMISSION_TEMPLATES['Sales Staff'] },
    createdAt: '2026-01-01'
  }
];

interface InventoryContextType {
  productModels: ProductModel[];
  customBrands: string[];
  devices: DeviceItem[];
  accessories: AccessoryItem[];
  suppliers: Supplier[];
  customers: Customer[];
  customerLedgers: LedgerEntry[];
  supplierLedgers: LedgerEntry[];
  cashBankTransactions: CashBankTransaction[];
  bankAccounts: BankAccount[];
  repairs: RepairTicket[];
  invoices: SaleInvoice[];
  shopSettings: ShopSettings;
  cart: CartItem[];

  // Staff, Roles, Shift Timing & Audit Trail
  staffUsers: StaffUser[];
  currentUser: StaffUser | null;
  activeShift: ShiftSession | null;
  shiftSessions: ShiftSession[];
  activityLogs: ActivityLogEntry[];
  hasPermission: (key: keyof UserPermissions) => boolean;
  loginUser: (
    usernameOrId: string,
    pin: string,
    selectedFirmId?: string
  ) => { ok: boolean; error?: string; user?: StaffUser };
  logoutUser: () => void;
  switchUser: (
    userId: string,
    pin: string,
    selectedFirmId?: string
  ) => { ok: boolean; error?: string; user?: StaffUser };
  addStaffUser: (
    user: Omit<StaffUser, 'id' | 'createdAt'>
  ) => { ok: boolean; error?: string; user?: StaffUser };
  updateStaffUser: (
    id: string,
    updates: Partial<StaffUser>
  ) => { ok: boolean; error?: string };
  deleteStaffUser: (id: string) => { ok: boolean; error?: string };
  changeAdminPassword: (params: {
    currentPassword: string;
    newPassword: string;
  }) => { ok: boolean; error?: string };
  logActivity: (
    entry: Omit<
      ActivityLogEntry,
      'id' | 'timestamp' | 'date' | 'userId' | 'userName' | 'userRole'
    >
  ) => void;

  // Cart operations
  addToCart: (item: CartItem) => void;
  removeFromCart: (cartItemId: string) => void;
  updateCartItem: (cartItemId: string, updates: Partial<CartItem>) => void;
  clearCart: () => void;
  cartTotal: {
    itemCount: number;
    subtotal: number;
    discountTotal: number;
    taxAmount: number;
    grandTotal: number;
  };

  // Product Catalog Model & Brand operations
  addCustomBrand: (brandName: string) => string;
  addProductModel: (model: Omit<ProductModel, 'id' | 'createdAt'>) => ProductModel;
  updateProductModel: (id: string, updates: Partial<ProductModel>) => void;
  deleteProductModel: (id: string) => void;

  // Device operations
  addDevice: (device: Omit<DeviceItem, 'id'>) => DeviceItem;
  bulkAddDevices: (devices: Array<Omit<DeviceItem, 'id'>>) => void;
  updateDevice: (id: string, updates: Partial<DeviceItem>) => void;
  deleteDevice: (id: string) => void;

  // Accessory operations
  addAccessory: (acc: Omit<AccessoryItem, 'id'>) => AccessoryItem;
  updateAccessory: (id: string, updates: Partial<AccessoryItem>) => void;
  adjustAccessoryStock: (id: string, delta: number) => void;
  deleteAccessory: (id: string) => void;

  // Supplier operations
  addSupplier: (sup: Omit<Supplier, 'id'>) => Supplier;
  updateSupplier: (id: string, updates: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;
  addSupplierLedgerEntry: (
    supplierId: string,
    entry: Omit<LedgerEntry, 'id'>,
    options?: { bankName?: string }
  ) => LedgerEntry | null;
  updateSupplierLedgerEntry: (
    supplierId: string,
    entryId: string,
    updates: {
      amount: number;
      date: string;
      paymentMode: string;
      description: string;
      referenceNumber?: string;
    },
    options?: { bankName?: string }
  ) => { ok: boolean; error?: string };
  deleteSupplierLedgerEntry: (
    supplierId: string,
    entryId: string
  ) => { ok: boolean; error?: string };

  // Customer & Khata operations (Vyapar)
  addCustomer: (cust: Omit<Customer, 'id'>) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  convertPartyRole: (
    currentType: 'customer' | 'supplier',
    partyId: string,
    nextRole: PartyRole,
    updatedFields: {
      name: string;
      phone: string;
      contactPerson?: string;
      cnic?: string;
      address: string;
      openingBalance: number;
      notes?: string;
      customerType?: 'retail' | 'wholesale';
    }
  ) => { newPartyType: 'customer' | 'supplier'; newPartyId: string };
  addCustomerLedgerEntry: (
    customerId: string,
    entry: Omit<LedgerEntry, 'id'>,
    options?: { bankName?: string }
  ) => LedgerEntry | null;
  updateCustomerLedgerEntry: (
    customerId: string,
    entryId: string,
    updates: {
      amount: number;
      date: string;
      paymentMode: string;
      description: string;
      referenceNumber?: string;
    },
    options?: { bankName?: string }
  ) => { ok: boolean; error?: string };
  deleteCustomerLedgerEntry: (
    customerId: string,
    entryId: string
  ) => { ok: boolean; error?: string };

  // Cash & Bank Transactions & Accounts
  addCashBankTransaction: (tx: Omit<CashBankTransaction, 'id'>) => string;
  deleteCashBankTransaction: (id: string) => { ok: boolean; error?: string };
  addBankAccount: (acc: Omit<BankAccount, 'id'>) => BankAccount;
  deleteBankAccount: (id: string) => void;

  // Repair operations
  addRepairTicket: (ticket: Omit<RepairTicket, 'id'>) => RepairTicket;
  updateRepairTicket: (id: string, updates: Partial<RepairTicket>) => void;
  completeRepairTicket: (id: string, finalCost: number) => void;
  deleteRepairTicket: (id: string) => void;

  // Purchases & Stock-In Bills
  purchaseBills: PurchaseBill[];
  addPurchaseBill: (
    bill: Omit<PurchaseBill, 'id' | 'createdCashBankTxId' | 'createdSupplierLedgerEntryIds'>
  ) => PurchaseBill;
  deletePurchaseBill: (billId: string) => { ok: boolean; error?: string };

  // Purchase Orders (Pre-Delivery, zero stock/khata impact until converted to bill)
  purchaseOrders: PurchaseOrder[];
  addPurchaseOrder: (
    po: Omit<
      PurchaseOrder,
      'id' | 'totalOrderedQty' | 'totalReceivedQty' | 'estimatedSubtotal' | 'status' | 'linkedBillIds'
    >
  ) => PurchaseOrder;
  updatePurchaseOrder: (
    poId: string,
    updates: Omit<
      PurchaseOrder,
      'id' | 'totalOrderedQty' | 'totalReceivedQty' | 'estimatedSubtotal' | 'status' | 'linkedBillIds'
    >
  ) => { ok: boolean; error?: string };
  updatePurchaseOrderStatus: (poId: string, status: PurchaseOrderStatus) => void;
  deletePurchaseOrder: (poId: string) => { ok: boolean; error?: string };

  // Wholesale Brand Activation Scheme & Claims
  schemeImeiEntries: SchemeImeiEntry[];
  schemeClaims: SchemeClaimRecord[];
  activateSchemeImeis: (
    entryIds: string[],
    activatedDate: string
  ) => { ok: boolean; count: number; error?: string };
  activateSchemeByImei: (
    imei: string,
    activatedDate: string
  ) => { ok: boolean; entry?: SchemeImeiEntry; error?: string };
  revertSchemeImeisToPending: (entryIds: string[]) => { ok: boolean; count: number };
  enrollPurchaseBillInScheme: (
    billId: string,
    schemePercent: number
  ) => { ok: boolean; count: number; error?: string };
  settleSchemeClaim: (params: {
    supplierId: string;
    entryIds: string[];
    settlementMode: 'khata' | 'cash' | 'bank';
    bankName?: string;
    claimDate: string;
    notes?: string;
  }) => { ok: boolean; claim?: SchemeClaimRecord; error?: string };

  // Monthly 2% Sales / Item Backup (Rebate) Tracker
  monthlyBackupConfig: MonthlyBackupConfig;
  monthlyBackupClaims: MonthlyBackupClaimRecord[];
  updateMonthlyBackupConfig: (updates: Partial<MonthlyBackupConfig>) => void;
  settleMonthlyBackupRebate: (params: {
    month: string;
    supplierId: string;
    rebatePercent: number;
    scope: 'total_net_sales' | 'filtered';
    scopeSummary: string;
    grossEligibleSales: number;
    eligibleReturns: number;
    netEligibleSales: number;
    eligibleUnitsCount: number;
    claimAmount: number;
    settlementMode: 'khata' | 'cash' | 'bank';
    bankName?: string;
    claimDate: string;
    notes?: string;
  }) => { ok: boolean; claim?: MonthlyBackupClaimRecord; error?: string };
  deleteMonthlyBackupClaim: (claimId: string) => { ok: boolean; error?: string };

  // Daily Cash Counter Closing / Z-Report
  dailyCashClosings: DailyCashClosingRecord[];
  saveDailyCashClosing: (params: {
    date: string;
    shiftLabel?: string;
    accounts: DailyClosingAccountRow[];
    denominations?: CashDenominationEntry[];
    varianceReason?: string;
    postVarianceAdjustment?: boolean;
  }) => { ok: boolean; record?: DailyCashClosingRecord; error?: string };
  deleteDailyCashClosing: (closingId: string) => { ok: boolean; error?: string };

  // Physical Stock Audit & Reconciliation
  stockAudits: StockAuditSessionRecord[];
  saveStockAuditSession: (
    payload: Omit<
      StockAuditSessionRecord,
      'id' | 'auditNumber' | 'auditedByUserId' | 'auditedByName' | 'auditedByRole' | 'createdAt'
    >
  ) => StockAuditSessionRecord;
  postStockAuditAdjustment: (auditId: string) => { ok: boolean; summary?: string; error?: string };
  deleteStockAuditSession: (auditId: string) => { ok: boolean; error?: string };

  // Sale Returns & Purchase Returns
  saleReturns: SaleReturn[];
  purchaseReturns: PurchaseReturn[];
  addSaleReturn: (payload: {
    date: string;
    invoiceId?: string;
    invoiceNumber?: string;
    partyType?: 'walkin' | 'customer' | 'supplier';
    partyId?: string;
    customerName: string;
    customerPhone?: string;
    items: ReturnLineItem[];
    refundMode: 'Cash' | 'Bank' | 'Store Credit / Khata';
    bankName?: string;
    reason: string;
    notes?: string;
  }) => SaleReturn | null;
  addPurchaseReturn: (payload: {
    date: string;
    purchaseBillId?: string;
    purchaseBillNumber?: string;
    supplierId: string;
    supplierName: string;
    supplierPhone?: string;
    items: ReturnLineItem[];
    settlementMode: 'Adjusted in Khata' | 'Cash' | 'Bank';
    bankName?: string;
    reason: string;
    notes?: string;
  }) => { ok: boolean; purchaseReturn?: PurchaseReturn; error?: string };

  // Invoices
  deleteInvoice: (id: string) => { ok: boolean; error?: string };

  // POS / Checkout
  completeCheckout: (payload: CheckoutPayload) => SaleInvoice | null;

  // Sales Staff Commission Rules
  commissionRules: CommissionRule[];
  addCommissionRule: (rule: Omit<CommissionRule, 'id' | 'createdAt'>) => CommissionRule;
  updateCommissionRule: (id: string, updates: Partial<CommissionRule>) => void;
  deleteCommissionRule: (id: string) => void;

  // Warranty, Box-Opened DOA & Replacement Claims
  warrantyClaims: WarrantyClaimRecord[];
  addWarrantyClaim: (payload: {
    date: string;
    source: WarrantyClaimSource;
    itemType: 'device' | 'accessory';
    itemId: string;
    productCategory?: ProductCategory;
    brand: string;
    modelName: string;
    variant?: string;
    imei?: string;
    chassisNumber?: string;
    serialNumber?: string;
    quantity: number;
    unitCost: number;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    invoiceNumber?: string;
    supplierId?: string;
    supplierName?: string;
    issueDescription: string;
    notes?: string;
  }) => { ok: boolean; claim?: WarrantyClaimRecord; error?: string };
  updateWarrantyClaimStatus: (params: {
    claimId: string;
    status: WarrantyClaimStatus;
    resolutionDate: string;
    replacementImei?: string;
    replacementSerialNumber?: string;
    replacementChassisNumber?: string;
    creditNoteAmount?: number;
    creditSettlementMode?: 'khata' | 'cash' | 'bank';
    bankName?: string;
    notes?: string;
  }) => { ok: boolean; error?: string };
  deleteWarrantyClaim: (claimId: string) => { ok: boolean; error?: string };

  // Bundle & Combo Offers
  comboBundles: ComboBundle[];
  addComboBundle: (
    bundle: Omit<ComboBundle, 'id' | 'createdAt'>
  ) => { ok: boolean; bundle?: ComboBundle; error?: string };
  updateComboBundle: (
    id: string,
    updates: Partial<ComboBundle>
  ) => { ok: boolean; error?: string };
  deleteComboBundle: (id: string) => void;

  // Recovery Due Date & Promise-to-Pay
  setPartyDueDate: (
    partyType: 'customer' | 'supplier',
    partyId: string,
    nextDueDate?: string,
    promiseNote?: string
  ) => void;

  // Accounting Period / Fiscal Month Lock
  lockedPeriods: AccountingPeriodLock[];
  getLockedPeriodForDate: (dateStr?: string) => AccountingPeriodLock | null;
  lockAccountingPeriod: (
    month: string,
    note?: string
  ) => { ok: boolean; lock?: AccountingPeriodLock; error?: string };
  unlockAccountingPeriod: (month: string) => { ok: boolean; error?: string };

  // Quotations / Estimates (Zero stock/khata impact)
  quotations: Quotation[];
  addQuotation: (
    quote: Omit<
      Quotation,
      'id' | 'quoteNumber' | 'createdByUserId' | 'createdByName' | 'createdByRole' | 'createdAt'
    >
  ) => Quotation;
  updateQuotation: (id: string, updates: Partial<Quotation>) => void;
  updateQuotationStatus: (id: string, status: QuotationStatus, convertedInvoiceNumber?: string) => void;
  deleteQuotation: (id: string) => void;

  // Price Change Audit Log
  priceChangeLogs: PriceChangeLogEntry[];

  // Demand List & Stock Arrival Alerts
  demandEntries: DemandEntry[];
  stockArrivalAlerts: StockArrivalAlertItem[];
  isArrivalAlertModalOpen: boolean;
  openArrivalAlertModal: () => void;
  closeArrivalAlertModal: () => void;
  dismissArrivalAlert: (alertId: string) => void;
  dismissAllArrivalAlerts: () => void;
  addDemandEntry: (entry: {
    customerName: string;
    customerPhone: string;
    requestedItem: string;
    brand?: string;
    modelName?: string;
    category?: DemandCategoryOption;
    quantity?: number;
    expectedPrice?: number;
    notes?: string;
    dateRecorded?: string;
    status?: DemandStatus;
  }) => { ok: boolean; entry?: DemandEntry; error?: string };
  updateDemandEntry: (id: string, updates: Partial<DemandEntry>) => void;
  updateDemandStatus: (id: string, status: DemandStatus) => void;
  deleteDemandEntry: (id: string) => void;

  // 30-Day Customer Care & Repeat Visit Tracker
  customerCareFollowUps: CustomerCareFollowUpRecord[];
  markCustomerCareFollowedUp: (
    invoice: SaleInvoice,
    messagePreview?: string
  ) => CustomerCareFollowUpRecord;
  ignoreCustomerCareFollowUp: (
    invoice: SaleInvoice,
    notes?: string
  ) => CustomerCareFollowUpRecord;
  reopenCustomerCareFollowUp: (invoiceId: string) => void;

  // Lookups & Utilities
  findItemByImeiOrBarcode: (code: string) => {
    device?: DeviceItem;
    accessory?: AccessoryItem;
  };
  updateShopSettings: (settings: Partial<ShopSettings>) => void;
  resetAllData: () => void;
  clearDatabaseToZero: () => void;
  buildBackupPayload: () => BackupFilePayload;
  validateBackupJson: (jsonString: string) => BackupValidationResult;
  restoreDatabaseBackup: (payload: BackupFilePayload) => { ok: boolean; error?: string };
  exportDatabaseJson: () => string;
  importDatabaseJson: (jsonString: string) => boolean;

  // Firebase Multi-Firm Shared Cloud Sync & Offline Persistence
  firms: FirmBranch[];
  activeFirmId: string;
  activeFirm: FirmBranch;
  isSuperAdmin: boolean;
  isFirmLoading: boolean;
  globalStaffAccounts: StaffUser[];
  switchActiveFirm: (firmId: string) => { ok: boolean; error?: string };
  createFirm: (
    firmInput: Omit<FirmBranch, 'id' | 'isDefault' | 'createdAt' | 'updatedAt'>
  ) => Promise<{ ok: boolean; firm?: FirmBranch; error?: string }>;
  updateFirm: (
    firmId: string,
    updates: Partial<Omit<FirmBranch, 'id' | 'isDefault'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteFirm: (firmId: string) => Promise<{ ok: boolean; error?: string }>;

  cloudAuthReady: boolean;
  sharedStoreId: string;
  cloudSyncStatus:
    | 'disconnected'
    | 'connecting'
    | 'syncing'
    | 'synced'
    | 'offline_queued'
    | 'offline_cached'
    | 'error';
  isBrowserOnline: boolean;
  hasPendingCloudWrites: boolean;
  cloudPersistenceEnabled: boolean;
  cloudSyncError: string | null;
  cloudLastSyncedAt: string | null;
  cloudRecordCount: number;
  pullCloudDataNow: () => Promise<{ ok: boolean; error?: string }>;
  pushLocalDataToCloud: () => Promise<{ ok: boolean; error?: string }>;
}

const InventoryContext = createContext<InventoryContextType | null>(null);

const STORAGE_KEY = 'cellular_pos_store_v2';
const UNIFIED_BAL_MIGRATION_FLAG = `${STORAGE_KEY}_unified_bal_v41`;
const ADMIN_PASSWORD_CUSTOMIZED_KEY = `${STORAGE_KEY}_admin_pwd_customized_v1`;
const LEGACY_REMOTE_TARGET_KEY = 'cellular_pos_remote_target_v1';
const LEGACY_REMOTE_SESSION_KEY = 'cellular_pos_remote_session_v1';
const FIRMS_REGISTRY_CACHE_KEY = `${STORAGE_KEY}_firms_registry_v1`;
const GLOBAL_STAFF_DIR_CACHE_KEY = `${STORAGE_KEY}_global_staff_dir_v1`;
const LAST_ADMIN_FIRM_KEY = `${STORAGE_KEY}_last_admin_firm_v1`;

function getFirmStorageKey(firmId: string, suffix: string): string {
  return `${STORAGE_KEY}_firm_${firmId}_${suffix}`;
}

function readFirmLocalJson<T>(firmId: string, suffix: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const namespaced = localStorage.getItem(getFirmStorageKey(firmId, suffix));
    if (namespaced !== null) return JSON.parse(namespaced) as T;
    if (firmId === DEFAULT_PRIMARY_FIRM_ID) {
      const legacy = localStorage.getItem(`${STORAGE_KEY}_${suffix}`);
      if (legacy !== null) return JSON.parse(legacy) as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function writeFirmLocalJson(firmId: string, suffix: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getFirmStorageKey(firmId, suffix), JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function removeFirmLocalKey(firmId: string, suffix: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(getFirmStorageKey(firmId, suffix));
    if (firmId === DEFAULT_PRIMARY_FIRM_ID) {
      localStorage.removeItem(`${STORAGE_KEY}_${suffix}`);
    }
  } catch {
    // ignore storage errors
  }
}

function isAdminPasswordCustomizedLocal(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(ADMIN_PASSWORD_CUSTOMIZED_KEY) === '1';
  } catch {
    return false;
  }
}

function normalizeStaffUsersWithDefaultAdmin(
  rawUsers: unknown[],
  allowCustomAdminPassword: boolean,
  firmId: string = DEFAULT_PRIMARY_FIRM_ID
): StaffUser[] {
  const defaultAdmin = DEFAULT_STAFF_USERS[0];
  const validUsers: StaffUser[] = (Array.isArray(rawUsers) ? rawUsers : [])
    .filter((u): u is StaffUser => Boolean(u && typeof u === 'object'))
    .map((u) => {
      const role = (u.role || 'Cashier') as UserRole;
      const fallbackTemplate = ROLE_PERMISSION_TEMPLATES[role] || ROLE_PERMISSION_TEMPLATES.Cashier;
      const isRootAdmin = u.id === 'USR-ADMIN' || u.username === 'admin' || Boolean(u.isSuperAdmin);
      return {
        ...u,
        id: String(u.id || `USR-${Date.now()}`),
        name: String(u.name || 'Staff Member').trim() || 'Staff Member',
        username: String(u.username || '').trim().toLowerCase(),
        pin: String(u.pin || '').trim(),
        role,
        firmId: isRootAdmin ? SUPER_ADMIN_FIRM_SCOPE : String(u.firmId || firmId),
        isSuperAdmin: isRootAdmin,
        isActive: u.isActive !== false,
        permissions: {
          ...fallbackTemplate,
          ...(u.permissions || {})
        },
        createdAt: String(u.createdAt || '2026-01-01')
      };
    });

  // Only include default admin record inside the primary firm's users list; secondary firms keep their own branch staff
  if (firmId !== DEFAULT_PRIMARY_FIRM_ID) {
    return validUsers.filter((u) => u.id !== 'USR-ADMIN' && !u.isSuperAdmin);
  }

  const adminIdx = validUsers.findIndex(
    (u) => u.id === 'USR-ADMIN' || u.username === 'admin'
  );

  if (adminIdx === -1) {
    return [{ ...defaultAdmin }, ...validUsers];
  }

  const existingAdmin = validUsers[adminIdx];
  const hasExplicitCustomPwd = Boolean(
    allowCustomAdminPassword || existingAdmin.passwordExplicitlySet
  );
  const hasUsableCustomPin =
    Boolean(existingAdmin.pin) &&
    existingAdmin.pin !== '****' &&
    existingAdmin.pin !== '••••••';

  const normalizedAdmin: StaffUser = {
    ...defaultAdmin,
    ...existingAdmin,
    id: existingAdmin.id || defaultAdmin.id,
    username: 'admin',
    role: 'Admin',
    firmId: SUPER_ADMIN_FIRM_SCOPE,
    isSuperAdmin: true,
    isActive: true,
    permissions: { ...ROLE_PERMISSION_TEMPLATES.Admin },
    pin:
      hasExplicitCustomPwd && hasUsableCustomPin
        ? existingAdmin.pin
        : defaultAdmin.pin,
    passwordExplicitlySet: hasExplicitCustomPwd && hasUsableCustomPin
  };

  validUsers[adminIdx] = normalizedAdmin;
  return validUsers;
}



// Unified Vyapar Net Balance delta across ALL parties (Receivables - Payables):
// +amount (You Will Get increases): sale, payment_out, purchase_return, scheme_claim, adjustment
// -amount (You Will Give increases): purchase, payment_in, sale_return
function getUnifiedLedgerDelta(entry: LedgerEntry): number {
  if (
    entry.type === 'sale' ||
    entry.type === 'payment_out' ||
    entry.type === 'purchase_return' ||
    entry.type === 'scheme_claim' ||
    entry.type === 'adjustment'
  ) {
    return entry.amount;
  }
  if (
    entry.type === 'purchase' ||
    entry.type === 'payment_in' ||
    entry.type === 'sale_return'
  ) {
    return -entry.amount;
  }
  return 0;
}

function recomputePartyLedgersPure(
  allLedgers: LedgerEntry[],
  partyId: string
): { updatedLedgers: LedgerEntry[]; finalBalance: number } {
  const partyEntries = allLedgers.filter((e) => e.partyId === partyId);
  const indexed = [...partyEntries].reverse().map((entry, idx) => ({ entry, idx }));
  indexed.sort((a, b) => {
    const aOpen = a.entry.paymentMode === 'Opening' ? 0 : 1;
    const bOpen = b.entry.paymentMode === 'Opening' ? 0 : 1;
    const cmp = a.entry.date.localeCompare(b.entry.date);
    if (cmp !== 0) return cmp;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return a.idx - b.idx;
  });

  let running = 0;
  const balanceById = new Map<string, number>();
  indexed.forEach(({ entry }) => {
    running = +(running + getUnifiedLedgerDelta(entry)).toFixed(2);
    balanceById.set(entry.id, running);
  });

  const updatedLedgers = allLedgers.map((e) =>
    e.partyId === partyId && balanceById.has(e.id)
      ? { ...e, balanceAfter: balanceById.get(e.id)! }
      : e
  );

  return { updatedLedgers, finalBalance: running };
}

function normalizeUnifiedPartyData(params: {
  rawSuppliers: Supplier[];
  rawCustomers: Customer[];
  rawSupLedgers: LedgerEntry[];
  rawCustLedgers: LedgerEntry[];
  shouldFlipLegacySupplierSign: boolean;
}) {
  const {
    rawSuppliers,
    rawCustomers,
    rawSupLedgers,
    rawCustLedgers,
    shouldFlipLegacySupplierSign
  } = params;

  let supLedgers = [...rawSupLedgers];
  const custLedgers = [...rawCustLedgers];

  if (shouldFlipLegacySupplierSign) {
    const flippedOpeningBySupId = new Map<string, number>();
    rawSuppliers.forEach((s) => {
      flippedOpeningBySupId.set(s.id, -(s.openingBalance || 0));
    });
    supLedgers = supLedgers.map((l) => {
      if (l.paymentMode !== 'Opening') return l;
      const flippedOp = flippedOpeningBySupId.get(l.partyId);
      if (flippedOp !== undefined && flippedOp !== 0) {
        return {
          ...l,
          type: flippedOp > 0 ? ('sale' as const) : ('purchase' as const)
        };
      }
      // Fallback: legacy supplier opening entries stored positive payable as type 'purchase' and receivable as 'payment_out'
      return l;
    });
  }

  const nextSuppliers: Supplier[] = rawSuppliers.map((s) => {
    const hasEntries = supLedgers.some((l) => l.partyId === s.id);
    const nextOpening = shouldFlipLegacySupplierSign
      ? -(s.openingBalance || 0)
      : s.openingBalance || 0;
    if (hasEntries) {
      const { updatedLedgers, finalBalance } = recomputePartyLedgersPure(supLedgers, s.id);
      supLedgers = updatedLedgers;
      return {
        ...s,
        partyRole: s.partyRole || 'supplier',
        openingBalance: nextOpening,
        pendingBalance: finalBalance
      };
    }
    return {
      ...s,
      partyRole: s.partyRole || 'supplier',
      openingBalance: nextOpening,
      pendingBalance: shouldFlipLegacySupplierSign ? -(s.pendingBalance || 0) : s.pendingBalance
    };
  });

  let nextCustLedgers = custLedgers;
  const nextCustomers: Customer[] = rawCustomers.map((c) => {
    const hasEntries = nextCustLedgers.some((l) => l.partyId === c.id);
    if (hasEntries) {
      const { updatedLedgers, finalBalance } = recomputePartyLedgersPure(nextCustLedgers, c.id);
      nextCustLedgers = updatedLedgers;
      return {
        ...c,
        partyRole: c.partyRole || 'customer',
        currentBalance: finalBalance
      };
    }
    return {
      ...c,
      partyRole: c.partyRole || 'customer'
    };
  });

  return {
    suppliers: nextSuppliers,
    customers: nextCustomers,
    supplierLedgers: supLedgers,
    customerLedgers: nextCustLedgers
  };
}

export const InventoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Multi-Firm Registry & Active Firm Scope
  const [firms, setFirms] = useState<FirmBranch[]>(() => {
    try {
      const saved = localStorage.getItem(FIRMS_REGISTRY_CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [DEFAULT_PRIMARY_FIRM];
  });

  const [globalStaffAccounts, setGlobalStaffAccounts] = useState<StaffUser[]>(() => {
    try {
      const saved = localStorage.getItem(GLOBAL_STAFF_DIR_CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [DEFAULT_STAFF_USERS[0]];
  });

  const [activeFirmId, setActiveFirmId] = useState<string>(DEFAULT_PRIMARY_FIRM_ID);
  const [stateFirmId, setStateFirmId] = useState<string>(DEFAULT_PRIMARY_FIRM_ID);
  const [isFirmLoading, setIsFirmLoading] = useState<boolean>(false);

  const activeFirm: FirmBranch = React.useMemo(() => {
    return (
      firms.find((f) => f.id === activeFirmId) ||
      firms.find((f) => f.id === DEFAULT_PRIMARY_FIRM_ID) ||
      DEFAULT_PRIMARY_FIRM
    );
  }, [firms, activeFirmId]);

  const activeFirmRef = React.useRef<FirmBranch>(activeFirm);
  activeFirmRef.current = activeFirm;
  const activeFirmIdRef = React.useRef<string>(activeFirmId);
  activeFirmIdRef.current = activeFirmId;
  const stateFirmIdRef = React.useRef<string>(stateFirmId);
  stateFirmIdRef.current = stateFirmId;

  const [productModels, setProductModels] = useState<ProductModel[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'product_models', initialProductModels)
  );

  const [customBrands, setCustomBrands] = useState<string[]>(() => {
    const parsed = readFirmLocalJson<string[]>(
      DEFAULT_PRIMARY_FIRM_ID,
      'brands',
      DEFAULT_DEVICE_BRANDS
    );
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_DEVICE_BRANDS;
  });

  const [devices, setDevices] = useState<DeviceItem[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'devices', initialDevices)
  );

  const [accessories, setAccessories] = useState<AccessoryItem[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'accessories', initialAccessories)
  );

  const [suppliers, setSuppliers] = useState<Supplier[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'suppliers', initialSuppliers)
  );

  const [customers, setCustomers] = useState<Customer[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'customers', initialCustomers)
  );

  const [customerLedgers, setCustomerLedgers] = useState<LedgerEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'cust_ledgers', initialLedgerEntries)
  );

  const [supplierLedgers, setSupplierLedgers] = useState<LedgerEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'sup_ledgers', initialLedgerEntries)
  );

  const [cashBankTransactions, setCashBankTransactions] = useState<CashBankTransaction[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'cashbank_txs', initialCashBankTransactions)
  );

  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'bank_accounts', initialBankAccounts)
  );

  const [repairs, setRepairs] = useState<RepairTicket[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'repairs', initialRepairs)
  );

  const [invoices, setInvoices] = useState<SaleInvoice[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'invoices', initialInvoices)
  );

  const [purchaseBills, setPurchaseBills] = useState<PurchaseBill[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'purchase_bills', initialPurchaseBills)
  );

  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'purchase_orders', [])
  );

  const [saleReturns, setSaleReturns] = useState<SaleReturn[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'sale_returns', initialSaleReturns)
  );

  const [purchaseReturns, setPurchaseReturns] = useState<PurchaseReturn[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'purchase_returns', initialPurchaseReturns)
  );

  const [schemeImeiEntries, setSchemeImeiEntries] = useState<SchemeImeiEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'scheme_imeis', [])
  );

  const [schemeClaims, setSchemeClaims] = useState<SchemeClaimRecord[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'scheme_claims', [])
  );

  const [monthlyBackupConfig, setMonthlyBackupConfig] = useState<MonthlyBackupConfig>(() => ({
    ...initialMonthlyBackupConfig,
    ...readFirmLocalJson(
      DEFAULT_PRIMARY_FIRM_ID,
      'monthly_backup_config',
      initialMonthlyBackupConfig
    )
  }));

  const [monthlyBackupClaims, setMonthlyBackupClaims] = useState<MonthlyBackupClaimRecord[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'monthly_backup_claims', [])
  );

  const [dailyCashClosings, setDailyCashClosings] = useState<DailyCashClosingRecord[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'daily_cash_closings', [])
  );

  const [stockAudits, setStockAudits] = useState<StockAuditSessionRecord[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'stock_audits', [])
  );

  const [commissionRules, setCommissionRules] = useState<CommissionRule[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'commission_rules', [])
  );

  const [warrantyClaims, setWarrantyClaims] = useState<WarrantyClaimRecord[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'warranty_claims', [])
  );

  const [comboBundles, setComboBundles] = useState<ComboBundle[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'combo_bundles', [])
  );

  const [lockedPeriods, setLockedPeriods] = useState<AccountingPeriodLock[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'locked_periods', [])
  );

  const [quotations, setQuotations] = useState<Quotation[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'quotations', [])
  );

  const [priceChangeLogs, setPriceChangeLogs] = useState<PriceChangeLogEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'price_change_logs', [])
  );

  const [demandEntries, setDemandEntries] = useState<DemandEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'demand_entries', [])
  );
  const demandEntriesRef = React.useRef<DemandEntry[]>(demandEntries);
  demandEntriesRef.current = demandEntries;

  const [stockArrivalAlerts, setStockArrivalAlerts] = useState<StockArrivalAlertItem[]>([]);
  const [isArrivalAlertModalOpen, setIsArrivalAlertModalOpen] = useState<boolean>(false);

  const [customerCareFollowUps, setCustomerCareFollowUps] = useState<CustomerCareFollowUpRecord[]>(
    () => readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'customer_care_followups', [])
  );

  const normalizeShopSettings = React.useCallback(
    (raw?: Partial<ShopSettings> | null, base: ShopSettings = initialShopSettings): ShopSettings => {
      const mergedPrint = {
        ...DEFAULT_PRINT_CONFIG,
        ...(base.printConfig || {}),
        ...(raw?.printConfig || {})
      };
      const rawTitle = mergedPrint.invoiceHeaderTitle;
      mergedPrint.invoiceHeaderTitle =
        typeof rawTitle === 'string' && rawTitle.trim().length > 0
          ? rawTitle.trim()
          : DEFAULT_PRINT_CONFIG.invoiceHeaderTitle;

      const rawFooter = mergedPrint.footerNote;
      mergedPrint.footerNote =
        typeof rawFooter === 'string' && rawFooter.trim().length > 0
          ? rawFooter.trim()
          : DEFAULT_PRINT_CONFIG.footerNote;

      return {
        ...initialShopSettings,
        ...base,
        ...(raw || {}),
        printConfig: mergedPrint,
        reviewQrConfig: {
          ...DEFAULT_REVIEW_QR_CONFIG,
          ...(base.reviewQrConfig || {}),
          ...(raw?.reviewQrConfig || {})
        },
        stockAgingConfig: {
          ...(initialShopSettings.stockAgingConfig || {
            slowMovingDays: 30,
            deadStockDays: 45,
            analysisWindowDays: 30
          }),
          ...(base.stockAgingConfig || {}),
          ...(raw?.stockAgingConfig || {})
        }
      };
    },
    []
  );

  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => {
    const saved = readFirmLocalJson<Partial<ShopSettings> | null>(
      DEFAULT_PRIMARY_FIRM_ID,
      'settings',
      null
    );
    if (!saved) return initialShopSettings;
    return normalizeShopSettings(saved, initialShopSettings);
  });

  const [staffUsers, setStaffUsers] = useState<StaffUser[]>(() => {
    const saved = readFirmLocalJson<StaffUser[] | null>(DEFAULT_PRIMARY_FIRM_ID, 'users', null);
    if (Array.isArray(saved) && saved.length > 0) {
      return normalizeStaffUsersWithDefaultAdmin(
        saved,
        isAdminPasswordCustomizedLocal(),
        DEFAULT_PRIMARY_FIRM_ID
      );
    }
    return DEFAULT_STAFF_USERS;
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [shiftSessions, setShiftSessions] = useState<ShiftSession[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'shifts', [])
  );

  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() =>
    readFirmLocalJson(DEFAULT_PRIMARY_FIRM_ID, 'activity_logs', [])
  );

  const [cart, setCart] = useState<CartItem[]>([]);

  // Persist firm-namespaced state ONLY when React state belongs to the active firm (prevents cross-firm cache contamination)
  useEffect(() => {
    if (stateFirmId !== activeFirmId) return;
    writeFirmLocalJson(activeFirmId, 'product_models', productModels);
    writeFirmLocalJson(activeFirmId, 'brands', customBrands);
    writeFirmLocalJson(activeFirmId, 'devices', devices);
    writeFirmLocalJson(activeFirmId, 'accessories', accessories);
    writeFirmLocalJson(activeFirmId, 'suppliers', suppliers);
    writeFirmLocalJson(activeFirmId, 'customers', customers);
    writeFirmLocalJson(activeFirmId, 'cust_ledgers', customerLedgers);
    writeFirmLocalJson(activeFirmId, 'sup_ledgers', supplierLedgers);
    writeFirmLocalJson(activeFirmId, 'cashbank_txs', cashBankTransactions);
    writeFirmLocalJson(activeFirmId, 'bank_accounts', bankAccounts);
    writeFirmLocalJson(activeFirmId, 'repairs', repairs);
    writeFirmLocalJson(activeFirmId, 'invoices', invoices);
    writeFirmLocalJson(activeFirmId, 'purchase_bills', purchaseBills);
    writeFirmLocalJson(activeFirmId, 'purchase_orders', purchaseOrders);
    writeFirmLocalJson(activeFirmId, 'sale_returns', saleReturns);
    writeFirmLocalJson(activeFirmId, 'purchase_returns', purchaseReturns);
    writeFirmLocalJson(activeFirmId, 'scheme_imeis', schemeImeiEntries);
    writeFirmLocalJson(activeFirmId, 'scheme_claims', schemeClaims);
    writeFirmLocalJson(activeFirmId, 'monthly_backup_config', monthlyBackupConfig);
    writeFirmLocalJson(activeFirmId, 'monthly_backup_claims', monthlyBackupClaims);
    writeFirmLocalJson(activeFirmId, 'daily_cash_closings', dailyCashClosings);
    writeFirmLocalJson(activeFirmId, 'stock_audits', stockAudits);
    writeFirmLocalJson(activeFirmId, 'commission_rules', commissionRules);
    writeFirmLocalJson(activeFirmId, 'warranty_claims', warrantyClaims);
    writeFirmLocalJson(activeFirmId, 'combo_bundles', comboBundles);
    writeFirmLocalJson(activeFirmId, 'locked_periods', lockedPeriods);
    writeFirmLocalJson(activeFirmId, 'quotations', quotations);
    writeFirmLocalJson(activeFirmId, 'price_change_logs', priceChangeLogs);
    writeFirmLocalJson(activeFirmId, 'demand_entries', demandEntries);
    writeFirmLocalJson(activeFirmId, 'customer_care_followups', customerCareFollowUps);
    writeFirmLocalJson(activeFirmId, 'settings', shopSettings);
    writeFirmLocalJson(activeFirmId, 'users', staffUsers);
    writeFirmLocalJson(activeFirmId, 'shifts', shiftSessions);
    writeFirmLocalJson(activeFirmId, 'activity_logs', activityLogs);
  }, [
    stateFirmId,
    activeFirmId,
    productModels,
    customBrands,
    devices,
    accessories,
    suppliers,
    customers,
    customerLedgers,
    supplierLedgers,
    cashBankTransactions,
    bankAccounts,
    repairs,
    invoices,
    purchaseBills,
    purchaseOrders,
    saleReturns,
    purchaseReturns,
    schemeImeiEntries,
    schemeClaims,
    monthlyBackupConfig,
    monthlyBackupClaims,
    dailyCashClosings,
    stockAudits,
    commissionRules,
    warrantyClaims,
    comboBundles,
    lockedPeriods,
    quotations,
    priceChangeLogs,
    demandEntries,
    customerCareFollowUps,
    shopSettings,
    staffUsers,
    shiftSessions,
    activityLogs
  ]);

  useEffect(() => {
    try {
      localStorage.removeItem(`${STORAGE_KEY}_current_user_id`);
      localStorage.removeItem(LEGACY_REMOTE_TARGET_KEY);
      localStorage.removeItem(LEGACY_REMOTE_SESSION_KEY);
    } catch {
      // ignore storage error
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FIRMS_REGISTRY_CACHE_KEY, JSON.stringify(firms));
    } catch {
      // ignore
    }
  }, [firms]);

  useEffect(() => {
    try {
      localStorage.setItem(GLOBAL_STAFF_DIR_CACHE_KEY, JSON.stringify(globalStaffAccounts));
    } catch {
      // ignore
    }
  }, [globalStaffAccounts]);

  // --- Direct Shared Cloud Store Sync & Offline Cache ---
  const [cloudAuthReady, setCloudAuthReady] = useState<boolean>(false);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [hasPendingCloudWrites, setHasPendingCloudWrites] = useState<boolean>(false);
  const cloudPersistenceEnabled = firestorePersistenceEnabled;
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'disconnected' | 'connecting' | 'syncing' | 'synced' | 'offline_queued' | 'offline_cached' | 'error'
  >('connecting');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(null);
  const [cloudRecordCount, setCloudRecordCount] = useState<number>(0);
  const [fatalSyncError, setFatalSyncError] = useState<Error | null>(null);
  const [cloudReconnectTick, setCloudReconnectTick] = useState<number>(0);

  const isHydratingFromCloudRef = React.useRef<boolean>(false);
  const isCloudBootstrappedRef = React.useRef<boolean>(false);
  const bootstrappedFirmIdRef = React.useRef<string>('');
  const syncedFingerprintsRef = React.useRef<Map<string, string>>(new Map());
  const knownCloudDocIdsRef = React.useRef<Set<string>>(new Set());
  const lastSyncedWorkspaceFpRef = React.useRef<string>('');
  const syncTimerRef = React.useRef<number | null>(null);
  const hydrationResetTimerRef = React.useRef<number | null>(null);
  const syncInFlightRef = React.useRef<boolean>(false);
  const hasPendingWritesRef = React.useRef<boolean>(false);
  const pendingLoginAuditRef = React.useRef<{ user: StaffUser; targetFirmId: string } | null>(null);

  const latestCloudSnapshotRef = React.useRef<CloudStoreSnapshot>({
    productModels,
    devices,
    accessories,
    suppliers,
    customers,
    customerLedgers,
    supplierLedgers,
    cashBankTransactions,
    bankAccounts,
    repairs,
    invoices,
    purchaseBills,
    purchaseOrders,
    saleReturns,
    purchaseReturns,
    schemeImeiEntries,
    schemeClaims,
    monthlyBackupClaims,
    dailyCashClosings,
    stockAudits,
    commissionRules,
    warrantyClaims,
    comboBundles,
    lockedPeriods,
    quotations,
    priceChangeLogs,
    demandEntries,
    customerCareFollowUps,
    staffUsers,
    shiftSessions,
    activityLogs,
    shopSettings,
    monthlyBackupConfig,
    customBrands
  });

  latestCloudSnapshotRef.current = {
    productModels,
    devices,
    accessories,
    suppliers,
    customers,
    customerLedgers,
    supplierLedgers,
    cashBankTransactions,
    bankAccounts,
    repairs,
    invoices,
    purchaseBills,
    purchaseOrders,
    saleReturns,
    purchaseReturns,
    schemeImeiEntries,
    schemeClaims,
    monthlyBackupClaims,
    dailyCashClosings,
    stockAudits,
    commissionRules,
    warrantyClaims,
    comboBundles,
    lockedPeriods,
    quotations,
    priceChangeLogs,
    demandEntries,
    customerCareFollowUps,
    staffUsers,
    shiftSessions,
    activityLogs,
    shopSettings,
    monthlyBackupConfig,
    customBrands
  };

  if (fatalSyncError) {
    throw fatalSyncError;
  }

  const sortCloudCollectionDesc = React.useCallback(
    <T,>(items: T[]): T[] => {
      return [...items].sort((a, b) => {
        const aObj = a as Record<string, unknown>;
        const bObj = b as Record<string, unknown>;
        const aKey = String(
          aObj.timestamp || aObj.date || aObj.loginTime || aObj.createdAt || aObj.id || ''
        );
        const bKey = String(
          bObj.timestamp || bObj.date || bObj.loginTime || bObj.createdAt || bObj.id || ''
        );
        return bKey.localeCompare(aKey);
      });
    },
    []
  );

  const lastCloudWorkspaceFpRef = React.useRef<string>('');

  const applyCloudWorkspaceToState = React.useCallback(
    (workspace: {
      firmBranch?: FirmBranch;
      shopSettings?: ShopSettings;
      monthlyBackupConfig?: MonthlyBackupConfig;
      customBrands?: string[];
      fingerprint: string;
    }) => {
      isHydratingFromCloudRef.current = true;
      lastSyncedWorkspaceFpRef.current = workspace.fingerprint;
      lastCloudWorkspaceFpRef.current = workspace.fingerprint;
      if (workspace.firmBranch) {
        const fb = workspace.firmBranch;
        setFirms((prev) => {
          const exists = prev.some((f) => f.id === fb.id);
          return exists ? prev.map((f) => (f.id === fb.id ? fb : f)) : [...prev, fb];
        });
      }
      if (workspace.shopSettings) {
        setShopSettings((prev) =>
          normalizeShopSettings(
            {
              ...workspace.shopSettings,
              staffInviteCode: workspace.shopSettings?.staffInviteCode || prev.staffInviteCode
            },
            initialShopSettings
          )
        );
      }
      if (workspace.monthlyBackupConfig) {
        setMonthlyBackupConfig({
          ...initialMonthlyBackupConfig,
          ...workspace.monthlyBackupConfig
        });
      }
      if (Array.isArray(workspace.customBrands)) {
        setCustomBrands(
          workspace.customBrands.length > 0 ? workspace.customBrands : [...DEFAULT_DEVICE_BRANDS]
        );
      }
      if (hydrationResetTimerRef.current) {
        window.clearTimeout(hydrationResetTimerRef.current);
      }
      hydrationResetTimerRef.current = window.setTimeout(() => {
        isHydratingFromCloudRef.current = false;
      }, 80);
    },
    [normalizeShopSettings]
  );

  const applyCloudRecordsToState = React.useCallback(
    (
      grouped: Record<FirestoreCollectionKey, Record<string, unknown>[]>,
      targetFirmId: string = activeFirmIdRef.current
    ) => {
      isHydratingFromCloudRef.current = true;
      setProductModels((grouped.product_models as unknown as ProductModel[]) || []);
      setDevices((grouped.devices as unknown as DeviceItem[]) || []);
      setAccessories((grouped.accessories as unknown as AccessoryItem[]) || []);

      const rawSup = (grouped.suppliers as unknown as Supplier[]) || [];
      const rawCust = (grouped.customers as unknown as Customer[]) || [];
      const rawCustLed = sortCloudCollectionDesc(
        (grouped.cust_ledgers as unknown as LedgerEntry[]) || []
      );
      const rawSupLed = sortCloudCollectionDesc(
        (grouped.sup_ledgers as unknown as LedgerEntry[]) || []
      );
      const normalizedParties = normalizeUnifiedPartyData({
        rawSuppliers: rawSup,
        rawCustomers: rawCust,
        rawSupLedgers: rawSupLed,
        rawCustLedgers: rawCustLed,
        shouldFlipLegacySupplierSign: false
      });
      setSuppliers(normalizedParties.suppliers);
      setCustomers(normalizedParties.customers);
      setSupplierLedgers(normalizedParties.supplierLedgers);
      setCustomerLedgers(normalizedParties.customerLedgers);

      setCashBankTransactions(
        sortCloudCollectionDesc((grouped.cashbank_txs as unknown as CashBankTransaction[]) || [])
      );
      setBankAccounts((grouped.bank_accounts as unknown as BankAccount[]) || []);
      setRepairs(sortCloudCollectionDesc((grouped.repairs as unknown as RepairTicket[]) || []));
      setInvoices(sortCloudCollectionDesc((grouped.invoices as unknown as SaleInvoice[]) || []));
      setPurchaseBills(
        sortCloudCollectionDesc((grouped.purchase_bills as unknown as PurchaseBill[]) || [])
      );
      setPurchaseOrders(
        sortCloudCollectionDesc((grouped.purchase_orders as unknown as PurchaseOrder[]) || [])
      );
      setSaleReturns(
        sortCloudCollectionDesc((grouped.sale_returns as unknown as SaleReturn[]) || [])
      );
      setPurchaseReturns(
        sortCloudCollectionDesc((grouped.purchase_returns as unknown as PurchaseReturn[]) || [])
      );
      setSchemeImeiEntries(
        sortCloudCollectionDesc((grouped.scheme_imeis as unknown as SchemeImeiEntry[]) || [])
      );
      setSchemeClaims(
        sortCloudCollectionDesc((grouped.scheme_claims as unknown as SchemeClaimRecord[]) || [])
      );
      setMonthlyBackupClaims(
        sortCloudCollectionDesc(
          (grouped.monthly_backup_claims as unknown as MonthlyBackupClaimRecord[]) || []
        )
      );
      setDailyCashClosings(
        sortCloudCollectionDesc(
          (grouped.daily_cash_closings as unknown as DailyCashClosingRecord[]) || []
        )
      );
      setStockAudits(
        sortCloudCollectionDesc(
          (grouped.stock_audits as unknown as StockAuditSessionRecord[]) || []
        )
      );
      setCommissionRules((grouped.commission_rules as unknown as CommissionRule[]) || []);
      setWarrantyClaims(
        sortCloudCollectionDesc((grouped.warranty_claims as unknown as WarrantyClaimRecord[]) || [])
      );
      setComboBundles((grouped.combo_bundles as unknown as ComboBundle[]) || []);
      setLockedPeriods(
        [...((grouped.locked_periods as unknown as AccountingPeriodLock[]) || [])].sort((a, b) =>
          b.month.localeCompare(a.month)
        )
      );
      setQuotations(sortCloudCollectionDesc((grouped.quotations as unknown as Quotation[]) || []));
      setPriceChangeLogs(
        sortCloudCollectionDesc((grouped.price_change_logs as unknown as PriceChangeLogEntry[]) || [])
      );
      setDemandEntries(
        sortCloudCollectionDesc((grouped.demand_entries as unknown as DemandEntry[]) || [])
      );
      setCustomerCareFollowUps(
        sortCloudCollectionDesc(
          (grouped.customer_care_followups as unknown as CustomerCareFollowUpRecord[]) || []
        )
      );

      const cloudUsers = (grouped.users as unknown as StaffUser[]) || [];
      if (cloudUsers.length > 0) {
        const normalizedCloudUsers = normalizeStaffUsersWithDefaultAdmin(
          cloudUsers,
          isAdminPasswordCustomizedLocal(),
          targetFirmId
        );
        if (normalizedCloudUsers.some((u) => u.username === 'admin' && u.passwordExplicitlySet)) {
          try {
            localStorage.setItem(ADMIN_PASSWORD_CUSTOMIZED_KEY, '1');
          } catch {
            // ignore storage error
          }
        }
        setStaffUsers(normalizedCloudUsers);
      } else {
        setStaffUsers((prev) =>
          normalizeStaffUsersWithDefaultAdmin(
            targetFirmId === DEFAULT_PRIMARY_FIRM_ID ? prev : [],
            isAdminPasswordCustomizedLocal(),
            targetFirmId
          )
        );
      }

      setShiftSessions(
        sortCloudCollectionDesc((grouped.shifts as unknown as ShiftSession[]) || [])
      );
      setActivityLogs(
        sortCloudCollectionDesc((grouped.activity_logs as unknown as ActivityLogEntry[]) || [])
      );

      if (hydrationResetTimerRef.current) {
        window.clearTimeout(hydrationResetTimerRef.current);
      }
      hydrationResetTimerRef.current = window.setTimeout(() => {
        isHydratingFromCloudRef.current = false;
      }, 80);
    },
    [sortCloudCollectionDesc]
  );

  // Global Firms Registry & Global Staff Login Directory listeners (/firms & /staff_accounts)
  useEffect(() => {
    const unsubFirms = subscribeToFirmsRegistry(
      (firmList) => {
        if (firmList.length > 0) {
          setFirms(firmList);
        }
      },
      (err) => {
        console.warn('Firms registry listener warning:', err.message);
      }
    );

    const unsubStaffDir = subscribeToStaffAccountsDirectory(
      (accounts) => {
        if (accounts.length > 0) {
          setGlobalStaffAccounts(accounts);
          const remoteAdmin = accounts.find(
            (a) => a.id === 'USR-ADMIN' || a.username === 'admin' || a.isSuperAdmin
          );
          if (remoteAdmin?.passwordExplicitlySet) {
            try {
              localStorage.setItem(ADMIN_PASSWORD_CUSTOMIZED_KEY, '1');
            } catch {
              // ignore
            }
          }
        } else {
          // Ensure USR-ADMIN exists in /staff_accounts on brand-new DB
          const defaultAdmin = DEFAULT_STAFF_USERS[0];
          void upsertStaffAccountDoc(defaultAdmin, SUPER_ADMIN_FIRM_SCOPE);
        }
      },
      (err) => {
        console.warn('Global staff directory listener warning:', err.message);
      }
    );

    return () => {
      unsubFirms();
      unsubStaffDir();
    };
  }, []);

  // Startup connection validation probe
  const hasTestedConnectionRef = React.useRef(false);
  useEffect(() => {
    if (hasTestedConnectionRef.current) return;
    hasTestedConnectionRef.current = true;
    void testConnection();
  }, []);

  // Track browser online/offline transitions and flush pending Firestore writes upon reconnect
  useEffect(() => {
    hasPendingWritesRef.current = hasPendingCloudWrites;
  }, [hasPendingCloudWrites]);

  useEffect(() => {
    const handleOnline = () => {
      setIsBrowserOnline(true);
      if (!isCloudBootstrappedRef.current) {
        setCloudReconnectTick((t) => t + 1);
        return;
      }
      if (hasPendingWritesRef.current) {
        setCloudSyncStatus('syncing');
        void waitForPendingWrites(db)
          .then(() => {
            if (typeof navigator === 'undefined' || navigator.onLine) {
              setHasPendingCloudWrites(false);
              setCloudLastSyncedAt(new Date().toISOString());
              setCloudSyncStatus('synced');
              setCloudSyncError(null);
            }
          })
          .catch(() => {
            // Async listener / auto-push handlers report any non-offline permission errors
          });
      } else {
        setCloudSyncStatus((prev) =>
          prev === 'offline_cached' || prev === 'offline_queued' ? 'synced' : prev
        );
      }
    };

    const handleOffline = () => {
      setIsBrowserOnline(false);
      setCloudSyncStatus(hasPendingWritesRef.current ? 'offline_queued' : 'offline_cached');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Firm-Isolated Cloud Store bootstrap & real-time listener (firms/{activeFirmId}/{subcol})
  useEffect(() => {
    const targetFirmId = activeFirmId;
    let unsubFirestore: (() => void) | null = null;
    let cancelled = false;

    const handleAsyncSyncError = (err: Error) => {
      if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
      if (isOfflineFirestoreError(err)) {
        setHasPendingCloudWrites(true);
        setCloudSyncStatus(
          typeof navigator === 'undefined' || navigator.onLine ? 'syncing' : 'offline_queued'
        );
        return;
      }
      const message = err.message || String(err);
      setCloudSyncStatus('error');
      setCloudSyncError(message);
      if (
        message.includes('Missing or insufficient permissions') ||
        message.includes('PERMISSION_DENIED')
      ) {
        setFatalSyncError(err);
      }
    };

    const handleServerWriteAck = () => {
      if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
      void waitForPendingWrites(db)
        .then(() => {
          if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
          if (typeof navigator === 'undefined' || navigator.onLine) {
            setHasPendingCloudWrites(false);
            setCloudLastSyncedAt(new Date().toISOString());
            setCloudSyncStatus('synced');
            setCloudSyncError(null);
          }
        })
        .catch(() => {});
    };

    const flushPendingLoginAudit = () => {
      const pending = pendingLoginAuditRef.current;
      if (!pending || pending.targetFirmId !== targetFirmId) return;
      pendingLoginAuditRef.current = null;
      const now = new Date();
      const nowIso = now.toISOString();
      const matched = pending.user;
      const newShift: ShiftSession = {
        id: `SHF-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`,
        userId: matched.id,
        userName: matched.name,
        userRole: matched.role,
        date: nowIso.split('T')[0],
        loginTime: nowIso,
        status: 'online'
      };
      setShiftSessions((prev) => [
        newShift,
        ...prev.map((s) =>
          s.status === 'online' && s.userId === matched.id
            ? {
                ...s,
                logoutTime: nowIso,
                durationMinutes: Math.max(
                  1,
                  Math.round((now.getTime() - new Date(s.loginTime).getTime()) / 60000)
                ),
                status: 'offline' as const
              }
            : s
        )
      ]);
      setActivityLogs((prev) => [
        {
          id: `LOG-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
          timestamp: nowIso,
          date: nowIso.split('T')[0],
          userId: matched.id,
          userName: matched.name,
          userRole: matched.role,
          module: 'Staff & Security',
          action: 'User Signed In / Shift Started',
          referenceId: matched.username,
          summary: `${matched.name} (${matched.role}) logged in and started shift`
        },
        ...prev
      ]);
    };

    const connectStore = async () => {
      const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
      setCloudSyncStatus(onlineNow ? 'connecting' : 'offline_cached');
      setCloudSyncError(null);

      try {
        const snapshot = latestCloudSnapshotRef.current;
        const firmMeta = activeFirmRef.current;
        const {
          createdNew,
          migratedLegacy,
          queuedOffline: wsQueued,
          offlineSkippedCreate
        } = await ensureFirmWorkspaceExists(targetFirmId, firmMeta, snapshot);
        if (cancelled || activeFirmIdRef.current !== targetFirmId) return;

        // New offline device: keep local cache read-only until online confirmation so cloud is never overwritten with zeros
        if (offlineSkippedCreate) {
          isCloudBootstrappedRef.current = false;
          bootstrappedFirmIdRef.current = '';
          setIsFirmLoading(false);
          setCloudAuthReady(true);
          setCloudSyncStatus('offline_cached');
          return;
        }

        let anyQueued = wsQueued;
        let loadedFromCache = !onlineNow;
        let cacheHasPending = false;

        if (createdNew && !migratedLegacy) {
          const initialNormalizedUsers = normalizeStaffUsersWithDefaultAdmin(
            targetFirmId === DEFAULT_PRIMARY_FIRM_ID ? snapshot.staffUsers : [],
            isAdminPasswordCustomizedLocal(),
            targetFirmId
          );
          const initSnapshot: CloudStoreSnapshot = {
            ...snapshot,
            staffUsers: initialNormalizedUsers
          };
          const desired = flattenSnapshotRecords(initSnapshot);
          const freshFingerprints = new Map<string, string>();
          const freshKnownIds = new Set<string>();
          const batchRes = await commitRecordDiffBatches({
            firmId: targetFirmId,
            desired,
            syncedFingerprints: freshFingerprints,
            knownCloudDocIds: freshKnownIds,
            onServerAck: handleServerWriteAck,
            onAsyncError: handleAsyncSyncError
          });
          if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
          if (batchRes.queuedOffline) anyQueued = true;
          syncedFingerprintsRef.current = freshFingerprints;
          knownCloudDocIdsRef.current = freshKnownIds;
          lastSyncedWorkspaceFpRef.current = buildFirmWorkspacePayload(
            targetFirmId,
            firmMeta,
            initSnapshot
          ).fingerprint;
        } else {
          const cloudData = await fetchAllFirmCloudData(targetFirmId);
          if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
          loadedFromCache = cloudData.fromCache;
          cacheHasPending = cloudData.hasPendingWrites;

          if (cloudData.workspace) {
            applyCloudWorkspaceToState({
              ...cloudData.workspace,
              firmBranch: cloudData.firmBranch || undefined
            });
          }
          if (cloudData.knownDocIds.size > 0 || !cloudData.fromCache) {
            syncedFingerprintsRef.current = cloudData.fingerprints;
            knownCloudDocIdsRef.current = cloudData.knownDocIds;
            applyCloudRecordsToState(cloudData.groupedRecords, targetFirmId);
          }
        }

        if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
        bootstrappedFirmIdRef.current = targetFirmId;
        isCloudBootstrappedRef.current = true;
        setIsFirmLoading(false);
        setCloudAuthReady(true);
        setCloudRecordCount(knownCloudDocIdsRef.current.size);
        flushPendingLoginAudit();

        const stillOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        const hasPending = anyQueued || cacheHasPending;
        setHasPendingCloudWrites(hasPending);

        if (hasPending) {
          setCloudSyncStatus(stillOnline ? 'syncing' : 'offline_queued');
          void waitForPendingWrites(db)
            .then(() => {
              if (
                !cancelled &&
                activeFirmIdRef.current === targetFirmId &&
                (typeof navigator === 'undefined' || navigator.onLine)
              ) {
                setHasPendingCloudWrites(false);
                setCloudLastSyncedAt(new Date().toISOString());
                setCloudSyncStatus('synced');
              }
            })
            .catch(() => {});
        } else if (!stillOnline || loadedFromCache) {
          setCloudLastSyncedAt((prev) => prev || new Date().toISOString());
          setCloudSyncStatus(stillOnline ? 'synced' : 'offline_cached');
        } else {
          setCloudLastSyncedAt(new Date().toISOString());
          setCloudSyncStatus('synced');
        }

        unsubFirestore = subscribeToFirmCloudStore({
          firmId: targetFirmId,
          onWorkspaceChange: (ws) => {
            if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
            const netOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
            if (ws.hasPendingWrites) {
              setHasPendingCloudWrites(true);
              setCloudSyncStatus(netOnline ? 'syncing' : 'offline_queued');
            }
            if (ws.fingerprint !== lastSyncedWorkspaceFpRef.current && !ws.hasPendingWrites) {
              const localWsFp = buildFirmWorkspacePayload(
                targetFirmId,
                activeFirmRef.current,
                latestCloudSnapshotRef.current
              ).fingerprint;
              if (ws.fingerprint === localWsFp) {
                lastSyncedWorkspaceFpRef.current = ws.fingerprint;
                lastCloudWorkspaceFpRef.current = ws.fingerprint;
              } else if (
                localWsFp === lastSyncedWorkspaceFpRef.current ||
                !lastSyncedWorkspaceFpRef.current
              ) {
                applyCloudWorkspaceToState(ws);
              }
            }
            if (!ws.hasPendingWrites) {
              if (!ws.fromCache && netOnline) {
                setCloudLastSyncedAt(new Date().toISOString());
                setCloudSyncStatus('synced');
              } else if (!netOnline) {
                setCloudSyncStatus('offline_cached');
              }
            }
          },
          onRecordsChange: ({
            groupedRecords,
            fingerprints,
            knownDocIds,
            fromCache,
            hasPendingWrites
          }) => {
            if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
            const netOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
            if (hasPendingWrites) {
              setHasPendingCloudWrites(true);
              setCloudSyncStatus(netOnline ? 'syncing' : 'offline_queued');
              return;
            }
            const prev = syncedFingerprintsRef.current;
            let hasDiff = fingerprints.size !== prev.size;
            if (!hasDiff) {
              fingerprints.forEach((fp, id) => {
                if (prev.get(id) !== fp) hasDiff = true;
              });
            }
            syncedFingerprintsRef.current = fingerprints;
            knownCloudDocIdsRef.current = knownDocIds;
            setCloudRecordCount(knownDocIds.size);
            setHasPendingCloudWrites(false);
            if (!fromCache && netOnline) {
              setCloudLastSyncedAt(new Date().toISOString());
              setCloudSyncStatus('synced');
            } else if (!netOnline) {
              setCloudSyncStatus('offline_cached');
            } else {
              setCloudSyncStatus('synced');
            }
            if (hasDiff && (knownDocIds.size > 0 || !fromCache)) {
              applyCloudRecordsToState(groupedRecords, targetFirmId);
            }
          },
          onError: (err) => {
            handleAsyncSyncError(err);
          }
        });
      } catch (err) {
        if (cancelled || activeFirmIdRef.current !== targetFirmId) return;
        setIsFirmLoading(false);
        setCloudAuthReady(true);
        if (isOfflineFirestoreError(err)) {
          setCloudSyncStatus(hasPendingWritesRef.current ? 'offline_queued' : 'offline_cached');
          setCloudSyncError(null);
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        setCloudSyncStatus('error');
        setCloudSyncError(message);
        if (
          message.includes('Missing or insufficient permissions') ||
          message.includes('PERMISSION_DENIED')
        ) {
          setFatalSyncError(err instanceof Error ? err : new Error(message));
        }
      }
    };

    void connectStore();

    return () => {
      cancelled = true;
      if (unsubFirestore) unsubFirestore();
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (hydrationResetTimerRef.current) {
        window.clearTimeout(hydrationResetTimerRef.current);
        hydrationResetTimerRef.current = null;
      }
    };
  }, [activeFirmId, cloudReconnectTick, applyCloudRecordsToState, applyCloudWorkspaceToState]);

  // Debounced auto-push whenever active firm's state mutates (queues in IndexedDB if offline)
  useEffect(() => {
    if (
      !isCloudBootstrappedRef.current ||
      isHydratingFromCloudRef.current ||
      stateFirmId !== activeFirmId ||
      bootstrappedFirmIdRef.current !== activeFirmId
    ) {
      return;
    }

    const pushFirmId = activeFirmId;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    const scheduleOrRunPush = () => {
      syncTimerRef.current = window.setTimeout(async () => {
        if (
          !isCloudBootstrappedRef.current ||
          isHydratingFromCloudRef.current ||
          activeFirmIdRef.current !== pushFirmId ||
          stateFirmIdRef.current !== pushFirmId ||
          bootstrappedFirmIdRef.current !== pushFirmId
        ) {
          return;
        }
        if (syncInFlightRef.current) {
          scheduleOrRunPush();
          return;
        }

        const snapshot = latestCloudSnapshotRef.current;
        const firmMeta = activeFirmRef.current;
        const desired = flattenSnapshotRecords(snapshot);
        const netOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

        const onAsyncErr = (asyncErr: Error) => {
          if (activeFirmIdRef.current !== pushFirmId) return;
          if (isOfflineFirestoreError(asyncErr)) {
            setHasPendingCloudWrites(true);
            setCloudSyncStatus(
              typeof navigator === 'undefined' || navigator.onLine ? 'syncing' : 'offline_queued'
            );
            return;
          }
          const message = asyncErr.message || String(asyncErr);
          setCloudSyncStatus('error');
          setCloudSyncError(message);
          if (
            message.includes('Missing or insufficient permissions') ||
            message.includes('PERMISSION_DENIED')
          ) {
            setFatalSyncError(asyncErr);
          }
        };

        const onAck = () => {
          if (activeFirmIdRef.current !== pushFirmId) return;
          void waitForPendingWrites(db)
            .then(() => {
              if (
                activeFirmIdRef.current === pushFirmId &&
                (typeof navigator === 'undefined' || navigator.onLine)
              ) {
                setHasPendingCloudWrites(false);
                setCloudLastSyncedAt(new Date().toISOString());
                setCloudSyncStatus('synced');
                setCloudSyncError(null);
              }
            })
            .catch(() => {});
        };

        const wsCandidate = buildFirmWorkspacePayload(pushFirmId, firmMeta, snapshot);

        const wsDirty = wsCandidate.fingerprint !== lastSyncedWorkspaceFpRef.current;
        let recordsDirty = false;
        desired.forEach((entry, docId) => {
          if (syncedFingerprintsRef.current.get(docId) !== entry.fingerprint) {
            recordsDirty = true;
          }
        });
        if (!recordsDirty) {
          syncedFingerprintsRef.current.forEach((_, docId) => {
            if (!desired.has(docId) && knownCloudDocIdsRef.current.has(docId)) {
              recordsDirty = true;
            }
          });
        }

        if (!wsDirty && !recordsDirty) return;

        syncInFlightRef.current = true;
        setCloudSyncStatus(netOnline ? 'syncing' : 'offline_queued');

        let anyQueuedOffline = !netOnline;
        try {
          if (wsDirty) {
            const prevSyncedWsFp = lastSyncedWorkspaceFpRef.current;
            lastSyncedWorkspaceFpRef.current = wsCandidate.fingerprint;
            try {
              const wsRes = await updateFirmWorkspaceDoc(
                pushFirmId,
                firmMeta,
                snapshot,
                onAck,
                onAsyncErr
              );
              lastSyncedWorkspaceFpRef.current = wsRes.fingerprint;
              lastCloudWorkspaceFpRef.current = wsRes.fingerprint;
              if (wsRes.queuedOffline) anyQueuedOffline = true;
            } catch (wsErr) {
              if (!isOfflineFirestoreError(wsErr)) {
                lastSyncedWorkspaceFpRef.current = prevSyncedWsFp;
              }
              throw wsErr;
            }
          }
          if (recordsDirty) {
            const batchRes = await commitRecordDiffBatches({
              firmId: pushFirmId,
              desired,
              syncedFingerprints: syncedFingerprintsRef.current,
              knownCloudDocIds: knownCloudDocIdsRef.current,
              onServerAck: onAck,
              onAsyncError: onAsyncErr
            });
            if (batchRes.queuedOffline) anyQueuedOffline = true;
          }

          if (activeFirmIdRef.current !== pushFirmId) return;
          setCloudRecordCount(knownCloudDocIdsRef.current.size);
          setCloudSyncError(null);

          const stillOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
          if (anyQueuedOffline || !stillOnline) {
            setHasPendingCloudWrites(true);
            setCloudSyncStatus(stillOnline ? 'syncing' : 'offline_queued');
            void waitForPendingWrites(db)
              .then(() => {
                if (
                  activeFirmIdRef.current === pushFirmId &&
                  (typeof navigator === 'undefined' || navigator.onLine)
                ) {
                  setHasPendingCloudWrites(false);
                  setCloudLastSyncedAt(new Date().toISOString());
                  setCloudSyncStatus('synced');
                }
              })
              .catch(() => {});
          } else {
            setHasPendingCloudWrites(false);
            setCloudLastSyncedAt(new Date().toISOString());
            setCloudSyncStatus('synced');
          }
        } catch (err) {
          if (activeFirmIdRef.current !== pushFirmId) return;
          if (isOfflineFirestoreError(err)) {
            setHasPendingCloudWrites(true);
            setCloudSyncStatus(
              typeof navigator === 'undefined' || navigator.onLine ? 'syncing' : 'offline_queued'
            );
            setCloudSyncError(null);
          } else {
            const message = err instanceof Error ? err.message : String(err);
            setCloudSyncStatus('error');
            setCloudSyncError(message);
            if (
              message.includes('Missing or insufficient permissions') ||
              message.includes('PERMISSION_DENIED')
            ) {
              setFatalSyncError(err instanceof Error ? err : new Error(message));
            }
          }
        } finally {
          syncInFlightRef.current = false;
        }
      }, 220);
    };

    scheduleOrRunPush();
  }, [
    stateFirmId,
    activeFirmId,
    productModels,
    customBrands,
    devices,
    accessories,
    suppliers,
    customers,
    customerLedgers,
    supplierLedgers,
    cashBankTransactions,
    bankAccounts,
    repairs,
    invoices,
    purchaseBills,
    purchaseOrders,
    saleReturns,
    purchaseReturns,
    schemeImeiEntries,
    schemeClaims,
    monthlyBackupConfig,
    monthlyBackupClaims,
    dailyCashClosings,
    stockAudits,
    commissionRules,
    warrantyClaims,
    comboBundles,
    lockedPeriods,
    quotations,
    priceChangeLogs,
    demandEntries,
    customerCareFollowUps,
    shopSettings,
    staffUsers,
    shiftSessions,
    activityLogs
  ]);

  const pullCloudDataNow = async (): Promise<{ ok: boolean; error?: string }> => {
    const targetFirmId = activeFirmId;
    const netOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!netOnline) {
      setCloudSyncStatus(hasPendingWritesRef.current ? 'offline_queued' : 'offline_cached');
      return {
        ok: false,
        error:
          'Device is offline. Local cached data is active and queued changes will sync automatically when internet returns.'
      };
    }
    setCloudSyncStatus('syncing');
    try {
      const wsStatus = await ensureFirmWorkspaceExists(
        targetFirmId,
        activeFirmRef.current,
        latestCloudSnapshotRef.current
      );
      if (wsStatus.offlineSkippedCreate) {
        setCloudSyncStatus('offline_cached');
        return {
          ok: false,
          error: 'Could not reach Firebase Cloud server. Using local offline cache.'
        };
      }
      if (!isCloudBootstrappedRef.current) {
        setCloudReconnectTick((t) => t + 1);
      }

      const cloudData = await fetchAllFirmCloudData(targetFirmId);
      if (cloudData.workspace) {
        applyCloudWorkspaceToState({
          ...cloudData.workspace,
          firmBranch: cloudData.firmBranch || undefined
        });
      }
      if (cloudData.knownDocIds.size > 0 || !cloudData.fromCache) {
        syncedFingerprintsRef.current = cloudData.fingerprints;
        knownCloudDocIdsRef.current = cloudData.knownDocIds;
        applyCloudRecordsToState(cloudData.groupedRecords, targetFirmId);
      }
      bootstrappedFirmIdRef.current = targetFirmId;
      isCloudBootstrappedRef.current = true;
      setCloudAuthReady(true);
      setCloudRecordCount(knownCloudDocIdsRef.current.size);
      setHasPendingCloudWrites(cloudData.hasPendingWrites);
      setCloudLastSyncedAt(new Date().toISOString());
      setCloudSyncStatus(
        cloudData.hasPendingWrites ? 'syncing' : cloudData.fromCache ? 'offline_cached' : 'synced'
      );
      setCloudSyncError(null);
      return { ok: true };
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        setCloudSyncStatus(hasPendingWritesRef.current ? 'offline_queued' : 'offline_cached');
        setCloudSyncError(null);
        return {
          ok: false,
          error: 'Network unreachable. Using offline IndexedDB cache.'
        };
      }
      const msg = err instanceof Error ? err.message : String(err);
      setCloudSyncStatus('error');
      setCloudSyncError(msg);
      return { ok: false, error: msg };
    }
  };

  const pushLocalDataToCloud = async (): Promise<{ ok: boolean; error?: string }> => {
    const targetFirmId = activeFirmId;
    const netOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    setCloudSyncStatus(netOnline ? 'syncing' : 'offline_queued');
    try {
      const snapshot = latestCloudSnapshotRef.current;
      const firmMeta = activeFirmRef.current;
      const wsInit = await ensureFirmWorkspaceExists(targetFirmId, firmMeta, snapshot);
      if (wsInit.offlineSkippedCreate) {
        setCloudSyncStatus('offline_cached');
        return {
          ok: false,
          error: 'Connect to the internet first to sync with the shared cloud database.'
        };
      }

      const desired = flattenSnapshotRecords(snapshot);
      const wsRes = await updateFirmWorkspaceDoc(targetFirmId, firmMeta, snapshot);
      lastSyncedWorkspaceFpRef.current = wsRes.fingerprint;

      const batchRes = await commitRecordDiffBatches({
        firmId: targetFirmId,
        desired,
        syncedFingerprints: syncedFingerprintsRef.current,
        knownCloudDocIds: knownCloudDocIdsRef.current
      });

      bootstrappedFirmIdRef.current = targetFirmId;
      isCloudBootstrappedRef.current = true;
      setCloudAuthReady(true);
      setCloudRecordCount(knownCloudDocIdsRef.current.size);
      setCloudSyncError(null);

      const queued = wsInit.queuedOffline || wsRes.queuedOffline || batchRes.queuedOffline;
      const stillOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (queued || !stillOnline) {
        setHasPendingCloudWrites(true);
        setCloudSyncStatus(stillOnline ? 'syncing' : 'offline_queued');
        void waitForPendingWrites(db)
          .then(() => {
            if (typeof navigator === 'undefined' || navigator.onLine) {
              setHasPendingCloudWrites(false);
              setCloudLastSyncedAt(new Date().toISOString());
              setCloudSyncStatus('synced');
            }
          })
          .catch(() => {});
        return { ok: true };
      }

      setHasPendingCloudWrites(false);
      setCloudLastSyncedAt(new Date().toISOString());
      setCloudSyncStatus('synced');
      return { ok: true };
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        setHasPendingCloudWrites(true);
        setCloudSyncStatus(
          typeof navigator === 'undefined' || navigator.onLine ? 'syncing' : 'offline_queued'
        );
        setCloudSyncError(null);
        return { ok: true };
      }
      const msg = err instanceof Error ? err.message : String(err);
      setCloudSyncStatus('error');
      setCloudSyncError(msg);
      return { ok: false, error: msg };
    }
  };

  const currentUser: StaffUser | null = React.useMemo(() => {
    if (!currentUserId) return null;
    const fromFirm = staffUsers.find((u) => u.id === currentUserId && u.isActive);
    if (fromFirm) return fromFirm;
    const fromGlobal = globalStaffAccounts.find((u) => u.id === currentUserId && u.isActive);
    if (fromGlobal) return fromGlobal;
    if (currentUserId === 'USR-ADMIN') {
      return normalizeStaffUsersWithDefaultAdmin(
        [],
        isAdminPasswordCustomizedLocal(),
        DEFAULT_PRIMARY_FIRM_ID
      )[0];
    }
    return null;
  }, [currentUserId, staffUsers, globalStaffAccounts]);

  const isSuperAdmin = Boolean(
    currentUser &&
      (currentUser.isSuperAdmin ||
        currentUser.id === 'USR-ADMIN' ||
        currentUser.username === 'admin')
  );

  // Synchronously swap all isolated firm React states from the target firm's cache (or clean zero state)
  const performFirmSwitch = React.useCallback(
    (targetFirmId: string) => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (hydrationResetTimerRef.current) {
        window.clearTimeout(hydrationResetTimerRef.current);
        hydrationResetTimerRef.current = null;
      }
      isCloudBootstrappedRef.current = false;
      bootstrappedFirmIdRef.current = '';
      isHydratingFromCloudRef.current = true;
      syncedFingerprintsRef.current = new Map();
      knownCloudDocIdsRef.current = new Set();
      lastSyncedWorkspaceFpRef.current = '';
      lastCloudWorkspaceFpRef.current = '';

      const targetMeta =
        firms.find((f) => f.id === targetFirmId) ||
        (targetFirmId === DEFAULT_PRIMARY_FIRM_ID ? DEFAULT_PRIMARY_FIRM : undefined);
      const baseFirmSettings = targetMeta
        ? firmBranchToShopSettings(targetMeta, initialShopSettings)
        : initialShopSettings;

      setProductModels(readFirmLocalJson(targetFirmId, 'product_models', initialProductModels));
      const cachedBrands = readFirmLocalJson<string[]>(
        targetFirmId,
        'brands',
        DEFAULT_DEVICE_BRANDS
      );
      setCustomBrands(
        Array.isArray(cachedBrands) && cachedBrands.length > 0
          ? cachedBrands
          : [...DEFAULT_DEVICE_BRANDS]
      );
      setDevices(readFirmLocalJson(targetFirmId, 'devices', initialDevices));
      setAccessories(readFirmLocalJson(targetFirmId, 'accessories', initialAccessories));
      setSuppliers(readFirmLocalJson(targetFirmId, 'suppliers', initialSuppliers));
      setCustomers(readFirmLocalJson(targetFirmId, 'customers', initialCustomers));
      setCustomerLedgers(readFirmLocalJson(targetFirmId, 'cust_ledgers', initialLedgerEntries));
      setSupplierLedgers(readFirmLocalJson(targetFirmId, 'sup_ledgers', initialLedgerEntries));
      setCashBankTransactions(
        readFirmLocalJson(targetFirmId, 'cashbank_txs', initialCashBankTransactions)
      );
      setBankAccounts(readFirmLocalJson(targetFirmId, 'bank_accounts', initialBankAccounts));
      setRepairs(readFirmLocalJson(targetFirmId, 'repairs', initialRepairs));
      setInvoices(readFirmLocalJson(targetFirmId, 'invoices', initialInvoices));
      setPurchaseBills(readFirmLocalJson(targetFirmId, 'purchase_bills', initialPurchaseBills));
      setPurchaseOrders(readFirmLocalJson(targetFirmId, 'purchase_orders', []));
      setSaleReturns(readFirmLocalJson(targetFirmId, 'sale_returns', initialSaleReturns));
      setPurchaseReturns(readFirmLocalJson(targetFirmId, 'purchase_returns', initialPurchaseReturns));
      setSchemeImeiEntries(readFirmLocalJson(targetFirmId, 'scheme_imeis', []));
      setSchemeClaims(readFirmLocalJson(targetFirmId, 'scheme_claims', []));
      setMonthlyBackupConfig({
        ...initialMonthlyBackupConfig,
        ...readFirmLocalJson(targetFirmId, 'monthly_backup_config', initialMonthlyBackupConfig)
      });
      setMonthlyBackupClaims(readFirmLocalJson(targetFirmId, 'monthly_backup_claims', []));
      setDailyCashClosings(readFirmLocalJson(targetFirmId, 'daily_cash_closings', []));
      setStockAudits(readFirmLocalJson(targetFirmId, 'stock_audits', []));
      setCommissionRules(readFirmLocalJson(targetFirmId, 'commission_rules', []));
      setWarrantyClaims(readFirmLocalJson(targetFirmId, 'warranty_claims', []));
      setComboBundles(readFirmLocalJson(targetFirmId, 'combo_bundles', []));
      setLockedPeriods(readFirmLocalJson(targetFirmId, 'locked_periods', []));
      setQuotations(readFirmLocalJson(targetFirmId, 'quotations', []));
      setPriceChangeLogs(readFirmLocalJson(targetFirmId, 'price_change_logs', []));
      setDemandEntries(readFirmLocalJson(targetFirmId, 'demand_entries', []));
      setCustomerCareFollowUps(readFirmLocalJson(targetFirmId, 'customer_care_followups', []));
      const cachedSettings = readFirmLocalJson<Partial<ShopSettings> | null>(
        targetFirmId,
        'settings',
        null
      );
      setShopSettings(normalizeShopSettings(cachedSettings, baseFirmSettings));

      const cachedUsers = readFirmLocalJson<StaffUser[] | null>(targetFirmId, 'users', null);
      setStaffUsers(
        normalizeStaffUsersWithDefaultAdmin(
          Array.isArray(cachedUsers)
            ? cachedUsers
            : targetFirmId === DEFAULT_PRIMARY_FIRM_ID
              ? DEFAULT_STAFF_USERS
              : [],
          isAdminPasswordCustomizedLocal(),
          targetFirmId
        )
      );
      setShiftSessions(readFirmLocalJson(targetFirmId, 'shifts', []));
      setActivityLogs(readFirmLocalJson(targetFirmId, 'activity_logs', []));
      setCart([]);
      setStockArrivalAlerts([]);
      setIsArrivalAlertModalOpen(false);
      setCloudRecordCount(0);
      setIsFirmLoading(true);
      setStateFirmId(targetFirmId);
      setActiveFirmId(targetFirmId);
      hydrationResetTimerRef.current = window.setTimeout(() => {
        isHydratingFromCloudRef.current = false;
      }, 120);
    },
    [firms, normalizeShopSettings]
  );

  const switchActiveFirm: InventoryContextType['switchActiveFirm'] = (firmId) => {
    if (!isSuperAdmin) {
      return { ok: false, error: 'Only Super Admin can switch between firms/branches.' };
    }
    const target = firms.find((f) => f.id === firmId);
    if (!target) {
      return { ok: false, error: 'Selected firm/branch was not found.' };
    }
    if (firmId === activeFirmId) {
      return { ok: true };
    }
    try {
      localStorage.setItem(LAST_ADMIN_FIRM_KEY, firmId);
    } catch {
      // ignore
    }
    performFirmSwitch(firmId);
    return { ok: true };
  };

  const createFirm: InventoryContextType['createFirm'] = async (firmInput) => {
    if (!isSuperAdmin) {
      return { ok: false, error: 'Only Super Admin can create new firms or branches.' };
    }
    const firmName = firmInput.firmName.trim();
    const branchCode = firmInput.branchCode.trim().toUpperCase();
    if (!firmName || !branchCode) {
      return { ok: false, error: 'Firm Name and Branch Code are required.' };
    }
    if (firms.some((f) => f.branchCode.trim().toUpperCase() === branchCode)) {
      return { ok: false, error: `Branch Code "${branchCode}" is already used by another firm.` };
    }
    const firmId = generateSafeFirmId(firmName, branchCode);
    const newFirm: FirmBranch = {
      id: firmId,
      firmName,
      branchCode,
      address: firmInput.address.trim(),
      phone: firmInput.phone.trim(),
      email: firmInput.email.trim(),
      tagline: firmInput.tagline.trim() || 'Mobile Phones, Home Appliances & Accessories',
      headerText: firmInput.headerText.trim(),
      taxNumber: firmInput.taxNumber.trim(),
      currencySymbol: firmInput.currencySymbol.trim() || 'Rs.',
      taxRatePercent: Number.isFinite(firmInput.taxRatePercent)
        ? Math.min(100, Math.max(0, firmInput.taxRatePercent))
        : 0,
      isDefault: false,
      isActive: firmInput.isActive !== false
    };
    try {
      const created = await createFirmWorkspaceDoc(newFirm, DEFAULT_DEVICE_BRANDS);
      setFirms((prev) => [...prev.filter((f) => f.id !== created.id), created]);
      logActivity({
        module: 'Firms & Branches',
        action: 'Created Firm / Branch',
        referenceId: created.branchCode,
        summary: `Created firm "${created.firmName}" (${created.branchCode})`
      });
      return { ok: true, firm: created };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to create firm/branch in cloud.'
      };
    }
  };

  const updateFirm: InventoryContextType['updateFirm'] = async (firmId, updates) => {
    if (!isSuperAdmin) {
      return { ok: false, error: 'Only Super Admin can edit firm or branch profiles.' };
    }
    const existing = firms.find((f) => f.id === firmId);
    if (!existing) {
      return { ok: false, error: 'Firm/Branch not found.' };
    }
    const nextBranchCode = (updates.branchCode ?? existing.branchCode).trim().toUpperCase();
    const nextFirmName = (updates.firmName ?? existing.firmName).trim();
    if (!nextFirmName || !nextBranchCode) {
      return { ok: false, error: 'Firm Name and Branch Code cannot be empty.' };
    }
    if (firms.some((f) => f.id !== firmId && f.branchCode.trim().toUpperCase() === nextBranchCode)) {
      return { ok: false, error: `Branch Code "${nextBranchCode}" is already used by another firm.` };
    }
    const nextFirm: FirmBranch = {
      ...existing,
      ...updates,
      firmName: nextFirmName,
      branchCode: nextBranchCode
    };
    try {
      await updateFirmProfileMetadataDoc(
        firmId,
        nextFirm,
        firmId === activeFirmId ? shopSettings : undefined,
        firmId === activeFirmId ? monthlyBackupConfig : undefined,
        firmId === activeFirmId ? customBrands : undefined
      );
      setFirms((prev) => prev.map((f) => (f.id === firmId ? nextFirm : f)));
      if (firmId === activeFirmId) {
        setShopSettings((prev) =>
          normalizeShopSettings(firmBranchToShopSettings(nextFirm, prev), prev)
        );
      }
      logActivity({
        module: 'Firms & Branches',
        action: 'Updated Firm / Branch Profile',
        referenceId: nextFirm.branchCode,
        summary: `Updated profile for "${nextFirm.firmName}" (${nextFirm.branchCode})`
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update firm/branch.'
      };
    }
  };

  const deleteFirm: InventoryContextType['deleteFirm'] = async (firmId) => {
    if (!isSuperAdmin) {
      return { ok: false, error: 'Only Super Admin can delete firms/branches.' };
    }
    const target = firms.find((f) => f.id === firmId);
    if (!target) return { ok: false, error: 'Firm/Branch not found.' };
    if (target.isDefault || firmId === DEFAULT_PRIMARY_FIRM_ID) {
      return { ok: false, error: 'The primary default firm cannot be deleted.' };
    }
    if (firmId === activeFirmId) {
      performFirmSwitch(DEFAULT_PRIMARY_FIRM_ID);
    }
    try {
      await deleteFirmWorkspaceDoc(firmId);
      const boundStaff = globalStaffAccounts.filter(
        (s) => s.firmId === firmId && !s.isSuperAdmin && s.id !== 'USR-ADMIN'
      );
      for (const s of boundStaff) {
        await deleteStaffAccountDoc(s.id);
      }
      setFirms((prev) => prev.filter((f) => f.id !== firmId));
      logActivity({
        module: 'Firms & Branches',
        action: 'Deleted Firm / Branch',
        referenceId: target.branchCode,
        summary: `Deleted firm "${target.firmName}" (${target.branchCode}) and its isolated data`
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete firm/branch.'
      };
    }
  };

  const activeShift: ShiftSession | null = React.useMemo(() => {
    if (!currentUser) return null;
    return (
      shiftSessions.find(
        (s) => s.userId === currentUser.id && s.status === 'online'
      ) || null
    );
  }, [currentUser, shiftSessions]);

  // One-time v4.1 migration to unified Net Balance sign (Receivables - Payables) across Suppliers & Dual Parties
  useEffect(() => {
    try {
      if (localStorage.getItem(UNIFIED_BAL_MIGRATION_FLAG) !== '1') {
        const normalized = normalizeUnifiedPartyData({
          rawSuppliers: suppliers,
          rawCustomers: customers,
          rawSupLedgers: supplierLedgers,
          rawCustLedgers: customerLedgers,
          shouldFlipLegacySupplierSign: true
        });
        setSuppliers(normalized.suppliers);
        setCustomers(normalized.customers);
        setSupplierLedgers(normalized.supplierLedgers);
        setCustomerLedgers(normalized.customerLedgers);
        localStorage.setItem(UNIFIED_BAL_MIGRATION_FLAG, '1');
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ensure logged-in user always has an active online shift session on app boot
  useEffect(() => {
    if (currentUser) {
      const hasOnline = shiftSessions.some(
        (s) => s.userId === currentUser.id && s.status === 'online'
      );
      if (!hasOnline) {
        const now = new Date();
        const newShift: ShiftSession = {
          id: `SHF-${Date.now()}`,
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role,
          date: now.toISOString().split('T')[0],
          loginTime: now.toISOString(),
          status: 'online'
        };
        setShiftSessions((prev) => [newShift, ...prev]);
      }
    }
  }, [currentUser?.id]);

  const getCreatorMeta = () => {
    const actor = currentUser || staffUsers[0];
    return {
      createdByUserId: actor?.id || 'USR-ADMIN',
      createdByName: actor?.name || 'Store Admin',
      createdByRole: (actor?.role || 'Admin') as UserRole,
      createdAt: new Date().toISOString()
    };
  };

  const logActivity: InventoryContextType['logActivity'] = (entry) => {
    const actor = currentUser || staffUsers[0];
    const now = new Date();
    const newLog: ActivityLogEntry = {
      ...entry,
      id: `LOG-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      timestamp: now.toISOString(),
      date: now.toISOString().split('T')[0],
      userId: actor?.id || 'USR-ADMIN',
      userName: actor?.name || 'Store Admin',
      userRole: (actor?.role || 'Admin') as UserRole
    };
    setActivityLogs((prev) => [newLog, ...prev].slice(0, 1500));
  };

  const hasPermission = (key: keyof UserPermissions): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'Admin') return true;
    return Boolean(currentUser.permissions[key]);
  };

  const closeActiveShiftsForUser = (userId?: string) => {
    const now = new Date();
    const nowIso = now.toISOString();
    setShiftSessions((prev) =>
      prev.map((s) => {
        if (s.status !== 'online') return s;
        if (userId && s.userId !== userId) return s;
        const startMs = new Date(s.loginTime).getTime();
        const mins = Math.max(1, Math.round((now.getTime() - startMs) / 60000));
        return {
          ...s,
          logoutTime: nowIso,
          durationMinutes: mins,
          status: 'offline'
        };
      })
    );
  };

  const startShiftForUser = (user: StaffUser) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const newShift: ShiftSession = {
      id: `SHF-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      date: nowIso.split('T')[0],
      loginTime: nowIso,
      status: 'online'
    };
    setShiftSessions((prev) => [
      newShift,
      ...prev.map((s) => {
        if (s.status !== 'online' || s.userId !== user.id) return s;
        const startMs = new Date(s.loginTime).getTime();
        const mins = Math.max(1, Math.round((now.getTime() - startMs) / 60000));
        return {
          ...s,
          logoutTime: nowIso,
          durationMinutes: mins,
          status: 'offline' as const
        };
      })
    ]);
    setStaffUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, lastLoginAt: nowIso } : u))
    );
  };

  const loginUser: InventoryContextType['loginUser'] = (
    usernameOrId,
    pin,
    selectedFirmId
  ) => {
    const cleanInput = usernameOrId.trim();
    const cleanKey = cleanInput.toLowerCase();
    const cleanPin = pin.trim();
    if (!cleanKey || !cleanPin) {
      return { ok: false, error: 'Invalid Login ID or Password.' };
    }

    const explicitFirmId = selectedFirmId ? selectedFirmId.trim() : undefined;
    if (explicitFirmId) {
      const selectedFirm = firms.find((f) => f.id === explicitFirmId);
      if (!selectedFirm) {
        return { ok: false, error: 'Selected branch / firm was not found.' };
      }
      if (!selectedFirm.isActive) {
        return {
          ok: false,
          error: `Branch "${selectedFirm.firmName}" is currently disabled. Contact Super Admin.`
        };
      }
    }

    const defaultAdmin = DEFAULT_STAFF_USERS[0];
    const adminPwdCustomized = isAdminPasswordCustomizedLocal();
    const localNormalized = normalizeStaffUsersWithDefaultAdmin(
      staffUsers,
      adminPwdCustomized,
      activeFirmId
    );

    const selectedBranchUsers = (() => {
      if (!explicitFirmId || explicitFirmId === activeFirmId) return [];
      const cached = readFirmLocalJson<StaffUser[] | null>(explicitFirmId, 'users', null);
      return normalizeStaffUsersWithDefaultAdmin(
        Array.isArray(cached)
          ? cached
          : explicitFirmId === DEFAULT_PRIMARY_FIRM_ID
            ? DEFAULT_STAFF_USERS
            : [],
        adminPwdCustomized,
        explicitFirmId
      );
    })();

    const primaryDefaultStaff =
      activeFirmId !== DEFAULT_PRIMARY_FIRM_ID && explicitFirmId !== DEFAULT_PRIMARY_FIRM_ID
        ? (() => {
            const cachedPrimary = readFirmLocalJson<StaffUser[] | null>(
              DEFAULT_PRIMARY_FIRM_ID,
              'users',
              null
            );
            return normalizeStaffUsersWithDefaultAdmin(
              Array.isArray(cachedPrimary) ? cachedPrimary : DEFAULT_STAFF_USERS,
              adminPwdCustomized,
              DEFAULT_PRIMARY_FIRM_ID
            );
          })()
        : [];

    const mergedCandidates = new Map<string, StaffUser>();
    primaryDefaultStaff.forEach((u) => mergedCandidates.set(u.id, u));
    localNormalized.forEach((u) => mergedCandidates.set(u.id, u));
    selectedBranchUsers.forEach((u) => mergedCandidates.set(u.id, u));
    globalStaffAccounts.forEach((u) => {
      if (u && u.id) {
        mergedCandidates.set(u.id, {
          ...u,
          firmId:
            u.id === 'USR-ADMIN' || u.isSuperAdmin
              ? SUPER_ADMIN_FIRM_SCOPE
              : u.firmId || DEFAULT_PRIMARY_FIRM_ID,
          isSuperAdmin: Boolean(u.isSuperAdmin || u.id === 'USR-ADMIN' || u.username === 'admin')
        });
      }
    });
    if (!mergedCandidates.has('USR-ADMIN')) {
      mergedCandidates.set('USR-ADMIN', defaultAdmin);
    }

    const candidateList = Array.from(mergedCandidates.values());
    const keyMatches = candidateList.filter(
      (u) => u.id.toLowerCase() === cleanKey || u.username.trim().toLowerCase() === cleanKey
    );
    if (keyMatches.length === 0) {
      return { ok: false, error: 'Invalid Login ID or Password.' };
    }

    const matched =
      (explicitFirmId
        ? keyMatches.find(
            (u) =>
              u.isSuperAdmin ||
              u.id === 'USR-ADMIN' ||
              u.username.trim().toLowerCase() === 'admin' ||
              (u.firmId && u.firmId !== SUPER_ADMIN_FIRM_SCOPE
                ? u.firmId
                : DEFAULT_PRIMARY_FIRM_ID) === explicitFirmId
          )
        : undefined) || keyMatches[0];

    // Ensure admin/1234 works unless password was explicitly changed in Settings
    const isAdminAccount =
      matched.id === 'USR-ADMIN' || matched.username.trim().toLowerCase() === 'admin';
    const effectivePin =
      isAdminAccount && !matched.passwordExplicitlySet && !adminPwdCustomized
        ? defaultAdmin.pin
        : matched.pin;

    if (effectivePin !== cleanPin) {
      return { ok: false, error: 'Invalid Login ID or Password.' };
    }
    if (!matched.isActive) {
      return { ok: false, error: 'This staff account is currently disabled.' };
    }

    const matchedIsSuperAdmin = Boolean(
      matched.isSuperAdmin ||
        matched.id === 'USR-ADMIN' ||
        matched.username.trim().toLowerCase() === 'admin'
    );

    let targetFirmId = activeFirmId;
    if (matchedIsSuperAdmin) {
      if (explicitFirmId) {
        targetFirmId = explicitFirmId;
        try {
          localStorage.setItem(LAST_ADMIN_FIRM_KEY, explicitFirmId);
        } catch {
          // ignore
        }
      } else {
        try {
          const lastFirm = localStorage.getItem(LAST_ADMIN_FIRM_KEY);
          if (lastFirm && firms.some((f) => f.id === lastFirm && f.isActive)) {
            targetFirmId = lastFirm;
          }
        } catch {
          // ignore
        }
      }
    } else {
      targetFirmId =
        matched.firmId && matched.firmId !== SUPER_ADMIN_FIRM_SCOPE
          ? matched.firmId
          : DEFAULT_PRIMARY_FIRM_ID;
      const boundFirm = firms.find((f) => f.id === targetFirmId);
      if (explicitFirmId && targetFirmId !== explicitFirmId) {
        return {
          ok: false,
          error: boundFirm
            ? `This staff account belongs to "${boundFirm.firmName}" (${boundFirm.branchCode}). Please select that branch to log in.`
            : 'This staff account is not assigned to the selected branch.'
        };
      }
      if (boundFirm && !boundFirm.isActive) {
        return {
          ok: false,
          error: `Branch "${boundFirm.firmName}" is currently disabled. Contact Super Admin.`
        };
      }
    }

    if (targetFirmId !== activeFirmId) {
      pendingLoginAuditRef.current = { user: matched, targetFirmId };
      performFirmSwitch(targetFirmId);
    } else {
      startShiftForUser(matched);
      const now = new Date();
      setActivityLogs((prev) => [
        {
          id: `LOG-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
          timestamp: now.toISOString(),
          date: now.toISOString().split('T')[0],
          userId: matched.id,
          userName: matched.name,
          userRole: matched.role,
          module: 'Staff & Security',
          action: 'User Signed In / Shift Started',
          referenceId: matched.username,
          summary: `${matched.name} (${matched.role}) logged in and started shift`
        },
        ...prev
      ]);
    }

    setCurrentUserId(matched.id);
    return { ok: true, user: matched };
  };

  const switchUser: InventoryContextType['switchUser'] = (userId, pin, selectedFirmId) => {
    return loginUser(userId, pin, selectedFirmId);
  };

  const logoutUser = () => {
    if (currentUser) {
      logActivity({
        module: 'Staff & Security',
        action: 'User Signed Out / Shift Ended',
        referenceId: currentUser.username,
        summary: `${currentUser.name} (${currentUser.role}) logged out`
      });
      closeActiveShiftsForUser(currentUser.id);
    }
    setCurrentUserId(null);
  };

  const addStaffUser: InventoryContextType['addStaffUser'] = (userData) => {
    const cleanUsername = userData.username.trim().toLowerCase();
    if (!cleanUsername || !userData.name.trim() || !userData.pin.trim()) {
      return { ok: false, error: 'Full name, username, and PIN/password are required.' };
    }
    if (cleanUsername === 'admin') {
      return { ok: false, error: 'Login ID "admin" is reserved for the global Super Admin.' };
    }
    if (
      staffUsers.some((u) => u.username.toLowerCase() === cleanUsername) ||
      globalStaffAccounts.some((u) => u.username.toLowerCase() === cleanUsername)
    ) {
      return {
        ok: false,
        error: `Login ID "${cleanUsername}" is already used in this or another branch.`
      };
    }
    const cleanGoogleEmail = userData.googleEmail
      ? userData.googleEmail.trim().toLowerCase()
      : undefined;
    const newUser: StaffUser = {
      ...userData,
      name: userData.name.trim(),
      username: cleanUsername,
      pin: userData.pin.trim(),
      firmId: activeFirmId,
      isSuperAdmin: false,
      googleEmail: cleanGoogleEmail || undefined,
      id: `USR-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setStaffUsers((prev) => [...prev, newUser]);
    void upsertStaffAccountDoc(newUser, activeFirmId);
    logActivity({
      module: 'Staff & Security',
      action: 'Created Staff Account',
      referenceId: newUser.username,
      summary: `Created ${newUser.role} account for ${newUser.name} (@${newUser.username}) locked to ${activeFirm.firmName}`
    });
    return { ok: true, user: newUser };
  };

  const updateStaffUser: InventoryContextType['updateStaffUser'] = (id, updates) => {
    const existing = staffUsers.find((u) => u.id === id);
    if (!existing) return { ok: false, error: 'User not found.' };
    const isTargetSuperAdmin = Boolean(
      existing.isSuperAdmin || existing.id === 'USR-ADMIN' || existing.username === 'admin'
    );
    if (updates.username) {
      const cleanU = updates.username.trim().toLowerCase();
      if (!isTargetSuperAdmin && cleanU === 'admin') {
        return { ok: false, error: 'Login ID "admin" is reserved for the global Super Admin.' };
      }
      if (
        staffUsers.some((u) => u.id !== id && u.username.toLowerCase() === cleanU) ||
        globalStaffAccounts.some((u) => u.id !== id && u.username.toLowerCase() === cleanU)
      ) {
        return { ok: false, error: `Login ID "${cleanU}" already exists.` };
      }
    }
    // Prevent disabling or downgrading Super Admin
    const nextRole = updates.role || existing.role;
    const nextActive = updates.isActive !== undefined ? updates.isActive : existing.isActive;
    if (isTargetSuperAdmin && (nextRole !== 'Admin' || !nextActive)) {
      return { ok: false, error: 'Super Admin account must remain active with Admin role.' };
    }

    const cleanNextPin = updates.pin ? updates.pin.trim() : existing.pin;
    const isAdminPinChanged = Boolean(
      isTargetSuperAdmin &&
        updates.pin &&
        cleanNextPin !== '****' &&
        cleanNextPin !== existing.pin
    );
    if (isAdminPinChanged) {
      try {
        localStorage.setItem(ADMIN_PASSWORD_CUSTOMIZED_KEY, '1');
      } catch {
        // ignore storage error
      }
    }

    const updatedUser: StaffUser = {
      ...existing,
      ...updates,
      username: updates.username ? updates.username.trim().toLowerCase() : existing.username,
      name: updates.name ? updates.name.trim() : existing.name,
      pin: cleanNextPin && cleanNextPin !== '****' ? cleanNextPin : existing.pin,
      firmId: isTargetSuperAdmin ? SUPER_ADMIN_FIRM_SCOPE : existing.firmId || activeFirmId,
      isSuperAdmin: isTargetSuperAdmin,
      passwordExplicitlySet: isAdminPinChanged ? true : existing.passwordExplicitlySet,
      googleEmail:
        updates.googleEmail !== undefined
          ? updates.googleEmail.trim().toLowerCase() || undefined
          : existing.googleEmail
    };

    setStaffUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
    void upsertStaffAccountDoc(
      updatedUser,
      isTargetSuperAdmin ? SUPER_ADMIN_FIRM_SCOPE : activeFirmId
    );
    logActivity({
      module: 'Staff & Security',
      action: 'Updated Staff Permissions / Profile',
      referenceId: existing.username,
      summary: `Updated account ${updatedUser.name} (${nextRole})`
    });
    return { ok: true };
  };

  const deleteStaffUser: InventoryContextType['deleteStaffUser'] = (id) => {
    const target = staffUsers.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'User not found.' };
    if (target.id === 'USR-ADMIN' || target.isSuperAdmin || target.username === 'admin') {
      return { ok: false, error: 'Super Admin account cannot be deleted.' };
    }
    if (currentUser?.id === id) {
      return { ok: false, error: 'You cannot delete the currently logged-in user.' };
    }
    setStaffUsers((prev) => prev.filter((u) => u.id !== id));
    void deleteStaffAccountDoc(id);
    logActivity({
      module: 'Staff & Security',
      action: 'Deleted Staff Account',
      referenceId: target.username,
      summary: `Removed ${target.name} (${target.role}) account`
    });
    return { ok: true };
  };

  const changeAdminPassword: InventoryContextType['changeAdminPassword'] = ({
    currentPassword,
    newPassword
  }) => {
    if (!isSuperAdmin) {
      return { ok: false, error: 'Only Super Admin can change the Admin password.' };
    }
    const defaultAdmin = DEFAULT_STAFF_USERS[0];
    const cloudAdmin = globalStaffAccounts.find(
      (u) => u.id === 'USR-ADMIN' || u.username === 'admin' || u.isSuperAdmin
    );
    const localAdmin = staffUsers.find(
      (u) => u.id === 'USR-ADMIN' || u.username === 'admin' || u.isSuperAdmin
    );
    const targetAdmin: StaffUser = {
      ...defaultAdmin,
      ...(localAdmin || {}),
      ...(cloudAdmin || {}),
      id: 'USR-ADMIN',
      username: 'admin',
      firmId: SUPER_ADMIN_FIRM_SCOPE,
      isSuperAdmin: true,
      pin:
        (cloudAdmin?.passwordExplicitlySet && cloudAdmin?.pin) ||
        (localAdmin?.passwordExplicitlySet && localAdmin?.pin) ||
        (isAdminPasswordCustomizedLocal() && (cloudAdmin?.pin || localAdmin?.pin)) ||
        defaultAdmin.pin
    };

    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();
    if (!cleanCurrent) {
      return { ok: false, error: 'Enter your current Admin password / PIN.' };
    }
    if (targetAdmin.pin !== cleanCurrent) {
      return { ok: false, error: 'Current Admin password / PIN is incorrect.' };
    }
    if (cleanNew.length < 4) {
      return { ok: false, error: 'New password / PIN must be at least 4 characters long.' };
    }
    if (cleanNew === cleanCurrent) {
      return { ok: false, error: 'New password / PIN must be different from the current password.' };
    }

    try {
      localStorage.setItem(ADMIN_PASSWORD_CUSTOMIZED_KEY, '1');
    } catch {
      // ignore storage error
    }

    const updatedAdmin: StaffUser = {
      ...targetAdmin,
      pin: cleanNew,
      passwordExplicitlySet: true
    };
    setStaffUsers((prev) => prev.map((u) => (u.id === 'USR-ADMIN' ? updatedAdmin : u)));
    setGlobalStaffAccounts((prev) =>
      prev.some((u) => u.id === 'USR-ADMIN')
        ? prev.map((u) => (u.id === 'USR-ADMIN' ? updatedAdmin : u))
        : [updatedAdmin, ...prev]
    );
    void upsertStaffAccountDoc(updatedAdmin, SUPER_ADMIN_FIRM_SCOPE);
    logActivity({
      module: 'Staff & Security',
      action: 'Updated Admin Password / PIN',
      referenceId: updatedAdmin.username,
      summary: `Updated login password/PIN for Super Admin (@${updatedAdmin.username})`
    });
    return { ok: true };
  };

  // Cart operations
  const addToCart = (item: CartItem) => {
    setCart((prev) => {
      if (item.type === 'device') {
        const existingDevice = prev.find(
          (ci) => ci.itemId === item.itemId || (item.imei && ci.imei === item.imei)
        );
        if (existingDevice) return prev;
        return [...prev, item];
      }

      const existingAccIndex = prev.findIndex(
        (ci) => ci.type === 'accessory' && ci.itemId === item.itemId
      );
      if (existingAccIndex > -1) {
        const updated = [...prev];
        const currentQty = updated[existingAccIndex].quantity;
        const maxStock = updated[existingAccIndex].availableStock ?? 999;
        if (currentQty < maxStock) {
          updated[existingAccIndex] = {
            ...updated[existingAccIndex],
            quantity: currentQty + 1
          };
        }
        return updated;
      }

      return [...prev, item];
    });
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== cartItemId));
  };

  const updateCartItem = (cartItemId: string, updates: Partial<CartItem>) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === cartItemId) {
          const updated = { ...item, ...updates };
          if (updated.quantity < 1) updated.quantity = 1;
          if (updated.availableStock && updated.quantity > updated.availableStock) {
            updated.quantity = updated.availableStock;
          }
          if (updated.discount < 0) updated.discount = 0;
          return updated;
        }
        return item;
      })
    );
  };

  const clearCart = () => setCart([]);

  const cartTotal = React.useMemo(() => {
    let itemCount = 0;
    let subtotal = 0;
    let discountTotal = 0;

    cart.forEach((item) => {
      itemCount += item.quantity;
      const lineSubtotal = item.unitPrice * item.quantity;
      const lineDiscount = item.discount || 0;
      subtotal += lineSubtotal;
      discountTotal += lineDiscount;
    });

    const netBeforeTax = Math.max(0, subtotal - discountTotal);
    const taxRate = (shopSettings.taxRatePercent || 0) / 100;
    const taxAmount = +(netBeforeTax * taxRate).toFixed(2);
    const grandTotal = +(netBeforeTax + taxAmount).toFixed(2);

    return {
      itemCount,
      subtotal: +subtotal.toFixed(2),
      discountTotal: +discountTotal.toFixed(2),
      taxAmount,
      grandTotal
    };
  }, [cart, shopSettings.taxRatePercent]);

  // Product Catalog Models & Custom Brands
  const addCustomBrand = (brandName: string): string => {
    const clean = brandName.trim();
    if (!clean) return '';
    const existing = customBrands.find((b) => b.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    setCustomBrands((prev) => [...prev, clean]);
    return clean;
  };

  const addProductModel = (modelData: Omit<ProductModel, 'id' | 'createdAt'>): ProductModel => {
    const cleanBrand = addCustomBrand(modelData.brand) || modelData.brand.trim();
    const newModel: ProductModel = {
      ...modelData,
      brand: cleanBrand,
      modelName: modelData.modelName.trim(),
      variant: modelData.variant.trim(),
      color: modelData.color.trim(),
      id: `MOD-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setProductModels((prev) => [newModel, ...prev]);
    logActivity({
      module: 'Inventory',
      action: 'Added Phone Model',
      referenceId: newModel.id,
      summary: `Added catalog model ${newModel.brand} ${newModel.modelName} (${newModel.variant})`
    });
    return newModel;
  };

  const appendPriceChanges = (
    changes: Array<Omit<PriceChangeLogEntry, 'id' | 'timestamp' | 'date' | 'changedByName'>>
  ) => {
    const validChanges = changes.filter((c) => c.oldPrice !== c.newPrice);
    if (validChanges.length === 0) return;
    const now = new Date();
    const actorName = currentUser?.name || 'Store Admin';
    const entries: PriceChangeLogEntry[] = validChanges.map((c, idx) => ({
      ...c,
      id: `PRC-${now.getTime()}-${idx}-${Math.floor(Math.random() * 100)}`,
      timestamp: now.toISOString(),
      date: now.toISOString().split('T')[0],
      changedByName: actorName
    }));
    setPriceChangeLogs((prev) => [...entries, ...prev]);
  };

  const updateProductModel = (id: string, updates: Partial<ProductModel>) => {
    if (updates.brand) {
      addCustomBrand(updates.brand);
    }
    const existing = productModels.find((m) => m.id === id);
    setProductModels((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates } : m))
    );
    if (existing) {
      const itemName = `${updates.brand || existing.brand} ${updates.modelName || existing.modelName}${
        updates.variant || existing.variant ? ` (${updates.variant || existing.variant})` : ''
      }`;
      const priceDiffs: Array<Omit<PriceChangeLogEntry, 'id' | 'timestamp' | 'date' | 'changedByName'>> = [];
      if (
        updates.defaultPurchaseCost !== undefined &&
        (existing.defaultPurchaseCost ?? 0) !== updates.defaultPurchaseCost
      ) {
        priceDiffs.push({
          itemType: 'model',
          itemId: id,
          itemName,
          productCategory: updates.productCategory || existing.productCategory || 'mobile_phone',
          fieldChanged: 'Purchase Cost',
          oldPrice: existing.defaultPurchaseCost ?? 0,
          newPrice: updates.defaultPurchaseCost
        });
      }
      if (
        updates.defaultWholesalePrice !== undefined &&
        (existing.defaultWholesalePrice ?? 0) !== updates.defaultWholesalePrice
      ) {
        priceDiffs.push({
          itemType: 'model',
          itemId: id,
          itemName,
          productCategory: updates.productCategory || existing.productCategory || 'mobile_phone',
          fieldChanged: 'Wholesale Price',
          oldPrice: existing.defaultWholesalePrice ?? 0,
          newPrice: updates.defaultWholesalePrice
        });
      }
      if (
        updates.defaultSellingPrice !== undefined &&
        (existing.defaultSellingPrice ?? 0) !== updates.defaultSellingPrice
      ) {
        priceDiffs.push({
          itemType: 'model',
          itemId: id,
          itemName,
          productCategory: updates.productCategory || existing.productCategory || 'mobile_phone',
          fieldChanged: 'Retail / Selling Price',
          oldPrice: existing.defaultSellingPrice ?? 0,
          newPrice: updates.defaultSellingPrice
        });
      }
      appendPriceChanges(priceDiffs);
      logActivity({
        module: 'Inventory',
        action: 'Updated Phone Model',
        referenceId: id,
        summary: `Updated model ${updates.brand || existing.brand} ${updates.modelName || existing.modelName}`
      });
    }
  };

  const deleteProductModel = (id: string) => {
    const existing = productModels.find((m) => m.id === id);
    setProductModels((prev) => prev.filter((m) => m.id !== id));
    if (existing) {
      logActivity({
        module: 'Inventory',
        action: 'Deleted Phone Model',
        referenceId: id,
        summary: `Deleted model ${existing.brand} ${existing.modelName}`
      });
    }
  };

  const triggerStockArrivalAlerts = (
    arrivedItems: ArrivedStockDescriptor[],
    source: StockArrivalAlertItem['arrivedSource']
  ) => {
    if (arrivedItems.length === 0) return;
    const matches = findMatchingDemandsForArrivedBatch(
      demandEntriesRef.current,
      arrivedItems,
      source
    );
    if (matches.length === 0) return;

    const matchByDemandId = new Map(matches.map((m) => [m.demandId, m]));
    setDemandEntries((prev) =>
      prev.map((d) => {
        const m = matchByDemandId.get(d.id);
        return m
          ? {
              ...d,
              lastMatchedItemName: m.arrivedItemName,
              lastMatchedQty: m.arrivedQty,
              lastMatchedAt: m.arrivedAt
            }
          : d;
      })
    );

    setStockArrivalAlerts((prev) => {
      const filteredPrev = prev.filter((a) => !matchByDemandId.has(a.demandId));
      return [...matches, ...filteredPrev];
    });
    setIsArrivalAlertModalOpen(true);
  };

  // Devices
  const addDevice = (deviceData: Omit<DeviceItem, 'id'>): DeviceItem => {
    const nextNum = 1000 + devices.length + 1;
    const newId = `DEV-${nextNum}`;
    const newDevice: DeviceItem = {
      ...deviceData,
      id: newId,
      barcode: deviceData.barcode || deviceData.imei1 || newId
    };
    setDevices((prev) => [newDevice, ...prev]);
    if (newDevice.status === 'In Stock') {
      triggerStockArrivalAlerts(
        [
          {
            name: `${newDevice.brand} ${newDevice.modelName}${newDevice.variant ? ` (${newDevice.variant})` : ''}`,
            brand: newDevice.brand,
            modelName: newDevice.modelName,
            variant: newDevice.variant,
            category: resolveDeviceCategory(newDevice),
            isUsed: isUsedPhoneDevice(newDevice),
            quantity: 1,
            unitPrice: newDevice.sellingPrice
          }
        ],
        'Inventory Stock-In'
      );
    }
    return newDevice;
  };

  const bulkAddDevices = (devicesList: Array<Omit<DeviceItem, 'id'>>) => {
    const created: DeviceItem[] = devicesList.map((d, index) => {
      const nextNum = 1000 + devices.length + index + 1;
      const newId = `DEV-${nextNum}`;
      return {
        ...d,
        id: newId,
        barcode: d.barcode || d.imei1 || newId
      };
    });
    setDevices((prev) => [...created, ...prev]);
    const arrivedDevices: ArrivedStockDescriptor[] = created
      .filter((d) => d.status === 'In Stock')
      .map((d) => ({
        name: `${d.brand} ${d.modelName}${d.variant ? ` (${d.variant})` : ''}`,
        brand: d.brand,
        modelName: d.modelName,
        variant: d.variant,
        category: resolveDeviceCategory(d),
        isUsed: isUsedPhoneDevice(d),
        quantity: 1,
        unitPrice: d.sellingPrice
      }));
    if (arrivedDevices.length > 0) {
      triggerStockArrivalAlerts(arrivedDevices, 'Inventory Stock-In');
    }
  };

  const updateDevice = (id: string, updates: Partial<DeviceItem>) => {
    const existing = devices.find((d) => d.id === id);
    setDevices((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...updates } : d))
    );
    if (existing) {
      const itemName = `${existing.brand} ${existing.modelName} (${existing.imei1 || existing.chassisNumber || existing.id})`;
      const priceDiffs: Array<Omit<PriceChangeLogEntry, 'id' | 'timestamp' | 'date' | 'changedByName'>> = [];
      if (updates.purchaseCost !== undefined && existing.purchaseCost !== updates.purchaseCost) {
        priceDiffs.push({
          itemType: 'device',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'mobile_phone',
          fieldChanged: 'Purchase Cost',
          oldPrice: existing.purchaseCost,
          newPrice: updates.purchaseCost
        });
      }
      if (
        updates.wholesalePrice !== undefined &&
        (existing.wholesalePrice ?? 0) !== updates.wholesalePrice
      ) {
        priceDiffs.push({
          itemType: 'device',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'mobile_phone',
          fieldChanged: 'Wholesale Price',
          oldPrice: existing.wholesalePrice ?? 0,
          newPrice: updates.wholesalePrice
        });
      }
      if (updates.sellingPrice !== undefined && existing.sellingPrice !== updates.sellingPrice) {
        priceDiffs.push({
          itemType: 'device',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'mobile_phone',
          fieldChanged: 'Retail / Selling Price',
          oldPrice: existing.sellingPrice,
          newPrice: updates.sellingPrice
        });
      }
      appendPriceChanges(priceDiffs);
    }
  };

  const deleteDevice = (id: string) => {
    const existing = devices.find((d) => d.id === id);
    setDevices((prev) => prev.filter((d) => d.id !== id));
    if (existing) {
      logActivity({
        module: 'Inventory',
        action: 'Deleted Device IMEI',
        referenceId: existing.imei1,
        summary: `Deleted ${existing.brand} ${existing.modelName} (IMEI: ${existing.imei1})`
      });
    }
  };

  // Accessories
  const addAccessory = (accData: Omit<AccessoryItem, 'id'>): AccessoryItem => {
    const nextNum = 200 + accessories.length + 1;
    const newId = `ACC-${nextNum}`;
    const newAcc: AccessoryItem = { ...accData, id: newId };
    setAccessories((prev) => [newAcc, ...prev]);
    if (newAcc.stockQuantity > 0) {
      triggerStockArrivalAlerts(
        [
          {
            name: newAcc.name,
            brand: newAcc.brand,
            modelName: newAcc.name,
            variant: newAcc.compatibleModels,
            category: resolveAccessoryCategory(newAcc),
            accessoryCategory: newAcc.category,
            quantity: newAcc.stockQuantity,
            unitPrice: newAcc.retailPrice
          }
        ],
        'Accessories Stock-In'
      );
    }
    return newAcc;
  };

  const updateAccessory = (id: string, updates: Partial<AccessoryItem>) => {
    const existing = accessories.find((a) => a.id === id);
    setAccessories((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updates } : a))
    );
    if (existing) {
      if (
        updates.stockQuantity !== undefined &&
        updates.stockQuantity > existing.stockQuantity
      ) {
        const addedQty = updates.stockQuantity - existing.stockQuantity;
        const merged = { ...existing, ...updates };
        triggerStockArrivalAlerts(
          [
            {
              name: merged.name,
              brand: merged.brand,
              modelName: merged.name,
              variant: merged.compatibleModels,
              category: resolveAccessoryCategory(merged),
              accessoryCategory: merged.category,
              quantity: addedQty,
              unitPrice: merged.retailPrice
            }
          ],
          'Accessories Stock-In'
        );
      }
      const itemName = `${existing.brand} ${existing.name}`;
      const priceDiffs: Array<Omit<PriceChangeLogEntry, 'id' | 'timestamp' | 'date' | 'changedByName'>> = [];
      if (updates.costPrice !== undefined && existing.costPrice !== updates.costPrice) {
        priceDiffs.push({
          itemType: 'accessory',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'accessory',
          fieldChanged: 'Purchase Cost',
          oldPrice: existing.costPrice,
          newPrice: updates.costPrice
        });
      }
      if (
        updates.wholesalePrice !== undefined &&
        (existing.wholesalePrice ?? 0) !== updates.wholesalePrice
      ) {
        priceDiffs.push({
          itemType: 'accessory',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'accessory',
          fieldChanged: 'Wholesale Price',
          oldPrice: existing.wholesalePrice ?? 0,
          newPrice: updates.wholesalePrice
        });
      }
      if (updates.retailPrice !== undefined && existing.retailPrice !== updates.retailPrice) {
        priceDiffs.push({
          itemType: 'accessory',
          itemId: id,
          itemName,
          productCategory: existing.productCategory || 'accessory',
          fieldChanged: 'Retail / Selling Price',
          oldPrice: existing.retailPrice,
          newPrice: updates.retailPrice
        });
      }
      appendPriceChanges(priceDiffs);
    }
  };

  const adjustAccessoryStock = (id: string, delta: number) => {
    const existing = accessories.find((a) => a.id === id);
    setAccessories((prev) =>
      prev.map((a) => {
        if (a.id === id) {
          const newQty = Math.max(0, a.stockQuantity + delta);
          return { ...a, stockQuantity: newQty };
        }
        return a;
      })
    );
    if (existing && delta > 0) {
      triggerStockArrivalAlerts(
        [
          {
            name: existing.name,
            brand: existing.brand,
            modelName: existing.name,
            variant: existing.compatibleModels,
            category: resolveAccessoryCategory(existing),
            accessoryCategory: existing.category,
            quantity: delta,
            unitPrice: existing.retailPrice
          }
        ],
        'Accessories Stock-In'
      );
    }
  };

  const deleteAccessory = (id: string) => {
    setAccessories((prev) => prev.filter((a) => a.id !== id));
  };

  // Suppliers
  const addSupplier = (supData: Omit<Supplier, 'id'>): Supplier => {
    const newId = `SUP-${Date.now().toString().slice(-5)}-${(suppliers.length + 1).toString().padStart(2, '0')}`;
    const opening = +(supData.openingBalance || 0);
    const newSup: Supplier = {
      ...supData,
      id: newId,
      partyRole: supData.partyRole || 'supplier',
      openingBalance: opening,
      pendingBalance: supData.pendingBalance ?? opening
    };
    setSuppliers((prev) => [...prev, newSup]);

    if (opening !== 0) {
      const entryId = `LED-S-${Date.now()}`;
      setSupplierLedgers((prev) => [
        {
          id: entryId,
          partyType: 'supplier',
          partyId: newId,
          partyName: supData.name,
          date: new Date().toISOString().split('T')[0],
          type: opening > 0 ? 'sale' : 'purchase',
          amount: Math.abs(opening),
          balanceAfter: opening,
          description: 'Opening Balance',
          paymentMode: 'Opening',
          ...getCreatorMeta()
        },
        ...prev
      ]);
    }

    return newSup;
  };

  // Shared helper: chronological signed delta for running balance recalculation (Unified: Receivables - Payables)
  const getSignedLedgerDelta = (
    entry: LedgerEntry,
    _partyType?: 'customer' | 'supplier'
  ): number => getUnifiedLedgerDelta(entry);

  // Recalculates balanceAfter chronologically for a single party and returns updated list + final balance
  const recomputePartyLedgers = (
    allLedgers: LedgerEntry[],
    partyId: string,
    _partyType?: 'customer' | 'supplier'
  ): { updatedLedgers: LedgerEntry[]; finalBalance: number } =>
    recomputePartyLedgersPure(allLedgers, partyId);

  // Finds and reverses a single Cash/Bank transaction linked to a ledger entry
  const reverseCashBankForEntry = (entry: LedgerEntry, partyNameFallback?: string) => {
    const matchedTx =
      (entry.linkedCashBankTxId &&
        cashBankTransactions.find((tx) => tx.id === entry.linkedCashBankTxId)) ||
      cashBankTransactions.find((tx) => tx.reference === entry.id) ||
      (entry.referenceNumber &&
        cashBankTransactions.find(
          (tx) =>
            tx.reference === entry.referenceNumber &&
            tx.partyName === (partyNameFallback || entry.partyName) &&
            Math.abs(tx.amount - entry.amount) < 0.01
        )) ||
      cashBankTransactions.find(
        (tx) =>
          tx.partyName === (partyNameFallback || entry.partyName) &&
          tx.date === entry.date &&
          Math.abs(tx.amount - entry.amount) < 0.01 &&
          ((entry.type === 'payment_in' && tx.type === 'in') ||
            (entry.type === 'payment_out' && tx.type === 'out'))
      );

    if (!matchedTx) return;

    setCashBankTransactions((prev) => prev.filter((tx) => tx.id !== matchedTx.id));
    if (matchedTx.accountType === 'bank' && matchedTx.bankName) {
      setBankAccounts((prev) =>
        prev.map((b) => {
          if (b.accountName.toLowerCase() === matchedTx.bankName?.toLowerCase()) {
            return {
              ...b,
              currentBalance:
                matchedTx.type === 'in'
                  ? b.currentBalance - matchedTx.amount
                  : b.currentBalance + matchedTx.amount
            };
          }
          return b;
        })
      );
    }
  };

  const updateSupplier = (id: string, updates: Partial<Supplier>) => {
    const existing = suppliers.find((s) => s.id === id);
    if (!existing) return;

    const newName = updates.name !== undefined ? updates.name.trim() || existing.name : existing.name;
    const nameChanged = newName !== existing.name;
    const hasOpeningUpdate = updates.openingBalance !== undefined;
    const newOpening = hasOpeningUpdate
      ? +(updates.openingBalance || 0)
      : existing.openingBalance || 0;

    let nextLedgers = supplierLedgers.map((l) =>
      l.partyId === id && nameChanged ? { ...l, partyName: newName } : l
    );

    if (hasOpeningUpdate) {
      const openingIdx = nextLedgers.findIndex(
        (l) => l.partyId === id && l.paymentMode === 'Opening'
      );
      if (newOpening === 0) {
        if (openingIdx !== -1) {
          nextLedgers = nextLedgers.filter((_, idx) => idx !== openingIdx);
        }
      } else if (openingIdx !== -1) {
        nextLedgers = nextLedgers.map((l, idx) =>
          idx === openingIdx
            ? {
                ...l,
                partyName: newName,
                type: newOpening > 0 ? 'sale' : 'purchase',
                amount: Math.abs(newOpening)
              }
            : l
        );
      } else {
        const openingEntry: LedgerEntry = {
          id: `LED-S-OPEN-${Date.now()}`,
          partyType: 'supplier',
          partyId: id,
          partyName: newName,
          date: new Date().toISOString().split('T')[0],
          type: newOpening > 0 ? 'sale' : 'purchase',
          amount: Math.abs(newOpening),
          balanceAfter: newOpening,
          description: 'Opening Balance',
          paymentMode: 'Opening',
          ...getCreatorMeta()
        };
        nextLedgers = [...nextLedgers, openingEntry];
      }
    }

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      nextLedgers,
      id,
      'supplier'
    );
    setSupplierLedgers(updatedLedgers);

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              ...updates,
              name: newName,
              openingBalance: hasOpeningUpdate ? newOpening : s.openingBalance,
              pendingBalance: hasOpeningUpdate ? finalBalance : s.pendingBalance
            }
          : s
      )
    );

    if (nameChanged) {
      setPurchaseBills((prev) =>
        prev.map((b) => (b.supplierId === id ? { ...b, supplierName: newName } : b))
      );
      setDevices((prev) =>
        prev.map((d) => (d.supplierId === id ? { ...d, supplierName: newName } : d))
      );
      setPurchaseReturns((prev) =>
        prev.map((pr) => (pr.supplierId === id ? { ...pr, supplierName: newName } : pr))
      );
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.partyType === 'supplier' && inv.partyId === id
            ? { ...inv, customerName: newName }
            : inv
        )
      );
      setSaleReturns((prev) =>
        prev.map((sr) =>
          sr.partyType === 'supplier' && sr.partyId === id
            ? { ...sr, customerName: newName }
            : sr
        )
      );
      setCashBankTransactions((prev) =>
        prev.map((tx) =>
          tx.partyName === existing.name ? { ...tx, partyName: newName } : tx
        )
      );
    }

    logActivity({
      module: 'Suppliers Khata',
      action: 'Updated Supplier Profile',
      referenceId: id,
      summary: `Updated supplier profile for ${newName}`
    });
  };

  const deleteSupplier = (id: string) => {
    const existing = suppliers.find((s) => s.id === id);
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    setSupplierLedgers((prev) => prev.filter((l) => l.partyId !== id));
    // Clean dangling party references on invoices/returns & devices without breaking historical records
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.partyType === 'supplier' && inv.partyId === id
          ? { ...inv, partyType: 'walkin', partyId: undefined }
          : inv
      )
    );
    setSaleReturns((prev) =>
      prev.map((sr) =>
        sr.partyType === 'supplier' && sr.partyId === id
          ? { ...sr, partyType: 'walkin', partyId: undefined }
          : sr
      )
    );
    setDevices((prev) =>
      prev.map((d) => (d.supplierId === id ? { ...d, supplierId: '' } : d))
    );
    if (existing) {
      logActivity({
        module: 'Suppliers Khata',
        action: 'Deleted Supplier Profile',
        referenceId: id,
        summary: `Deleted supplier ${existing.name} and linked ledger entries`
      });
    }
  };

  const resolvePaymentAccount = (
    paymentMode?: string,
    explicitBankName?: string
  ): { accountType: 'cash' | 'bank'; bankName?: string } => {
    const mode = (paymentMode || 'Cash in Hand').trim();
    const lower = mode.toLowerCase();
    const isCashInHand =
      lower === 'cash' || lower === 'cash in hand' || lower.startsWith('cash (');
    if (isCashInHand) {
      return { accountType: 'cash', bankName: undefined };
    }
    if (explicitBankName && explicitBankName.trim()) {
      return { accountType: 'bank', bankName: explicitBankName.trim() };
    }
    if (lower.includes('jazzcash')) {
      return { accountType: 'bank', bankName: 'JazzCash' };
    }
    if (lower.includes('easypaisa')) {
      return { accountType: 'bank', bankName: 'EasyPaisa' };
    }
    if (lower.includes('cheque')) {
      return { accountType: 'bank', bankName: 'Cheque' };
    }
    return { accountType: 'bank', bankName: mode || 'Bank Transfer' };
  };

  const getLockedPeriodForDate = (dateStr?: string): AccountingPeriodLock | null => {
    if (!dateStr || dateStr.length < 7) return null;
    const monthKey = dateStr.slice(0, 7);
    return lockedPeriods.find((lp) => lp.month === monthKey) || null;
  };

  const lockAccountingPeriod: InventoryContextType['lockAccountingPeriod'] = (month, note) => {
    const cleanMonth = month.trim().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
      return { ok: false, error: 'Select a valid YYYY-MM accounting month.' };
    }
    if (lockedPeriods.some((lp) => lp.month === cleanMonth)) {
      return { ok: false, error: `${formatPeriodMonthLabel(cleanMonth)} is already locked.` };
    }
    const actor = currentUser || staffUsers[0];
    const newLock: AccountingPeriodLock = {
      month: cleanMonth,
      lockedAt: new Date().toISOString(),
      lockedByUserId: actor?.id,
      lockedByName: actor?.name || 'Store Admin',
      note: note?.trim() || undefined
    };
    setLockedPeriods((prev) =>
      [newLock, ...prev].sort((a, b) => b.month.localeCompare(a.month))
    );
    logActivity({
      module: 'Period Lock',
      action: 'Locked Accounting Period',
      referenceId: cleanMonth,
      summary: `Locked fiscal period ${formatPeriodMonthLabel(cleanMonth)}${note?.trim() ? ` (${note.trim()})` : ''}`
    });
    return { ok: true, lock: newLock };
  };

  const unlockAccountingPeriod: InventoryContextType['unlockAccountingPeriod'] = (month) => {
    const cleanMonth = month.trim().slice(0, 7);
    const existing = lockedPeriods.find((lp) => lp.month === cleanMonth);
    if (!existing) {
      return { ok: false, error: 'Accounting period lock not found.' };
    }
    setLockedPeriods((prev) => prev.filter((lp) => lp.month !== cleanMonth));
    logActivity({
      module: 'Period Lock',
      action: 'Unlocked Accounting Period',
      referenceId: cleanMonth,
      summary: `Unlocked fiscal period ${formatPeriodMonthLabel(cleanMonth)}`
    });
    return { ok: true };
  };

  const setPartyDueDate: InventoryContextType['setPartyDueDate'] = (
    partyType,
    partyId,
    nextDueDate,
    promiseNote
  ) => {
    const cleanDue = nextDueDate?.trim() || undefined;
    const cleanNote = promiseNote?.trim() || undefined;
    if (partyType === 'customer') {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === partyId ? { ...c, nextDueDate: cleanDue, promiseNote: cleanNote } : c
        )
      );
    } else {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === partyId ? { ...s, nextDueDate: cleanDue, promiseNote: cleanNote } : s
        )
      );
    }
  };

  const addSupplierLedgerEntry = (
    supplierId: string,
    entryData: Omit<LedgerEntry, 'id'>,
    options?: { bankName?: string }
  ): LedgerEntry | null => {
    if (getLockedPeriodForDate(entryData.date)) return null;
    const entryId = `LED-S-${Date.now()}`;
    const targetSup = suppliers.find((s) => s.id === supplierId);
    if (!targetSup) return null;

    // Auto record into Cash / Bank Book for cash/bank movement
    let linkedCashBankTxId: string | undefined;
    if (entryData.type === 'payment_out') {
      const resolved = resolvePaymentAccount(entryData.paymentMode, options?.bankName);
      linkedCashBankTxId = addCashBankTransaction({
        date: entryData.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: 'out',
        amount: entryData.amount,
        category: 'supplier_payment',
        description: `Payment Out to Supplier: ${targetSup.name} (${entryData.paymentMode || 'Cash in Hand'})`,
        partyName: targetSup.name,
        reference: entryData.referenceNumber || entryId
      });
    } else if (entryData.type === 'payment_in') {
      const resolved = resolvePaymentAccount(entryData.paymentMode, options?.bankName);
      linkedCashBankTxId = addCashBankTransaction({
        date: entryData.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: 'in',
        amount: entryData.amount,
        category: 'sale',
        description: `Payment In from Supplier/Dealer: ${targetSup.name} (${entryData.paymentMode || 'Cash in Hand'})`,
        partyName: targetSup.name,
        reference: entryData.referenceNumber || entryId
      });
    }

    // Unified Net Balance: + = You Will Get (Receivable), - = You Will Give (Payable)
    let newBalance = targetSup.pendingBalance;
    if (
      entryData.type === 'sale' ||
      entryData.type === 'payment_out' ||
      entryData.type === 'purchase_return'
    ) {
      newBalance += entryData.amount;
    } else if (
      entryData.type === 'purchase' ||
      entryData.type === 'payment_in' ||
      entryData.type === 'sale_return'
    ) {
      newBalance -= entryData.amount;
    }

    const newEntry: LedgerEntry = {
      ...entryData,
      id: entryId,
      balanceAfter: newBalance,
      linkedCashBankTxId,
      ...getCreatorMeta()
    };

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      [newEntry, ...supplierLedgers],
      supplierId,
      'supplier'
    );
    setSupplierLedgers(updatedLedgers);
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === supplierId
          ? {
              ...s,
              pendingBalance: finalBalance,
              totalPurchases:
                entryData.type === 'purchase'
                  ? s.totalPurchases + entryData.amount
                  : s.totalPurchases
            }
          : s
      )
    );

    logActivity({
      module: 'Suppliers Khata',
      action:
        entryData.type === 'payment_in'
          ? 'Supplier Payment In'
          : entryData.type === 'payment_out'
          ? 'Supplier Payment Out'
          : 'Supplier Ledger Entry',
      referenceId: entryData.referenceNumber || entryId,
      summary: `${entryData.type === 'payment_in' ? 'Received from' : 'Paid/Recorded for'} ${targetSup.name} (${entryData.paymentMode || 'Cash'})`,
      amount: entryData.amount
    });

    return { ...newEntry, balanceAfter: finalBalance };
  };

  const updateSupplierLedgerEntry: InventoryContextType['updateSupplierLedgerEntry'] = (
    supplierId,
    entryId,
    updates,
    options
  ) => {
    const targetSup = suppliers.find((s) => s.id === supplierId);
    const existing = supplierLedgers.find((e) => e.id === entryId && e.partyId === supplierId);
    if (!targetSup || !existing) {
      return { ok: false, error: 'Ledger entry not found.' };
    }
    const existingLock = getLockedPeriodForDate(existing.date);
    const nextLock = getLockedPeriodForDate(updates.date);
    if (existingLock || nextLock) {
      const m = (existingLock || nextLock)!.month;
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(m)} (${m}) is locked. Unlock it in Settings -> Fiscal Period Lock to modify.`
      };
    }

    const cleanAmount = Math.max(0.01, +Number(updates.amount).toFixed(2));
    const isOpening = existing.paymentMode === 'Opening';
    let nextLinkedTxId = existing.linkedCashBankTxId;

    if (!isOpening && (existing.type === 'payment_in' || existing.type === 'payment_out')) {
      reverseCashBankForEntry(existing, targetSup.name);
      const resolved = resolvePaymentAccount(updates.paymentMode, options?.bankName);
      nextLinkedTxId = addCashBankTransaction({
        date: updates.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: existing.type === 'payment_in' ? 'in' : 'out',
        amount: cleanAmount,
        category: existing.type === 'payment_in' ? 'sale' : 'supplier_payment',
        description:
          updates.description.trim() ||
          `${existing.type === 'payment_in' ? 'Payment In from' : 'Payment Out to'} ${targetSup.name} (${updates.paymentMode})`,
        partyName: targetSup.name,
        reference: updates.referenceNumber?.trim() || existing.id
      });
    }

    const updatedList = supplierLedgers.map((e) =>
      e.id === entryId
        ? {
            ...e,
            amount: cleanAmount,
            date: updates.date,
            paymentMode: isOpening ? 'Opening' : updates.paymentMode,
            description: updates.description.trim() || e.description,
            referenceNumber:
              updates.referenceNumber !== undefined
                ? updates.referenceNumber.trim() || undefined
                : e.referenceNumber,
            linkedCashBankTxId: nextLinkedTxId
          }
        : e
    );

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      updatedList,
      supplierId,
      'supplier'
    );
    setSupplierLedgers(updatedLedgers);

    const amountDiff = cleanAmount - existing.amount;
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === supplierId
          ? {
              ...s,
              pendingBalance: finalBalance,
              openingBalance: isOpening
                ? existing.type === 'sale' ||
                  existing.type === 'payment_out' ||
                  existing.type === 'purchase_return' ||
                  existing.type === 'adjustment'
                  ? cleanAmount
                  : -cleanAmount
                : s.openingBalance,
              totalPurchases:
                !isOpening && existing.type === 'purchase'
                  ? Math.max(0, s.totalPurchases + amountDiff)
                  : s.totalPurchases
            }
          : s
      )
    );

    logActivity({
      module: 'Suppliers Khata',
      action: 'Edited Supplier Ledger Entry',
      referenceId: entryId,
      summary: `Edited ledger entry for ${targetSup.name}: ${updates.description || existing.description}`,
      amount: cleanAmount
    });

    return { ok: true };
  };

  // Customers & Khata (Vyapar)
  const addCustomer = (custData: Omit<Customer, 'id'>): Customer => {
    const newId = `CUST-${Date.now().toString().slice(-5)}-${(customers.length + 1).toString().padStart(3, '0')}`;
    const opening = +(custData.openingBalance || 0);
    const newCust: Customer = {
      ...custData,
      id: newId,
      partyRole: custData.partyRole || 'customer',
      openingBalance: opening,
      currentBalance: custData.currentBalance ?? opening
    };
    setCustomers((prev) => [...prev, newCust]);

    if (opening !== 0) {
      const entryId = `LED-C-${Date.now()}`;
      setCustomerLedgers((prev) => [
        {
          id: entryId,
          partyType: 'customer',
          partyId: newId,
          partyName: custData.name,
          date: new Date().toISOString().split('T')[0],
          type: opening > 0 ? 'sale' : 'payment_in',
          amount: Math.abs(opening),
          balanceAfter: opening,
          description: 'Opening Ledger Balance',
          paymentMode: 'Opening',
          ...getCreatorMeta()
        },
        ...prev
      ]);
    }

    return newCust;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    const existing = customers.find((c) => c.id === id);
    if (!existing) return;

    const newName = updates.name !== undefined ? updates.name.trim() || existing.name : existing.name;
    const nameChanged = newName !== existing.name;
    const hasOpeningUpdate = updates.openingBalance !== undefined;
    const newOpening = hasOpeningUpdate ? +(updates.openingBalance || 0) : existing.openingBalance;

    let nextLedgers = customerLedgers.map((l) =>
      l.partyId === id && nameChanged ? { ...l, partyName: newName } : l
    );

    if (hasOpeningUpdate) {
      const openingIdx = nextLedgers.findIndex(
        (l) => l.partyId === id && l.paymentMode === 'Opening'
      );
      if (newOpening === 0) {
        if (openingIdx !== -1) {
          nextLedgers = nextLedgers.filter((_, idx) => idx !== openingIdx);
        }
      } else if (openingIdx !== -1) {
        nextLedgers = nextLedgers.map((l, idx) =>
          idx === openingIdx
            ? {
                ...l,
                partyName: newName,
                type: newOpening > 0 ? 'sale' : 'payment_in',
                amount: Math.abs(newOpening)
              }
            : l
        );
      } else {
        const openingEntry: LedgerEntry = {
          id: `LED-C-OPEN-${Date.now()}`,
          partyType: 'customer',
          partyId: id,
          partyName: newName,
          date: existing.createdAt || new Date().toISOString().split('T')[0],
          type: newOpening > 0 ? 'sale' : 'payment_in',
          amount: Math.abs(newOpening),
          balanceAfter: newOpening,
          description: 'Opening Ledger Balance',
          paymentMode: 'Opening'
        };
        nextLedgers = [...nextLedgers, openingEntry];
      }
    }

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      nextLedgers,
      id,
      'customer'
    );
    setCustomerLedgers(updatedLedgers);

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              ...updates,
              name: newName,
              openingBalance: hasOpeningUpdate ? newOpening : c.openingBalance,
              currentBalance: hasOpeningUpdate ? finalBalance : c.currentBalance
            }
          : c
      )
    );

    if (nameChanged) {
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.partyType === 'customer' && inv.partyId === id
            ? { ...inv, customerName: newName }
            : inv
        )
      );
      setSaleReturns((prev) =>
        prev.map((sr) =>
          sr.partyType === 'customer' && sr.partyId === id
            ? { ...sr, customerName: newName }
            : sr
        )
      );
      setCashBankTransactions((prev) =>
        prev.map((tx) =>
          tx.partyName === existing.name ? { ...tx, partyName: newName } : tx
        )
      );
    }

    logActivity({
      module: 'Customers Khata',
      action: 'Updated Customer Profile',
      referenceId: id,
      summary: `Updated customer profile for ${newName}`
    });
  };

  const deleteCustomer = (id: string) => {
    const existing = customers.find((c) => c.id === id);
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    setCustomerLedgers((prev) => prev.filter((l) => l.partyId !== id));
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.partyType === 'customer' && inv.partyId === id
          ? { ...inv, partyType: 'walkin', partyId: undefined }
          : inv
      )
    );
    setSaleReturns((prev) =>
      prev.map((sr) =>
        sr.partyType === 'customer' && sr.partyId === id
          ? { ...sr, partyType: 'walkin', partyId: undefined }
          : sr
      )
    );
    if (existing) {
      logActivity({
        module: 'Customers Khata',
        action: 'Deleted Customer Profile',
        referenceId: id,
        summary: `Deleted customer ${existing.name} and linked ledger entries`
      });
    }
  };

  const convertPartyRole: InventoryContextType['convertPartyRole'] = (
    currentType,
    partyId,
    nextRole,
    updatedFields
  ) => {
    const cleanName = updatedFields.name.trim();
    const cleanOpening = +(updatedFields.openingBalance || 0);

    if (currentType === 'supplier' && (nextRole === 'supplier' || nextRole === 'dual')) {
      updateSupplier(partyId, {
        name: cleanName,
        phone: updatedFields.phone.trim(),
        contactPerson: updatedFields.contactPerson?.trim() || '',
        cnic: updatedFields.cnic?.trim() || undefined,
        address: updatedFields.address.trim(),
        openingBalance: cleanOpening,
        notes: updatedFields.notes?.trim() || undefined,
        partyRole: nextRole
      });
      return { newPartyType: 'supplier', newPartyId: partyId };
    }

    if (currentType === 'customer' && nextRole === 'customer') {
      updateCustomer(partyId, {
        name: cleanName,
        phone: updatedFields.phone.trim(),
        address: updatedFields.address.trim(),
        openingBalance: cleanOpening,
        notes: updatedFields.notes?.trim() || undefined,
        partyRole: 'customer',
        customerType: updatedFields.customerType || 'retail'
      });
      return { newPartyType: 'customer', newPartyId: partyId };
    }

    if (currentType === 'customer' && (nextRole === 'supplier' || nextRole === 'dual')) {
      const existingCust = customers.find((c) => c.id === partyId);
      const newSupId = `SUP-${Date.now().toString().slice(-5)}`;
      const migratedEntries = customerLedgers
        .filter((l) => l.partyId === partyId)
        .map((l) => ({
          ...l,
          partyType: 'supplier' as const,
          partyId: newSupId,
          partyName: cleanName
        }));

      const openIdx = migratedEntries.findIndex((l) => l.paymentMode === 'Opening');
      const nextSupEntries = [...migratedEntries];
      if (cleanOpening === 0) {
        if (openIdx !== -1) nextSupEntries.splice(openIdx, 1);
      } else if (openIdx !== -1) {
        nextSupEntries[openIdx] = {
          ...nextSupEntries[openIdx],
          partyName: cleanName,
          type: cleanOpening > 0 ? 'sale' : 'purchase',
          amount: Math.abs(cleanOpening)
        };
      } else {
        nextSupEntries.push({
          id: `LED-S-OPEN-${Date.now()}`,
          partyType: 'supplier',
          partyId: newSupId,
          partyName: cleanName,
          date: existingCust?.createdAt || new Date().toISOString().split('T')[0],
          type: cleanOpening > 0 ? 'sale' : 'purchase',
          amount: Math.abs(cleanOpening),
          balanceAfter: cleanOpening,
          description: 'Opening Balance',
          paymentMode: 'Opening',
          ...getCreatorMeta()
        });
      }

      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        [...nextSupEntries, ...supplierLedgers],
        newSupId,
        'supplier'
      );

      const newSup: Supplier = {
        id: newSupId,
        name: cleanName,
        contactPerson: updatedFields.contactPerson?.trim() || '',
        phone: updatedFields.phone.trim(),
        cnic: updatedFields.cnic?.trim() || undefined,
        email: existingCust?.email || '',
        address: updatedFields.address.trim(),
        openingBalance: cleanOpening,
        pendingBalance: nextSupEntries.length > 0 ? finalBalance : cleanOpening,
        totalPurchases: 0,
        notes: updatedFields.notes?.trim() || undefined,
        partyRole: nextRole
      };

      setSuppliers((prev) => [...prev, newSup]);
      setSupplierLedgers(updatedLedgers);
      setCustomers((prev) => prev.filter((c) => c.id !== partyId));
      setCustomerLedgers((prev) => prev.filter((l) => l.partyId !== partyId));
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.partyType === 'customer' && inv.partyId === partyId
            ? { ...inv, partyType: 'supplier', partyId: newSupId, customerName: cleanName }
            : inv
        )
      );
      setSaleReturns((prev) =>
        prev.map((sr) =>
          sr.partyType === 'customer' && sr.partyId === partyId
            ? { ...sr, partyType: 'supplier', partyId: newSupId, customerName: cleanName }
            : sr
        )
      );
      if (existingCust && existingCust.name !== cleanName) {
        setCashBankTransactions((prev) =>
          prev.map((tx) =>
            tx.partyName === existingCust.name ? { ...tx, partyName: cleanName } : tx
          )
        );
      }
      logActivity({
        module: 'Suppliers Khata',
        action: 'Converted Party Role',
        referenceId: newSupId,
        summary: `Converted ${cleanName} from Customer to ${nextRole === 'dual' ? 'Dual Party' : 'Supplier'}`
      });
      return { newPartyType: 'supplier', newPartyId: newSupId };
    }

    // Supplier / Dual -> Customer
    const existingSup = suppliers.find((s) => s.id === partyId);
    const newCustId = `CUST-${Date.now().toString().slice(-5)}`;
    const migratedEntries = supplierLedgers
      .filter((l) => l.partyId === partyId)
      .map((l) => ({
        ...l,
        partyType: 'customer' as const,
        partyId: newCustId,
        partyName: cleanName
      }));

    const openIdx = migratedEntries.findIndex((l) => l.paymentMode === 'Opening');
    const nextCustEntries = [...migratedEntries];
    if (cleanOpening === 0) {
      if (openIdx !== -1) nextCustEntries.splice(openIdx, 1);
    } else if (openIdx !== -1) {
      nextCustEntries[openIdx] = {
        ...nextCustEntries[openIdx],
        partyName: cleanName,
        type: cleanOpening > 0 ? 'sale' : 'payment_in',
        amount: Math.abs(cleanOpening)
      };
    } else {
      nextCustEntries.push({
        id: `LED-C-OPEN-${Date.now()}`,
        partyType: 'customer',
        partyId: newCustId,
        partyName: cleanName,
        date: new Date().toISOString().split('T')[0],
        type: cleanOpening > 0 ? 'sale' : 'payment_in',
        amount: Math.abs(cleanOpening),
        balanceAfter: cleanOpening,
        description: 'Opening Ledger Balance',
        paymentMode: 'Opening',
        ...getCreatorMeta()
      });
    }

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      [...nextCustEntries, ...customerLedgers],
      newCustId,
      'customer'
    );

    const totalSalesFromLedgers = nextCustEntries
      .filter((e) => e.type === 'sale' && e.paymentMode !== 'Opening')
      .reduce((s, e) => s + e.amount, 0);

    const newCust: Customer = {
      id: newCustId,
      name: cleanName,
      phone: updatedFields.phone.trim(),
      email: existingSup?.email || '',
      address: updatedFields.address.trim(),
      openingBalance: cleanOpening,
      currentBalance: nextCustEntries.length > 0 ? finalBalance : cleanOpening,
      totalSales: totalSalesFromLedgers,
      notes: updatedFields.notes?.trim() || undefined,
      createdAt: new Date().toISOString().split('T')[0],
      partyRole: 'customer',
      customerType: updatedFields.customerType || 'retail'
    };

    setCustomers((prev) => [...prev, newCust]);
    setCustomerLedgers(updatedLedgers);
    setSuppliers((prev) => prev.filter((s) => s.id !== partyId));
    setSupplierLedgers((prev) => prev.filter((l) => l.partyId !== partyId));
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.partyType === 'supplier' && inv.partyId === partyId
          ? { ...inv, partyType: 'customer', partyId: newCustId, customerName: cleanName }
          : inv
      )
    );
    setSaleReturns((prev) =>
      prev.map((sr) =>
        sr.partyType === 'supplier' && sr.partyId === partyId
          ? { ...sr, partyType: 'customer', partyId: newCustId, customerName: cleanName }
          : sr
      )
    );
    if (existingSup && existingSup.name !== cleanName) {
      setCashBankTransactions((prev) =>
        prev.map((tx) =>
          tx.partyName === existingSup.name ? { ...tx, partyName: cleanName } : tx
        )
      );
    }
    logActivity({
      module: 'Customers Khata',
      action: 'Converted Party Role',
      referenceId: newCustId,
      summary: `Converted ${cleanName} to Customer`
    });
    return { newPartyType: 'customer', newPartyId: newCustId };
  };

  const addCustomerLedgerEntry = (
    customerId: string,
    entryData: Omit<LedgerEntry, 'id'>,
    options?: { bankName?: string }
  ): LedgerEntry | null => {
    if (getLockedPeriodForDate(entryData.date)) return null;
    const entryId = `LED-C-${Date.now()}`;
    const targetCust = customers.find((c) => c.id === customerId);
    if (!targetCust) return null;

    // Auto record into Cash / Bank Book for both Payment In and Payment Out
    let linkedCashBankTxId: string | undefined;
    if (entryData.type === 'payment_in') {
      const resolved = resolvePaymentAccount(entryData.paymentMode, options?.bankName);
      linkedCashBankTxId = addCashBankTransaction({
        date: entryData.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: 'in',
        amount: entryData.amount,
        category: 'customer_payment',
        description: `Payment In from ${targetCust.name} (${entryData.paymentMode || 'Cash in Hand'})`,
        partyName: targetCust.name,
        reference: entryData.referenceNumber || entryId
      });
    } else if (entryData.type === 'payment_out') {
      const resolved = resolvePaymentAccount(entryData.paymentMode, options?.bankName);
      linkedCashBankTxId = addCashBankTransaction({
        date: entryData.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: 'out',
        amount: entryData.amount,
        category: 'customer_payment',
        description: `Payment Out to ${targetCust.name} (${entryData.paymentMode || 'Cash in Hand'})`,
        partyName: targetCust.name,
        reference: entryData.referenceNumber || entryId
      });
    }

    let newBalance = targetCust.currentBalance;
    if (entryData.type === 'sale' || entryData.type === 'payment_out') {
      newBalance += entryData.amount;
    } else if (entryData.type === 'payment_in') {
      newBalance -= entryData.amount;
    }

    const newEntry: LedgerEntry = {
      ...entryData,
      id: entryId,
      balanceAfter: newBalance,
      linkedCashBankTxId,
      ...getCreatorMeta()
    };

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      [newEntry, ...customerLedgers],
      customerId,
      'customer'
    );
    setCustomerLedgers(updatedLedgers);
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              currentBalance: finalBalance,
              totalSales:
                entryData.type === 'sale'
                  ? c.totalSales + entryData.amount
                  : c.totalSales
            }
          : c
      )
    );

    logActivity({
      module: 'Customers Khata',
      action:
        entryData.type === 'payment_in'
          ? 'Customer Payment In'
          : entryData.type === 'payment_out'
          ? 'Customer Payment Out'
          : 'Customer Ledger Entry',
      referenceId: entryData.referenceNumber || entryId,
      summary: `${entryData.type === 'payment_in' ? 'Received from' : 'Paid/Recorded for'} ${targetCust.name} (${entryData.paymentMode || 'Cash'})`,
      amount: entryData.amount
    });

    return { ...newEntry, balanceAfter: finalBalance };
  };

  const updateCustomerLedgerEntry: InventoryContextType['updateCustomerLedgerEntry'] = (
    customerId,
    entryId,
    updates,
    options
  ) => {
    const targetCust = customers.find((c) => c.id === customerId);
    const existing = customerLedgers.find((e) => e.id === entryId && e.partyId === customerId);
    if (!targetCust || !existing) {
      return { ok: false, error: 'Ledger entry not found.' };
    }
    const existingLock = getLockedPeriodForDate(existing.date);
    const nextLock = getLockedPeriodForDate(updates.date);
    if (existingLock || nextLock) {
      const m = (existingLock || nextLock)!.month;
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(m)} (${m}) is locked. Unlock it in Settings -> Fiscal Period Lock to modify.`
      };
    }

    const cleanAmount = Math.max(0.01, +Number(updates.amount).toFixed(2));
    const isOpening = existing.paymentMode === 'Opening';
    let nextLinkedTxId = existing.linkedCashBankTxId;

    if (!isOpening && (existing.type === 'payment_in' || existing.type === 'payment_out')) {
      reverseCashBankForEntry(existing, targetCust.name);
      const resolved = resolvePaymentAccount(updates.paymentMode, options?.bankName);
      nextLinkedTxId = addCashBankTransaction({
        date: updates.date,
        accountType: resolved.accountType,
        bankName: resolved.bankName,
        type: existing.type === 'payment_in' ? 'in' : 'out',
        amount: cleanAmount,
        category: 'customer_payment',
        description:
          updates.description.trim() ||
          `${existing.type === 'payment_in' ? 'Payment In from' : 'Payment Out to'} ${targetCust.name} (${updates.paymentMode})`,
        partyName: targetCust.name,
        reference: updates.referenceNumber?.trim() || existing.id
      });
    }

    const updatedList = customerLedgers.map((e) =>
      e.id === entryId
        ? {
            ...e,
            amount: cleanAmount,
            date: updates.date,
            paymentMode: isOpening ? 'Opening' : updates.paymentMode,
            description: updates.description.trim() || e.description,
            referenceNumber:
              updates.referenceNumber !== undefined
                ? updates.referenceNumber.trim() || undefined
                : e.referenceNumber,
            linkedCashBankTxId: nextLinkedTxId
          }
        : e
    );

    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      updatedList,
      customerId,
      'customer'
    );
    setCustomerLedgers(updatedLedgers);

    const amountDiff = cleanAmount - existing.amount;
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              currentBalance: finalBalance,
              openingBalance: isOpening
                ? existing.type === 'sale'
                  ? cleanAmount
                  : -cleanAmount
                : c.openingBalance,
              totalSales:
                !isOpening && existing.type === 'sale'
                  ? Math.max(0, c.totalSales + amountDiff)
                  : c.totalSales
            }
          : c
      )
    );

    logActivity({
      module: 'Customers Khata',
      action: 'Edited Customer Ledger Entry',
      referenceId: entryId,
      summary: `Edited ledger entry for ${targetCust.name}: ${updates.description || existing.description}`,
      amount: cleanAmount
    });

    return { ok: true };
  };

  // Cash & Bank Book Transactions
  const addCashBankTransaction = (txData: Omit<CashBankTransaction, 'id'>): string => {
    if (getLockedPeriodForDate(txData.date)) return '';
    const txId = `TX-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newTx: CashBankTransaction = {
      ...txData,
      id: txId,
      ...getCreatorMeta()
    };
    setCashBankTransactions((prev) => [newTx, ...prev]);

    // If linked to a bank account, update bank account balance
    if (txData.accountType === 'bank' && txData.bankName) {
      setBankAccounts((prev) =>
        prev.map((b) => {
          if (b.accountName.toLowerCase() === txData.bankName?.toLowerCase()) {
            return {
              ...b,
              currentBalance:
                txData.type === 'in'
                  ? b.currentBalance + txData.amount
                  : b.currentBalance - txData.amount
            };
          }
          return b;
        })
      );
    }
    return txId;
  };

  const deleteCashBankTransaction = (id: string): { ok: boolean; error?: string } => {
    const target = cashBankTransactions.find((t) => t.id === id);
    if (target) {
      const lock = getLockedPeriodForDate(target.date);
      if (lock) {
        return {
          ok: false,
          error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock to delete entries.`
        };
      }
    }
    if (target && target.accountType === 'bank' && target.bankName) {
      setBankAccounts((prev) =>
        prev.map((b) =>
          b.accountName.toLowerCase() === target.bankName?.toLowerCase()
            ? {
                ...b,
                currentBalance:
                  target.type === 'in'
                    ? b.currentBalance - target.amount
                    : b.currentBalance + target.amount
              }
            : b
        )
      );
    }
    setCashBankTransactions((prev) => prev.filter((t) => t.id !== id));
    if (target) {
      logActivity({
        module: 'Cash & Bank',
        action: 'Deleted Cash/Bank Transaction',
        referenceId: target.reference || target.id,
        summary: `Deleted ${target.type === 'in' ? 'Cash In' : 'Cash Out'} (${target.description})`,
        amount: target.amount
      });
    }
    return { ok: true };
  };

  const addBankAccount = (accData: Omit<BankAccount, 'id'>): BankAccount => {
    const newId = `BANK-${Date.now()}`;
    const newAcc: BankAccount = { ...accData, id: newId };
    setBankAccounts((prev) => [...prev, newAcc]);
    return newAcc;
  };

  const deleteBankAccount = (id: string) => {
    setBankAccounts((prev) => prev.filter((b) => b.id !== id));
  };

  // Repairs
  const addRepairTicket = (ticketData: Omit<RepairTicket, 'id'>): RepairTicket => {
    const nextNum = 1040 + repairs.length + 1;
    const newId = `REP-${nextNum}`;
    const newTicket: RepairTicket = { ...ticketData, id: newId, ...getCreatorMeta() };
    setRepairs((prev) => [newTicket, ...prev]);

    // If advance paid, record cash transaction
    if (ticketData.advancePaid && ticketData.advancePaid > 0) {
      addCashBankTransaction({
        date: ticketData.dateReceived,
        accountType: 'cash',
        type: 'in',
        amount: ticketData.advancePaid,
        category: 'repair',
        description: `Repair Advance (${ticketData.deviceModel}) - ${ticketData.customerName}`,
        partyName: ticketData.customerName,
        reference: newId
      });
    }

    logActivity({
      module: 'Repairs',
      action: 'Created Repair Ticket',
      referenceId: newId,
      summary: `Opened ticket ${newId} for ${ticketData.customerName} (${ticketData.deviceModel})`,
      amount: ticketData.estimatedCost
    });

    return newTicket;
  };

  const updateRepairTicket = (id: string, updates: Partial<RepairTicket>) => {
    setRepairs((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    );
  };

  const completeRepairTicket = (id: string, finalCost: number) => {
    const target = repairs.find((r) => r.id === id);
    const balanceRemaining = target ? Math.max(0, finalCost - target.advancePaid) : 0;
    const today = new Date().toISOString().split('T')[0];

    setRepairs((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'Completed',
              finalCost,
              dateCompleted: today
            }
          : r
      )
    );

    if (balanceRemaining > 0 && target) {
      addCashBankTransaction({
        date: today,
        accountType: 'cash',
        type: 'in',
        amount: balanceRemaining,
        category: 'repair',
        description: `Repair Settlement (${target.deviceModel}) - ${target.customerName}`,
        partyName: target.customerName,
        reference: id
      });
    }

    if (target) {
      logActivity({
        module: 'Repairs',
        action: 'Completed Repair Ticket',
        referenceId: id,
        summary: `Completed ${id} (${target.deviceModel}) for ${target.customerName}`,
        amount: finalCost
      });
    }
  };

  const deleteRepairTicket = (id: string) => {
    const target = repairs.find((r) => r.id === id);
    setRepairs((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      logActivity({
        module: 'Repairs',
        action: 'Deleted Repair Ticket',
        referenceId: id,
        summary: `Deleted repair ticket ${id} (${target.deviceModel})`
      });
    }
  };

  const deleteInvoice = (id: string): { ok: boolean; error?: string } => {
    const inv = invoices.find((i) => i.id === id || i.invoiceNumber === id);
    if (!inv) {
      setInvoices((prev) => prev.filter((i) => i.id !== id));
      return { ok: true };
    }

    const lock = getLockedPeriodForDate(inv.date);
    if (lock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock to delete this invoice.`
      };
    }

    // 1. Restock sold devices & accessories, and remove any non-sold Trade-In devices created by this invoice
    const soldDeviceIds = new Set(
      inv.items.filter((it) => it.type === 'device').map((it) => it.itemId)
    );
    const soldImeis = new Set(
      inv.items
        .flatMap((it) => [it.imei, it.chassisNumber, it.serialNumber])
        .filter(Boolean) as string[]
    );
    const tradeInCreatedIds = new Set(
      (inv.tradeInItems || []).map((ti) => ti.createdDeviceId).filter(Boolean) as string[]
    );

    if (soldDeviceIds.size > 0 || soldImeis.size > 0 || tradeInCreatedIds.size > 0) {
      setDevices((prev) =>
        prev
          .filter(
            (d) =>
              !(
                (tradeInCreatedIds.has(d.id) || d.tradeInInvoiceId === inv.invoiceNumber) &&
                d.status !== 'Sold'
              )
          )
          .map((d) =>
            soldDeviceIds.has(d.id) ||
            soldImeis.has(d.imei1) ||
            (d.chassisNumber && soldImeis.has(d.chassisNumber)) ||
            (d.serialNumber && soldImeis.has(d.serialNumber)) ||
            d.soldInvoiceId === inv.invoiceNumber
              ? { ...d, status: 'In Stock', soldDate: undefined, soldInvoiceId: undefined }
              : d
          )
      );
    }

    const soldAccs = inv.items.filter((it) => it.type === 'accessory');
    if (soldAccs.length > 0) {
      setAccessories((prev) =>
        prev.map((acc) => {
          const matched = soldAccs.filter((sa) => sa.itemId === acc.id);
          if (matched.length === 0) return acc;
          const qty = matched.reduce((s, m) => s + m.quantity, 0);
          return { ...acc, stockQuantity: acc.stockQuantity + qty };
        })
      );
    }

    // 2. Reverse linked Cash & Bank transaction(s)
    const linkedTxs = cashBankTransactions.filter(
      (tx) => tx.reference === inv.invoiceNumber || tx.reference === inv.id
    );
    if (linkedTxs.length > 0) {
      const txIds = new Set(linkedTxs.map((t) => t.id));
      setCashBankTransactions((prev) => prev.filter((t) => !txIds.has(t.id)));
      linkedTxs.forEach((matchedTx) => {
        if (matchedTx.accountType === 'bank' && matchedTx.bankName) {
          setBankAccounts((prev) =>
            prev.map((b) =>
              b.accountName.toLowerCase() === matchedTx.bankName?.toLowerCase()
                ? {
                    ...b,
                    currentBalance:
                      matchedTx.type === 'in'
                        ? b.currentBalance - matchedTx.amount
                        : b.currentBalance + matchedTx.amount
                  }
                : b
            )
          );
        }
      });
    }

    // 3. Reverse party ledger entries & recalculate party balance
    if (inv.partyType === 'supplier' && inv.partyId) {
      const remaining = supplierLedgers.filter(
        (e) => !(e.partyId === inv.partyId && e.referenceNumber === inv.invoiceNumber)
      );
      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        remaining,
        inv.partyId,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);
      setSuppliers((prev) =>
        prev.map((s) => (s.id === inv.partyId ? { ...s, pendingBalance: finalBalance } : s))
      );
    } else if (inv.partyId) {
      const remaining = customerLedgers.filter(
        (e) => !(e.partyId === inv.partyId && e.referenceNumber === inv.invoiceNumber)
      );
      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        remaining,
        inv.partyId,
        'customer'
      );
      setCustomerLedgers(updatedLedgers);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === inv.partyId
            ? {
                ...c,
                currentBalance: finalBalance,
                totalSales: Math.max(0, c.totalSales - inv.grandTotal)
              }
            : c
        )
      );
    }

    setInvoices((prev) => prev.filter((i) => i.id !== inv.id));
    logActivity({
      module: 'POS / Sales',
      action: 'Deleted Sale Invoice',
      referenceId: inv.invoiceNumber,
      summary: `Deleted Invoice #${inv.invoiceNumber} for ${inv.customerName} (stock & ledger reversed)`,
      amount: inv.grandTotal
    });
    return { ok: true };
  };

  // Purchases & Stock-In Bills (Integrated with Inventory, Cash/Bank Book & Suppliers Khata)
  const addPurchaseBill = (
    billPayload: Omit<PurchaseBill, 'id' | 'createdCashBankTxId' | 'createdSupplierLedgerEntryIds'>
  ): PurchaseBill => {
    const billId = `PUR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const nowStamp = Date.now();

    const incomingSv = billPayload.sellerVerification;
    const svPhotoCount =
      (incomingSv?.cnicFrontPhoto ? 1 : 0) +
      (incomingSv?.cnicBackPhoto ? 1 : 0) +
      (incomingSv?.customerPhoto ? 1 : 0);

    const fullUsedSellerVerification: SellerVerificationRecord | undefined =
      billPayload.stockType === 'used'
        ? {
            ...(incomingSv || {}),
            sellerName: incomingSv?.sellerName?.trim() || billPayload.supplierName,
            sellerPhone: incomingSv?.sellerPhone?.trim() || billPayload.supplierPhone || undefined,
            sellerCnic: incomingSv?.sellerCnic?.trim() || billPayload.sellerCnic || undefined,
            affidavitConfirmed: Boolean(incomingSv?.affidavitConfirmed),
            sourceType: 'used_purchase',
            hasPhotos: svPhotoCount > 0 || Boolean(incomingSv?.hasPhotos),
            photoCount: svPhotoCount > 0 ? svPhotoCount : incomingSv?.photoCount || 0
          }
        : undefined;

    const lightBillSellerVerification: SellerVerificationRecord | undefined =
      fullUsedSellerVerification
        ? {
            sellerName: fullUsedSellerVerification.sellerName,
            sellerPhone: fullUsedSellerVerification.sellerPhone,
            sellerCnic: fullUsedSellerVerification.sellerCnic,
            affidavitConfirmed: fullUsedSellerVerification.affidavitConfirmed,
            affidavitSignedName: fullUsedSellerVerification.affidavitSignedName,
            affidavitText: fullUsedSellerVerification.affidavitText,
            affidavitSignedAt: fullUsedSellerVerification.affidavitSignedAt,
            sourceType: 'used_purchase',
            hasPhotos: fullUsedSellerVerification.hasPhotos,
            photoCount: fullUsedSellerVerification.photoCount
          }
        : undefined;

    const newDevicesToAdd: DeviceItem[] = [];
    const newAccessoriesToAdd: AccessoryItem[] = [];
    const newSchemeEntriesToAdd: SchemeImeiEntry[] = [];
    const accessoryRestocks: Record<
      string,
      {
        delta: number;
        costPrice: number;
        wholesalePrice?: number;
        retailPrice: number;
        warrantyMonths?: number;
      }
    > = {};

    const updatedItems = billPayload.items.map((item, itemIdx) => {
      if (item.itemType === 'device') {
        const createdDeviceIds: string[] = [];
        const itemCategory: UnitTrackedCategory =
          item.productCategory && item.productCategory !== 'accessory'
            ? item.productCategory
            : 'mobile_phone';
        const unitEntries: PurchaseImeiEntry[] =
          item.imeiEntries && item.imeiEntries.length > 0
            ? item.imeiEntries
            : item.imeis.map((im) => ({ imei1: im }));

        // Only Mobile Phones participate in Brand Activation Scheme
        const effectiveSchemePercent =
          itemCategory === 'mobile_phone'
            ? item.schemePercent !== undefined
              ? Math.max(0, item.schemePercent)
              : billPayload.activationSchemeEnabled
              ? Math.max(0, billPayload.defaultSchemePercent ?? 4)
              : 0
            : 0;

        unitEntries.forEach((entry, imeiIdx) => {
          const devId = `DEV-${nowStamp.toString().slice(-5)}-${itemIdx}${imeiIdx}`;
          createdDeviceIds.push(devId);

          const primaryIdentifier =
            (entry.chassisNumber || entry.imei1 || entry.serialNumber || devId).trim();
          const unitChassis =
            itemCategory === 'ev_bike'
              ? (entry.chassisNumber || primaryIdentifier).trim()
              : entry.chassisNumber?.trim() || undefined;
          const unitMotor = entry.motorOrBatterySerial?.trim() || undefined;
          const unitSerial =
            itemCategory === 'home_appliance'
              ? (entry.serialNumber || primaryIdentifier).trim()
              : itemCategory === 'ev_bike'
              ? unitMotor
              : entry.serialNumber?.trim() || undefined;

          const kitNotesParts: string[] = [`Purchase Bill #${billPayload.billNumber}`];
          if (itemCategory === 'ev_bike' && unitMotor) {
            kitNotesParts.push(`Motor/Battery: ${unitMotor}`);
          }
          if (billPayload.stockType === 'used' && itemCategory === 'mobile_phone') {
            kitNotesParts.push(
              `Used Phone (${item.boxIncluded ? 'Box' : 'No Box'}, ${
                item.chargerIncluded ? 'Charger' : 'No Charger'
              })`
            );
            if (billPayload.sellerCnic) {
              kitNotesParts.push(`Seller CNIC: ${billPayload.sellerCnic}`);
            }
          }

          newDevicesToAdd.push({
            id: devId,
            productModelId: item.productModelId,
            productCategory: itemCategory,
            brand: item.brand,
            modelName: item.modelName,
            variant: item.variant,
            color: item.color,
            imei1: primaryIdentifier,
            imei2: itemCategory === 'mobile_phone' ? entry.imei2 || undefined : undefined,
            serialNumber: unitSerial,
            chassisNumber: unitChassis,
            motorOrBatterySerial: unitMotor,
            condition: item.condition,
            batteryHealth: item.batteryHealth,
            purchaseCost: item.unitCostPrice,
            wholesalePrice:
              item.suggestedWholesalePrice !== undefined && item.suggestedWholesalePrice > 0
                ? item.suggestedWholesalePrice
                : undefined,
            sellingPrice: item.suggestedRetailPrice,
            status: 'In Stock',
            supplierId: billPayload.supplierId,
            supplierName: billPayload.supplierName,
            purchaseDate: billPayload.date,
            warrantyMonths: item.warrantyMonths,
            barcode: primaryIdentifier.slice(-12),
            notes: kitNotesParts.join(' · '),
            purchaseBillId: billId,
            purchaseBillNumber: billPayload.billNumber,
            boxIncluded: item.boxIncluded,
            chargerIncluded: item.chargerIncluded,
            sellerCnic: billPayload.sellerCnic,
            sellerPhone: billPayload.supplierPhone,
            sellerVerification:
              billPayload.stockType === 'used' && itemCategory === 'mobile_phone'
                ? fullUsedSellerVerification
                : undefined
          });

          if (effectiveSchemePercent > 0 && itemCategory === 'mobile_phone') {
            const unitSchemeAmt = +((item.unitCostPrice * effectiveSchemePercent) / 100).toFixed(2);
            newSchemeEntriesToAdd.push({
              id: `SCH-${nowStamp.toString().slice(-6)}-${itemIdx}-${imeiIdx}`,
              purchaseBillId: billId,
              purchaseBillNumber: billPayload.billNumber,
              purchaseDate: billPayload.date,
              supplierId: billPayload.supplierId,
              supplierName: billPayload.supplierName,
              deviceId: devId,
              imei1: primaryIdentifier,
              imei2: entry.imei2 || undefined,
              brand: item.brand,
              modelName: item.modelName,
              variant: item.variant,
              color: item.color,
              unitCostPrice: item.unitCostPrice,
              schemePercent: effectiveSchemePercent,
              schemeAmount: unitSchemeAmt,
              status: 'pending'
            });
          }
        });

        return {
          ...item,
          productCategory: itemCategory,
          schemePercent: effectiveSchemePercent > 0 ? effectiveSchemePercent : undefined,
          createdDeviceIds
        };
      }

      // Accessory / Batch Home Appliance
      const batchProductCategory: 'accessory' | 'home_appliance' =
        item.productCategory === 'home_appliance' ? 'home_appliance' : 'accessory';

      if (item.accessoryId) {
        const existing = accessoryRestocks[item.accessoryId];
        accessoryRestocks[item.accessoryId] = {
          delta: (existing?.delta || 0) + item.quantity,
          costPrice: item.unitCostPrice,
          wholesalePrice:
            item.suggestedWholesalePrice !== undefined && item.suggestedWholesalePrice > 0
              ? item.suggestedWholesalePrice
              : existing?.wholesalePrice,
          retailPrice: item.suggestedRetailPrice,
          warrantyMonths: item.warrantyMonths
        };
        return {
          ...item,
          productCategory: batchProductCategory
        };
      }

      const accId = `ACC-${nowStamp.toString().slice(-5)}-${itemIdx}`;
      const skuBase = `${item.brand.slice(0, 3).toUpperCase()}-${item.modelName
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 5)
        .toUpperCase()}-${itemIdx + 1}`;
      newAccessoriesToAdd.push({
        id: accId,
        name: `${item.brand} ${item.modelName}${item.variant ? ` (${item.variant})` : ''}`.trim(),
        brand: item.brand,
        productCategory: batchProductCategory,
        category:
          item.accessoryCategory ||
          (batchProductCategory === 'home_appliance'
            ? 'Smart Home Appliances'
            : 'Chargers & Cables'),
        sku: skuBase,
        barcode: item.accessoryBarcode || `PB${nowStamp.toString().slice(-8)}${itemIdx}`,
        compatibleModels: item.variant || 'Universal',
        stockQuantity: item.quantity,
        minReorderLevel: 5,
        costPrice: item.unitCostPrice,
        wholesalePrice:
          item.suggestedWholesalePrice !== undefined && item.suggestedWholesalePrice > 0
            ? item.suggestedWholesalePrice
            : undefined,
        retailPrice: item.suggestedRetailPrice,
        warrantyMonths: item.warrantyMonths,
        locationShelf: batchProductCategory === 'home_appliance' ? 'Appliances Zone' : 'Main Rack'
      });

      return {
        ...item,
        productCategory: batchProductCategory,
        createdAccessoryId: accId
      };
    });

    // 1. Update Inventory (Devices, Accessories & Activation Scheme Entries)
    if (newDevicesToAdd.length > 0) {
      setDevices((prev) => [...newDevicesToAdd, ...prev]);
    }
    if (newSchemeEntriesToAdd.length > 0) {
      setSchemeImeiEntries((prev) => [...newSchemeEntriesToAdd, ...prev]);
    }

    if (newAccessoriesToAdd.length > 0 || Object.keys(accessoryRestocks).length > 0) {
      setAccessories((prev) => {
        const updatedExisting = prev.map((acc) => {
          const restock = accessoryRestocks[acc.id];
          if (restock) {
            return {
              ...acc,
              stockQuantity: acc.stockQuantity + restock.delta,
              costPrice: restock.costPrice,
              wholesalePrice:
                restock.wholesalePrice !== undefined ? restock.wholesalePrice : acc.wholesalePrice,
              retailPrice: restock.retailPrice,
              warrantyMonths:
                restock.warrantyMonths !== undefined ? restock.warrantyMonths : acc.warrantyMonths
            };
          }
          return acc;
        });
        return [...newAccessoriesToAdd, ...updatedExisting];
      });
    }

    // 2. Record Cash/Bank Book entry if paidAmount > 0
    let createdCashBankTxId: string | undefined;
    if (billPayload.paidAmount > 0) {
      createdCashBankTxId = `TX-${nowStamp}-${Math.floor(Math.random() * 1000)}`;
      const cashBankTx: CashBankTransaction = {
        id: createdCashBankTxId,
        date: billPayload.date,
        accountType: billPayload.paymentAccount,
        bankName:
          billPayload.paymentAccount === 'bank'
            ? billPayload.bankName || 'Bank Transfer'
            : undefined,
        type: 'out',
        amount: billPayload.paidAmount,
        category: 'purchase',
        reference: billId,
        partyName: billPayload.supplierName,
        description: `Purchase Bill #${billPayload.billNumber} (${billPayload.supplierName})`
      };
      setCashBankTransactions((prev) => [cashBankTx, ...prev]);

      if (billPayload.paymentAccount === 'bank' && cashBankTx.bankName) {
        setBankAccounts((prev) =>
          prev.map((b) =>
            b.accountName.toLowerCase() === cashBankTx.bankName?.toLowerCase()
              ? { ...b, currentBalance: b.currentBalance - billPayload.paidAmount }
              : b
          )
        );
      }
    }

    // 3. Sync Suppliers Khata Ledger & Balance (Unified Net Balance: Receivables - Payables)
    const createdSupplierLedgerEntryIds: string[] = [];
    const targetSupplier = suppliers.find((s) => s.id === billPayload.supplierId);
    if (targetSupplier) {
      const startBalance = targetSupplier.pendingBalance;
      const balanceAfterPurchase = startBalance - billPayload.grandTotal;
      const finalBalanceEstimate = balanceAfterPurchase + billPayload.paidAmount;

      const purchaseEntryId = `LED-S-${nowStamp}-P`;
      createdSupplierLedgerEntryIds.push(purchaseEntryId);

      const newLedgerEntries: LedgerEntry[] = [];

      const creatorMeta = getCreatorMeta();
      const purchaseLedgerEntry: LedgerEntry = {
        id: purchaseEntryId,
        partyType: 'supplier',
        partyId: targetSupplier.id,
        partyName: targetSupplier.name,
        date: billPayload.date,
        type: 'purchase',
        amount: billPayload.grandTotal,
        balanceAfter: balanceAfterPurchase,
        description: `Purchase Bill #${billPayload.billNumber} (${billPayload.totalItems} items · ${
          billPayload.stockType === 'used' ? 'Used Stock' : 'Box-Packed'
        })`,
        referenceNumber: billPayload.billNumber,
        paymentMode: billPayload.remainingBalance > 0 ? 'Credit / Bill' : 'Paid',
        ...creatorMeta
      };

      if (billPayload.paidAmount > 0) {
        const paymentEntryId = `LED-S-${nowStamp}-PAY`;
        createdSupplierLedgerEntryIds.push(paymentEntryId);
        const paymentLedgerEntry: LedgerEntry = {
          id: paymentEntryId,
          partyType: 'supplier',
          partyId: targetSupplier.id,
          partyName: targetSupplier.name,
          date: billPayload.date,
          type: 'payment_out',
          amount: billPayload.paidAmount,
          balanceAfter: finalBalanceEstimate,
          description: `Paid against Bill #${billPayload.billNumber}`,
          referenceNumber: billPayload.billNumber,
          paymentMode:
            billPayload.paymentAccount === 'cash'
              ? 'Cash'
              : billPayload.bankName || 'Bank Transfer',
          ...creatorMeta
        };
        newLedgerEntries.push(paymentLedgerEntry);
      }

      newLedgerEntries.push(purchaseLedgerEntry);
      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        [...newLedgerEntries, ...supplierLedgers],
        targetSupplier.id,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);

      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === targetSupplier.id
            ? {
                ...s,
                pendingBalance: finalBalance,
                totalPurchases: s.totalPurchases + billPayload.grandTotal
              }
            : s
        )
      );
    }

    const newBill: PurchaseBill = {
      ...billPayload,
      id: billId,
      sellerVerification: lightBillSellerVerification,
      items: updatedItems,
      createdCashBankTxId,
      createdSupplierLedgerEntryIds,
      ...getCreatorMeta()
    };

    setPurchaseBills((prev) => [newBill, ...prev]);

    // 4. If converted from a Purchase Order, update received quantities & PO status
    if (billPayload.sourcePurchaseOrderId) {
      setPurchaseOrders((prev) =>
        prev.map((po) => {
          if (po.id !== billPayload.sourcePurchaseOrderId) return po;
          const remainingBillQtyByIdx = updatedItems.map((bi) => bi.quantity);
          const nextPoItems = po.items.map((poItem) => {
            let added = 0;
            updatedItems.forEach((bi, idx) => {
              if (remainingBillQtyByIdx[idx] <= 0) return;
              const explicitMatch = bi.sourcePurchaseOrderItemId === poItem.id;
              const fallbackMatch =
                !bi.sourcePurchaseOrderItemId &&
                bi.itemType === poItem.itemType &&
                bi.brand.toLowerCase() === poItem.brand.toLowerCase() &&
                bi.modelName.toLowerCase() === poItem.modelName.toLowerCase() &&
                (bi.variant || '').toLowerCase() === (poItem.variant || '').toLowerCase();
              if (explicitMatch || fallbackMatch) {
                const pendingRoom = Math.max(0, poItem.orderedQty - (poItem.receivedQty + added));
                const take = Math.min(remainingBillQtyByIdx[idx], pendingRoom > 0 ? pendingRoom : remainingBillQtyByIdx[idx]);
                added += take;
                remainingBillQtyByIdx[idx] -= take;
              }
            });
            return {
              ...poItem,
              receivedQty: Math.min(poItem.orderedQty, poItem.receivedQty + added)
            };
          });
          const totalReceivedQty = nextPoItems.reduce((s, it) => s + it.receivedQty, 0);
          const allDone = nextPoItems.every((it) => it.receivedQty >= it.orderedQty);
          const nextStatus: PurchaseOrderStatus = allDone
            ? 'Received'
            : totalReceivedQty > 0
            ? 'Partially Received'
            : 'Ordered';
          return {
            ...po,
            items: nextPoItems,
            totalReceivedQty,
            status: nextStatus,
            linkedBillIds: Array.from(new Set([...(po.linkedBillIds || []), billId]))
          };
        })
      );
    }

    // 5. Check Pending Customer Demand List for Stock Arrival Alerts
    const arrivedBatch: ArrivedStockDescriptor[] = [];
    newDevicesToAdd.forEach((d) => {
      arrivedBatch.push({
        name: `${d.brand} ${d.modelName}${d.variant ? ` (${d.variant})` : ''}`,
        brand: d.brand,
        modelName: d.modelName,
        variant: d.variant,
        category: resolveDeviceCategory(d),
        isUsed: isUsedPhoneDevice(d),
        quantity: 1,
        unitPrice: d.sellingPrice
      });
    });
    newAccessoriesToAdd.forEach((a) => {
      arrivedBatch.push({
        name: a.name,
        brand: a.brand,
        modelName: a.name,
        variant: a.compatibleModels,
        category: resolveAccessoryCategory(a),
        accessoryCategory: a.category,
        quantity: a.stockQuantity,
        unitPrice: a.retailPrice
      });
    });
    Object.entries(accessoryRestocks).forEach(([accId, restock]) => {
      const existingAcc = accessories.find((a) => a.id === accId);
      if (existingAcc && restock.delta > 0) {
        arrivedBatch.push({
          name: existingAcc.name,
          brand: existingAcc.brand,
          modelName: existingAcc.name,
          variant: existingAcc.compatibleModels,
          category: resolveAccessoryCategory(existingAcc),
          accessoryCategory: existingAcc.category,
          quantity: restock.delta,
          unitPrice: restock.retailPrice || existingAcc.retailPrice
        });
      }
    });
    if (arrivedBatch.length > 0) {
      triggerStockArrivalAlerts(arrivedBatch, 'Purchase Bill');
    }

    logActivity({
      module: 'Purchases',
      action: billPayload.sourcePurchaseOrderNumber
        ? 'Converted Purchase Order to Bill'
        : 'Created Purchase Bill',
      referenceId: billPayload.billNumber,
      summary: `Purchased ${billPayload.totalItems} item(s) from ${billPayload.supplierName} (Bill #${billPayload.billNumber}${
        billPayload.sourcePurchaseOrderNumber ? ` from PO #${billPayload.sourcePurchaseOrderNumber}` : ''
      })`,
      amount: billPayload.grandTotal
    });
    return newBill;
  };

  const deletePurchaseBill = (billId: string): { ok: boolean; error?: string } => {
    const bill = purchaseBills.find((b) => b.id === billId);
    if (!bill) {
      return { ok: false, error: 'Purchase bill not found.' };
    }
    const lock = getLockedPeriodForDate(bill.date);
    if (lock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock to reverse this bill.`
      };
    }

    // Collect all devices linked to this purchase bill
    const linkedDeviceIds = new Set<string>();
    bill.items.forEach((item) => {
      (item.createdDeviceIds || []).forEach((id) => linkedDeviceIds.add(id));
    });
    devices.forEach((d) => {
      if (d.purchaseBillId === billId) {
        linkedDeviceIds.add(d.id);
      }
    });

    // Check if any device from this bill has already been sold
    const soldLinkedDevice = devices.find(
      (d) => linkedDeviceIds.has(d.id) && d.status === 'Sold'
    );
    if (soldLinkedDevice) {
      return {
        ok: false,
        error: `Cannot reverse Bill #${bill.billNumber}: IMEI ${soldLinkedDevice.imei1} (${soldLinkedDevice.modelName}) has already been sold.`
      };
    }

    // Check if any device from this bill already has a settled Brand Activation Scheme claim
    const claimedSchemeEntry = schemeImeiEntries.find(
      (se) => se.purchaseBillId === billId && se.status === 'claimed'
    );
    if (claimedSchemeEntry) {
      return {
        ok: false,
        error: `Cannot reverse Bill #${bill.billNumber}: Activation scheme claim was already settled for IMEI ${claimedSchemeEntry.imei1}.`
      };
    }

    // 1. Rollback devices & unclaimed scheme entries
    if (linkedDeviceIds.size > 0) {
      setDevices((prev) => prev.filter((d) => !linkedDeviceIds.has(d.id)));
    }
    setSchemeImeiEntries((prev) => prev.filter((se) => se.purchaseBillId !== billId));

    // 2. Rollback accessories
    const createdAccIdsToRemove = new Set<string>();
    const accRestockRollback: Record<string, number> = {};

    bill.items.forEach((item) => {
      if (item.itemType === 'accessory') {
        if (item.createdAccessoryId) {
          const accObj = accessories.find((a) => a.id === item.createdAccessoryId);
          if (accObj && accObj.stockQuantity <= item.quantity) {
            createdAccIdsToRemove.add(item.createdAccessoryId);
          } else if (accObj) {
            accRestockRollback[item.createdAccessoryId] =
              (accRestockRollback[item.createdAccessoryId] || 0) + item.quantity;
          }
        } else if (item.accessoryId) {
          accRestockRollback[item.accessoryId] =
            (accRestockRollback[item.accessoryId] || 0) + item.quantity;
        }
      }
    });

    if (createdAccIdsToRemove.size > 0 || Object.keys(accRestockRollback).length > 0) {
      setAccessories((prev) =>
        prev
          .filter((a) => !createdAccIdsToRemove.has(a.id))
          .map((a) => {
            const qtyToDeduct = accRestockRollback[a.id];
            if (qtyToDeduct) {
              return { ...a, stockQuantity: Math.max(0, a.stockQuantity - qtyToDeduct) };
            }
            return a;
          })
      );
    }

    // 3. Rollback Cash & Bank Book
    const matchedTx = cashBankTransactions.find(
      (tx) => tx.id === bill.createdCashBankTxId || tx.reference === bill.id
    );
    if (matchedTx) {
      setCashBankTransactions((prev) => prev.filter((tx) => tx.id !== matchedTx.id));
      if (matchedTx.accountType === 'bank' && matchedTx.bankName) {
        setBankAccounts((prev) =>
          prev.map((b) =>
            b.accountName.toLowerCase() === matchedTx.bankName?.toLowerCase()
              ? { ...b, currentBalance: b.currentBalance + matchedTx.amount }
              : b
          )
        );
      }
    }

    // 4. Rollback Suppliers Khata (only when linked to an actual ledger supplier)
    const entryIdsSet = new Set(bill.createdSupplierLedgerEntryIds || []);
    if (
      bill.supplierId &&
      bill.supplierId !== 'WALKIN-USED-SELLER' &&
      suppliers.some((s) => s.id === bill.supplierId)
    ) {
      const remainingSupLedgers = supplierLedgers.filter(
        (entry) =>
          !entryIdsSet.has(entry.id) &&
          !(entry.partyId === bill.supplierId && entry.referenceNumber === bill.billNumber)
      );
      const { updatedLedgers: updatedSupLedgers, finalBalance: nextSupBalance } =
        recomputePartyLedgers(remainingSupLedgers, bill.supplierId, 'supplier');
      setSupplierLedgers(updatedSupLedgers);

      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === bill.supplierId
            ? {
                ...s,
                pendingBalance: nextSupBalance,
                totalPurchases: Math.max(0, s.totalPurchases - bill.grandTotal)
              }
            : s
        )
      );
    }

    // 5. If bill was linked to a Purchase Order, revert receivedQty & PO status
    if (bill.sourcePurchaseOrderId) {
      setPurchaseOrders((prev) =>
        prev.map((po) => {
          if (po.id !== bill.sourcePurchaseOrderId) return po;
          const remainingRollbackByIdx = bill.items.map((bi) => bi.quantity);
          const nextPoItems = po.items.map((poItem) => {
            let reverted = 0;
            bill.items.forEach((bi, idx) => {
              if (remainingRollbackByIdx[idx] <= 0) return;
              const explicitMatch = bi.sourcePurchaseOrderItemId === poItem.id;
              const fallbackMatch =
                !bi.sourcePurchaseOrderItemId &&
                bi.itemType === poItem.itemType &&
                bi.brand.toLowerCase() === poItem.brand.toLowerCase() &&
                bi.modelName.toLowerCase() === poItem.modelName.toLowerCase() &&
                (bi.variant || '').toLowerCase() === (poItem.variant || '').toLowerCase();
              if (explicitMatch || fallbackMatch) {
                const take = Math.min(remainingRollbackByIdx[idx], poItem.receivedQty - reverted);
                if (take > 0) {
                  reverted += take;
                  remainingRollbackByIdx[idx] -= take;
                }
              }
            });
            return {
              ...poItem,
              receivedQty: Math.max(0, poItem.receivedQty - reverted)
            };
          });
          const totalReceivedQty = nextPoItems.reduce((s, it) => s + it.receivedQty, 0);
          const allDone = nextPoItems.every((it) => it.receivedQty >= it.orderedQty);
          const nextStatus: PurchaseOrderStatus =
            po.status === 'Cancelled'
              ? 'Cancelled'
              : allDone
              ? 'Received'
              : totalReceivedQty > 0
              ? 'Partially Received'
              : 'Ordered';
          return {
            ...po,
            items: nextPoItems,
            totalReceivedQty,
            status: nextStatus,
            linkedBillIds: (po.linkedBillIds || []).filter((id) => id !== billId)
          };
        })
      );
    }

    // 6. Remove the Purchase Bill
    setPurchaseBills((prev) => prev.filter((b) => b.id !== billId));
    logActivity({
      module: 'Purchases',
      action: 'Deleted Purchase Bill',
      referenceId: bill.billNumber,
      summary: `Deleted Purchase Bill #${bill.billNumber} (${bill.supplierName})`,
      amount: bill.grandTotal
    });
    return { ok: true };
  };

  // Checkout
  const completeCheckout = (payload: CheckoutPayload): SaleInvoice | null => {
    if (cart.length === 0) return null;

    const today = new Date().toISOString().split('T')[0];
    if (getLockedPeriodForDate(today)) {
      return null;
    }

    const nextInvoiceSeq = (invoices.length + 104).toString().padStart(4, '0');
    const invoiceNumber = `INV-2026-${nextInvoiceSeq}`;
    const nowStamp = Date.now();

    const invoiceItems = cart.map((ci) => {
      const lineSubtotal = ci.unitPrice * ci.quantity;
      const lineTotal = Math.max(0, lineSubtotal - (ci.discount || 0));
      return {
        type: ci.type,
        itemId: ci.itemId,
        name: ci.title + (ci.subtitle ? ` (${ci.subtitle})` : ''),
        productCategory: ci.productCategory,
        imei: ci.imei,
        chassisNumber: ci.chassisNumber,
        motorOrBatterySerial: ci.motorOrBatterySerial,
        serialNumber: ci.serialNumber,
        quantity: ci.quantity,
        unitPrice: ci.unitPrice,
        costPrice: ci.costPrice,
        discount: ci.discount,
        total: +lineTotal.toFixed(2),
        warrantyMonths: ci.warrantyMonths,
        bundleId: ci.bundleId,
        bundleName: ci.bundleName
      };
    });

    // Trade-In / Exchange handling
    const rawTradeIns = payload.tradeInItems || [];
    const tradeInTotal = +rawTradeIns
      .reduce((sum, ti) => sum + Math.max(0, Number(ti.tradeInValue) || 0), 0)
      .toFixed(2);
    const netPayableAfterTradeIn = Math.max(0, +(cartTotal.grandTotal - tradeInTotal).toFixed(2));

    const isWalkin = !payload.partyType || payload.partyType === 'walkin';
    const isCreditLedger = payload.paymentMethod === 'Credit / Ledger';
    const paidNow = isWalkin
      ? netPayableAfterTradeIn
      : isCreditLedger
      ? 0
      : payload.paidAmount !== undefined
      ? Math.max(0, Math.min(netPayableAfterTradeIn, +payload.paidAmount.toFixed(2)))
      : netPayableAfterTradeIn;
    const balanceDue = Math.max(0, +(netPayableAfterTradeIn - paidNow).toFixed(2));

    const createdTradeInDevices: DeviceItem[] = [];
    const finalizedTradeIns: TradeInDetail[] = rawTradeIns.map((ti, idx) => {
      const devId = `DEV-TRD-${nowStamp.toString().slice(-5)}-${idx}`;
      const category = ti.productCategory || 'mobile_phone';
      const cleanVal = Math.max(0, +Number(ti.tradeInValue).toFixed(2));
      const targetResale =
        ti.targetResalePrice && ti.targetResalePrice > 0
          ? +Number(ti.targetResalePrice).toFixed(2)
          : Math.round(cleanVal * 1.15);

      const resolvedCustomerName = payload.customerName.trim() || 'Walk-in Customer';
      const resolvedSellerName =
        ti.sellerVerification?.sellerName?.trim() || resolvedCustomerName;
      const resolvedSellerPhone =
        ti.sellerVerification?.sellerPhone?.trim() ||
        (payload.customerPhone.trim() && payload.customerPhone.trim() !== 'N/A'
          ? payload.customerPhone.trim()
          : undefined);
      const resolvedSellerCnic = ti.sellerVerification?.sellerCnic?.trim() || undefined;

      const photoCount =
        (ti.sellerVerification?.cnicFrontPhoto ? 1 : 0) +
        (ti.sellerVerification?.cnicBackPhoto ? 1 : 0) +
        (ti.sellerVerification?.customerPhoto ? 1 : 0);

      const fullSellerVerification: SellerVerificationRecord = ti.sellerVerification
        ? {
            ...ti.sellerVerification,
            sellerName: resolvedSellerName,
            sellerPhone: resolvedSellerPhone,
            sellerCnic: resolvedSellerCnic,
            sourceType: 'trade_in',
            hasPhotos: photoCount > 0,
            photoCount
          }
        : {
            sellerName: resolvedSellerName,
            sellerPhone: resolvedSellerPhone,
            affidavitConfirmed: false,
            sourceType: 'trade_in',
            hasPhotos: false,
            photoCount: 0
          };

      const parsedBatteryNum =
        ti.batteryHealth !== undefined && ti.batteryHealth !== ''
          ? parseInt(String(ti.batteryHealth).replace(/[^0-9]/g, ''), 10)
          : NaN;
      const cleanBatteryHealth =
        !isNaN(parsedBatteryNum) && parsedBatteryNum > 0 && parsedBatteryNum <= 100
          ? parsedBatteryNum
          : undefined;

      const boxIncluded = Boolean(ti.includesBox ?? ti.boxIncluded);
      const chargerIncluded = Boolean(ti.includesCharger ?? ti.chargerIncluded);

      const newTradeDev: DeviceItem = {
        id: devId,
        productCategory: category,
        brand: ti.brand.trim(),
        modelName: ti.modelName.trim(),
        variant: ti.variant?.trim() || 'Trade-In',
        color: ti.color?.trim() || 'Used',
        imei1: ti.imei1.trim(),
        imei2: ti.imei2?.trim() || undefined,
        chassisNumber:
          category === 'ev_bike'
            ? ti.chassisNumber?.trim() || ti.imei1.trim()
            : ti.chassisNumber?.trim() || undefined,
        motorOrBatterySerial: ti.motorOrBatterySerial?.trim() || undefined,
        serialNumber:
          category === 'home_appliance'
            ? ti.serialNumber?.trim() || ti.imei1.trim()
            : ti.serialNumber?.trim() || undefined,
        condition: 'Pre-Owned',
        batteryHealth: cleanBatteryHealth,
        purchaseCost: cleanVal,
        wholesalePrice: targetResale,
        sellingPrice: targetResale,
        status: 'In Stock',
        supplierId: '',
        supplierName: `Trade-In: ${resolvedSellerName}`,
        purchaseDate: today,
        barcode: ti.imei1.trim(),
        warrantyMonths: 0,
        boxIncluded,
        chargerIncluded,
        sellerCnic: resolvedSellerCnic,
        sellerPhone: resolvedSellerPhone,
        isTradeIn: true,
        tradeInInvoiceId: invoiceNumber,
        tradeInCustomerName: resolvedSellerName,
        sellerVerification: fullSellerVerification,
        notes: [
          `Trade-In on ${invoiceNumber}`,
          ti.conditionGrade ? `Condition: ${ti.conditionGrade}` : '',
          ti.batteryHealth ? `Battery: ${ti.batteryHealth}` : '',
          boxIncluded ? 'Box' : '',
          chargerIncluded ? 'Charger' : '',
          ti.notes || ''
        ]
          .filter(Boolean)
          .join(' · ')
      };
      createdTradeInDevices.push(newTradeDev);

      const lightInvoiceVerification: SellerVerificationRecord = {
        sellerName: fullSellerVerification.sellerName,
        sellerPhone: fullSellerVerification.sellerPhone,
        sellerCnic: fullSellerVerification.sellerCnic,
        affidavitConfirmed: fullSellerVerification.affidavitConfirmed,
        affidavitSignedName: fullSellerVerification.affidavitSignedName,
        affidavitSignedAt: fullSellerVerification.affidavitSignedAt,
        sourceType: 'trade_in',
        hasPhotos: photoCount > 0,
        photoCount
      };

      return {
        ...ti,
        tradeInValue: cleanVal,
        targetResalePrice: targetResale,
        createdDeviceId: devId,
        sellerVerification: lightInvoiceVerification
      };
    });

    const creatorMeta = getCreatorMeta();
    const deviceByIdMap = new Map(devices.map((d) => [d.id, d]));
    const deviceByImeiMap = new Map<string, DeviceItem>();
    devices.forEach((d) => {
      deviceByImeiMap.set(d.imei1.toLowerCase(), d);
      if (d.imei2) deviceByImeiMap.set(d.imei2.toLowerCase(), d);
    });
    const accessoryByIdMap = new Map(accessories.map((a) => [a.id, a]));
    const commResult = calculateInvoiceCommission({
      invoice: {
        items: invoiceItems,
        createdByUserId: creatorMeta.createdByUserId,
        grandTotal: cartTotal.grandTotal,
        subtotal: cartTotal.subtotal,
        discountAmount: cartTotal.discountTotal
      },
      rules: commissionRules,
      deviceById: deviceByIdMap,
      deviceByImei: deviceByImeiMap,
      accessoryById: accessoryByIdMap
    });

    const newInvoice: SaleInvoice = {
      id: invoiceNumber,
      invoiceNumber,
      date: today,
      partyType: payload.partyType || 'walkin',
      partyId: payload.partyId,
      customerName: payload.customerName.trim() || 'Walk-in Customer',
      customerPhone: payload.customerPhone.trim() || 'N/A',
      customerEmail: payload.customerEmail,
      customerAddress: payload.customerAddress,
      customerGst: payload.customerGst,
      items: invoiceItems,
      subtotal: cartTotal.subtotal,
      discountAmount: cartTotal.discountTotal,
      taxRatePercent: shopSettings.taxRatePercent,
      taxAmount: cartTotal.taxAmount,
      grandTotal: cartTotal.grandTotal,
      tradeInItems: finalizedTradeIns.length > 0 ? finalizedTradeIns : undefined,
      tradeInTotal: tradeInTotal > 0 ? tradeInTotal : undefined,
      netPayableAfterTradeIn: tradeInTotal > 0 ? netPayableAfterTradeIn : undefined,
      paidAmount: paidNow,
      balanceDue,
      dueDate: balanceDue > 0 ? payload.dueDate?.trim() || undefined : undefined,
      paymentMethod: payload.paymentMethod,
      paymentDetails: payload.paymentDetails,
      cashierName: payload.cashierName || creatorMeta.createdByName,
      priceMode: payload.priceMode || 'retail',
      commissionEarned: commResult.total > 0 ? commResult.total : 0,
      commissionBreakdown: commResult.breakdown.length > 0 ? commResult.breakdown : undefined,
      notes: payload.notes,
      ...creatorMeta
    };

    // Update sold devices to Sold & insert any Trade-In used stock
    const soldDeviceIds = cart
      .filter((ci) => ci.type === 'device')
      .map((ci) => ci.itemId);

    if (soldDeviceIds.length > 0 || createdTradeInDevices.length > 0) {
      setDevices((prev) => [
        ...createdTradeInDevices,
        ...prev.map((d) =>
          soldDeviceIds.includes(d.id)
            ? {
                ...d,
                status: 'Sold' as const,
                soldDate: today,
                soldInvoiceId: invoiceNumber
              }
            : d
        )
      ]);
    }

    // Decrement accessories
    const soldAccessories = cart.filter((ci) => ci.type === 'accessory');
    if (soldAccessories.length > 0) {
      setAccessories((prev) =>
        prev.map((acc) => {
          const soldEntry = soldAccessories.find((sa) => sa.itemId === acc.id);
          if (soldEntry) {
            return {
              ...acc,
              stockQuantity: Math.max(0, acc.stockQuantity - soldEntry.quantity)
            };
          }
          return acc;
        })
      );
    }

    setInvoices((prev) => [newInvoice, ...prev]);

    // Record actual Cash / Bank received (if paidNow > 0)
    if (paidNow > 0) {
      if (payload.paymentMethod === 'Split Payment') {
        const rawBank = Math.max(
          0,
          +(
            payload.paymentDetails?.bankAmount ??
            payload.paymentDetails?.cardOrUpiAmount ??
            0
          ).toFixed(2)
        );
        const appliedBank = Math.min(paidNow, rawBank);
        const appliedCash = Math.max(0, +(paidNow - appliedBank).toFixed(2));
        const splitBankLabel = payload.paymentDetails?.bankName || 'Bank Transfer';

        if (appliedCash > 0) {
          addCashBankTransaction({
            date: today,
            accountType: 'cash',
            type: 'in',
            amount: appliedCash,
            category: 'sale',
            description: `Sale Bill #${invoiceNumber} — Split Cash (${newInvoice.customerName})`,
            partyName: newInvoice.customerName,
            reference: invoiceNumber
          });
        }
        if (appliedBank > 0) {
          addCashBankTransaction({
            date: today,
            accountType: 'bank',
            bankName: splitBankLabel,
            type: 'in',
            amount: appliedBank,
            category: 'sale',
            description: `Sale Bill #${invoiceNumber} — Split ${splitBankLabel} (${newInvoice.customerName})`,
            partyName: newInvoice.customerName,
            reference: invoiceNumber
          });
        }
      } else {
        const isCashSale = payload.paymentMethod === 'Cash';
        const resolvedBankName = isCashSale
          ? undefined
          : payload.paymentDetails?.bankName || payload.paymentMethod;
        addCashBankTransaction({
          date: today,
          accountType: isCashSale ? 'cash' : 'bank',
          bankName: resolvedBankName,
          type: 'in',
          amount: paidNow,
          category: 'sale',
          description: `Sale Bill #${invoiceNumber} (${newInvoice.customerName})`,
          partyName: newInvoice.customerName,
          reference: invoiceNumber
        });
      }
    }

    // Dual Party Ledger Sync (Unified Net Balance: Receivables - Payables):
    if (payload.partyType === 'supplier' && payload.partyId) {
      const targetSup = suppliers.find((s) => s.id === payload.partyId);
      if (targetSup) {
        const balanceAfterSale = targetSup.pendingBalance + cartTotal.grandTotal;
        const balanceAfterTradeIn = balanceAfterSale - tradeInTotal;
        const finalBalanceEstimate = balanceAfterTradeIn - paidNow;

        const newSupEntries: LedgerEntry[] = [];
        const saleEntry: LedgerEntry = {
          id: `LED-S-${nowStamp}-SALE`,
          partyType: 'supplier',
          partyId: targetSup.id,
          partyName: targetSup.name,
          date: today,
          type: 'sale',
          amount: cartTotal.grandTotal,
          balanceAfter: balanceAfterSale,
          description: `POS Sale Invoice #${invoiceNumber} (${invoiceItems.length} item${invoiceItems.length > 1 ? 's' : ''})`,
          referenceNumber: invoiceNumber,
          paymentMode: balanceDue > 0 ? 'Credit / Netting' : payload.paymentMethod,
          ...creatorMeta
        };

        if (paidNow > 0) {
          newSupEntries.push({
            id: `LED-S-${nowStamp}-PAYIN`,
            partyType: 'supplier',
            partyId: targetSup.id,
            partyName: targetSup.name,
            date: today,
            type: 'payment_in',
            amount: paidNow,
            balanceAfter: finalBalanceEstimate,
            description: `Payment Received on Invoice #${invoiceNumber}`,
            referenceNumber: invoiceNumber,
            paymentMode: payload.paymentMethod,
            ...creatorMeta
          });
        }
        if (tradeInTotal > 0) {
          newSupEntries.push({
            id: `LED-S-${nowStamp}-TRDIN`,
            partyType: 'supplier',
            partyId: targetSup.id,
            partyName: targetSup.name,
            date: today,
            type: 'payment_in',
            amount: tradeInTotal,
            balanceAfter: balanceAfterTradeIn,
            description: `Trade-In Exchange Credit (${finalizedTradeIns.length} item${finalizedTradeIns.length > 1 ? 's' : ''}) on #${invoiceNumber}`,
            referenceNumber: invoiceNumber,
            paymentMode: 'Trade-In Exchange',
            ...creatorMeta
          });
        }
        newSupEntries.push(saleEntry);

        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          [...newSupEntries, ...supplierLedgers],
          targetSup.id,
          'supplier'
        );
        setSupplierLedgers(updatedLedgers);
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === targetSup.id
              ? {
                  ...s,
                  pendingBalance: finalBalance,
                  nextDueDate:
                    balanceDue > 0 && payload.dueDate?.trim()
                      ? payload.dueDate.trim()
                      : s.nextDueDate
                }
              : s
          )
        );
      }
    } else {
      // Customer Ledger Sync (by explicit partyId OR phone match fallback)
      const matchCust =
        payload.partyType === 'customer' && payload.partyId
          ? customers.find((c) => c.id === payload.partyId)
          : payload.customerPhone && payload.customerPhone.trim() !== ''
          ? customers.find((c) => c.phone.trim() === payload.customerPhone.trim())
          : undefined;

      if (matchCust) {
        const balanceAfterSale = matchCust.currentBalance + cartTotal.grandTotal;
        const balanceAfterTradeIn = balanceAfterSale - tradeInTotal;
        const finalBalanceEstimate = balanceAfterTradeIn - paidNow;

        const newCustEntries: LedgerEntry[] = [];
        const saleEntry: LedgerEntry = {
          id: `LED-C-${nowStamp}-SALE`,
          partyType: 'customer',
          partyId: matchCust.id,
          partyName: matchCust.name,
          date: today,
          type: 'sale',
          amount: cartTotal.grandTotal,
          balanceAfter: balanceAfterSale,
          description: `POS Sale Invoice #${invoiceNumber}`,
          referenceNumber: invoiceNumber,
          paymentMode: balanceDue > 0 ? 'Credit / On Account' : payload.paymentMethod,
          ...creatorMeta
        };

        if (paidNow > 0) {
          newCustEntries.push({
            id: `LED-C-${nowStamp}-PAYIN`,
            partyType: 'customer',
            partyId: matchCust.id,
            partyName: matchCust.name,
            date: today,
            type: 'payment_in',
            amount: paidNow,
            balanceAfter: finalBalanceEstimate,
            description: `Payment Received on Invoice #${invoiceNumber}`,
            referenceNumber: invoiceNumber,
            paymentMode: payload.paymentMethod,
            ...creatorMeta
          });
        }
        if (tradeInTotal > 0) {
          newCustEntries.push({
            id: `LED-C-${nowStamp}-TRDIN`,
            partyType: 'customer',
            partyId: matchCust.id,
            partyName: matchCust.name,
            date: today,
            type: 'payment_in',
            amount: tradeInTotal,
            balanceAfter: balanceAfterTradeIn,
            description: `Trade-In Exchange Credit (${finalizedTradeIns.length} item${finalizedTradeIns.length > 1 ? 's' : ''}) on #${invoiceNumber}`,
            referenceNumber: invoiceNumber,
            paymentMode: 'Trade-In Exchange',
            ...creatorMeta
          });
        }
        newCustEntries.push(saleEntry);

        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          [...newCustEntries, ...customerLedgers],
          matchCust.id,
          'customer'
        );
        setCustomerLedgers(updatedLedgers);
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === matchCust.id
              ? {
                  ...c,
                  currentBalance: finalBalance,
                  totalSales: c.totalSales + cartTotal.grandTotal,
                  nextDueDate:
                    balanceDue > 0 && payload.dueDate?.trim()
                      ? payload.dueDate.trim()
                      : c.nextDueDate
                }
              : c
          )
        );
      }
    }

    const soldImeisSummary = invoiceItems
      .map((i) => (i.imei ? `${i.name} [${i.imei}]` : `${i.quantity}x ${i.name}`))
      .slice(0, 3)
      .join(', ');
    logActivity({
      module: 'POS / Sales',
      action: 'Completed POS Sale',
      referenceId: invoiceNumber,
      summary: `Sold ${soldImeisSummary}${invoiceItems.length > 3 ? ` +${invoiceItems.length - 3} more` : ''} to ${newInvoice.customerName} (${payload.paymentMethod})${
        tradeInTotal > 0 ? ` · Trade-In: -${tradeInTotal}` : ''
      }`,
      amount: cartTotal.grandTotal
    });

    clearCart();
    return newInvoice;
  };

  // Sale Return (Customer / Dealer Return -> Restock IMEI(s) to In Stock + Ledger & Cash/Bank Sync)
  const addSaleReturn: InventoryContextType['addSaleReturn'] = (payload) => {
    if (getLockedPeriodForDate(payload.date)) {
      return null;
    }
    const seq = (saleReturns.length + 1).toString().padStart(4, '0');
    const returnNumber = `SR-2026-${seq}`;
    const nowStamp = Date.now();
    const totalRefund = +payload.items
      .reduce((sum, it) => sum + Math.max(0, it.returnAmount), 0)
      .toFixed(2);
    const totalQty = payload.items.reduce((sum, it) => sum + it.quantity, 0);
    const imeisList = payload.items
      .map((it) => it.chassisNumber || it.imei || it.serialNumber)
      .filter(Boolean) as string[];
    const summaryName = payload.items
      .map((it) => `${it.quantity}x ${it.name}`)
      .join(', ');

    const originalInv = payload.invoiceId
      ? invoices.find((i) => i.id === payload.invoiceId)
      : payload.invoiceNumber
      ? invoices.find((i) => i.invoiceNumber === payload.invoiceNumber)
      : undefined;

    const draftReturn: SaleReturn = {
      id: returnNumber,
      returnNumber,
      invoiceId: payload.invoiceId,
      invoiceNumber: payload.invoiceNumber,
      date: payload.date,
      partyType: payload.partyType || 'walkin',
      partyId: payload.partyId,
      customerName: payload.customerName.trim() || 'Walk-in Customer',
      customerPhone: payload.customerPhone,
      items: payload.items,
      itemName: summaryName,
      itemType: payload.items[0]?.itemType || 'device',
      imei: imeisList.join(', ') || undefined,
      quantity: totalQty,
      refundAmount: totalRefund,
      reason: payload.reason.trim() || 'Customer Return',
      refundMode: payload.refundMode,
      bankName: payload.refundMode === 'Bank' ? payload.bankName : undefined,
      restockInventory: true,
      notes: payload.notes,
      ...getCreatorMeta()
    };

    const deviceByIdMap = new Map(devices.map((d) => [d.id, d]));
    const deviceByImeiMap = new Map<string, DeviceItem>();
    devices.forEach((d) => {
      deviceByImeiMap.set(d.imei1.toLowerCase(), d);
      if (d.imei2) deviceByImeiMap.set(d.imei2.toLowerCase(), d);
    });
    const accessoryByIdMap = new Map(accessories.map((a) => [a.id, a]));
    const commissionDeducted = calculateReturnCommissionDeduction({
      saleReturn: draftReturn,
      invoices,
      rules: commissionRules,
      deviceById: deviceByIdMap,
      deviceByImei: deviceByImeiMap,
      accessoryById: accessoryByIdMap
    });
    const newSaleReturn: SaleReturn = {
      ...draftReturn,
      commissionDeducted:
        commissionDeducted.deductionAmount > 0 ? commissionDeducted.deductionAmount : 0
    };

    // 1. Restock Devices (Sold -> In Stock with original cost preserved)
    const returnedDeviceIds = new Set(
      payload.items.filter((it) => it.itemType === 'device').map((it) => it.itemId)
    );
    const returnedDeviceImeis = new Set(imeisList.map((im) => im.trim()));

    if (returnedDeviceIds.size > 0 || returnedDeviceImeis.size > 0) {
      setDevices((prev) =>
        prev.map((d) => {
          const matches =
            returnedDeviceIds.has(d.id) ||
            returnedDeviceImeis.has(d.imei1) ||
            (d.imei2 && returnedDeviceImeis.has(d.imei2)) ||
            (d.chassisNumber && returnedDeviceImeis.has(d.chassisNumber)) ||
            (d.serialNumber && returnedDeviceImeis.has(d.serialNumber));
          if (!matches) return d;
          return {
            ...d,
            status: 'In Stock',
            soldDate: undefined,
            soldInvoiceId: undefined
          };
        })
      );
    }

    // 2. Restock Accessories
    const returnedAccs = payload.items.filter((it) => it.itemType === 'accessory');
    if (returnedAccs.length > 0) {
      setAccessories((prev) =>
        prev.map((acc) => {
          const matched = returnedAccs.filter((ra) => ra.itemId === acc.id);
          if (matched.length === 0) return acc;
          const addQty = matched.reduce((s, r) => s + r.quantity, 0);
          return { ...acc, stockQuantity: acc.stockQuantity + addQty };
        })
      );
    }

    // 3. Cash / Bank Refund Out (if Cash or Bank)
    const isCashOrBank = payload.refundMode === 'Cash' || payload.refundMode === 'Bank';
    if (isCashOrBank && totalRefund > 0) {
      addCashBankTransaction({
        date: payload.date,
        accountType: payload.refundMode === 'Cash' ? 'cash' : 'bank',
        bankName: payload.refundMode === 'Bank' ? payload.bankName || 'Bank Transfer' : undefined,
        type: 'out',
        amount: totalRefund,
        category: 'sale',
        description: `Sale Return #${returnNumber} (${newSaleReturn.customerName})`,
        partyName: newSaleReturn.customerName,
        reference: returnNumber
      });
    }

    // 4. Party Khata Synchronization
    const refPart = payload.invoiceNumber ? `Inv #${payload.invoiceNumber}` : `Ret #${returnNumber}`;
    const imeiPart = imeisList.length > 0 ? ` - IMEI ${imeisList.join(', ')}` : '';
    const ledgerDesc = `Sale Return (${refPart}${imeiPart})`;

    if (payload.partyType === 'supplier' && payload.partyId) {
      const targetSup = suppliers.find((s) => s.id === payload.partyId);
      if (targetSup && totalRefund > 0) {
        const creatorMeta = getCreatorMeta();
        const balanceAfterReturn = targetSup.pendingBalance - totalRefund;
        const finalBalanceEstimate = isCashOrBank
          ? balanceAfterReturn + totalRefund
          : balanceAfterReturn;

        const entries: LedgerEntry[] = [];
        if (isCashOrBank) {
          entries.push({
            id: `LED-S-${nowStamp}-SR-PAYOUT`,
            partyType: 'supplier',
            partyId: targetSup.id,
            partyName: targetSup.name,
            date: payload.date,
            type: 'payment_out',
            amount: totalRefund,
            balanceAfter: finalBalanceEstimate,
            description: `Refund Paid for ${returnNumber}`,
            referenceNumber: returnNumber,
            paymentMode: payload.refundMode === 'Bank' ? payload.bankName || 'Bank' : 'Cash',
            ...creatorMeta
          });
        }
        entries.push({
          id: `LED-S-${nowStamp}-SR`,
          partyType: 'supplier',
          partyId: targetSup.id,
          partyName: targetSup.name,
          date: payload.date,
          type: 'sale_return',
          amount: totalRefund,
          balanceAfter: balanceAfterReturn,
          description: ledgerDesc,
          referenceNumber: returnNumber,
          paymentMode:
            payload.refundMode === 'Store Credit / Khata'
              ? 'Store Credit / Ledger'
              : payload.refundMode,
          ...creatorMeta
        });

        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          [...entries, ...supplierLedgers],
          targetSup.id,
          'supplier'
        );
        setSupplierLedgers(updatedLedgers);
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === targetSup.id ? { ...s, pendingBalance: finalBalance } : s
          )
        );
      }
    } else {
      const targetCust =
        payload.partyType === 'customer' && payload.partyId
          ? customers.find((c) => c.id === payload.partyId)
          : payload.customerPhone && payload.customerPhone.trim() && payload.customerPhone !== 'N/A'
          ? customers.find((c) => c.phone.trim() === payload.customerPhone?.trim())
          : undefined;

      if (targetCust && totalRefund > 0) {
        const creatorMeta = getCreatorMeta();
        const balanceAfterReturn = targetCust.currentBalance - totalRefund;
        const finalBalanceEstimate = isCashOrBank
          ? balanceAfterReturn + totalRefund
          : balanceAfterReturn;

        const entries: LedgerEntry[] = [];
        if (isCashOrBank) {
          entries.push({
            id: `LED-C-${nowStamp}-SR-PAYOUT`,
            partyType: 'customer',
            partyId: targetCust.id,
            partyName: targetCust.name,
            date: payload.date,
            type: 'payment_out',
            amount: totalRefund,
            balanceAfter: finalBalanceEstimate,
            description: `Refund Paid on ${returnNumber}`,
            referenceNumber: returnNumber,
            paymentMode: payload.refundMode === 'Bank' ? payload.bankName || 'Bank' : 'Cash',
            ...creatorMeta
          });
        }
        entries.push({
          id: `LED-C-${nowStamp}-SR`,
          partyType: 'customer',
          partyId: targetCust.id,
          partyName: targetCust.name,
          date: payload.date,
          type: 'sale_return',
          amount: totalRefund,
          balanceAfter: balanceAfterReturn,
          description: ledgerDesc,
          referenceNumber: returnNumber,
          paymentMode:
            payload.refundMode === 'Store Credit / Khata'
              ? 'Store Credit / Ledger'
              : payload.refundMode,
          ...creatorMeta
        });

        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          [...entries, ...customerLedgers],
          targetCust.id,
          'customer'
        );
        setCustomerLedgers(updatedLedgers);
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === targetCust.id
              ? {
                  ...c,
                  currentBalance: finalBalance,
                  totalSales: Math.max(0, c.totalSales - totalRefund)
                }
              : c
          )
        );
      }
    }

    setSaleReturns((prev) => [newSaleReturn, ...prev]);
    logActivity({
      module: 'Sale Return',
      action: 'Processed Sale Return',
      referenceId: returnNumber,
      summary: `Sale Return #${returnNumber} for ${newSaleReturn.customerName}: ${summaryName}`,
      amount: totalRefund
    });
    return newSaleReturn;
  };

  // Purchase Return (Return In-Stock IMEIs/Items to Supplier -> Returned to Supplier + Ledger & Cash/Bank Sync)
  const addPurchaseReturn: InventoryContextType['addPurchaseReturn'] = (payload) => {
    const lock = getLockedPeriodForDate(payload.date);
    if (lock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
      };
    }
    const targetSup = suppliers.find((s) => s.id === payload.supplierId);
    if (!targetSup) {
      return { ok: false, error: 'Please select a valid Supplier / Distributor.' };
    }
    if (payload.items.length === 0) {
      return { ok: false, error: 'Select at least one in-stock item or IMEI to return.' };
    }

    // Validate all returning devices are currently In Stock
    for (const item of payload.items) {
      if (item.itemType === 'device') {
        const matchCode = item.chassisNumber || item.imei || item.serialNumber;
        const dev = devices.find(
          (d) =>
            d.id === item.itemId ||
            (matchCode &&
              (d.imei1 === matchCode ||
                d.chassisNumber === matchCode ||
                d.serialNumber === matchCode))
        );
        if (!dev) {
          return { ok: false, error: `Unit ${item.name} could not be found in inventory.` };
        }
        if (dev.status !== 'In Stock') {
          return {
            ok: false,
            error: `Unit ${dev.chassisNumber || dev.imei1} cannot be returned because its status is "${dev.status}" (must be In Stock).`
          };
        }
      } else {
        const acc = accessories.find((a) => a.id === item.itemId);
        if (!acc || acc.stockQuantity < item.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${item.name} to complete purchase return.`
          };
        }
      }
    }

    const seq = (purchaseReturns.length + 1).toString().padStart(4, '0');
    const returnNumber = `PR-2026-${seq}`;
    const nowStamp = Date.now();
    const totalReturn = +payload.items
      .reduce((sum, it) => sum + Math.max(0, it.returnAmount), 0)
      .toFixed(2);
    const totalQty = payload.items.reduce((sum, it) => sum + it.quantity, 0);
    const imeisList = payload.items
      .map((it) => it.chassisNumber || it.imei || it.serialNumber)
      .filter(Boolean) as string[];
    const summaryName = payload.items
      .map((it) => `${it.quantity}x ${it.name}`)
      .join(', ');

    const isCashOrBank = payload.settlementMode === 'Cash' || payload.settlementMode === 'Bank';

    const newPurchaseReturn: PurchaseReturn = {
      id: returnNumber,
      returnNumber,
      purchaseBillId: payload.purchaseBillId,
      purchaseBillNumber: payload.purchaseBillNumber,
      date: payload.date,
      supplierId: targetSup.id,
      supplierName: targetSup.name,
      supplierPhone: payload.supplierPhone || targetSup.phone,
      items: payload.items,
      itemName: summaryName,
      itemType: payload.items[0]?.itemType || 'device',
      imei: imeisList.join(', ') || undefined,
      quantity: totalQty,
      returnAmount: totalReturn,
      reason: payload.reason.trim() || 'Purchase Return to Supplier',
      settlementMode: payload.settlementMode,
      bankName: payload.settlementMode === 'Bank' ? payload.bankName : undefined,
      refundStatus: isCashOrBank ? 'Received' : 'Adjusted in Khata',
      notes: payload.notes,
      ...getCreatorMeta()
    };

    // 1. Mark returned devices as 'Returned to Supplier'
    const returnedDevIds = new Set(
      payload.items.filter((it) => it.itemType === 'device').map((it) => it.itemId)
    );
    const returnedImeis = new Set(imeisList.map((im) => im.trim()));

    if (returnedDevIds.size > 0 || returnedImeis.size > 0) {
      setDevices((prev) =>
        prev.map((d) => {
          const matches =
            returnedDevIds.has(d.id) ||
            returnedImeis.has(d.imei1) ||
            (d.chassisNumber && returnedImeis.has(d.chassisNumber)) ||
            (d.serialNumber && returnedImeis.has(d.serialNumber));
          if (!matches) return d;
          return {
            ...d,
            status: 'Returned to Supplier',
            notes: d.notes
              ? `${d.notes} · Returned via ${returnNumber}`
              : `Returned via ${returnNumber}`
          };
        })
      );

      // Remove unclaimed activation scheme entries for devices returned back to supplier
      setSchemeImeiEntries((prev) =>
        prev.filter((se) => {
          if (se.status === 'claimed') return true;
          const isReturned =
            (se.deviceId && returnedDevIds.has(se.deviceId)) ||
            returnedImeis.has(se.imei1);
          return !isReturned;
        })
      );
    }

    // 2. Decrement accessories stock
    const returnedAccs = payload.items.filter((it) => it.itemType === 'accessory');
    if (returnedAccs.length > 0) {
      setAccessories((prev) =>
        prev.map((acc) => {
          const matched = returnedAccs.filter((ra) => ra.itemId === acc.id);
          if (matched.length === 0) return acc;
          const subQty = matched.reduce((s, r) => s + r.quantity, 0);
          return { ...acc, stockQuantity: Math.max(0, acc.stockQuantity - subQty) };
        })
      );
    }

    // 3. Cash / Bank Refund Received (if immediate cash or bank refund)
    if (isCashOrBank && totalReturn > 0) {
      addCashBankTransaction({
        date: payload.date,
        accountType: payload.settlementMode === 'Cash' ? 'cash' : 'bank',
        bankName:
          payload.settlementMode === 'Bank' ? payload.bankName || 'Bank Transfer' : undefined,
        type: 'in',
        amount: totalReturn,
        category: 'purchase',
        description: `Purchase Return Refund #${returnNumber} (${targetSup.name})`,
        partyName: targetSup.name,
        reference: returnNumber
      });
    }

    // 4. Supplier Khata Sync
    if (totalReturn > 0) {
      const billPart = payload.purchaseBillNumber
        ? `Bill #${payload.purchaseBillNumber}`
        : `Ret #${returnNumber}`;
      const imeiPart = imeisList.length > 0 ? ` - IMEI ${imeisList.join(', ')}` : '';
      const ledgerDesc = `Purchase Return (${billPart}${imeiPart})`;

      const creatorMeta = getCreatorMeta();
      const balanceAfterReturn = targetSup.pendingBalance + totalReturn;
      const finalBalanceEstimate = isCashOrBank
        ? balanceAfterReturn - totalReturn
        : balanceAfterReturn;

      const entries: LedgerEntry[] = [];
      if (isCashOrBank) {
        entries.push({
          id: `LED-S-${nowStamp}-PR-PAYIN`,
          partyType: 'supplier',
          partyId: targetSup.id,
          partyName: targetSup.name,
          date: payload.date,
          type: 'payment_in',
          amount: totalReturn,
          balanceAfter: finalBalanceEstimate,
          description: `Refund Received for ${returnNumber}`,
          referenceNumber: returnNumber,
          paymentMode: payload.settlementMode === 'Bank' ? payload.bankName || 'Bank' : 'Cash',
          ...creatorMeta
        });
      }
      entries.push({
        id: `LED-S-${nowStamp}-PR`,
        partyType: 'supplier',
        partyId: targetSup.id,
        partyName: targetSup.name,
        date: payload.date,
        type: 'purchase_return',
        amount: totalReturn,
        balanceAfter: balanceAfterReturn,
        description: ledgerDesc,
        referenceNumber: returnNumber,
        paymentMode:
          payload.settlementMode === 'Adjusted in Khata'
            ? 'Adjusted in Ledger'
            : payload.settlementMode,
        ...creatorMeta
      });

      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        [...entries, ...supplierLedgers],
        targetSup.id,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === targetSup.id
            ? {
                ...s,
                pendingBalance: finalBalance,
                totalPurchases: Math.max(0, s.totalPurchases - totalReturn)
              }
            : s
        )
      );
    }

    setPurchaseReturns((prev) => [newPurchaseReturn, ...prev]);
    logActivity({
      module: 'Purchase Return',
      action: 'Processed Purchase Return',
      referenceId: returnNumber,
      summary: `Returned ${summaryName} to ${targetSup.name} (${
        payload.settlementMode === 'Adjusted in Khata'
          ? 'Adjusted in Ledger'
          : payload.settlementMode
      })`,
      amount: totalReturn
    });
    return { ok: true, purchaseReturn: newPurchaseReturn };
  };

  // Wholesale Brand Activation Scheme & Claim Operations
  const activateSchemeImeis: InventoryContextType['activateSchemeImeis'] = (
    entryIds,
    activatedDate
  ) => {
    const idSet = new Set(entryIds);
    const actDate = activatedDate || new Date().toISOString().split('T')[0];
    const actMonth = actDate.slice(0, 7);
    let updatedCount = 0;

    setSchemeImeiEntries((prev) =>
      prev.map((se) => {
        if (idSet.has(se.id) && se.status === 'pending') {
          updatedCount += 1;
          return {
            ...se,
            status: 'activated',
            activatedDate: actDate,
            activatedMonth: actMonth
          };
        }
        return se;
      })
    );

    if (updatedCount > 0) {
      logActivity({
        module: 'Scheme & Claims',
        action: 'Marked IMEIs Activated',
        summary: `Marked ${updatedCount} unit(s) as Activated on ${actDate}`
      });
    }

    return { ok: true, count: updatedCount };
  };

  const activateSchemeByImei: InventoryContextType['activateSchemeByImei'] = (
    imei,
    activatedDate
  ) => {
    const clean = imei.trim().toLowerCase();
    if (!clean) {
      return { ok: false, error: 'Please scan or enter an IMEI number.' };
    }
    const found = schemeImeiEntries.find(
      (se) =>
        se.imei1.toLowerCase() === clean ||
        (se.imei2 && se.imei2.toLowerCase() === clean)
    );
    if (!found) {
      return {
        ok: false,
        error: `IMEI "${imei.trim()}" is not in any Brand Activation Scheme batch. Enroll its Purchase Bill first.`
      };
    }
    if (found.status === 'claimed') {
      return {
        ok: false,
        error: `IMEI ${found.imei1} (${found.modelName}) has already been Claim Settled.`
      };
    }
    if (found.status === 'activated') {
      return {
        ok: false,
        error: `IMEI ${found.imei1} (${found.modelName}) is already marked Activated (${found.activatedDate || ''}).`
      };
    }

    const actDate = activatedDate || new Date().toISOString().split('T')[0];
    const actMonth = actDate.slice(0, 7);
    const updatedEntry: SchemeImeiEntry = {
      ...found,
      status: 'activated',
      activatedDate: actDate,
      activatedMonth: actMonth
    };

    setSchemeImeiEntries((prev) =>
      prev.map((se) => (se.id === found.id ? updatedEntry : se))
    );

    logActivity({
      module: 'Scheme & Claims',
      action: 'Activated IMEI via Scanner',
      referenceId: found.imei1,
      summary: `Activated ${found.brand} ${found.modelName} (IMEI ${found.imei1}) · Claimable ${shopSettings.currencySymbol}${found.schemeAmount.toLocaleString()}`
    });

    return { ok: true, entry: updatedEntry };
  };

  const revertSchemeImeisToPending: InventoryContextType['revertSchemeImeisToPending'] = (
    entryIds
  ) => {
    const idSet = new Set(entryIds);
    let revertedCount = 0;
    setSchemeImeiEntries((prev) =>
      prev.map((se) => {
        if (idSet.has(se.id) && se.status === 'activated') {
          revertedCount += 1;
          return {
            ...se,
            status: 'pending',
            activatedDate: undefined,
            activatedMonth: undefined
          };
        }
        return se;
      })
    );
    return { ok: true, count: revertedCount };
  };

  const enrollPurchaseBillInScheme: InventoryContextType['enrollPurchaseBillInScheme'] = (
    billId,
    schemePercent
  ) => {
    const bill = purchaseBills.find((b) => b.id === billId);
    if (!bill) return { ok: false, count: 0, error: 'Purchase bill not found.' };
    const pct = Math.max(0.1, +Number(schemePercent).toFixed(2));
    if (Number.isNaN(pct) || pct <= 0) {
      return { ok: false, count: 0, error: 'Enter a valid Scheme % greater than 0.' };
    }

    const existingImeis = new Set(schemeImeiEntries.map((se) => se.imei1));
    const returnedImeis = new Set<string>();
    devices.forEach((d) => {
      if (d.status === 'Returned to Supplier') returnedImeis.add(d.imei1);
    });

    const newEntries: SchemeImeiEntry[] = [];
    const nowStamp = Date.now();

    bill.items.forEach((item, itemIdx) => {
      if (item.itemType !== 'device') return;
      if ((item.productCategory || 'mobile_phone') !== 'mobile_phone') return;
      const units =
        item.imeiEntries && item.imeiEntries.length > 0
          ? item.imeiEntries
          : item.imeis.map((im) => ({ imei1: im, imei2: undefined }));

      units.forEach((unit, uIdx) => {
        if (existingImeis.has(unit.imei1) || returnedImeis.has(unit.imei1)) return;
        const matchedDev = devices.find(
          (d) =>
            (item.createdDeviceIds && item.createdDeviceIds.includes(d.id)) ||
            d.imei1 === unit.imei1
        );
        const unitAmt = +((item.unitCostPrice * pct) / 100).toFixed(2);
        newEntries.push({
          id: `SCH-${nowStamp.toString().slice(-6)}-${itemIdx}-${uIdx}`,
          purchaseBillId: bill.id,
          purchaseBillNumber: bill.billNumber,
          purchaseDate: bill.date,
          supplierId: bill.supplierId,
          supplierName: bill.supplierName,
          deviceId: matchedDev?.id,
          imei1: unit.imei1,
          imei2: unit.imei2,
          brand: item.brand,
          modelName: item.modelName,
          variant: item.variant,
          color: item.color,
          unitCostPrice: item.unitCostPrice,
          schemePercent: pct,
          schemeAmount: unitAmt,
          status: 'pending'
        });
      });
    });

    if (newEntries.length === 0) {
      return {
        ok: false,
        count: 0,
        error: 'All smartphone IMEIs on this purchase bill are already enrolled or returned.'
      };
    }

    setSchemeImeiEntries((prev) => [...newEntries, ...prev]);
    setPurchaseBills((prev) =>
      prev.map((b) =>
        b.id === bill.id
          ? {
              ...b,
              activationSchemeEnabled: true,
              defaultSchemePercent: pct
            }
          : b
      )
    );

    logActivity({
      module: 'Scheme & Claims',
      action: 'Enrolled Purchase Bill in Scheme',
      referenceId: bill.billNumber,
      summary: `Enrolled ${newEntries.length} unit(s) from Bill #${bill.billNumber} at ${pct}% activation scheme`
    });

    return { ok: true, count: newEntries.length };
  };

  const settleSchemeClaim: InventoryContextType['settleSchemeClaim'] = ({
    supplierId,
    entryIds,
    settlementMode,
    bankName,
    claimDate,
    notes
  }) => {
    const targetSup = suppliers.find((s) => s.id === supplierId);
    if (!targetSup) {
      return { ok: false, error: 'Selected distributor / supplier account not found.' };
    }
    const idSet = new Set(entryIds);
    const eligible = schemeImeiEntries.filter(
      (se) =>
        idSet.has(se.id) &&
        se.supplierId === supplierId &&
        se.status === 'activated'
    );
    if (eligible.length === 0) {
      return {
        ok: false,
        error: 'Select at least one Activated (unclaimed) IMEI belonging to this distributor.'
      };
    }

    const totalClaimAmount = +eligible
      .reduce((sum, se) => sum + se.schemeAmount, 0)
      .toFixed(2);
    const seq = (schemeClaims.length + 1).toString().padStart(4, '0');
    const claimNumber = `CLM-2026-${seq}`;
    const claimId = `CLAIM-${Date.now()}`;
    const dateUsed = claimDate || new Date().toISOString().split('T')[0];
    const distinctBrands = Array.from(new Set(eligible.map((e) => e.brand))).join(', ');

    let linkedLedgerEntryId: string | undefined;
    let linkedCashBankTxId: string | undefined;

    if (settlementMode === 'khata') {
      const ledgerId = `LED-S-${Date.now()}-SCH`;
      linkedLedgerEntryId = ledgerId;
      const newEntry: LedgerEntry = {
        id: ledgerId,
        partyType: 'supplier',
        partyId: targetSup.id,
        partyName: targetSup.name,
        date: dateUsed,
        type: 'scheme_claim',
        amount: totalClaimAmount,
        balanceAfter: targetSup.pendingBalance + totalClaimAmount,
        description: `Brand Activation Scheme Claim #${claimNumber} (${eligible.length} unit${eligible.length > 1 ? 's' : ''} · ${distinctBrands})${notes?.trim() ? ` - ${notes.trim()}` : ''}`,
        referenceNumber: claimNumber,
        paymentMode: 'Scheme Claim',
        ...getCreatorMeta()
      };

      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        [newEntry, ...supplierLedgers],
        targetSup.id,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === targetSup.id ? { ...s, pendingBalance: finalBalance } : s
        )
      );
    } else {
      const isCash = settlementMode === 'cash';
      const resolvedBank = isCash ? undefined : bankName || 'Bank Transfer';
      linkedCashBankTxId = addCashBankTransaction({
        date: dateUsed,
        accountType: isCash ? 'cash' : 'bank',
        bankName: resolvedBank,
        type: 'in',
        amount: totalClaimAmount,
        category: 'other',
        description: `Brand Activation Scheme Claim #${claimNumber} (${targetSup.name} · ${eligible.length} unit${eligible.length > 1 ? 's' : ''})`,
        partyName: targetSup.name,
        reference: claimNumber
      });
    }

    const eligibleIdSet = new Set(eligible.map((e) => e.id));
    setSchemeImeiEntries((prev) =>
      prev.map((se) =>
        eligibleIdSet.has(se.id)
          ? {
              ...se,
              status: 'claimed',
              claimId,
              claimedDate: dateUsed
            }
          : se
      )
    );

    const newClaim: SchemeClaimRecord = {
      id: claimId,
      claimNumber,
      date: dateUsed,
      supplierId: targetSup.id,
      supplierName: targetSup.name,
      brandSummary: distinctBrands,
      imeiIds: eligible.map((e) => e.id),
      imeis: eligible.map((e) => e.imei1),
      unitCount: eligible.length,
      totalClaimAmount,
      settlementMode,
      bankName: settlementMode === 'bank' ? bankName || 'Bank Transfer' : undefined,
      linkedLedgerEntryId,
      linkedCashBankTxId,
      notes: notes?.trim() || undefined,
      ...getCreatorMeta()
    };

    setSchemeClaims((prev) => [newClaim, ...prev]);

    logActivity({
      module: 'Scheme & Claims',
      action: 'Settled Activation Scheme Claim',
      referenceId: claimNumber,
      summary: `Settled ${claimNumber} with ${targetSup.name} for ${eligible.length} unit(s) via ${settlementMode === 'khata' ? 'Distributor Ledger' : settlementMode === 'cash' ? 'Cash in Hand' : bankName || 'Bank'}`,
      amount: totalClaimAmount
    });

    return { ok: true, claim: newClaim };
  };

  // Purchase Orders (Pre-Delivery — zero stock or Khata impact until converted to Purchase Bill)
  const addPurchaseOrder: InventoryContextType['addPurchaseOrder'] = (poPayload) => {
    const poId = `PO-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const totalOrderedQty = poPayload.items.reduce((s, it) => s + it.orderedQty, 0);
    const estimatedSubtotal = +poPayload.items
      .reduce((s, it) => s + it.lineTotal, 0)
      .toFixed(2);
    const normalizedItems = poPayload.items.map((it) => ({
      ...it,
      receivedQty: 0
    }));
    const newOrder: PurchaseOrder = {
      ...poPayload,
      id: poId,
      items: normalizedItems,
      totalOrderedQty,
      totalReceivedQty: 0,
      estimatedSubtotal,
      status: 'Ordered',
      linkedBillIds: [],
      ...getCreatorMeta()
    };
    setPurchaseOrders((prev) => [newOrder, ...prev]);
    logActivity({
      module: 'Purchase Orders',
      action: 'Created Purchase Order',
      referenceId: newOrder.poNumber,
      summary: `Ordered ${totalOrderedQty} unit(s) from ${newOrder.supplierName} (PO #${newOrder.poNumber})`,
      amount: estimatedSubtotal
    });
    return newOrder;
  };

  const updatePurchaseOrder: InventoryContextType['updatePurchaseOrder'] = (poId, updates) => {
    const existing = purchaseOrders.find((p) => p.id === poId);
    if (!existing) return { ok: false, error: 'Purchase order not found.' };
    if (existing.status === 'Received' || existing.status === 'Partially Received') {
      return {
        ok: false,
        error: 'Cannot edit a Purchase Order that already has deliveries converted to Purchase Bills.'
      };
    }
    const totalOrderedQty = updates.items.reduce((s, it) => s + it.orderedQty, 0);
    const estimatedSubtotal = +updates.items.reduce((s, it) => s + it.lineTotal, 0).toFixed(2);
    setPurchaseOrders((prev) =>
      prev.map((po) =>
        po.id === poId
          ? {
              ...po,
              ...updates,
              items: updates.items.map((it) => ({ ...it, receivedQty: it.receivedQty || 0 })),
              totalOrderedQty,
              estimatedSubtotal
            }
          : po
      )
    );
    logActivity({
      module: 'Purchase Orders',
      action: 'Updated Purchase Order',
      referenceId: updates.poNumber,
      summary: `Updated PO #${updates.poNumber} (${updates.supplierName})`,
      amount: estimatedSubtotal
    });
    return { ok: true };
  };

  const updatePurchaseOrderStatus: InventoryContextType['updatePurchaseOrderStatus'] = (
    poId,
    status
  ) => {
    const target = purchaseOrders.find((p) => p.id === poId);
    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? { ...po, status } : po))
    );
    if (target) {
      logActivity({
        module: 'Purchase Orders',
        action: `Marked PO ${status}`,
        referenceId: target.poNumber,
        summary: `Updated PO #${target.poNumber} status to ${status}`
      });
    }
  };

  const deletePurchaseOrder: InventoryContextType['deletePurchaseOrder'] = (poId) => {
    const target = purchaseOrders.find((p) => p.id === poId);
    if (!target) return { ok: false, error: 'Purchase order not found.' };
    setPurchaseOrders((prev) => prev.filter((p) => p.id !== poId));
    logActivity({
      module: 'Purchase Orders',
      action: 'Deleted Purchase Order',
      referenceId: target.poNumber,
      summary: `Deleted PO #${target.poNumber} (${target.supplierName})`,
      amount: target.estimatedSubtotal
    });
    return { ok: true };
  };

  // Monthly 2% Sales / Item Backup (Rebate) Tracker
  const updateMonthlyBackupConfig: InventoryContextType['updateMonthlyBackupConfig'] = (
    updates
  ) => {
    setMonthlyBackupConfig((prev) => ({ ...prev, ...updates }));
  };

  const settleMonthlyBackupRebate: InventoryContextType['settleMonthlyBackupRebate'] = ({
    month,
    supplierId,
    rebatePercent,
    scope,
    scopeSummary,
    grossEligibleSales,
    eligibleReturns,
    netEligibleSales,
    eligibleUnitsCount,
    claimAmount,
    settlementMode,
    bankName,
    claimDate,
    notes
  }) => {
    const targetSup = suppliers.find((s) => s.id === supplierId);
    if (!targetSup) {
      return { ok: false, error: 'Selected Company / Distributor account not found.' };
    }
    if (claimAmount <= 0) {
      return { ok: false, error: 'Rebate claim amount must be greater than zero.' };
    }

    const seq = (monthlyBackupClaims.length + 1).toString().padStart(4, '0');
    const claimNumber = `BKP-${month.replace('-', '')}-${seq}`;
    const claimId = `MBKP-${Date.now()}`;
    const dateUsed = claimDate || new Date().toISOString().split('T')[0];

    let linkedLedgerEntryId: string | undefined;
    let linkedCashBankTxId: string | undefined;

    if (settlementMode === 'khata') {
      const ledgerId = `LED-S-${Date.now()}-BKP`;
      linkedLedgerEntryId = ledgerId;
      const newEntry: LedgerEntry = {
        id: ledgerId,
        partyType: 'supplier',
        partyId: targetSup.id,
        partyName: targetSup.name,
        date: dateUsed,
        type: 'scheme_claim',
        amount: +claimAmount.toFixed(2),
        balanceAfter: targetSup.pendingBalance + claimAmount,
        description: `Monthly ${rebatePercent}% Backup Rebate (${month}) #${claimNumber} · ${scopeSummary}${
          notes?.trim() ? ` - ${notes.trim()}` : ''
        }`,
        referenceNumber: claimNumber,
        paymentMode: 'Monthly Backup',
        ...getCreatorMeta()
      };

      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        [newEntry, ...supplierLedgers],
        targetSup.id,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === targetSup.id ? { ...s, pendingBalance: finalBalance } : s
        )
      );
    } else {
      const isCash = settlementMode === 'cash';
      const resolvedBank = isCash ? undefined : bankName || 'Bank Transfer';
      linkedCashBankTxId = addCashBankTransaction({
        date: dateUsed,
        accountType: isCash ? 'cash' : 'bank',
        bankName: resolvedBank,
        type: 'in',
        amount: +claimAmount.toFixed(2),
        category: 'other',
        description: `Monthly ${rebatePercent}% Backup Rebate (${month}) #${claimNumber} (${targetSup.name})`,
        partyName: targetSup.name,
        reference: claimNumber
      });
    }

    const newRecord: MonthlyBackupClaimRecord = {
      id: claimId,
      claimNumber,
      month,
      date: dateUsed,
      supplierId: targetSup.id,
      supplierName: targetSup.name,
      rebatePercent,
      scope,
      scopeSummary,
      grossEligibleSales,
      eligibleReturns,
      netEligibleSales,
      eligibleUnitsCount,
      claimAmount: +claimAmount.toFixed(2),
      settlementMode,
      bankName: settlementMode === 'bank' ? bankName || 'Bank Transfer' : undefined,
      linkedLedgerEntryId,
      linkedCashBankTxId,
      notes: notes?.trim() || undefined,
      ...getCreatorMeta()
    };

    setMonthlyBackupClaims((prev) => [newRecord, ...prev]);

    logActivity({
      module: 'Scheme & Claims',
      action: 'Settled Monthly Backup Rebate',
      referenceId: claimNumber,
      summary: `Settled ${month} ${rebatePercent}% backup rebate (${claimNumber}) with ${targetSup.name} via ${
        settlementMode === 'khata'
          ? 'Distributor Ledger'
          : settlementMode === 'cash'
          ? 'Cash in Hand'
          : bankName || 'Bank'
      }`,
      amount: +claimAmount.toFixed(2)
    });

    return { ok: true, claim: newRecord };
  };

  const deleteMonthlyBackupClaim: InventoryContextType['deleteMonthlyBackupClaim'] = (
    claimId
  ) => {
    const claim = monthlyBackupClaims.find((c) => c.id === claimId);
    if (!claim) return { ok: false, error: 'Monthly backup settlement record not found.' };

    if (claim.settlementMode === 'khata' && claim.linkedLedgerEntryId) {
      const remaining = supplierLedgers.filter((e) => e.id !== claim.linkedLedgerEntryId);
      const { updatedLedgers, finalBalance } = recomputePartyLedgers(
        remaining,
        claim.supplierId,
        'supplier'
      );
      setSupplierLedgers(updatedLedgers);
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === claim.supplierId ? { ...s, pendingBalance: finalBalance } : s
        )
      );
    } else if (claim.linkedCashBankTxId) {
      const linkedTx = cashBankTransactions.find((t) => t.id === claim.linkedCashBankTxId);
      if (linkedTx) {
        setCashBankTransactions((prev) => prev.filter((t) => t.id !== linkedTx.id));
        if (linkedTx.accountType === 'bank' && linkedTx.bankName) {
          setBankAccounts((prev) =>
            prev.map((b) =>
              b.accountName.toLowerCase() === linkedTx.bankName?.toLowerCase()
                ? { ...b, currentBalance: b.currentBalance - linkedTx.amount }
                : b
            )
          );
        }
      }
    }

    setMonthlyBackupClaims((prev) => prev.filter((c) => c.id !== claimId));
    logActivity({
      module: 'Scheme & Claims',
      action: 'Reversed Monthly Backup Rebate',
      referenceId: claim.claimNumber,
      summary: `Reversed ${claim.month} backup rebate ${claim.claimNumber} (${claim.supplierName})`,
      amount: claim.claimAmount
    });
    return { ok: true };
  };

  // Daily Cash Counter Closing / Z-Report
  const saveDailyCashClosing: InventoryContextType['saveDailyCashClosing'] = ({
    date,
    shiftLabel,
    accounts,
    denominations,
    varianceReason,
    postVarianceAdjustment
  }) => {
    if (!date) return { ok: false, error: 'Closing date is required.' };
    const lock = getLockedPeriodForDate(date);
    if (lock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
      };
    }
    if (!accounts || accounts.length === 0) {
      return { ok: false, error: 'At least one account must be included in closing.' };
    }

    const totalOpening = +accounts.reduce((s, a) => s + a.openingBalance, 0).toFixed(2);
    const totalDayIn = +accounts.reduce((s, a) => s + a.dayIn, 0).toFixed(2);
    const totalDayOut = +accounts.reduce((s, a) => s + a.dayOut, 0).toFixed(2);
    const totalExpected = +accounts.reduce((s, a) => s + a.expectedClosing, 0).toFixed(2);
    const totalActual = +accounts.reduce((s, a) => s + a.actualCounted, 0).toFixed(2);
    const totalVariance = +(totalActual - totalExpected).toFixed(2);
    const status =
      Math.abs(totalVariance) < 0.01
        ? 'matched'
        : totalVariance < 0
        ? 'shortage'
        : 'excess';

    const seq = (dailyCashClosings.length + 1).toString().padStart(4, '0');
    const closingNumber = `ZRP-${date.replace(/-/g, '')}-${seq}`;
    const closingId = `ZCLOSE-${Date.now()}`;
    const actor = currentUser || staffUsers[0];
    const nowIso = new Date().toISOString();

    const linkedAdjustmentTxIds: string[] = [];
    if (postVarianceAdjustment) {
      accounts.forEach((acc) => {
        if (Math.abs(acc.variance) >= 0.01) {
          const txId = addCashBankTransaction({
            date,
            accountType: acc.accountType,
            bankName: acc.accountType === 'bank' ? acc.accountName : undefined,
            type: acc.variance > 0 ? 'in' : 'out',
            amount: +Math.abs(acc.variance).toFixed(2),
            category: 'other',
            reference: closingNumber,
            description: `Z-Report Counter ${acc.variance > 0 ? 'Excess' : 'Shortage'} Adjustment (${closingNumber} - ${acc.accountName})${
              varianceReason?.trim() ? `: ${varianceReason.trim()}` : ''
            }`
          });
          linkedAdjustmentTxIds.push(txId);
        }
      });
    }

    const newRecord: DailyCashClosingRecord = {
      id: closingId,
      closingNumber,
      date,
      shiftLabel: shiftLabel?.trim() || 'End of Day Closing',
      accounts,
      denominations: denominations && denominations.length > 0 ? denominations : undefined,
      totalOpening,
      totalDayIn,
      totalDayOut,
      totalExpected,
      totalActual,
      totalVariance,
      status,
      varianceReason: varianceReason?.trim() || undefined,
      closedByUserId: actor?.id,
      closedByName: actor?.name || 'Store Admin',
      closedByRole: (actor?.role || 'Admin') as UserRole,
      closedAt: nowIso,
      adjustmentPosted: linkedAdjustmentTxIds.length > 0,
      linkedAdjustmentTxIds: linkedAdjustmentTxIds.length > 0 ? linkedAdjustmentTxIds : undefined
    };

    setDailyCashClosings((prev) => [newRecord, ...prev]);

    logActivity({
      module: 'Daily Cash Closing',
      action: 'Saved Daily Cash Closing (Z-Report)',
      referenceId: closingNumber,
      summary: `Closed ${date} (${newRecord.shiftLabel}) · Expected ${totalExpected.toLocaleString()} · Actual ${totalActual.toLocaleString()} · Variance ${totalVariance >= 0 ? '+' : ''}${totalVariance.toLocaleString()}`,
      amount: totalActual
    });

    return { ok: true, record: newRecord };
  };

  const deleteDailyCashClosing: InventoryContextType['deleteDailyCashClosing'] = (closingId) => {
    const target = dailyCashClosings.find((c) => c.id === closingId);
    if (!target) return { ok: false, error: 'Closing record not found.' };

    const lock = getLockedPeriodForDate(target.date);
    if (lock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
      };
    }

    if (target.linkedAdjustmentTxIds && target.linkedAdjustmentTxIds.length > 0) {
      target.linkedAdjustmentTxIds.forEach((txId) => {
        deleteCashBankTransaction(txId);
      });
    }

    setDailyCashClosings((prev) => prev.filter((c) => c.id !== closingId));
    logActivity({
      module: 'Daily Cash Closing',
      action: 'Deleted Daily Cash Closing',
      referenceId: target.closingNumber,
      summary: `Deleted Z-Report ${target.closingNumber} for ${target.date}`,
      amount: target.totalActual
    });
    return { ok: true };
  };

  // Physical Stock Audit & Reconciliation
  const saveStockAuditSession: InventoryContextType['saveStockAuditSession'] = (payload) => {
    const seq = (stockAudits.length + 1).toString().padStart(4, '0');
    const auditNumber = `AUD-${payload.date.replace(/-/g, '')}-${seq}`;
    const actor = currentUser || staffUsers[0];
    const newAudit: StockAuditSessionRecord = {
      ...payload,
      id: `STKAUD-${Date.now()}`,
      auditNumber,
      auditedByUserId: actor?.id,
      auditedByName: actor?.name || 'Store Admin',
      auditedByRole: (actor?.role || 'Admin') as UserRole,
      createdAt: new Date().toISOString()
    };

    setStockAudits((prev) => [newAudit, ...prev]);
    logActivity({
      module: 'Stock Audit',
      action: 'Saved Physical Stock Audit',
      referenceId: auditNumber,
      summary: `Audit ${auditNumber} (${newAudit.title}): ${newAudit.summary.matchedUnitsCount} matched, ${newAudit.summary.missingUnitsCount} missing, ${newAudit.summary.excessUnitsCount} excess`
    });
    return newAudit;
  };

  const postStockAuditAdjustment: InventoryContextType['postStockAuditAdjustment'] = (auditId) => {
    const target = stockAudits.find((a) => a.id === auditId);
    if (!target) return { ok: false, error: 'Audit record not found.' };
    if (target.adjustmentPosted) {
      return { ok: false, error: 'Stock adjustment has already been posted for this audit.' };
    }

    const missingDeviceIds = new Set(
      target.unitRows
        .filter((u) => u.classification === 'missing' && u.deviceId)
        .map((u) => u.deviceId as string)
    );
    const foundArchivedDeviceIds = new Set(
      target.unitRows
        .filter(
          (u) =>
            u.classification === 'excess' &&
            u.deviceId &&
            (u.systemStatus === 'Audit Missing' || u.systemStatus === 'Returned')
        )
        .map((u) => u.deviceId as string)
    );

    let updatedDevicesCount = 0;
    if (missingDeviceIds.size > 0 || foundArchivedDeviceIds.size > 0) {
      setDevices((prev) =>
        prev.map((d) => {
          if (missingDeviceIds.has(d.id) && d.status === 'In Stock') {
            updatedDevicesCount += 1;
            return {
              ...d,
              status: 'Audit Missing',
              notes: `${d.notes ? `${d.notes} | ` : ''}Marked Missing in Audit #${target.auditNumber} (${target.date})`
            };
          }
          if (foundArchivedDeviceIds.has(d.id) && (d.status === 'Audit Missing' || d.status === 'Returned')) {
            updatedDevicesCount += 1;
            return {
              ...d,
              status: 'In Stock',
              notes: `${d.notes ? `${d.notes} | ` : ''}Restored to In Stock in Audit #${target.auditNumber} (${target.date})`
            };
          }
          return d;
        })
      );
    }

    const batchAdjustmentByAccId = new Map<string, number>();
    target.batchRows.forEach((b) => {
      if (b.accessoryId && b.varianceQty !== 0) {
        batchAdjustmentByAccId.set(b.accessoryId, Math.max(0, b.countedQty));
      }
    });

    if (batchAdjustmentByAccId.size > 0) {
      setAccessories((prev) =>
        prev.map((acc) => {
          if (batchAdjustmentByAccId.has(acc.id)) {
            return {
              ...acc,
              stockQuantity: batchAdjustmentByAccId.get(acc.id)!
            };
          }
          return acc;
        })
      );
    }

    const actor = currentUser || staffUsers[0];
    const nowIso = new Date().toISOString();
    setStockAudits((prev) =>
      prev.map((a) =>
        a.id === auditId
          ? {
              ...a,
              adjustmentPosted: true,
              adjustmentPostedAt: nowIso,
              adjustmentPostedBy: actor?.name || 'Store Admin',
              unitRows: a.unitRows.map((u) =>
                missingDeviceIds.has(u.deviceId || '') || foundArchivedDeviceIds.has(u.deviceId || '')
                  ? { ...u, adjustmentApplied: true }
                  : u
              ),
              batchRows: a.batchRows.map((b) =>
                b.accessoryId && b.varianceQty !== 0 ? { ...b, adjustmentApplied: true } : b
              )
            }
          : a
      )
    );

    const summaryMsg = `Adjusted ${missingDeviceIds.size} missing unit(s), restored ${foundArchivedDeviceIds.size} found unit(s), and updated ${batchAdjustmentByAccId.size} batch item count(s).`;
    logActivity({
      module: 'Stock Audit',
      action: 'Posted Stock Audit Adjustment',
      referenceId: target.auditNumber,
      summary: `${target.auditNumber}: ${summaryMsg}`
    });

    return { ok: true, summary: summaryMsg };
  };

  const deleteStockAuditSession: InventoryContextType['deleteStockAuditSession'] = (auditId) => {
    const target = stockAudits.find((a) => a.id === auditId);
    if (!target) return { ok: false, error: 'Audit record not found.' };
    setStockAudits((prev) => prev.filter((a) => a.id !== auditId));
    logActivity({
      module: 'Stock Audit',
      action: 'Deleted Stock Audit Session',
      referenceId: target.auditNumber,
      summary: `Deleted audit record ${target.auditNumber} (${target.title})`
    });
    return { ok: true };
  };

  // Safe Delete Ledger Entries (with linked Bill/Invoice/Return & Cash/Bank rollback + chronological recalculation)
  const deleteSupplierLedgerEntry: InventoryContextType['deleteSupplierLedgerEntry'] = (
    supplierId,
    entryId
  ) => {
    const entry = supplierLedgers.find((e) => e.id === entryId && e.partyId === supplierId);
    const targetSup = suppliers.find((s) => s.id === supplierId);
    if (!entry) return { ok: false, error: 'Ledger entry not found.' };
    const entryLock = getLockedPeriodForDate(entry.date);
    if (entryLock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(entryLock.month)} (${entryLock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
      };
    }

    // 1. Linked Purchase Bill -> delegate to deletePurchaseBill (checks IMEI sold guard)
    if (entry.type === 'purchase' && entry.referenceNumber) {
      const linkedBill = purchaseBills.find(
        (b) => b.supplierId === supplierId && b.billNumber === entry.referenceNumber
      );
      if (linkedBill) {
        return deletePurchaseBill(linkedBill.id);
      }
    }

    // 2. Linked Sale Invoice (Dual Party) -> rollback invoice, stock, cash/bank & ledger
    if (entry.type === 'sale' && entry.referenceNumber) {
      const linkedInv = invoices.find(
        (inv) =>
          inv.partyType === 'supplier' &&
          inv.partyId === supplierId &&
          inv.invoiceNumber === entry.referenceNumber
      );
      if (linkedInv) {
        return deleteInvoice(linkedInv.id);
      }
    }

    // 3. Linked Purchase Return -> restore returned items to In Stock, reverse cash/bank & remove return
    if (entry.type === 'purchase_return' && entry.referenceNumber) {
      const linkedPr = purchaseReturns.find(
        (pr) =>
          pr.supplierId === supplierId &&
          (pr.returnNumber === entry.referenceNumber || pr.id === entry.referenceNumber)
      );
      if (linkedPr) {
        const retDevIds = new Set(
          (linkedPr.items || []).filter((it) => it.itemType === 'device').map((it) => it.itemId)
        );
        const retImeis = new Set(
          (linkedPr.imei || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        );
        if (retDevIds.size > 0 || retImeis.size > 0) {
          setDevices((prev) =>
            prev.map((d) =>
              retDevIds.has(d.id) || retImeis.has(d.imei1)
                ? { ...d, status: 'In Stock' }
                : d
            )
          );
        }
        const retAccs = (linkedPr.items || []).filter((it) => it.itemType === 'accessory');
        if (retAccs.length > 0) {
          setAccessories((prev) =>
            prev.map((acc) => {
              const matched = retAccs.filter((ra) => ra.itemId === acc.id);
              if (matched.length === 0) return acc;
              const qty = matched.reduce((s, m) => s + m.quantity, 0);
              return { ...acc, stockQuantity: acc.stockQuantity + qty };
            })
          );
        }
        const prRef = linkedPr.returnNumber || linkedPr.id;
        const linkedTxs = cashBankTransactions.filter((tx) => tx.reference === prRef);
        if (linkedTxs.length > 0) {
          const txIds = new Set(linkedTxs.map((t) => t.id));
          setCashBankTransactions((prev) => prev.filter((t) => !txIds.has(t.id)));
          linkedTxs.forEach((mTx) => {
            if (mTx.accountType === 'bank' && mTx.bankName) {
              setBankAccounts((prev) =>
                prev.map((b) =>
                  b.accountName.toLowerCase() === mTx.bankName?.toLowerCase()
                    ? {
                        ...b,
                        currentBalance:
                          mTx.type === 'in'
                            ? b.currentBalance - mTx.amount
                            : b.currentBalance + mTx.amount
                      }
                    : b
                )
              );
            }
          });
        }
        setPurchaseReturns((prev) => prev.filter((pr) => pr.id !== linkedPr.id));
        const remaining = supplierLedgers.filter(
          (e) => !(e.partyId === supplierId && e.referenceNumber === entry.referenceNumber)
        );
        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          remaining,
          supplierId,
          'supplier'
        );
        setSupplierLedgers(updatedLedgers);
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === supplierId
              ? {
                  ...s,
                  pendingBalance: finalBalance,
                  totalPurchases: s.totalPurchases + linkedPr.returnAmount
                }
              : s
          )
        );
        return { ok: true };
      }
    }

    // 4. Linked Brand Activation Scheme Claim OR Monthly Backup Rebate -> rollback cleanly
    if (entry.type === 'scheme_claim') {
      const linkedClaim = schemeClaims.find(
        (c) =>
          c.linkedLedgerEntryId === entry.id ||
          (entry.referenceNumber && c.claimNumber === entry.referenceNumber)
      );
      if (linkedClaim) {
        const claimImeiIdSet = new Set(linkedClaim.imeiIds);
        setSchemeImeiEntries((prev) =>
          prev.map((se) =>
            claimImeiIdSet.has(se.id) || se.claimId === linkedClaim.id
              ? {
                  ...se,
                  status: 'activated',
                  claimId: undefined,
                  claimedDate: undefined
                }
              : se
          )
        );
        setSchemeClaims((prev) => prev.filter((c) => c.id !== linkedClaim.id));
      }

      const linkedMonthlyClaim = monthlyBackupClaims.find(
        (c) =>
          c.linkedLedgerEntryId === entry.id ||
          (entry.referenceNumber && c.claimNumber === entry.referenceNumber)
      );
      if (linkedMonthlyClaim) {
        setMonthlyBackupClaims((prev) =>
          prev.filter((c) => c.id !== linkedMonthlyClaim.id)
        );
      }
    }

    // 5. Manual entry (Payment In, Payment Out, Opening Balance, Adjustment, manual Purchase/Sale)
    if (
      entry.paymentMode !== 'Opening' &&
      (entry.type === 'payment_in' || entry.type === 'payment_out')
    ) {
      reverseCashBankForEntry(entry, targetSup?.name);
    }

    const remaining = supplierLedgers.filter((e) => e.id !== entryId);
    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      remaining,
      supplierId,
      'supplier'
    );
    setSupplierLedgers(updatedLedgers);
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === supplierId
          ? {
              ...s,
              pendingBalance: finalBalance,
              openingBalance: entry.paymentMode === 'Opening' ? 0 : s.openingBalance,
              totalPurchases:
                entry.paymentMode !== 'Opening' && entry.type === 'purchase'
                  ? Math.max(0, s.totalPurchases - entry.amount)
                  : s.totalPurchases
            }
          : s
      )
    );
    logActivity({
      module: 'Suppliers Khata',
      action: 'Deleted Supplier Ledger Entry',
      referenceId: entry.referenceNumber || entryId,
      summary: `Deleted ${entry.type} entry for ${targetSup?.name || entry.partyName}: ${entry.description}`,
      amount: entry.amount
    });
    return { ok: true };
  };

  const deleteCustomerLedgerEntry: InventoryContextType['deleteCustomerLedgerEntry'] = (
    customerId,
    entryId
  ) => {
    const entry = customerLedgers.find((e) => e.id === entryId && e.partyId === customerId);
    const targetCust = customers.find((c) => c.id === customerId);
    if (!entry) return { ok: false, error: 'Ledger entry not found.' };
    const entryLock = getLockedPeriodForDate(entry.date);
    if (entryLock) {
      return {
        ok: false,
        error: `Accounting period ${formatPeriodMonthLabel(entryLock.month)} (${entryLock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
      };
    }

    // 1. Linked Sale Invoice -> rollback invoice, restock devices/accessories, reverse cash/bank & ledger
    if (entry.type === 'sale' && entry.referenceNumber) {
      const linkedInv = invoices.find(
        (inv) =>
          inv.invoiceNumber === entry.referenceNumber &&
          (inv.partyId === customerId || !inv.partyId)
      );
      if (linkedInv) {
        return deleteInvoice(linkedInv.id);
      }
    }

    // 2. Linked Sale Return -> mark restocked devices back to Sold, decrement accessory stock, reverse cash/bank & remove return
    if (entry.type === 'sale_return' && entry.referenceNumber) {
      const linkedSr = saleReturns.find(
        (sr) =>
          (sr.partyId === customerId || !sr.partyId) &&
          (sr.returnNumber === entry.referenceNumber || sr.id === entry.referenceNumber)
      );
      if (linkedSr) {
        const srDevIds = new Set(
          (linkedSr.items || []).filter((it) => it.itemType === 'device').map((it) => it.itemId)
        );
        const srImeis = new Set(
          (linkedSr.imei || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        );
        if (srDevIds.size > 0 || srImeis.size > 0) {
          setDevices((prev) =>
            prev.map((d) =>
              srDevIds.has(d.id) || srImeis.has(d.imei1)
                ? {
                    ...d,
                    status: 'Sold',
                    soldInvoiceId: linkedSr.invoiceNumber
                  }
                : d
            )
          );
        }
        const srAccs = (linkedSr.items || []).filter((it) => it.itemType === 'accessory');
        if (srAccs.length > 0) {
          setAccessories((prev) =>
            prev.map((acc) => {
              const matched = srAccs.filter((sa) => sa.itemId === acc.id);
              if (matched.length === 0) return acc;
              const qty = matched.reduce((s, m) => s + m.quantity, 0);
              return { ...acc, stockQuantity: Math.max(0, acc.stockQuantity - qty) };
            })
          );
        }
        const srRef = linkedSr.returnNumber || linkedSr.id;
        const linkedTxs = cashBankTransactions.filter((tx) => tx.reference === srRef);
        if (linkedTxs.length > 0) {
          const txIds = new Set(linkedTxs.map((t) => t.id));
          setCashBankTransactions((prev) => prev.filter((t) => !txIds.has(t.id)));
          linkedTxs.forEach((mTx) => {
            if (mTx.accountType === 'bank' && mTx.bankName) {
              setBankAccounts((prev) =>
                prev.map((b) =>
                  b.accountName.toLowerCase() === mTx.bankName?.toLowerCase()
                    ? {
                        ...b,
                        currentBalance:
                          mTx.type === 'in'
                            ? b.currentBalance - mTx.amount
                            : b.currentBalance + mTx.amount
                      }
                    : b
                )
              );
            }
          });
        }
        setSaleReturns((prev) => prev.filter((sr) => sr.id !== linkedSr.id));
        const remaining = customerLedgers.filter(
          (e) => !(e.partyId === customerId && e.referenceNumber === entry.referenceNumber)
        );
        const { updatedLedgers, finalBalance } = recomputePartyLedgers(
          remaining,
          customerId,
          'customer'
        );
        setCustomerLedgers(updatedLedgers);
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === customerId
              ? {
                  ...c,
                  currentBalance: finalBalance,
                  totalSales: c.totalSales + linkedSr.refundAmount
                }
              : c
          )
        );
        return { ok: true };
      }
    }

    // 3. Manual entry (Payment In, Payment Out, Opening Balance, Adjustment, manual Sale)
    if (
      entry.paymentMode !== 'Opening' &&
      (entry.type === 'payment_in' || entry.type === 'payment_out')
    ) {
      reverseCashBankForEntry(entry, targetCust?.name);
    }

    const remaining = customerLedgers.filter((e) => e.id !== entryId);
    const { updatedLedgers, finalBalance } = recomputePartyLedgers(
      remaining,
      customerId,
      'customer'
    );
    setCustomerLedgers(updatedLedgers);
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              currentBalance: finalBalance,
              openingBalance: entry.paymentMode === 'Opening' ? 0 : c.openingBalance,
              totalSales:
                entry.paymentMode !== 'Opening' && entry.type === 'sale'
                  ? Math.max(0, c.totalSales - entry.amount)
                  : c.totalSales
            }
          : c
      )
    );
    logActivity({
      module: 'Customers Khata',
      action: 'Deleted Customer Ledger Entry',
      referenceId: entry.referenceNumber || entryId,
      summary: `Deleted ${entry.type} entry for ${targetCust?.name || entry.partyName}: ${entry.description}`,
      amount: entry.amount
    });
    return { ok: true };
  };

  const findItemByImeiOrBarcode = (code: string) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return {};

    const device = devices.find(
      (d) =>
        d.imei1.toLowerCase() === clean ||
        (d.imei2 && d.imei2.toLowerCase() === clean) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === clean) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === clean) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === clean) ||
        d.barcode.toLowerCase() === clean
    );

    const accessory = accessories.find(
      (a) => a.barcode.toLowerCase() === clean || a.sku.toLowerCase() === clean
    );

    return { device, accessory };
  };

  const updateShopSettings = (settings: Partial<ShopSettings>) => {
    setShopSettings((prev) => {
      const next = normalizeShopSettings(settings, prev);
      setFirms((prevFirms) =>
        prevFirms.map((f) =>
          f.id === activeFirmId
            ? {
                ...f,
                firmName: next.shopName || f.firmName,
                branchCode: next.branchCode || f.branchCode,
                address: next.address ?? f.address,
                phone: next.phone ?? f.phone,
                email: next.email ?? f.email,
                tagline: next.tagline ?? f.tagline,
                headerText: next.headerText ?? f.headerText,
                taxNumber: next.taxNumber ?? f.taxNumber,
                currencySymbol: next.currencySymbol || f.currencySymbol,
                taxRatePercent: next.taxRatePercent ?? f.taxRatePercent
              }
            : f
        )
      );
      return next;
    });
  };

  // =========================================================================
  // QUOTATIONS / ESTIMATES (ZERO STOCK OR KHATA IMPACT)
  // =========================================================================
  const addQuotation: InventoryContextType['addQuotation'] = (quoteData) => {
    const now = new Date();
    const year = now.getFullYear();
    const seq = quotations.length + 1;
    const quoteNumber = `QT-${year}-${String(seq).padStart(4, '0')}`;
    const actor = currentUser || staffUsers[0];
    const created: Quotation = {
      ...quoteData,
      id: `QTN-${now.getTime()}`,
      quoteNumber,
      createdByUserId: actor?.id,
      createdByName: actor?.name || 'Store Staff',
      createdByRole: actor?.role,
      createdAt: now.toISOString()
    };
    setQuotations((prev) => [created, ...prev]);
    logActivity({
      module: 'Quotations',
      action: 'Created Quotation / Estimate',
      referenceId: created.quoteNumber,
      summary: `Created estimate ${created.quoteNumber} for ${created.customerName} (${created.items.length} items)`,
      amount: created.grandTotal
    });
    return created;
  };

  const updateQuotation: InventoryContextType['updateQuotation'] = (id, updates) => {
    setQuotations((prev) =>
      prev.map((q) => (q.id === id ? { ...q, ...updates } : q))
    );
  };

  const updateQuotationStatus: InventoryContextType['updateQuotationStatus'] = (
    id,
    status,
    convertedInvoiceNumber
  ) => {
    const existing = quotations.find((q) => q.id === id);
    setQuotations((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              status,
              ...(convertedInvoiceNumber ? { convertedInvoiceNumber } : {})
            }
          : q
      )
    );
    if (existing) {
      logActivity({
        module: 'Quotations',
        action: `Quotation Marked ${status}`,
        referenceId: existing.quoteNumber,
        summary: `Updated ${existing.quoteNumber} status to ${status}${
          convertedInvoiceNumber ? ` (Invoice ${convertedInvoiceNumber})` : ''
        }`,
        amount: existing.grandTotal
      });
    }
  };

  const deleteQuotation: InventoryContextType['deleteQuotation'] = (id) => {
    const existing = quotations.find((q) => q.id === id);
    setQuotations((prev) => prev.filter((q) => q.id !== id));
    if (existing) {
      logActivity({
        module: 'Quotations',
        action: 'Deleted Quotation',
        referenceId: existing.quoteNumber,
        summary: `Deleted estimate ${existing.quoteNumber} for ${existing.customerName}`,
        amount: existing.grandTotal
      });
    }
  };

  // =========================================================================
  // SALES STAFF COMMISSION RULES
  // =========================================================================
  const addCommissionRule: InventoryContextType['addCommissionRule'] = (ruleData) => {
    const newRule: CommissionRule = {
      ...ruleData,
      id: `CMRULE-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      createdAt: new Date().toISOString()
    };
    setCommissionRules((prev) => [newRule, ...prev]);
    logActivity({
      module: 'Commissions',
      action: 'Created Commission Rule',
      referenceId: newRule.id,
      summary: `${newRule.label} (${newRule.scope} · ${newRule.rateType}: ${newRule.rateValue})`
    });
    return newRule;
  };

  const updateCommissionRule: InventoryContextType['updateCommissionRule'] = (id, updates) => {
    setCommissionRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    );
  };

  const deleteCommissionRule: InventoryContextType['deleteCommissionRule'] = (id) => {
    const target = commissionRules.find((r) => r.id === id);
    setCommissionRules((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      logActivity({
        module: 'Commissions',
        action: 'Deleted Commission Rule',
        referenceId: id,
        summary: `Deleted commission rule: ${target.label}`
      });
    }
  };

  // =========================================================================
  // WARRANTY, BOX-OPENED DOA & REPLACEMENT CLAIMS
  // =========================================================================
  const addWarrantyClaim: InventoryContextType['addWarrantyClaim'] = (payload) => {
    if (!payload.issueDescription.trim()) {
      return { ok: false, error: 'Please describe the fault or warranty claim reason.' };
    }
    if (payload.quantity <= 0) {
      return { ok: false, error: 'Claim quantity must be at least 1.' };
    }

    const seq = (warrantyClaims.length + 1).toString().padStart(4, '0');
    const claimNumber = `CLM-2026-${seq}`;
    let previousDeviceStatus: DeviceItem['status'] | undefined;

    if (payload.itemType === 'device') {
      const targetDev = devices.find(
        (d) =>
          d.id === payload.itemId ||
          (payload.imei && d.imei1 === payload.imei) ||
          (payload.chassisNumber && d.chassisNumber === payload.chassisNumber) ||
          (payload.serialNumber && d.serialNumber === payload.serialNumber)
      );
      if (targetDev) {
        previousDeviceStatus = targetDev.status;
        if (targetDev.status === 'Warranty Claim') {
          return {
            ok: false,
            error: `Unit ${targetDev.chassisNumber || targetDev.imei1} is already in an active Warranty Claim.`
          };
        }
        setDevices((prev) =>
          prev.map((d) =>
            d.id === targetDev.id
              ? {
                  ...d,
                  status: 'Warranty Claim',
                  notes: d.notes
                    ? `${d.notes} · Warranty Claim ${claimNumber}`
                    : `Warranty Claim ${claimNumber}`
                }
              : d
          )
        );
      }
    } else {
      const targetAcc = accessories.find((a) => a.id === payload.itemId);
      if (targetAcc && payload.source !== 'customer_warranty') {
        if (targetAcc.stockQuantity < payload.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${targetAcc.brand} ${targetAcc.name} (Available: ${targetAcc.stockQuantity}).`
          };
        }
        setAccessories((prev) =>
          prev.map((a) =>
            a.id === targetAcc.id
              ? { ...a, stockQuantity: Math.max(0, a.stockQuantity - payload.quantity) }
              : a
          )
        );
      }
    }

    const actor = currentUser || staffUsers[0];
    const newClaim: WarrantyClaimRecord = {
      id: `WCLM-${Date.now()}`,
      claimNumber,
      date: payload.date,
      source: payload.source,
      status: 'Pending Claim',
      itemType: payload.itemType,
      itemId: payload.itemId,
      productCategory: payload.productCategory,
      brand: payload.brand,
      modelName: payload.modelName,
      variant: payload.variant,
      imei: payload.imei,
      chassisNumber: payload.chassisNumber,
      serialNumber: payload.serialNumber,
      quantity: payload.quantity,
      unitCost: payload.unitCost,
      previousDeviceStatus,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      invoiceNumber: payload.invoiceNumber,
      supplierId: payload.supplierId,
      supplierName: payload.supplierName,
      issueDescription: payload.issueDescription.trim(),
      notes: payload.notes?.trim() || undefined,
      createdByUserId: actor?.id,
      createdByName: actor?.name || 'Store Admin',
      createdAt: new Date().toISOString()
    };

    setWarrantyClaims((prev) => [newClaim, ...prev]);
    logActivity({
      module: 'Warranty & Claims',
      action: 'Logged Warranty / Replacement Claim',
      referenceId: claimNumber,
      summary: `${claimNumber}: ${payload.brand} ${payload.modelName}${payload.imei ? ` [${payload.imei}]` : ''} (${payload.source})`
    });
    return { ok: true, claim: newClaim };
  };

  const updateWarrantyClaimStatus: InventoryContextType['updateWarrantyClaimStatus'] = (
    params
  ) => {
    const existing = warrantyClaims.find((c) => c.id === params.claimId);
    if (!existing) {
      return { ok: false, error: 'Warranty claim record not found.' };
    }

    const resDate = params.resolutionDate || new Date().toISOString().split('T')[0];
    let linkedSupplierLedgerEntryId = existing.linkedSupplierLedgerEntryId;
    let linkedCashBankTxId = existing.linkedCashBankTxId;
    let replacementDeviceId = existing.replacementDeviceId;

    if (params.status === 'Replaced by Supplier') {
      if (existing.itemType === 'device') {
        const repImei =
          params.replacementImei?.trim() ||
          params.replacementChassisNumber?.trim() ||
          params.replacementSerialNumber?.trim();
        const origDev = devices.find((d) => d.id === existing.itemId);
        if (repImei) {
          const dup = devices.find(
            (d) =>
              d.id !== existing.itemId &&
              (d.imei1.toLowerCase() === repImei.toLowerCase() ||
                (d.chassisNumber && d.chassisNumber.toLowerCase() === repImei.toLowerCase()) ||
                (d.serialNumber && d.serialNumber.toLowerCase() === repImei.toLowerCase()))
          );
          if (dup) {
            return {
              ok: false,
              error: `Replacement identifier "${repImei}" already exists in inventory.`
            };
          }
          const newRepDevId = `DEV-REP-${Date.now().toString().slice(-6)}`;
          replacementDeviceId = newRepDevId;
          const isCustomerReturnFlow = existing.source === 'customer_warranty';
          const resolvedUnitCategory: UnitTrackedCategory =
            existing.productCategory && existing.productCategory !== 'accessory'
              ? existing.productCategory
              : origDev?.productCategory || 'mobile_phone';
          const newRepDevice: DeviceItem = {
            id: newRepDevId,
            productCategory: resolvedUnitCategory,
            brand: existing.brand,
            modelName: existing.modelName,
            variant: existing.variant || origDev?.variant || 'Standard',
            color: origDev?.color || 'Standard',
            imei1: params.replacementImei?.trim() || repImei,
            chassisNumber: params.replacementChassisNumber?.trim() || undefined,
            serialNumber: params.replacementSerialNumber?.trim() || undefined,
            condition: origDev?.condition || 'Brand New',
            purchaseCost: origDev?.purchaseCost ?? existing.unitCost,
            wholesalePrice: origDev?.wholesalePrice ?? Math.round(existing.unitCost * 1.05),
            sellingPrice: origDev?.sellingPrice ?? Math.round(existing.unitCost * 1.12),
            status: isCustomerReturnFlow ? 'Sold' : 'In Stock',
            purchaseDate: origDev?.purchaseDate || resDate,
            soldDate: isCustomerReturnFlow ? resDate : undefined,
            soldInvoiceId: isCustomerReturnFlow ? existing.invoiceNumber : undefined,
            supplierId: existing.supplierId || origDev?.supplierId || '',
            barcode: repImei,
            warrantyMonths: origDev?.warrantyMonths ?? 12,
            notes: `Replacement for ${existing.claimNumber} (Old: ${existing.chassisNumber || existing.imei || existing.serialNumber || existing.itemId})`
          };
          setDevices((prev) => [
            newRepDevice,
            ...prev.map((d) =>
              d.id === existing.itemId ? { ...d, status: 'Returned to Supplier' as const } : d
            )
          ]);
        } else if (origDev) {
          // Same unit repaired/restored
          setDevices((prev) =>
            prev.map((d) =>
              d.id === origDev.id
                ? {
                    ...d,
                    status: existing.source === 'customer_warranty' ? 'Sold' : 'In Stock'
                  }
                : d
            )
          );
        }
      } else {
        // Accessory batch replaced by supplier -> restock if store/DOA stock was deducted
        if (existing.source !== 'customer_warranty' && existing.status === 'Pending Claim') {
          setAccessories((prev) =>
            prev.map((a) =>
              a.id === existing.itemId
                ? { ...a, stockQuantity: a.stockQuantity + existing.quantity }
                : a
            )
          );
        }
      }
    } else if (params.status === 'Credit Note Issued') {
      const lock = getLockedPeriodForDate(resDate);
      if (lock) {
        return {
          ok: false,
          error: `Accounting period ${formatPeriodMonthLabel(lock.month)} (${lock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock.`
        };
      }
      const creditAmt = Math.max(
        0,
        +(params.creditNoteAmount ?? existing.unitCost * existing.quantity).toFixed(2)
      );
      if (creditAmt <= 0) {
        return { ok: false, error: 'Enter a valid Credit Note amount greater than 0.' };
      }
      const mode = params.creditSettlementMode || 'khata';
      if (existing.supplierId) {
        const sup = suppliers.find((s) => s.id === existing.supplierId);
        if (sup) {
          const stamp = Date.now();
          const newEntries: LedgerEntry[] = [];
          if (mode === 'cash' || mode === 'bank') {
            linkedCashBankTxId = addCashBankTransaction({
              date: resDate,
              accountType: mode === 'cash' ? 'cash' : 'bank',
              bankName: mode === 'bank' ? params.bankName || 'Bank Transfer' : undefined,
              type: 'in',
              amount: creditAmt,
              category: 'purchase',
              description: `Warranty Credit Refund ${existing.claimNumber} (${existing.brand} ${existing.modelName})`,
              partyName: sup.name,
              reference: existing.claimNumber
            });
            newEntries.push({
              id: `LED-S-${stamp}-WCLM-PAY`,
              partyType: 'supplier',
              partyId: sup.id,
              partyName: sup.name,
              date: resDate,
              type: 'payment_in',
              amount: creditAmt,
              balanceAfter: sup.pendingBalance,
              description: `Cash/Bank Refund for Warranty Claim ${existing.claimNumber}`,
              referenceNumber: existing.claimNumber,
              paymentMode: mode === 'bank' ? params.bankName || 'Bank' : 'Cash',
              ...getCreatorMeta()
            });
          }
          const creditEntryId = `LED-S-${stamp}-WCLM-CR`;
          linkedSupplierLedgerEntryId = creditEntryId;
          newEntries.push({
            id: creditEntryId,
            partyType: 'supplier',
            partyId: sup.id,
            partyName: sup.name,
            date: resDate,
            type: 'purchase_return',
            amount: creditAmt,
            balanceAfter: sup.pendingBalance + creditAmt,
            description: `Warranty Credit Note ${existing.claimNumber}: ${existing.brand} ${existing.modelName}${
              existing.imei ? ` [${existing.imei}]` : ''
            }`,
            referenceNumber: existing.claimNumber,
            paymentMode: mode === 'khata' ? 'Adjusted in Ledger' : mode === 'bank' ? 'Bank' : 'Cash',
            ...getCreatorMeta()
          });
          const { updatedLedgers, finalBalance } = recomputePartyLedgers(
            [...newEntries, ...supplierLedgers],
            sup.id,
            'supplier'
          );
          setSupplierLedgers(updatedLedgers);
          setSuppliers((prev) =>
            prev.map((s) => (s.id === sup.id ? { ...s, pendingBalance: finalBalance } : s))
          );
        }
      } else if (mode === 'cash' || mode === 'bank') {
        linkedCashBankTxId = addCashBankTransaction({
          date: resDate,
          accountType: mode === 'cash' ? 'cash' : 'bank',
          bankName: mode === 'bank' ? params.bankName || 'Bank Transfer' : undefined,
          type: 'in',
          amount: creditAmt,
          category: 'purchase',
          description: `Warranty Credit Refund ${existing.claimNumber} (${existing.brand} ${existing.modelName})`,
          partyName: existing.supplierName || existing.brand,
          reference: existing.claimNumber
        });
      }
      if (existing.itemType === 'device') {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === existing.itemId ? { ...d, status: 'Returned to Supplier' } : d
          )
        );
      }
    } else if (params.status === 'Handed Over to Customer') {
      if (existing.itemType === 'device' && !existing.replacementDeviceId) {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === existing.itemId
              ? {
                  ...d,
                  status: existing.source === 'customer_warranty' ? 'Sold' : 'In Stock'
                }
              : d
          )
        );
      }
    }

    setWarrantyClaims((prev) =>
      prev.map((c) =>
        c.id === params.claimId
          ? {
              ...c,
              status: params.status,
              resolutionDate: resDate,
              replacementImei: params.replacementImei?.trim() || c.replacementImei,
              replacementSerialNumber:
                params.replacementSerialNumber?.trim() || c.replacementSerialNumber,
              replacementChassisNumber:
                params.replacementChassisNumber?.trim() || c.replacementChassisNumber,
              replacementDeviceId,
              creditNoteAmount: params.creditNoteAmount ?? c.creditNoteAmount,
              creditSettlementMode: params.creditSettlementMode ?? c.creditSettlementMode,
              linkedSupplierLedgerEntryId,
              linkedCashBankTxId,
              notes: params.notes?.trim() || c.notes
            }
          : c
      )
    );

    logActivity({
      module: 'Warranty & Claims',
      action: `Claim Status -> ${params.status}`,
      referenceId: existing.claimNumber,
      summary: `Updated ${existing.claimNumber} (${existing.brand} ${existing.modelName}) to ${params.status}`,
      amount: params.creditNoteAmount
    });
    return { ok: true };
  };

  const deleteWarrantyClaim: InventoryContextType['deleteWarrantyClaim'] = (claimId) => {
    const target = warrantyClaims.find((c) => c.id === claimId);
    if (!target) return { ok: false, error: 'Claim record not found.' };

    // Restore original device status if still in Warranty Claim
    if (target.itemType === 'device' && target.previousDeviceStatus) {
      setDevices((prev) =>
        prev.map((d) =>
          d.id === target.itemId && d.status === 'Warranty Claim'
            ? { ...d, status: target.previousDeviceStatus! }
            : d
        )
      );
    } else if (
      target.itemType === 'accessory' &&
      target.source !== 'customer_warranty' &&
      target.status === 'Pending Claim'
    ) {
      setAccessories((prev) =>
        prev.map((a) =>
          a.id === target.itemId
            ? { ...a, stockQuantity: a.stockQuantity + target.quantity }
            : a
        )
      );
    }

    setWarrantyClaims((prev) => prev.filter((c) => c.id !== claimId));
    logActivity({
      module: 'Warranty & Claims',
      action: 'Deleted Warranty Claim',
      referenceId: target.claimNumber,
      summary: `Deleted claim ${target.claimNumber} (${target.brand} ${target.modelName})`
    });
    return { ok: true };
  };

  // =========================================================================
  // BUNDLE & COMBO OFFERS
  // =========================================================================
  const addComboBundle: InventoryContextType['addComboBundle'] = (bundleData) => {
    const cleanCode = bundleData.code.trim();
    if (!bundleData.name.trim() || !cleanCode) {
      return { ok: false, error: 'Bundle name and scannable combo code are required.' };
    }
    if (bundleData.items.length === 0) {
      return { ok: false, error: 'Add at least one item or accessory to the combo bundle.' };
    }
    if (comboBundles.some((b) => b.code.toLowerCase() === cleanCode.toLowerCase())) {
      return { ok: false, error: `Combo code "${cleanCode}" already exists.` };
    }
    const newBundle: ComboBundle = {
      ...bundleData,
      code: cleanCode,
      name: bundleData.name.trim(),
      id: `CMB-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString()
    };
    setComboBundles((prev) => [newBundle, ...prev]);
    logActivity({
      module: 'Bundles & Combos',
      action: 'Created Combo Bundle',
      referenceId: newBundle.code,
      summary: `Created combo "${newBundle.name}" (${newBundle.items.length} items @ ${newBundle.comboPrice})`,
      amount: newBundle.comboPrice
    });
    return { ok: true, bundle: newBundle };
  };

  const updateComboBundle: InventoryContextType['updateComboBundle'] = (id, updates) => {
    if (
      updates.code &&
      comboBundles.some(
        (b) => b.id !== id && b.code.toLowerCase() === updates.code!.trim().toLowerCase()
      )
    ) {
      return { ok: false, error: `Combo code "${updates.code}" is already used by another bundle.` };
    }
    setComboBundles((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
    return { ok: true };
  };

  const deleteComboBundle: InventoryContextType['deleteComboBundle'] = (id) => {
    const target = comboBundles.find((b) => b.id === id);
    setComboBundles((prev) => prev.filter((b) => b.id !== id));
    if (target) {
      logActivity({
        module: 'Bundles & Combos',
        action: 'Deleted Combo Bundle',
        referenceId: target.code,
        summary: `Deleted combo bundle "${target.name}"`
      });
    }
  };

  // =========================================================================
  // DEMAND LIST & STOCK ARRIVAL ALERTS
  // =========================================================================
  const openArrivalAlertModal = () => setIsArrivalAlertModalOpen(true);
  const closeArrivalAlertModal = () => setIsArrivalAlertModalOpen(false);
  const dismissArrivalAlert = (alertId: string) => {
    setStockArrivalAlerts((prev) => {
      const next = prev.filter((a) => a.id !== alertId);
      if (next.length === 0) setIsArrivalAlertModalOpen(false);
      return next;
    });
  };
  const dismissAllArrivalAlerts = () => {
    setStockArrivalAlerts([]);
    setIsArrivalAlertModalOpen(false);
  };

  const addDemandEntry: InventoryContextType['addDemandEntry'] = (input) => {
    const customerName = input.customerName.trim();
    const customerPhone = input.customerPhone.trim();
    const requestedItem = input.requestedItem.trim();
    if (!customerName || !customerPhone || !requestedItem) {
      return {
        ok: false,
        error: 'Customer name, mobile/WhatsApp number, and requested item are required.'
      };
    }
    const nowIso = new Date().toISOString();
    const creator = getCreatorMeta();
    const newEntry: DemandEntry = {
      id: `DEM-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
      customerName,
      customerPhone,
      requestedItem,
      brand: input.brand?.trim() || undefined,
      modelName: input.modelName?.trim() || undefined,
      category: input.category || 'mobile_phone',
      quantity: Math.max(1, Math.round(input.quantity || 1)),
      expectedPrice:
        input.expectedPrice !== undefined && input.expectedPrice > 0
          ? input.expectedPrice
          : undefined,
      notes: input.notes?.trim() || undefined,
      dateRecorded: input.dateRecorded || nowIso.split('T')[0],
      status: input.status || 'Pending / Waiting',
      createdAt: nowIso,
      updatedAt: nowIso,
      createdByUserId: creator.createdByUserId,
      createdByName: creator.createdByName
    };
    setDemandEntries((prev) => [newEntry, ...prev]);
    logActivity({
      module: 'Demand List',
      action: 'Logged Customer Demand',
      referenceId: newEntry.id,
      summary: `${customerName} (${customerPhone}) requested ${newEntry.quantity}x ${requestedItem}`,
      amount: newEntry.expectedPrice
    });
    return { ok: true, entry: newEntry };
  };

  const updateDemandEntry: InventoryContextType['updateDemandEntry'] = (id, updates) => {
    const nowIso = new Date().toISOString();
    setDemandEntries((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              ...updates,
              updatedAt: nowIso
            }
          : d
      )
    );
  };

  const updateDemandStatus: InventoryContextType['updateDemandStatus'] = (id, status) => {
    const target = demandEntries.find((d) => d.id === id);
    const nowIso = new Date().toISOString();
    setDemandEntries((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status,
              updatedAt: nowIso,
              notifiedAt: status === 'Notified / Contacted' ? nowIso : d.notifiedAt,
              fulfilledAt: status === 'Fulfilled / Sold' ? nowIso : d.fulfilledAt
            }
          : d
      )
    );
    if (status !== 'Pending / Waiting') {
      setStockArrivalAlerts((prev) => prev.filter((a) => a.demandId !== id));
    }
    if (target) {
      logActivity({
        module: 'Demand List',
        action: `Demand Status -> ${status}`,
        referenceId: target.id,
        summary: `Updated demand for ${target.customerName} (${target.requestedItem}) to ${status}`
      });
    }
  };

  const deleteDemandEntry: InventoryContextType['deleteDemandEntry'] = (id) => {
    const target = demandEntries.find((d) => d.id === id);
    setDemandEntries((prev) => prev.filter((d) => d.id !== id));
    setStockArrivalAlerts((prev) => prev.filter((a) => a.demandId !== id));
    if (target) {
      logActivity({
        module: 'Demand List',
        action: 'Deleted Demand Entry',
        referenceId: target.id,
        summary: `Deleted demand request from ${target.customerName} (${target.requestedItem})`
      });
    }
  };

  // =========================================================================
  // 30-DAY CUSTOMER CARE & REPEAT VISIT TRACKER (Does NOT mutate invoices/ledgers)
  // =========================================================================
  const markCustomerCareFollowedUp: InventoryContextType['markCustomerCareFollowedUp'] = (
    invoice,
    messagePreview
  ) => {
    const nowIso = new Date().toISOString();
    const actor = getCreatorMeta();
    const existing = customerCareFollowUps.find(
      (f) => f.invoiceId === invoice.id || f.id === invoice.id
    );
    const nextRecord: CustomerCareFollowUpRecord = {
      id: existing?.id || invoice.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName,
      customerPhone: invoice.customerPhone,
      status: 'followed_up',
      updatedAt: nowIso,
      followedUpAt: nowIso,
      ignoredAt: undefined,
      actionByUserId: actor.createdByUserId,
      actionByName: actor.createdByName,
      whatsappLaunchedCount: (existing?.whatsappLaunchedCount || 0) + 1,
      lastMessagePreview: messagePreview || existing?.lastMessagePreview
    };

    setCustomerCareFollowUps((prev) => {
      const rest = prev.filter((f) => f.invoiceId !== invoice.id && f.id !== invoice.id);
      return [nextRecord, ...rest];
    });

    logActivity({
      module: 'Customer Care',
      action: 'Sent 30-Day WhatsApp Follow-Up',
      referenceId: invoice.invoiceNumber,
      summary: `Followed up with ${invoice.customerName} (${invoice.customerPhone}) for Invoice #${invoice.invoiceNumber}`
    });
    return nextRecord;
  };

  const ignoreCustomerCareFollowUp: InventoryContextType['ignoreCustomerCareFollowUp'] = (
    invoice,
    notes
  ) => {
    const nowIso = new Date().toISOString();
    const actor = getCreatorMeta();
    const existing = customerCareFollowUps.find(
      (f) => f.invoiceId === invoice.id || f.id === invoice.id
    );
    const nextRecord: CustomerCareFollowUpRecord = {
      id: existing?.id || invoice.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName,
      customerPhone: invoice.customerPhone,
      status: 'ignored',
      updatedAt: nowIso,
      followedUpAt: existing?.followedUpAt,
      ignoredAt: nowIso,
      actionByUserId: actor.createdByUserId,
      actionByName: actor.createdByName,
      notes: notes?.trim() || existing?.notes,
      whatsappLaunchedCount: existing?.whatsappLaunchedCount || 0,
      lastMessagePreview: existing?.lastMessagePreview
    };

    setCustomerCareFollowUps((prev) => {
      const rest = prev.filter((f) => f.invoiceId !== invoice.id && f.id !== invoice.id);
      return [nextRecord, ...rest];
    });

    logActivity({
      module: 'Customer Care',
      action: 'Ignored 30-Day Follow-Up',
      referenceId: invoice.invoiceNumber,
      summary: `Dismissed 30-day follow-up for ${invoice.customerName} on Invoice #${invoice.invoiceNumber} (invoice & ledger untouched)`
    });
    return nextRecord;
  };

  const reopenCustomerCareFollowUp: InventoryContextType['reopenCustomerCareFollowUp'] = (
    invoiceId
  ) => {
    const target = customerCareFollowUps.find(
      (f) => f.invoiceId === invoiceId || f.id === invoiceId
    );
    setCustomerCareFollowUps((prev) =>
      prev.filter((f) => f.invoiceId !== invoiceId && f.id !== invoiceId)
    );
    if (target) {
      logActivity({
        module: 'Customer Care',
        action: 'Restored Follow-Up to Pending Queue',
        referenceId: target.invoiceNumber,
        summary: `Restored ${target.customerName} (Invoice #${target.invoiceNumber}) back to Due Queue`
      });
    }
  };

  // Factory zero reset for active firm only (preserves staff accounts so admin stays signed in)
  const clearDatabaseToZero = () => {
    setProductModels([]);
    setCustomBrands(DEFAULT_DEVICE_BRANDS);
    setDevices([]);
    setAccessories([]);
    setSuppliers([]);
    setCustomers([]);
    setCustomerLedgers([]);
    setSupplierLedgers([]);
    setCashBankTransactions([]);
    setBankAccounts([]);
    setRepairs([]);
    setInvoices([]);
    setPurchaseBills([]);
    setPurchaseOrders([]);
    setSaleReturns([]);
    setPurchaseReturns([]);
    setSchemeImeiEntries([]);
    setSchemeClaims([]);
    setMonthlyBackupClaims([]);
    setMonthlyBackupConfig(initialMonthlyBackupConfig);
    setDailyCashClosings([]);
    setStockAudits([]);
    setCommissionRules([]);
    setWarrantyClaims([]);
    setComboBundles([]);
    setLockedPeriods([]);
    setQuotations([]);
    setPriceChangeLogs([]);
    setDemandEntries([]);
    setCustomerCareFollowUps([]);
    setStockArrivalAlerts([]);
    setIsArrivalAlertModalOpen(false);
    setCart([]);
    [
      'product_models',
      'brands',
      'devices',
      'accessories',
      'suppliers',
      'customers',
      'cust_ledgers',
      'sup_ledgers',
      'cashbank_txs',
      'bank_accounts',
      'repairs',
      'invoices',
      'quotations',
      'purchase_bills',
      'purchase_orders',
      'sale_returns',
      'purchase_returns',
      'scheme_imeis',
      'scheme_claims',
      'monthly_backup_claims',
      'monthly_backup_config',
      'daily_cash_closings',
      'stock_audits',
      'commission_rules',
      'warranty_claims',
      'combo_bundles',
      'locked_periods',
      'price_change_logs',
      'demand_entries',
      'customer_care_followups'
    ].forEach((suffix) => removeFirmLocalKey(activeFirmId, suffix));
    logActivity({
      module: 'Backup & Restore',
      action: 'Cleared Store Database to Zero',
      summary: `Cleared all transactional, inventory, and ledger records to zero for ${activeFirm.firmName}`
    });
  };

  const resetAllData = () => {
    clearDatabaseToZero();
  };

  const buildBackupPayload = (): BackupFilePayload => {
    return {
      appName: shopSettings.shopName || 'Apex Cellular Hub',
      version: '4.1',
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser ? `${currentUser.name} (${currentUser.role})` : 'Store Admin',
      counts: {
        productModels: productModels.length,
        devices: devices.length,
        accessories: accessories.length,
        purchaseBills: purchaseBills.length,
        purchaseOrders: purchaseOrders.length,
        purchaseReturns: purchaseReturns.length,
        invoices: invoices.length,
        quotations: quotations.length,
        saleReturns: saleReturns.length,
        customers: customers.length,
        suppliers: suppliers.length,
        customerLedgers: customerLedgers.length,
        supplierLedgers: supplierLedgers.length,
        cashBankTransactions: cashBankTransactions.length,
        bankAccounts: bankAccounts.length,
        repairs: repairs.length,
        schemeImeiEntries: schemeImeiEntries.length,
        schemeClaims: schemeClaims.length,
        monthlyBackupClaims: monthlyBackupClaims.length,
        dailyCashClosings: dailyCashClosings.length,
        stockAudits: stockAudits.length,
        commissionRules: commissionRules.length,
        warrantyClaims: warrantyClaims.length,
        comboBundles: comboBundles.length,
        lockedPeriods: lockedPeriods.length,
        priceChangeLogs: priceChangeLogs.length,
        demandEntries: demandEntries.length,
        customerCareFollowUps: customerCareFollowUps.length,
        staffUsers: staffUsers.length,
        shiftSessions: shiftSessions.length,
        activityLogs: activityLogs.length
      },
      data: {
        shopSettings,
        productModels,
        customBrands,
        devices,
        accessories,
        suppliers,
        customers,
        customerLedgers,
        supplierLedgers,
        cashBankTransactions,
        bankAccounts,
        repairs,
        invoices,
        quotations,
        purchaseBills,
        purchaseOrders,
        saleReturns,
        purchaseReturns,
        schemeImeiEntries,
        schemeClaims,
        monthlyBackupConfig,
        monthlyBackupClaims,
        dailyCashClosings,
        stockAudits,
        commissionRules,
        warrantyClaims,
        comboBundles,
        lockedPeriods,
        priceChangeLogs,
        demandEntries,
        customerCareFollowUps,
        staffUsers,
        shiftSessions,
        activityLogs
      }
    };
  };

  const validateBackupJson = (jsonString: string): BackupValidationResult => {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') {
        return { valid: false, error: 'Backup file does not contain a valid JSON object.' };
      }

      // Support both v4 nested `{ appName, version, exportedAt, counts, data: {...} }` and legacy v3.3 flat format
      const source =
        parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

      const arrayCollections = [
        'devices',
        'accessories',
        'customers',
        'suppliers',
        'invoices',
        'purchaseBills',
        'productModels'
      ];
      const hasAtLeastOneValidCollection = arrayCollections.some((k) =>
        Array.isArray(source[k])
      );

      if (!hasAtLeastOneValidCollection) {
        return {
          valid: false,
          error:
            'Unrecognized backup structure. Required CellularPOS inventory, sales, or party collections are missing.'
        };
      }

      // Check that any present collection is strictly an Array
      const optionalArrays = [
        'productModels',
        'customBrands',
        'devices',
        'accessories',
        'suppliers',
        'customers',
        'customerLedgers',
        'supplierLedgers',
        'cashBankTransactions',
        'bankAccounts',
        'repairs',
        'invoices',
        'quotations',
        'purchaseBills',
        'purchaseOrders',
        'saleReturns',
        'purchaseReturns',
        'schemeImeiEntries',
        'schemeClaims',
        'monthlyBackupClaims',
        'dailyCashClosings',
        'stockAudits',
        'commissionRules',
        'warrantyClaims',
        'comboBundles',
        'lockedPeriods',
        'priceChangeLogs',
        'demandEntries',
        'customerCareFollowUps',
        'staffUsers',
        'shiftSessions',
        'activityLogs'
      ];
      for (const key of optionalArrays) {
        if (source[key] !== undefined && !Array.isArray(source[key])) {
          return {
            valid: false,
            error: `Corrupted backup field "${key}": expected an array.`
          };
        }
      }

      const safeSettings: ShopSettings =
        source.shopSettings && typeof source.shopSettings === 'object'
          ? {
              ...initialShopSettings,
              ...source.shopSettings,
              printConfig: {
                ...DEFAULT_PRINT_CONFIG,
                ...(source.shopSettings.printConfig || {})
              }
            }
          : shopSettings;

      const normalizedPayload: BackupFilePayload = {
        appName: parsed.appName || safeSettings.shopName || 'Apex Cellular Hub',
        version: parsed.version || '3.x',
        exportedAt: parsed.exportedAt || parsed.exportDate || new Date().toISOString(),
        exportedBy: parsed.exportedBy,
        counts: {
          productModels: (source.productModels || []).length,
          devices: (source.devices || []).length,
          accessories: (source.accessories || []).length,
          purchaseBills: (source.purchaseBills || []).length,
          purchaseOrders: (source.purchaseOrders || []).length,
          purchaseReturns: (source.purchaseReturns || []).length,
          invoices: (source.invoices || []).length,
          quotations: (source.quotations || []).length,
          saleReturns: (source.saleReturns || []).length,
          customers: (source.customers || []).length,
          suppliers: (source.suppliers || []).length,
          customerLedgers: (source.customerLedgers || []).length,
          supplierLedgers: (source.supplierLedgers || []).length,
          cashBankTransactions: (source.cashBankTransactions || []).length,
          bankAccounts: (source.bankAccounts || []).length,
          repairs: (source.repairs || []).length,
          schemeImeiEntries: (source.schemeImeiEntries || []).length,
          schemeClaims: (source.schemeClaims || []).length,
          monthlyBackupClaims: (source.monthlyBackupClaims || []).length,
          dailyCashClosings: (source.dailyCashClosings || []).length,
          stockAudits: (source.stockAudits || []).length,
          commissionRules: (source.commissionRules || []).length,
          warrantyClaims: (source.warrantyClaims || []).length,
          comboBundles: (source.comboBundles || []).length,
          lockedPeriods: (source.lockedPeriods || []).length,
          priceChangeLogs: (source.priceChangeLogs || []).length,
          demandEntries: (source.demandEntries || []).length,
          customerCareFollowUps: (source.customerCareFollowUps || []).length,
          staffUsers: (source.staffUsers || staffUsers).length,
          shiftSessions: (source.shiftSessions || []).length,
          activityLogs: (source.activityLogs || []).length
        },
        data: {
          shopSettings: safeSettings,
          productModels: source.productModels || [],
          customBrands:
            Array.isArray(source.customBrands) && source.customBrands.length > 0
              ? source.customBrands
              : DEFAULT_DEVICE_BRANDS,
          devices: source.devices || [],
          accessories: source.accessories || [],
          suppliers: source.suppliers || [],
          customers: source.customers || [],
          customerLedgers: source.customerLedgers || [],
          supplierLedgers: source.supplierLedgers || [],
          cashBankTransactions: source.cashBankTransactions || [],
          bankAccounts: source.bankAccounts || [],
          repairs: source.repairs || [],
          invoices: source.invoices || [],
          quotations: source.quotations || [],
          purchaseBills: source.purchaseBills || [],
          purchaseOrders: source.purchaseOrders || [],
          saleReturns: source.saleReturns || [],
          purchaseReturns: source.purchaseReturns || [],
          schemeImeiEntries: source.schemeImeiEntries || [],
          schemeClaims: source.schemeClaims || [],
          monthlyBackupConfig: source.monthlyBackupConfig
            ? { ...initialMonthlyBackupConfig, ...source.monthlyBackupConfig }
            : initialMonthlyBackupConfig,
          monthlyBackupClaims: source.monthlyBackupClaims || [],
          dailyCashClosings: source.dailyCashClosings || [],
          stockAudits: source.stockAudits || [],
          commissionRules: source.commissionRules || [],
          warrantyClaims: source.warrantyClaims || [],
          comboBundles: source.comboBundles || [],
          lockedPeriods: source.lockedPeriods || [],
          priceChangeLogs: source.priceChangeLogs || [],
          demandEntries: source.demandEntries || [],
          customerCareFollowUps: source.customerCareFollowUps || [],
          staffUsers: source.staffUsers,
          shiftSessions: source.shiftSessions,
          activityLogs: source.activityLogs
        }
      };

      return {
        valid: true,
        payload: normalizedPayload,
        summary: {
          appName: normalizedPayload.appName,
          version: normalizedPayload.version,
          exportedAt: normalizedPayload.exportedAt,
          counts: normalizedPayload.counts
        }
      };
    } catch (err) {
      return {
        valid: false,
        error:
          err instanceof Error
            ? `Invalid JSON syntax: ${err.message}`
            : 'Invalid JSON file format.'
      };
    }
  };

  const restoreDatabaseBackup = (
    payload: BackupFilePayload
  ): { ok: boolean; error?: string } => {
    try {
      const d = payload.data;
      const verNum = parseFloat(payload.version || '0');
      const shouldFlipLegacy = Number.isNaN(verNum) || verNum < 4.1;
      const normalizedParties = normalizeUnifiedPartyData({
        rawSuppliers: d.suppliers || [],
        rawCustomers: d.customers || [],
        rawSupLedgers: d.supplierLedgers || [],
        rawCustLedgers: d.customerLedgers || [],
        shouldFlipLegacySupplierSign: shouldFlipLegacy
      });
      localStorage.setItem(UNIFIED_BAL_MIGRATION_FLAG, '1');

      setProductModels(d.productModels || []);
      setCustomBrands(
        d.customBrands && d.customBrands.length > 0 ? d.customBrands : DEFAULT_DEVICE_BRANDS
      );
      setDevices(d.devices || []);
      setAccessories(d.accessories || []);
      setSuppliers(normalizedParties.suppliers);
      setCustomers(normalizedParties.customers);
      setCustomerLedgers(normalizedParties.customerLedgers);
      setSupplierLedgers(normalizedParties.supplierLedgers);
      setCashBankTransactions(d.cashBankTransactions || []);
      setBankAccounts(d.bankAccounts || []);
      setRepairs(d.repairs || []);
      setInvoices(d.invoices || []);
      setQuotations(d.quotations || []);
      setPurchaseBills(d.purchaseBills || []);
      setPurchaseOrders(d.purchaseOrders || []);
      setSaleReturns(d.saleReturns || []);
      setPurchaseReturns(d.purchaseReturns || []);
      setSchemeImeiEntries(d.schemeImeiEntries || []);
      setSchemeClaims(d.schemeClaims || []);
      setMonthlyBackupConfig(
        d.monthlyBackupConfig
          ? { ...initialMonthlyBackupConfig, ...d.monthlyBackupConfig }
          : initialMonthlyBackupConfig
      );
      setMonthlyBackupClaims(d.monthlyBackupClaims || []);
      setDailyCashClosings(d.dailyCashClosings || []);
      setStockAudits(d.stockAudits || []);
      setCommissionRules(d.commissionRules || []);
      setWarrantyClaims(d.warrantyClaims || []);
      setComboBundles(d.comboBundles || []);
      setLockedPeriods(d.lockedPeriods || []);
      setPriceChangeLogs(d.priceChangeLogs || []);
      setDemandEntries(d.demandEntries || []);
      setCustomerCareFollowUps(d.customerCareFollowUps || []);
      if (d.shopSettings) setShopSettings(normalizeShopSettings(d.shopSettings, initialShopSettings));
      if (Array.isArray(d.staffUsers) && d.staffUsers.length > 0) {
        const restoredUsers = normalizeStaffUsersWithDefaultAdmin(
          d.staffUsers,
          isAdminPasswordCustomizedLocal(),
          activeFirmId
        );
        setStaffUsers(restoredUsers);
        restoredUsers.forEach((ru) => {
          if (!ru.isSuperAdmin && ru.id !== 'USR-ADMIN') {
            void upsertStaffAccountDoc(ru, activeFirmId);
          }
        });
        if (
          !(isSuperAdmin && currentUserId === 'USR-ADMIN') &&
          !restoredUsers.some((u) => u.id === currentUserId && u.isActive)
        ) {
          const fallbackAdmin =
            restoredUsers.find((u) => u.role === 'Admin' && u.isActive) || restoredUsers[0];
          setCurrentUserId(fallbackAdmin?.id || (isSuperAdmin ? 'USR-ADMIN' : null));
        }
      }
      if (Array.isArray(d.shiftSessions)) {
        setShiftSessions(d.shiftSessions);
      }
      const restoredLogs = Array.isArray(d.activityLogs) ? d.activityLogs : [];
      const actor = currentUser || staffUsers[0];
      const now = new Date();
      setActivityLogs([
        {
          id: `LOG-${Date.now()}-RESTORE`,
          timestamp: now.toISOString(),
          date: now.toISOString().split('T')[0],
          userId: actor?.id || 'USR-ADMIN',
          userName: actor?.name || 'Store Admin',
          userRole: (actor?.role || 'Admin') as UserRole,
          module: 'Backup & Restore',
          action: 'Restored JSON Backup',
          summary: `Restored backup (${payload.counts.devices} phones, ${payload.counts.invoices} invoices, ${payload.counts.purchaseBills} purchases, ${payload.counts.customers + payload.counts.suppliers} parties)`
        },
        ...restoredLogs
      ]);
      setCart([]);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to apply backup.'
      };
    }
  };

  const exportDatabaseJson = () => {
    const payload = buildBackupPayload();
    logActivity({
      module: 'Backup & Restore',
      action: 'Downloaded JSON Backup',
      summary: `Exported full backup (${payload.counts.devices} phones, ${payload.counts.invoices} invoices, ${payload.counts.purchaseBills} purchases)`
    });
    return JSON.stringify(payload, null, 2);
  };

  const importDatabaseJson = (jsonString: string): boolean => {
    const check = validateBackupJson(jsonString);
    if (!check.valid || !check.payload) return false;
    const res = restoreDatabaseBackup(check.payload);
    return res.ok;
  };

  return (
    <InventoryContext.Provider
      value={{
        productModels,
        customBrands,
        devices,
        accessories,
        suppliers,
        customers,
        customerLedgers,
        supplierLedgers,
        cashBankTransactions,
        bankAccounts,
        repairs,
        invoices,
        purchaseBills,
        shopSettings,
        cart,
        staffUsers,
        currentUser,
        activeShift,
        shiftSessions,
        activityLogs,
        hasPermission,
        loginUser,
        logoutUser,
        switchUser,
        addStaffUser,
        updateStaffUser,
        deleteStaffUser,
        changeAdminPassword,
        logActivity,
        addToCart,
        removeFromCart,
        updateCartItem,
        clearCart,
        cartTotal,
        addCustomBrand,
        addProductModel,
        updateProductModel,
        deleteProductModel,
        addDevice,
        bulkAddDevices,
        updateDevice,
        deleteDevice,
        addAccessory,
        updateAccessory,
        adjustAccessoryStock,
        deleteAccessory,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        addSupplierLedgerEntry,
        updateSupplierLedgerEntry,
        deleteSupplierLedgerEntry,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        convertPartyRole,
        addCustomerLedgerEntry,
        updateCustomerLedgerEntry,
        deleteCustomerLedgerEntry,
        addCashBankTransaction,
        deleteCashBankTransaction,
        addBankAccount,
        deleteBankAccount,
        addRepairTicket,
        updateRepairTicket,
        completeRepairTicket,
        deleteRepairTicket,
        addPurchaseBill,
        deletePurchaseBill,
        purchaseOrders,
        addPurchaseOrder,
        updatePurchaseOrder,
        updatePurchaseOrderStatus,
        deletePurchaseOrder,
        schemeImeiEntries,
        schemeClaims,
        activateSchemeImeis,
        activateSchemeByImei,
        revertSchemeImeisToPending,
        enrollPurchaseBillInScheme,
        settleSchemeClaim,
        monthlyBackupConfig,
        monthlyBackupClaims,
        updateMonthlyBackupConfig,
        settleMonthlyBackupRebate,
        deleteMonthlyBackupClaim,
        dailyCashClosings,
        saveDailyCashClosing,
        deleteDailyCashClosing,
        stockAudits,
        saveStockAuditSession,
        postStockAuditAdjustment,
        deleteStockAuditSession,
        saleReturns,
        purchaseReturns,
        addSaleReturn,
        addPurchaseReturn,
        deleteInvoice,
        completeCheckout,
        commissionRules,
        addCommissionRule,
        updateCommissionRule,
        deleteCommissionRule,
        warrantyClaims,
        addWarrantyClaim,
        updateWarrantyClaimStatus,
        deleteWarrantyClaim,
        comboBundles,
        addComboBundle,
        updateComboBundle,
        deleteComboBundle,
        setPartyDueDate,
        lockedPeriods,
        getLockedPeriodForDate,
        lockAccountingPeriod,
        unlockAccountingPeriod,
        quotations,
        addQuotation,
        updateQuotation,
        updateQuotationStatus,
        deleteQuotation,
        priceChangeLogs,
        demandEntries,
        stockArrivalAlerts,
        isArrivalAlertModalOpen,
        openArrivalAlertModal,
        closeArrivalAlertModal,
        dismissArrivalAlert,
        dismissAllArrivalAlerts,
        addDemandEntry,
        updateDemandEntry,
        updateDemandStatus,
        deleteDemandEntry,
        customerCareFollowUps,
        markCustomerCareFollowedUp,
        ignoreCustomerCareFollowUp,
        reopenCustomerCareFollowUp,
        findItemByImeiOrBarcode,
        updateShopSettings,
        resetAllData,
        clearDatabaseToZero,
        buildBackupPayload,
        validateBackupJson,
        restoreDatabaseBackup,
        exportDatabaseJson,
        importDatabaseJson,
        firms,
        activeFirmId,
        activeFirm,
        isSuperAdmin,
        isFirmLoading,
        globalStaffAccounts,
        switchActiveFirm,
        createFirm,
        updateFirm,
        deleteFirm,
        cloudAuthReady,
        sharedStoreId: activeFirmId,
        cloudSyncStatus,
        isBrowserOnline,
        hasPendingCloudWrites,
        cloudPersistenceEnabled,
        cloudSyncError,
        cloudLastSyncedAt,
        cloudRecordCount,
        pullCloudDataNow,
        pushLocalDataToCloud
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error('useInventory must be used within an InventoryProvider');
  }
  return context;
};
