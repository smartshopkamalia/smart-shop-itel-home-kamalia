export type DeviceCondition = 'Brand New' | 'Open Box' | 'Refurbished Grade A' | 'Refurbished Grade B' | 'Pre-Owned';

export type ProductCategory = 'mobile_phone' | 'ev_bike' | 'home_appliance' | 'accessory';

export type UnitTrackedCategory = 'mobile_phone' | 'ev_bike' | 'home_appliance';

export type DeviceStatus =
  | 'In Stock'
  | 'Sold'
  | 'In Repair'
  | 'Reserved'
  | 'Returned'
  | 'Returned to Supplier'
  | 'Warranty Claim'
  | 'Audit Missing';

export interface ProductModel {
  id: string;
  productCategory?: UnitTrackedCategory;
  brand: string;
  modelName: string;
  variant: string;
  color: string;
  requiresSerial?: boolean;
  defaultWarrantyMonths?: number;
  defaultPurchaseCost?: number;
  defaultWholesalePrice?: number;
  defaultSellingPrice?: number;
  clearancePrice?: number;
  clearanceUpdatedAt?: string;
  imageUrl?: string;
  createdAt: string;
}

export interface SellerVerificationRecord {
  sellerName: string;
  sellerPhone?: string;
  sellerCnic?: string;
  cnicFrontPhoto?: string;
  cnicBackPhoto?: string;
  customerPhoto?: string;
  affidavitConfirmed: boolean;
  affidavitSignedName?: string;
  affidavitText?: string;
  affidavitSignedAt?: string;
  sourceType?: 'trade_in' | 'used_purchase';
  hasPhotos?: boolean;
  photoCount?: number;
}

export interface DeviceItem {
  id: string;
  productModelId?: string;
  productCategory?: UnitTrackedCategory;
  brand: string;
  modelName: string;
  variant: string; // e.g. 256GB / 8GB RAM, 60V 20Ah, 43" 4K Smart
  color: string;
  imei1: string;
  imei2?: string;
  serialNumber?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  condition: DeviceCondition;
  batteryHealth?: number; // e.g. 96 for iPhone
  purchaseCost: number;
  wholesalePrice?: number;
  sellingPrice: number;
  clearancePrice?: number;
  clearanceUpdatedAt?: string;
  status: DeviceStatus;
  supplierId: string;
  supplierName?: string;
  purchaseDate: string;
  warrantyMonths: number;
  notes?: string;
  barcode: string;
  soldDate?: string;
  soldInvoiceId?: string;
  purchaseBillId?: string;
  purchaseBillNumber?: string;
  boxIncluded?: boolean;
  chargerIncluded?: boolean;
  sellerCnic?: string;
  sellerPhone?: string;
  isTradeIn?: boolean;
  tradeInInvoiceId?: string;
  tradeInCustomerName?: string;
  sellerVerification?: SellerVerificationRecord;
}

export type AccessoryCategory =
  | 'Chargers & Cables'
  | 'Cases & Covers'
  | 'Screen Protectors'
  | 'Audio & Wearables'
  | 'Spare Parts'
  | 'Power Banks & Batteries'
  | 'Tools & Supplies'
  | 'Other Gadgets'
  | 'LED TVs & Displays'
  | 'Fans & Cooling'
  | 'Kitchen Appliances'
  | 'Smart Home Appliances';

export interface AccessoryItem {
  id: string;
  productCategory?: 'accessory' | 'home_appliance';
  name: string;
  brand: string;
  category: AccessoryCategory;
  sku: string;
  barcode: string;
  compatibleModels: string;
  stockQuantity: number;
  minReorderLevel: number;
  costPrice: number;
  wholesalePrice?: number;
  retailPrice: number;
  clearancePrice?: number;
  clearanceUpdatedAt?: string;
  imageUrl?: string;
  locationShelf: string;
  warrantyMonths?: number;
}

export interface LedgerEntry {
  id: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  date: string;
  type:
    | 'sale'
    | 'purchase'
    | 'payment_in'
    | 'payment_out'
    | 'repair'
    | 'adjustment'
    | 'sale_return'
    | 'purchase_return'
    | 'scheme_claim';
  amount: number;
  balanceAfter: number;
  description: string;
  referenceNumber?: string;
  paymentMode?: string;
  linkedCashBankTxId?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export type PartyRole = 'customer' | 'supplier' | 'dual';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  openingBalance: number; // Unified: + = You Will Get (Receivable), - = You Will Give (Payable)
  currentBalance: number; // Unified: + = You Will Get (Receivable), - = You Will Give (Payable)
  totalSales: number;
  notes?: string;
  createdAt: string;
  partyRole?: PartyRole;
  customerType?: 'retail' | 'wholesale';
  nextDueDate?: string;
  promiseNote?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  cnic?: string;
  email: string;
  address: string;
  openingBalance?: number; // Unified: + = You Will Get (Receivable), - = You Will Give (Payable)
  pendingBalance: number; // Unified: + = You Will Get (Receivable), - = You Will Give (Payable)
  totalPurchases: number;
  notes?: string;
  partyRole?: PartyRole;
  nextDueDate?: string;
  promiseNote?: string;
}

export type RepairStatus =
  | 'Received'
  | 'Diagnosing'
  | 'Waiting For Parts'
  | 'In Repair'
  | 'Ready For Pickup'
  | 'Completed'
  | 'Cancelled';

export interface RepairPartUsed {
  partId?: string;
  name: string;
  cost: number;
  price: number;
  quantity: number;
}

export interface RepairTicket {
  id: string; // e.g. REP-1042
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deviceModel: string;
  imeiOrSerial: string;
  devicePasscode?: string;
  deviceCondition?: string;
  problemDescription: string;
  diagnosisNotes?: string;
  estimatedCost: number;
  advancePaid: number;
  finalCost?: number;
  status: RepairStatus;
  technician: string;
  partsUsed: RepairPartUsed[];
  dateReceived: string;
  dateCompleted?: string;
  warrantyDays: number;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface CartItem {
  id: string;
  type: 'device' | 'accessory' | 'repair';
  itemId: string;
  title: string;
  subtitle?: string;
  productCategory?: ProductCategory;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  unitPrice: number;
  retailPrice?: number;
  wholesalePrice?: number;
  priceTier?: 'retail' | 'wholesale';
  costPrice: number;
  quantity: number;
  discount: number;
  warrantyMonths: number;
  availableStock?: number;
  bundleId?: string;
  bundleName?: string;
}

export interface SaleInvoiceItem {
  type: 'device' | 'accessory' | 'repair';
  itemId: string;
  name: string;
  productCategory?: ProductCategory;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  discount: number;
  total: number;
  warrantyMonths: number;
  bundleId?: string;
  bundleName?: string;
}

export type PaymentMethod =
  | 'Cash'
  | 'Card'
  | 'UPI / QR'
  | 'Bank Transfer'
  | 'Split Payment'
  | 'Credit / Ledger'
  | (string & {});

export interface TradeInDetail {
  id?: string;
  productCategory: UnitTrackedCategory;
  brand: string;
  modelName: string;
  variant?: string;
  color?: string;
  imei1: string;
  imei2?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  condition?: DeviceCondition;
  conditionGrade?: string;
  batteryHealth?: number | string;
  boxIncluded?: boolean;
  includesBox?: boolean;
  chargerIncluded?: boolean;
  includesCharger?: boolean;
  tradeInValue: number;
  suggestedResalePrice?: number;
  targetResalePrice?: number;
  warrantyMonths?: number;
  notes?: string;
  createdDeviceId?: string;
  sellerVerification?: SellerVerificationRecord;
}

export interface SaleCommissionLine {
  itemName: string;
  ruleLabel: string;
  amount: number;
}

export interface SaleInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  partyType?: 'walkin' | 'customer' | 'supplier';
  partyId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGst?: string;
  items: SaleInvoiceItem[];
  subtotal: number;
  discountAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount?: number;
  balanceDue?: number;
  dueDate?: string;
  tradeInItems?: TradeInDetail[];
  tradeInTotal?: number;
  netPayableAfterTradeIn?: number;
  commissionEarned?: number;
  commissionBreakdown?: SaleCommissionLine[];
  paymentMethod: PaymentMethod;
  paymentDetails?: {
    cashAmount?: number;
    cardOrUpiAmount?: number;
    bankAmount?: number;
    bankName?: string;
  };
  cashierName: string;
  priceMode?: 'retail' | 'wholesale';
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface CashBankTransaction {
  id: string;
  date: string;
  accountType: 'cash' | 'bank'; // 'cash' (Cash in Hand / Galla) or 'bank' (Bank / EasyPaisa / JazzCash)
  bankName?: string; // e.g. 'Meezan Bank', 'EasyPaisa', 'JazzCash', 'HBL'
  type: 'in' | 'out' | 'transfer';
  amount: number;
  category:
    | 'sale'
    | 'purchase'
    | 'repair'
    | 'customer_payment'
    | 'supplier_payment'
    | 'expense'
    | 'deposit'
    | 'withdrawal'
    | 'other';
  reference?: string;
  description: string;
  partyName?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface BankAccount {
  id: string;
  accountName: string; // e.g. Meezan Bank, JazzCash, EasyPaisa
  accountNumber: string;
  openingBalance: number;
  currentBalance: number;
}

export type PurchaseStockType = 'new' | 'used';

export interface PurchaseImeiEntry {
  imei1: string;
  imei2?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
}

export interface PurchaseBillItem {
  id: string;
  itemType: 'device' | 'accessory';
  productCategory?: ProductCategory;
  requiresSerial?: boolean;
  productModelId?: string;
  brand: string;
  modelName: string;
  variant: string;
  color: string;
  condition: DeviceCondition;
  imeis: string[];
  imeiEntries?: PurchaseImeiEntry[];
  quantity: number;
  unitCostPrice: number;
  suggestedWholesalePrice?: number;
  suggestedRetailPrice: number;
  lineTotal: number;
  warrantyMonths: number;
  batteryHealth?: number;
  boxIncluded?: boolean;
  chargerIncluded?: boolean;
  accessoryId?: string;
  accessoryCategory?: AccessoryCategory;
  accessoryBarcode?: string;
  schemePercent?: number; // Optional activation scheme % for this line item (e.g. 4)
  sourcePurchaseOrderItemId?: string;
  createdDeviceIds?: string[];
  createdAccessoryId?: string;
}

export interface PurchaseBill {
  id: string;
  billNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  sellerCnic?: string;
  sellerVerification?: SellerVerificationRecord;
  stockType: PurchaseStockType;
  items: PurchaseBillItem[];
  totalItems: number;
  subtotal: number;
  discountReceived: number;
  grandTotal: number;
  paidAmount: number;
  paymentAccount: 'cash' | 'bank';
  bankName?: string;
  remainingBalance: number;
  activationSchemeEnabled?: boolean;
  defaultSchemePercent?: number;
  sourcePurchaseOrderId?: string;
  sourcePurchaseOrderNumber?: string;
  notes?: string;
  createdCashBankTxId?: string;
  createdSupplierLedgerEntryIds?: string[];
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export type PurchaseOrderStatus =
  | 'Ordered'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export interface PurchaseOrderItem {
  id: string;
  itemType: 'device' | 'accessory';
  productCategory?: ProductCategory;
  requiresSerial?: boolean;
  productModelId?: string;
  brand: string;
  modelName: string;
  variant: string;
  color: string;
  condition: DeviceCondition;
  orderedQty: number;
  receivedQty: number;
  estimatedUnitCost: number;
  suggestedWholesalePrice?: number;
  suggestedRetailPrice: number;
  lineTotal: number;
  warrantyMonths: number;
  accessoryId?: string;
  accessoryCategory?: AccessoryCategory;
  accessoryBarcode?: string;
  notes?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  date: string;
  expectedDate?: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  stockType: PurchaseStockType;
  items: PurchaseOrderItem[];
  totalOrderedQty: number;
  totalReceivedQty: number;
  estimatedSubtotal: number;
  status: PurchaseOrderStatus;
  linkedBillIds?: string[];
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface MonthlyBackupConfig {
  enabled: boolean;
  rebatePercent: number;
  scope: 'total_net_sales' | 'filtered';
  eligibleBrands: string[];
  eligibleCategories: ProductCategory[];
  eligibleKeywords?: string;
  defaultSupplierId?: string;
}

export interface MonthlyBackupClaimRecord {
  id: string;
  claimNumber: string;
  month: string; // YYYY-MM
  date: string;
  supplierId: string;
  supplierName: string;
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
  linkedLedgerEntryId?: string;
  linkedCashBankTxId?: string;
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export type SchemeImeiStatus = 'pending' | 'activated' | 'claimed';

export interface SchemeImeiEntry {
  id: string;
  purchaseBillId: string;
  purchaseBillNumber: string;
  purchaseDate: string;
  supplierId: string;
  supplierName: string;
  deviceId?: string;
  imei1: string;
  imei2?: string;
  brand: string;
  modelName: string;
  variant: string;
  color: string;
  unitCostPrice: number;
  schemePercent: number;
  schemeAmount: number;
  status: SchemeImeiStatus;
  activatedDate?: string;
  activatedMonth?: string; // YYYY-MM
  claimId?: string;
  claimedDate?: string;
  notes?: string;
}

export interface SchemeClaimRecord {
  id: string;
  claimNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  brandSummary?: string;
  imeiIds: string[];
  imeis: string[];
  unitCount: number;
  totalClaimAmount: number;
  settlementMode: 'khata' | 'cash' | 'bank';
  bankName?: string;
  linkedLedgerEntryId?: string;
  linkedCashBankTxId?: string;
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface ReturnLineItem {
  itemType: 'device' | 'accessory';
  itemId: string;
  name: string;
  productCategory?: ProductCategory;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  quantity: number;
  unitPrice: number;
  returnAmount: number;
}

export interface SaleReturn {
  id: string; // e.g. 'SR-2026-0001'
  returnNumber?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  date: string;
  partyType?: 'walkin' | 'customer' | 'supplier';
  partyId?: string;
  customerName: string;
  customerPhone?: string;
  items?: ReturnLineItem[];
  itemName: string;
  itemType: 'device' | 'accessory';
  imei?: string;
  quantity: number;
  refundAmount: number;
  reason: string;
  refundMode: 'Cash' | 'Bank' | 'Store Credit / Khata';
  bankName?: string;
  restockInventory: boolean;
  commissionDeducted?: number;
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface PurchaseReturn {
  id: string; // e.g. 'PR-2026-0001'
  returnNumber?: string;
  purchaseBillId?: string;
  purchaseBillNumber?: string;
  date: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  items?: ReturnLineItem[];
  itemName: string;
  itemType: 'device' | 'accessory';
  imei?: string;
  quantity: number;
  returnAmount: number;
  reason: string;
  settlementMode?: 'Adjusted in Khata' | 'Cash' | 'Bank';
  bankName?: string;
  refundStatus: 'Received' | 'Adjusted in Khata' | 'Pending';
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface PrintConfig {
  defaultFormat: 'a4' | 'thermal';
  invoiceHeaderTitle: string;
  showTagline: boolean;
  showAddress: boolean;
  showPhoneEmail: boolean;
  showTaxNumber: boolean;
  showCreatedBy: boolean;
  showCustomerPhone: boolean;
  showCustomerEmail: boolean;
  showCustomerGst: boolean;
  showIdentifiers: boolean;
  showWarrantyColumn: boolean;
  showDiscountColumn: boolean;
  showTaxRow: boolean;
  showTradeInDetails: boolean;
  showTermsAndConditions: boolean;
  showSignatures: boolean;
  termsAndConditions: string;
  footerNote: string;
}

export interface StockAgingConfig {
  slowMovingDays: number;
  deadStockDays: number;
  analysisWindowDays: number;
}

export type ReviewQrPlatform = 'google_review' | 'facebook' | 'tiktok' | 'custom';

export type CounterQrLayout = 'a6_standee' | 'counter_tent' | 'half_page';

export interface ReviewQrConfig {
  activePlatform: ReviewQrPlatform;
  googleReviewUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  customUrl?: string;
  rewardNote: string;
  ctaHeadline?: string;
  ctaSubtitle?: string;
  cardLayout?: CounterQrLayout;
  showStorePhone?: boolean;
}

export interface ShopSettings {
  shopName: string;
  branchCode?: string;
  headerText?: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  currencySymbol: string;
  taxRatePercent: number;
  printConfig?: PrintConfig;
  reviewQrConfig?: ReviewQrConfig;
  staffInviteCode?: string;
  stockAgingConfig?: StockAgingConfig;
}

export interface FirmBranch {
  id: string; // matches Firestore document ID under /firms/{firmId}
  firmName: string;
  branchCode: string;
  address: string;
  phone: string;
  email: string;
  tagline: string;
  headerText: string;
  taxNumber: string;
  currencySymbol: string;
  taxRatePercent: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type UserRole =
  | 'Admin'
  | 'Manager'
  | 'Cashier'
  | 'Accountant'
  | 'Salesman'
  | 'Sales Staff';

export interface UserPermissions {
  viewSales: boolean;
  createSales: boolean;
  editDeleteSales: boolean;
  viewPurchases: boolean;
  createPurchases: boolean;
  editDeletePurchases: boolean;
  viewInventory: boolean;
  editInventory: boolean;
  viewKhata: boolean;
  editKhata: boolean;
  viewCostAndProfit: boolean;
  viewCashBank: boolean;
  recordCashBank: boolean;
  viewReports: boolean;
  exportBackup: boolean;
  editDeleteRecords: boolean;
  manageSettingsAndUsers: boolean;
}

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  pin: string; // 4-digit PIN or password
  role: UserRole;
  phone?: string;
  googleEmail?: string;
  firmId?: string; // '__ALL__' for global Super Admin, or bound firmId for branch staff
  isSuperAdmin?: boolean;
  isActive: boolean;
  permissions: UserPermissions;
  createdAt: string;
  lastLoginAt?: string;
  passwordExplicitlySet?: boolean;
}

export interface StoreMemberInfo {
  memberUid: string;
  memberEmail: string;
  credId: string;
  staffUserId: string;
  staffUsername: string;
  staffName: string;
  staffRole: UserRole;
  permissions: UserPermissions;
  isActive: boolean;
  updatedAt?: string;
}

export interface RemotePortalSession {
  storeId: string;
  inviteCode: string;
  portalKey?: string;
  shopName?: string;
  staffUserId: string;
  staffUsername: string;
  staffName: string;
  staffRole: UserRole;
  permissions: UserPermissions;
  credId: string;
  memberUid: string;
}

export interface ShiftSession {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  date: string; // YYYY-MM-DD
  loginTime: string; // ISO timestamp
  logoutTime?: string; // ISO timestamp
  durationMinutes?: number;
  status: 'online' | 'offline';
}

export type ActivityModule =
  | 'POS / Sales'
  | 'Quotations'
  | 'Sale Return'
  | 'Purchases'
  | 'Purchase Orders'
  | 'Purchase Return'
  | 'Scheme & Claims'
  | 'Inventory'
  | 'Customers Khata'
  | 'Suppliers Khata'
  | 'Cash & Bank'
  | 'Daily Cash Closing'
  | 'Stock Audit'
  | 'Warranty & Claims'
  | 'Bundles & Combos'
  | 'Commissions'
  | 'Period Lock'
  | 'Fiscal Lock'
  | 'Repairs'
  | 'Demand List'
  | 'Customer Care'
  | 'Backup & Restore'
  | 'Staff & Security'
  | 'Firms & Branches';

export type CashVarianceStatus = 'matched' | 'shortage' | 'excess';

export interface DailyClosingAccountRow {
  accountKey: string;
  accountName: string;
  accountType: 'cash' | 'bank';
  openingBalance: number;
  dayIn: number;
  dayOut: number;
  expectedClosing: number;
  actualCounted: number;
  variance: number;
  status: CashVarianceStatus;
  notes?: string;
}

export interface CashDenominationEntry {
  denomination: number;
  count: number;
}

export interface DailyCashClosingRecord {
  id: string;
  closingNumber: string;
  date: string;
  shiftLabel?: string;
  accounts: DailyClosingAccountRow[];
  denominations?: CashDenominationEntry[];
  totalOpening: number;
  totalDayIn: number;
  totalDayOut: number;
  totalExpected: number;
  totalActual: number;
  totalVariance: number;
  status: CashVarianceStatus;
  varianceReason?: string;
  closedByUserId?: string;
  closedByName: string;
  closedByRole: UserRole;
  closedAt: string;
  adjustmentPosted?: boolean;
  linkedAdjustmentTxIds?: string[];
}

export type AuditItemClassification = 'matched' | 'missing' | 'excess';

export interface StockAuditUnitRow {
  id: string;
  deviceId?: string;
  productCategory: UnitTrackedCategory;
  brand: string;
  modelName: string;
  variant: string;
  color: string;
  identifier: string;
  secondaryIdentifier?: string;
  systemStatus: string;
  classification: AuditItemClassification;
  costPrice: number;
  retailPrice: number;
  shelfNote?: string;
  adjustmentApplied?: boolean;
}

export interface StockAuditBatchRow {
  id: string;
  accessoryId?: string;
  productCategory: 'accessory' | 'home_appliance';
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  locationShelf: string;
  systemQty: number;
  countedQty: number;
  varianceQty: number;
  classification: AuditItemClassification;
  costPrice: number;
  retailPrice: number;
  notes?: string;
  adjustmentApplied?: boolean;
}

export interface StockAuditUnlistedBatchRow {
  id: string;
  name: string;
  barcodeOrSku: string;
  countedQty: number;
  estimatedCost: number;
  estimatedRetail: number;
  notes?: string;
}

export interface StockAuditSessionRecord {
  id: string;
  auditNumber: string;
  date: string;
  scopeCategory: 'ALL' | ProductCategory;
  scopeBrand: string;
  title: string;
  unitRows: StockAuditUnitRow[];
  batchRows: StockAuditBatchRow[];
  unlistedBatchRows: StockAuditUnlistedBatchRow[];
  summary: {
    systemUnitsCount: number;
    countedUnitsCount: number;
    matchedUnitsCount: number;
    missingUnitsCount: number;
    excessUnitsCount: number;
    shortageCostValue: number;
    shortageRetailValue: number;
    excessCostValue: number;
    excessRetailValue: number;
    netVarianceCostValue: number;
    netVarianceRetailValue: number;
  };
  adjustmentPosted: boolean;
  adjustmentPostedAt?: string;
  adjustmentPostedBy?: string;
  notes?: string;
  auditedByUserId?: string;
  auditedByName: string;
  auditedByRole: UserRole;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string; // ISO timestamp
  date: string; // YYYY-MM-DD
  userId: string;
  userName: string;
  userRole: UserRole;
  module: ActivityModule;
  action: string; // e.g. 'Created Sale Invoice', 'Deleted Ledger Entry', 'Restored Backup'
  referenceId?: string;
  summary: string;
  amount?: number;
}

export type CommissionRateType = 'fixed_per_unit' | 'percent_of_sale' | 'percent_of_profit';

export interface CommissionRule {
  id: string;
  label: string;
  scope: 'item' | 'category' | 'staff' | 'global';
  staffUserId?: string;
  productCategory?: ProductCategory;
  itemKey?: string;
  itemLabel?: string;
  rateType: CommissionRateType;
  rateValue: number;
  isActive: boolean;
  createdAt: string;
}

export type WarrantyClaimStatus =
  | 'Pending Claim'
  | 'Replaced by Supplier'
  | 'Credit Note Issued'
  | 'Handed Over to Customer';

export type WarrantyClaimSource = 'customer_warranty' | 'box_opened_doa' | 'store_stock';

export interface WarrantyClaimRecord {
  id: string;
  claimNumber: string;
  date: string;
  source: WarrantyClaimSource;
  status: WarrantyClaimStatus;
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
  previousDeviceStatus?: DeviceStatus;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  invoiceNumber?: string;
  supplierId?: string;
  supplierName?: string;
  issueDescription: string;
  resolutionDate?: string;
  replacementImei?: string;
  replacementSerialNumber?: string;
  replacementChassisNumber?: string;
  replacementDeviceId?: string;
  creditNoteAmount?: number;
  creditSettlementMode?: 'khata' | 'cash' | 'bank';
  linkedSupplierLedgerEntryId?: string;
  linkedCashBankTxId?: string;
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface ComboBundleItemTemplate {
  itemType: 'device_model' | 'accessory';
  modelId?: string;
  accessoryId?: string;
  productCategory?: ProductCategory;
  brand: string;
  modelName: string;
  variant?: string;
  quantity: number;
  allocatedPrice: number;
}

export interface ComboBundle {
  id: string;
  name: string;
  code: string;
  description?: string;
  comboPrice: number;
  items: ComboBundleItemTemplate[];
  isActive: boolean;
  createdAt: string;
}

export interface AccountingPeriodLock {
  month: string; // YYYY-MM
  lockedAt: string;
  lockedByUserId?: string;
  lockedByName: string;
  note?: string;
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Converted' | 'Expired';

export interface QuotationItem {
  id: string;
  type: 'device' | 'accessory' | 'model' | 'custom';
  itemId: string;
  productModelId?: string;
  name: string;
  productCategory?: ProductCategory;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  discount: number;
  total: number;
  warrantyMonths: number;
}

export interface Quotation {
  id: string;
  quoteNumber: string;
  date: string;
  validUntil: string;
  status: QuotationStatus;
  partyType: 'walkin' | 'customer' | 'supplier';
  partyId?: string;
  customerName: string;
  customerPhone: string;
  priceMode: 'retail' | 'wholesale';
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  grandTotal: number;
  notes?: string;
  convertedInvoiceNumber?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  createdAt?: string;
}

export interface PriceChangeLogEntry {
  id: string;
  timestamp: string;
  date: string;
  itemType: 'model' | 'device' | 'accessory';
  itemId: string;
  itemName: string;
  productCategory?: ProductCategory;
  fieldChanged: 'Purchase Cost' | 'Wholesale Price' | 'Retail / Selling Price';
  oldPrice: number;
  newPrice: number;
  changedByName: string;
}

export type DemandStatus =
  | 'Pending / Waiting'
  | 'Notified / Contacted'
  | 'Fulfilled / Sold'
  | 'Cancelled';

export type DemandCategoryOption = ProductCategory | 'used_phone' | 'other';

export interface DemandEntry {
  id: string;
  customerName: string;
  customerPhone: string;
  requestedItem: string;
  brand?: string;
  modelName?: string;
  category?: DemandCategoryOption;
  quantity: number;
  expectedPrice?: number;
  notes?: string;
  dateRecorded: string; // YYYY-MM-DD
  status: DemandStatus;
  createdAt: string; // ISO timestamp
  updatedAt?: string;
  notifiedAt?: string;
  fulfilledAt?: string;
  lastMatchedItemName?: string;
  lastMatchedQty?: number;
  lastMatchedAt?: string;
  createdByUserId?: string;
  createdByName?: string;
}

export interface StockArrivalAlertItem {
  id: string;
  demandId: string;
  customerName: string;
  customerPhone: string;
  requestedItem: string;
  requestedQuantity: number;
  demandDate: string;
  demandNotes?: string;
  arrivedItemName: string;
  arrivedQty: number;
  arrivedSource: 'Purchase Bill' | 'Inventory Stock-In' | 'Accessories Stock-In';
  arrivedUnitPrice?: number;
  arrivedAt: string;
  category?: DemandCategoryOption;
  brand?: string;
}

export type CustomerCareStatus = 'pending' | 'followed_up' | 'ignored';

export interface CustomerCareFollowUpRecord {
  id: string; // Deterministic invoiceId
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  status: CustomerCareStatus;
  updatedAt: string; // ISO timestamp
  followedUpAt?: string; // ISO timestamp
  ignoredAt?: string; // ISO timestamp
  actionByUserId?: string;
  actionByName?: string;
  notes?: string;
  whatsappLaunchedCount?: number;
  lastMessagePreview?: string;
}

export interface BackupCounts {
  productModels: number;
  devices: number;
  accessories: number;
  purchaseBills: number;
  purchaseOrders?: number;
  purchaseReturns: number;
  invoices: number;
  quotations?: number;
  saleReturns: number;
  customers: number;
  suppliers: number;
  customerLedgers: number;
  supplierLedgers: number;
  cashBankTransactions: number;
  bankAccounts: number;
  repairs: number;
  schemeImeiEntries?: number;
  schemeClaims?: number;
  monthlyBackupClaims?: number;
  dailyCashClosings?: number;
  stockAudits?: number;
  commissionRules?: number;
  warrantyClaims?: number;
  comboBundles?: number;
  lockedPeriods?: number;
  priceChangeLogs?: number;
  demandEntries?: number;
  customerCareFollowUps?: number;
  staffUsers: number;
  shiftSessions: number;
  activityLogs: number;
}

export interface BackupFilePayload {
  appName: string;
  version: string;
  exportedAt: string;
  exportedBy?: string;
  counts: BackupCounts;
  data: {
    shopSettings: ShopSettings;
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
    quotations?: Quotation[];
    purchaseBills: PurchaseBill[];
    purchaseOrders?: PurchaseOrder[];
    saleReturns: SaleReturn[];
    purchaseReturns: PurchaseReturn[];
    schemeImeiEntries?: SchemeImeiEntry[];
    schemeClaims?: SchemeClaimRecord[];
    monthlyBackupConfig?: MonthlyBackupConfig;
    monthlyBackupClaims?: MonthlyBackupClaimRecord[];
    dailyCashClosings?: DailyCashClosingRecord[];
    stockAudits?: StockAuditSessionRecord[];
    commissionRules?: CommissionRule[];
    warrantyClaims?: WarrantyClaimRecord[];
    comboBundles?: ComboBundle[];
    lockedPeriods?: AccountingPeriodLock[];
    priceChangeLogs?: PriceChangeLogEntry[];
    demandEntries?: DemandEntry[];
    customerCareFollowUps?: CustomerCareFollowUpRecord[];
    staffUsers?: StaffUser[];
    shiftSessions?: ShiftSession[];
    activityLogs?: ActivityLogEntry[];
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupFilePayload;
  summary?: {
    appName: string;
    version: string;
    exportedAt: string;
    counts: BackupCounts;
  };
}

