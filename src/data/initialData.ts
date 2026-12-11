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
  PrintConfig,
  CashBankTransaction,
  BankAccount,
  SaleReturn,
  PurchaseReturn,
  PurchaseBill,
  MonthlyBackupConfig,
  ReviewQrConfig,
  FirmBranch
} from '../types/inventory';

export const DEFAULT_PRIMARY_FIRM_ID = 'smartshop_kamalia_main';
export const SUPER_ADMIN_FIRM_SCOPE = '__ALL__';

export const DEFAULT_REVIEW_QR_CONFIG: ReviewQrConfig = {
  activePlatform: 'google_review',
  googleReviewUrl: '',
  facebookUrl: '',
  tiktokUrl: '',
  customUrl: '',
  rewardNote:
    'Show your 5-star Google Review or Social Follow at the counter to claim a FREE screen protector or instant accessory discount!',
  ctaHeadline: 'Rate Us & Claim Your Reward!',
  ctaSubtitle:
    'Scan with your phone camera to leave a quick Google review or follow us on Facebook & TikTok.',
  cardLayout: 'a6_standee',
  showStorePhone: true
};

export const DEFAULT_PRINT_CONFIG: PrintConfig = {
  defaultFormat: 'a4',
  invoiceHeaderTitle: 'TAX INVOICE',
  showTagline: true,
  showAddress: true,
  showPhoneEmail: true,
  showTaxNumber: true,
  showCreatedBy: true,
  showCustomerPhone: true,
  showCustomerEmail: true,
  showCustomerGst: true,
  showIdentifiers: true,
  showWarrantyColumn: true,
  showDiscountColumn: true,
  showTaxRow: true,
  showTradeInDetails: true,
  showTermsAndConditions: true,
  showSignatures: true,
  termsAndConditions:
    '1. Mobile Phones, EV Bikes (motor/battery/chassis), and Home Appliances carry official brand or store warranty for the period listed on each line item from the date of billing. Original invoice and matching IMEI / Chassis # / Serial # are required for claims.\n2. Physical damage, water/liquid ingress, unauthorized repair or modification, or voltage surge damage will void warranty coverage.\n3. Accessories & smart gadgets carry limited replacement warranty as stated. Goods once sold cannot be returned without valid defect assessment.',
  footerNote: 'Thank you for shopping with us!'
};

export const initialMonthlyBackupConfig: MonthlyBackupConfig = {
  enabled: true,
  rebatePercent: 2,
  scope: 'total_net_sales',
  eligibleBrands: [],
  eligibleCategories: [],
  eligibleKeywords: ''
};

export const DEFAULT_DEVICE_BRANDS: string[] = [
  'Itel',
  'Itel Home',
  'Apple',
  'Samsung',
  'Tecno',
  'Infinix',
  'Vivo',
  'Oppo',
  'Xiaomi',
  'Realme',
  'Google',
  'OnePlus',
  'Motorola',
  'Nokia',
  'TCL',
  'Haier',
  'Gree',
  'Dawlance',
  'Pak Fan',
  'Yadea',
  'Metro EV',
  'Evee',
  'Vlektra'
];

export const initialShopSettings: ShopSettings = {
  shopName: 'Smart Shop - Kamalia',
  branchCode: 'KML-01',
  headerText: '',
  tagline: 'Mobile Phones, Itel Home Appliances, EV Bikes & Accessories',
  phone: '0300-1234567',
  email: 'store@smartshopkamalia.app',
  address: 'Kamalia, Punjab',
  taxNumber: '',
  currencySymbol: 'Rs.',
  taxRatePercent: 0,
  printConfig: DEFAULT_PRINT_CONFIG,
  reviewQrConfig: DEFAULT_REVIEW_QR_CONFIG,
  stockAgingConfig: {
    slowMovingDays: 30,
    deadStockDays: 45,
    analysisWindowDays: 30
  }
};

export const DEFAULT_PRIMARY_FIRM: FirmBranch = {
  id: DEFAULT_PRIMARY_FIRM_ID,
  firmName: initialShopSettings.shopName,
  branchCode: initialShopSettings.branchCode || 'KML-01',
  address: initialShopSettings.address,
  phone: initialShopSettings.phone,
  email: initialShopSettings.email,
  tagline: initialShopSettings.tagline,
  headerText: initialShopSettings.headerText || '',
  taxNumber: initialShopSettings.taxNumber,
  currencySymbol: initialShopSettings.currencySymbol,
  taxRatePercent: initialShopSettings.taxRatePercent,
  isDefault: true,
  isActive: true
};

// Clean zero starting state for user's fresh database
export const initialProductModels: ProductModel[] = [];
export const initialSuppliers: Supplier[] = [];
export const initialCustomers: Customer[] = [];
export const initialLedgerEntries: LedgerEntry[] = [];
export const initialDevices: DeviceItem[] = [];
export const initialAccessories: AccessoryItem[] = [];
export const initialRepairs: RepairTicket[] = [];
export const initialInvoices: SaleInvoice[] = [];
export const initialCashBankTransactions: CashBankTransaction[] = [];
export const initialBankAccounts: BankAccount[] = [];
export const initialPurchaseBills: PurchaseBill[] = [];
export const initialSaleReturns: SaleReturn[] = [];
export const initialPurchaseReturns: PurchaseReturn[] = [];
