import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isOfflineFirestoreError,
  OperationType
} from '../firebase';
import {
  DEFAULT_PRIMARY_FIRM,
  DEFAULT_PRIMARY_FIRM_ID,
  SUPER_ADMIN_FIRM_SCOPE,
  initialMonthlyBackupConfig,
  initialShopSettings
} from '../data/initialData';
import {
  AccessoryItem,
  AccountingPeriodLock,
  ActivityLogEntry,
  BankAccount,
  CashBankTransaction,
  ComboBundle,
  CommissionRule,
  Customer,
  CustomerCareFollowUpRecord,
  DailyCashClosingRecord,
  DemandEntry,
  DeviceItem,
  FirmBranch,
  LedgerEntry,
  MonthlyBackupClaimRecord,
  MonthlyBackupConfig,
  PriceChangeLogEntry,
  ProductModel,
  PurchaseBill,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  RepairTicket,
  SaleInvoice,
  SaleReturn,
  SchemeClaimRecord,
  SchemeImeiEntry,
  ShiftSession,
  ShopSettings,
  StaffUser,
  StockAuditSessionRecord,
  Supplier,
  UserRole,
  WarrantyClaimRecord
} from '../types/inventory';

export const SHARED_STORE_ID = DEFAULT_PRIMARY_FIRM_ID;
export const SHARED_STORE_EMAIL = 'store@smartshopkamalia.app';

export const FIRM_SUBCOLLECTIONS = [
  'inventory',
  'sales',
  'purchases',
  'parties',
  'cashbook',
  'staff'
] as const;

export type FirmSubcollectionKey = (typeof FIRM_SUBCOLLECTIONS)[number];

export const FIRESTORE_COLLECTION_KEYS = [
  'product_models',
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
  'purchase_bills',
  'purchase_orders',
  'sale_returns',
  'purchase_returns',
  'scheme_imeis',
  'scheme_claims',
  'monthly_backup_claims',
  'daily_cash_closings',
  'stock_audits',
  'commission_rules',
  'warranty_claims',
  'combo_bundles',
  'locked_periods',
  'quotations',
  'price_change_logs',
  'demand_entries',
  'customer_care_followups',
  'users',
  'shifts',
  'activity_logs'
] as const;

export type FirestoreCollectionKey = (typeof FIRESTORE_COLLECTION_KEYS)[number];

export const COLLECTION_TO_SUBCOL: Record<FirestoreCollectionKey, FirmSubcollectionKey> = {
  product_models: 'inventory',
  devices: 'inventory',
  accessories: 'inventory',
  stock_audits: 'inventory',
  combo_bundles: 'inventory',
  price_change_logs: 'inventory',
  warranty_claims: 'inventory',
  scheme_imeis: 'inventory',
  scheme_claims: 'inventory',
  monthly_backup_claims: 'inventory',
  invoices: 'sales',
  sale_returns: 'sales',
  quotations: 'sales',
  repairs: 'sales',
  demand_entries: 'sales',
  customer_care_followups: 'sales',
  commission_rules: 'sales',
  purchase_bills: 'purchases',
  purchase_orders: 'purchases',
  purchase_returns: 'purchases',
  suppliers: 'parties',
  customers: 'parties',
  cust_ledgers: 'parties',
  sup_ledgers: 'parties',
  cashbank_txs: 'cashbook',
  bank_accounts: 'cashbook',
  daily_cash_closings: 'cashbook',
  locked_periods: 'cashbook',
  users: 'staff',
  shifts: 'staff',
  activity_logs: 'staff'
};

export interface CloudStoreSnapshot {
  productModels: ProductModel[];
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
  purchaseBills: PurchaseBill[];
  purchaseOrders: PurchaseOrder[];
  saleReturns: SaleReturn[];
  purchaseReturns: PurchaseReturn[];
  schemeImeiEntries: SchemeImeiEntry[];
  schemeClaims: SchemeClaimRecord[];
  monthlyBackupClaims: MonthlyBackupClaimRecord[];
  dailyCashClosings: DailyCashClosingRecord[];
  stockAudits: StockAuditSessionRecord[];
  commissionRules: CommissionRule[];
  warrantyClaims: WarrantyClaimRecord[];
  comboBundles: ComboBundle[];
  lockedPeriods: AccountingPeriodLock[];
  quotations: Quotation[];
  priceChangeLogs: PriceChangeLogEntry[];
  demandEntries: DemandEntry[];
  customerCareFollowUps: CustomerCareFollowUpRecord[];
  staffUsers: StaffUser[];
  shiftSessions: ShiftSession[];
  activityLogs: ActivityLogEntry[];
  shopSettings: ShopSettings;
  monthlyBackupConfig: MonthlyBackupConfig;
  customBrands: string[];
}

export interface FlattenedRecordEntry {
  docId: string;
  collection: FirestoreCollectionKey;
  subcollection: FirmSubcollectionKey;
  payload: Record<string, unknown>;
  fingerprint: string;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function generateSafeFirmId(firmName: string, branchCode: string): string {
  const base = `${firmName}_${branchCode}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 6);
  return `firm_${base || 'branch'}_${rand}`;
}

export function toSafeFirestoreRecordId(
  collectionName: FirestoreCollectionKey,
  rawId: string
): string {
  const normalized = String(rawId || 'item').trim() || 'item';
  const sanitized = normalized.replace(/[^a-zA-Z0-9_-]/g, '_');
  const candidate = `${collectionName}__${sanitized}`;
  if (candidate.length <= 128 && sanitized === normalized) {
    return candidate;
  }
  const hash = fnv1aHex(`${collectionName}::${normalized}`);
  const prefixMax = 128 - 1 - hash.length;
  const trimmed = candidate.slice(0, Math.max(1, prefixMax));
  return `${trimmed}_${hash}`;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const val = (value as Record<string, unknown>)[key];
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

export function firmBranchToShopSettings(
  firm: Partial<FirmBranch>,
  baseSettings: ShopSettings = initialShopSettings
): ShopSettings {
  return {
    ...baseSettings,
    shopName: String(firm.firmName || baseSettings.shopName || 'Smart Shop').trim(),
    branchCode: String(firm.branchCode ?? baseSettings.branchCode ?? 'BR-01').trim(),
    headerText: String(firm.headerText ?? baseSettings.headerText ?? '').trim(),
    tagline: String(firm.tagline ?? baseSettings.tagline ?? '').trim(),
    phone: String(firm.phone ?? baseSettings.phone ?? '').trim(),
    email: String(firm.email ?? baseSettings.email ?? '').trim(),
    address: String(firm.address ?? baseSettings.address ?? '').trim(),
    taxNumber: String(firm.taxNumber ?? baseSettings.taxNumber ?? '').trim(),
    currencySymbol: String(firm.currencySymbol || baseSettings.currencySymbol || 'Rs.').trim(),
    taxRatePercent:
      typeof firm.taxRatePercent === 'number' && Number.isFinite(firm.taxRatePercent)
        ? Math.min(100, Math.max(0, firm.taxRatePercent))
        : baseSettings.taxRatePercent ?? 0
  };
}

export function buildFirmWorkspacePayload(
  firmId: string,
  firmMeta: Partial<FirmBranch> | undefined,
  snapshot: Pick<CloudStoreSnapshot, 'shopSettings' | 'monthlyBackupConfig' | 'customBrands'>
) {
  const settings = snapshot.shopSettings || initialShopSettings;
  const safeFirmName =
    String(settings.shopName || firmMeta?.firmName || '').trim().slice(0, 120) ||
    'Smart Shop';
  const safeBranchCode =
    String(settings.branchCode ?? firmMeta?.branchCode ?? '').trim().slice(0, 32) ||
    (firmId === DEFAULT_PRIMARY_FIRM_ID ? 'KML-01' : 'BR-01');
  const safeAddress = String(settings.address ?? firmMeta?.address ?? '').trim().slice(0, 300);
  const safePhone = String(settings.phone ?? firmMeta?.phone ?? '').trim().slice(0, 64);
  const safeEmail = String(settings.email ?? firmMeta?.email ?? '').trim().slice(0, 160);
  const safeTagline = String(settings.tagline ?? firmMeta?.tagline ?? '').trim().slice(0, 200);
  const safeHeaderText = String(settings.headerText ?? firmMeta?.headerText ?? '').trim().slice(0, 200);
  const safeTaxNumber = String(settings.taxNumber ?? firmMeta?.taxNumber ?? '').trim().slice(0, 80);
  const safeCurrency =
    String(settings.currencySymbol || firmMeta?.currencySymbol || '').trim().slice(0, 16) || 'Rs.';
  const rawTax = Number(settings.taxRatePercent ?? firmMeta?.taxRatePercent ?? 0);
  const safeTaxRate = Number.isFinite(rawTax) ? Math.min(100, Math.max(0, rawTax)) : 0;
  const isDefault = firmId === DEFAULT_PRIMARY_FIRM_ID;
  const isActive = firmMeta?.isActive !== undefined ? Boolean(firmMeta.isActive) : true;

  const safeBrands = Array.from(
    new Set(
      (snapshot.customBrands || [])
        .map((b) => String(b || '').trim().slice(0, 60))
        .filter(Boolean)
    )
  ).slice(0, 200);

  const cleanedSettings = stripUndefinedDeep({
    ...settings,
    shopName: safeFirmName,
    branchCode: safeBranchCode,
    headerText: safeHeaderText,
    address: safeAddress,
    phone: safePhone,
    email: safeEmail,
    tagline: safeTagline,
    taxNumber: safeTaxNumber,
    currencySymbol: safeCurrency,
    taxRatePercent: safeTaxRate
  });
  const cleanedMonthlyCfg = stripUndefinedDeep(
    snapshot.monthlyBackupConfig || initialMonthlyBackupConfig
  );

  const fingerprint = JSON.stringify({
    firmName: safeFirmName,
    branchCode: safeBranchCode,
    address: safeAddress,
    phone: safePhone,
    email: safeEmail,
    tagline: safeTagline,
    headerText: safeHeaderText,
    taxNumber: safeTaxNumber,
    currencySymbol: safeCurrency,
    taxRatePercent: safeTaxRate,
    isActive,
    shopSettings: cleanedSettings,
    monthlyBackupConfig: cleanedMonthlyCfg,
    customBrands: safeBrands
  });

  return {
    firmId,
    firmName: safeFirmName,
    branchCode: safeBranchCode,
    address: safeAddress,
    phone: safePhone,
    email: safeEmail,
    tagline: safeTagline,
    headerText: safeHeaderText,
    taxNumber: safeTaxNumber,
    currencySymbol: safeCurrency,
    taxRatePercent: safeTaxRate,
    isDefault,
    isActive,
    shopSettings: cleanedSettings as Record<string, unknown>,
    monthlyBackupConfig: cleanedMonthlyCfg as unknown as Record<string, unknown>,
    customBrands: safeBrands,
    syncVersion: 4,
    fingerprint
  };
}

function parseFirmDocToBranch(firmId: string, data: Record<string, unknown>): FirmBranch {
  const wsShop = (data.shopSettings || {}) as Partial<ShopSettings>;
  return {
    id: firmId,
    firmName: String(data.firmName || wsShop.shopName || 'Branch'),
    branchCode: String(data.branchCode || wsShop.branchCode || (firmId === DEFAULT_PRIMARY_FIRM_ID ? 'KML-01' : 'BR-01')),
    address: String(data.address ?? wsShop.address ?? ''),
    phone: String(data.phone ?? wsShop.phone ?? ''),
    email: String(data.email ?? wsShop.email ?? ''),
    tagline: String(data.tagline ?? wsShop.tagline ?? ''),
    headerText: String(data.headerText ?? wsShop.headerText ?? ''),
    taxNumber: String(data.taxNumber ?? wsShop.taxNumber ?? ''),
    currencySymbol: String(data.currencySymbol || wsShop.currencySymbol || 'Rs.'),
    taxRatePercent:
      typeof data.taxRatePercent === 'number'
        ? data.taxRatePercent
        : typeof wsShop.taxRatePercent === 'number'
          ? wsShop.taxRatePercent
          : 0,
    isDefault: firmId === DEFAULT_PRIMARY_FIRM_ID || Boolean(data.isDefault),
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : true
  };
}

function getRecordPrimaryId(
  collectionName: FirestoreCollectionKey,
  item: Record<string, unknown>,
  fallbackIndex: number
): string {
  if (collectionName === 'locked_periods') {
    return String(item.month || `period_${fallbackIndex}`);
  }
  return String(item.id || `${collectionName}_${fallbackIndex}`);
}

export function getSnapshotCollectionPairs(
  snapshot: CloudStoreSnapshot
): Array<[FirestoreCollectionKey, unknown[]]> {
  return [
    ['product_models', snapshot.productModels],
    ['devices', snapshot.devices],
    ['accessories', snapshot.accessories],
    ['suppliers', snapshot.suppliers],
    ['customers', snapshot.customers],
    ['cust_ledgers', snapshot.customerLedgers],
    ['sup_ledgers', snapshot.supplierLedgers],
    ['cashbank_txs', snapshot.cashBankTransactions],
    ['bank_accounts', snapshot.bankAccounts],
    ['repairs', snapshot.repairs],
    ['invoices', snapshot.invoices],
    ['purchase_bills', snapshot.purchaseBills],
    ['purchase_orders', snapshot.purchaseOrders],
    ['sale_returns', snapshot.saleReturns],
    ['purchase_returns', snapshot.purchaseReturns],
    ['scheme_imeis', snapshot.schemeImeiEntries],
    ['scheme_claims', snapshot.schemeClaims],
    ['monthly_backup_claims', snapshot.monthlyBackupClaims],
    ['daily_cash_closings', snapshot.dailyCashClosings],
    ['stock_audits', snapshot.stockAudits],
    ['commission_rules', snapshot.commissionRules],
    ['warranty_claims', snapshot.warrantyClaims],
    ['combo_bundles', snapshot.comboBundles],
    ['locked_periods', snapshot.lockedPeriods],
    ['quotations', snapshot.quotations],
    ['price_change_logs', snapshot.priceChangeLogs],
    ['demand_entries', snapshot.demandEntries],
    ['customer_care_followups', snapshot.customerCareFollowUps],
    ['users', snapshot.staffUsers],
    ['shifts', snapshot.shiftSessions],
    ['activity_logs', snapshot.activityLogs]
  ];
}

export function flattenSnapshotRecords(
  snapshot: CloudStoreSnapshot
): Map<string, FlattenedRecordEntry> {
  const map = new Map<string, FlattenedRecordEntry>();
  const pairs = getSnapshotCollectionPairs(snapshot);

  for (const [colKey, items] of pairs) {
    if (!Array.isArray(items)) continue;
    const subcol = COLLECTION_TO_SUBCOL[colKey];
    items.forEach((rawItem, idx) => {
      if (!rawItem || typeof rawItem !== 'object') return;
      const cleanedPayload = stripUndefinedDeep(rawItem as Record<string, unknown>);
      const rawId = getRecordPrimaryId(colKey, cleanedPayload, idx);
      const docId = toSafeFirestoreRecordId(colKey, rawId);
      map.set(docId, {
        docId,
        collection: colKey,
        subcollection: subcol,
        payload: cleanedPayload,
        fingerprint: JSON.stringify(cleanedPayload)
      });
    });
  }

  return map;
}

function getSubcollectionFromDocId(docId: string): FirmSubcollectionKey | null {
  const prefix = docId.split('__')[0] as FirestoreCollectionKey;
  return COLLECTION_TO_SUBCOL[prefix] || null;
}

export interface EnsureFirmWorkspaceResult {
  createdNew: boolean;
  migratedLegacy: boolean;
  queuedOffline: boolean;
  foundInCache: boolean;
  offlineSkippedCreate: boolean;
}

const inFlightEnsureFirmMap = new Map<string, Promise<EnsureFirmWorkspaceResult>>();

function isValidFirestoreDocId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

/**
 * Checks whether `/firms/{firmId}` exists on Firestore server.
 * Deduplicates concurrent initialization calls (e.g. React StrictMode double-mount) and uses
 * an atomic Firestore transaction so two tabs/devices never collide on `createdAt`.
 * If initializing `smartshop_kamalia_main` for the first time and legacy `/stores/smartshop_kamalia_main`
 * exists on the server, automatically migrates all legacy records into `/firms/smartshop_kamalia_main` subcollections
 * and syncs legacy non-admin staff into `/staff_accounts`.
 */
export function ensureFirmWorkspaceExists(
  firmId: string,
  firmMeta: Partial<FirmBranch> | undefined,
  snapshot: CloudStoreSnapshot
): Promise<EnsureFirmWorkspaceResult> {
  const existingInFlight = inFlightEnsureFirmMap.get(firmId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runPromise = (async (): Promise<EnsureFirmWorkspaceResult> => {
    const firmPath = `firms/${firmId}`;
    const firmRef = doc(db, 'firms', firmId);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;

    try {
      if (!online) {
        const cached = await getDoc(firmRef);
        return {
          createdNew: false,
          migratedLegacy: false,
          queuedOffline: false,
          foundInCache: cached.exists(),
          offlineSkippedCreate: !cached.exists()
        };
      }

      let serverSnap;
      try {
        serverSnap = await getDocFromServer(firmRef);
      } catch (serverErr) {
        if (!isOfflineFirestoreError(serverErr)) {
          throw serverErr;
        }
        const cached = await getDoc(firmRef);
        return {
          createdNew: false,
          migratedLegacy: false,
          queuedOffline: false,
          foundInCache: cached.exists(),
          offlineSkippedCreate: !cached.exists()
        };
      }

      if (serverSnap.exists()) {
        return {
          createdNew: false,
          migratedLegacy: false,
          queuedOffline: false,
          foundInCache: false,
          offlineSkippedCreate: false
        };
      }

      // Check legacy single-store path ONLY for primary firm smartshop_kamalia_main
      let effectiveSnapshot = snapshot;
      const legacyRecordsToMigrate: Array<{
        docId: string;
        collection: FirestoreCollectionKey;
        subcollection: FirmSubcollectionKey;
        payload: Record<string, unknown>;
      }> = [];
      let migratedLegacy = false;

      if (firmId === DEFAULT_PRIMARY_FIRM_ID) {
        try {
          const legacyStoreRef = doc(db, 'stores', DEFAULT_PRIMARY_FIRM_ID);
          const legacyStoreSnap = await getDocFromServer(legacyStoreRef);
          if (legacyStoreSnap.exists()) {
            const legacyData = legacyStoreSnap.data();
            const legacySettings = (legacyData.shopSettings || snapshot.shopSettings) as ShopSettings;
            effectiveSnapshot = {
              ...snapshot,
              shopSettings: {
                ...initialShopSettings,
                ...legacySettings,
                branchCode: legacySettings.branchCode || 'KML-01',
                headerText: legacySettings.headerText || ''
              },
              monthlyBackupConfig:
                (legacyData.monthlyBackupConfig as MonthlyBackupConfig) ||
                snapshot.monthlyBackupConfig,
              customBrands: Array.isArray(legacyData.customBrands)
                ? (legacyData.customBrands as string[])
                : snapshot.customBrands
            };

            const legacyRecordsSnap = await getDocsFromServer(
              query(
                collection(db, 'stores', DEFAULT_PRIMARY_FIRM_ID, 'records'),
                where('ownerUid', '==', DEFAULT_PRIMARY_FIRM_ID)
              )
            );
            legacyRecordsSnap.forEach((docSnap) => {
              const d = docSnap.data();
              const colKey = d.collection as FirestoreCollectionKey;
              const subcol = COLLECTION_TO_SUBCOL[colKey];
              const payload = d.payload as Record<string, unknown> | undefined;
              if (colKey && subcol && payload) {
                const safeDocId = isValidFirestoreDocId(docSnap.id)
                  ? docSnap.id
                  : toSafeFirestoreRecordId(colKey, docSnap.id);
                legacyRecordsToMigrate.push({
                  docId: safeDocId,
                  collection: colKey,
                  subcollection: subcol,
                  payload: stripUndefinedDeep(payload)
                });
              }
            });
            migratedLegacy = true;
          }
        } catch (legacyErr) {
          console.warn('Legacy store migration probe skipped:', legacyErr);
        }
      }

      const ws = buildFirmWorkspacePayload(firmId, firmMeta, effectiveSnapshot);
      const didCreate = await runTransaction(db, async (tx) => {
        const snap = await tx.get(firmRef);
        if (snap.exists()) {
          return false;
        }
        tx.set(firmRef, {
          firmId: ws.firmId,
          firmName: ws.firmName,
          branchCode: ws.branchCode,
          address: ws.address,
          phone: ws.phone,
          email: ws.email,
          tagline: ws.tagline,
          headerText: ws.headerText,
          taxNumber: ws.taxNumber,
          currencySymbol: ws.currencySymbol,
          taxRatePercent: ws.taxRatePercent,
          isDefault: ws.isDefault,
          isActive: ws.isActive,
          shopSettings: ws.shopSettings,
          monthlyBackupConfig: ws.monthlyBackupConfig,
          customBrands: ws.customBrands,
          syncVersion: ws.syncVersion,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        return true;
      });

      if (!didCreate) {
        return {
          createdNew: false,
          migratedLegacy: false,
          queuedOffline: false,
          foundInCache: false,
          offlineSkippedCreate: false
        };
      }

      if (legacyRecordsToMigrate.length > 0) {
        const existingSubSnaps = await Promise.all(
          FIRM_SUBCOLLECTIONS.map((subcol) =>
            getDocsFromServer(
              query(collection(db, 'firms', firmId, subcol), where('firmId', '==', firmId))
            ).catch(() => null)
          )
        );
        const existingDocIds = new Set<string>();
        existingSubSnaps.forEach((snap) => {
          snap?.forEach((d) => existingDocIds.add(d.id));
        });

        const CHUNK_SIZE = 350;
        for (let i = 0; i < legacyRecordsToMigrate.length; i += CHUNK_SIZE) {
          const chunk = legacyRecordsToMigrate.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          let hasWritesInChunk = false;
          chunk.forEach((entry) => {
            if (existingDocIds.has(entry.docId)) {
              return;
            }
            const finalPayload =
              entry.collection === 'users'
                ? {
                    ...entry.payload,
                    isSuperAdmin: entry.payload.id === 'USR-ADMIN',
                    firmId:
                      entry.payload.id === 'USR-ADMIN'
                        ? SUPER_ADMIN_FIRM_SCOPE
                        : firmId
                  }
                : entry.payload;
            const recRef = doc(db, 'firms', firmId, entry.subcollection, entry.docId);
            batch.set(recRef, {
              firmId,
              collection: entry.collection,
              recordId: entry.docId,
              payload: finalPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
            hasWritesInChunk = true;
          });
          if (hasWritesInChunk) {
            await batch.commit();
          }
        }

        // Mirror migrated users into /staff_accounts
        const migratedUsers = legacyRecordsToMigrate
          .filter((r) => r.collection === 'users' && r.payload._deleted !== true)
          .map((r) => r.payload as unknown as StaffUser);
        for (const u of migratedUsers) {
          if (u && u.id && u.username) {
            await upsertStaffAccountDoc(
              u,
              u.id === 'USR-ADMIN' ? SUPER_ADMIN_FIRM_SCOPE : firmId
            );
          }
        }
      }

      return {
        createdNew: true,
        migratedLegacy,
        queuedOffline: false,
        foundInCache: false,
        offlineSkippedCreate: false
      };
    } catch (error) {
      if (isOfflineFirestoreError(error)) {
        return {
          createdNew: false,
          migratedLegacy: false,
          queuedOffline: false,
          foundInCache: false,
          offlineSkippedCreate: true
        };
      }
      handleFirestoreError(error, OperationType.WRITE, firmPath);
    }
  })().finally(() => {
    inFlightEnsureFirmMap.delete(firmId);
  });

  inFlightEnsureFirmMap.set(firmId, runPromise);
  return runPromise;
}

export async function updateFirmWorkspaceDoc(
  firmId: string,
  firmMeta: Partial<FirmBranch> | undefined,
  snapshot: Pick<CloudStoreSnapshot, 'shopSettings' | 'monthlyBackupConfig' | 'customBrands'>,
  onServerAck?: () => void,
  onAsyncError?: (err: Error) => void
): Promise<{ fingerprint: string; queuedOffline: boolean }> {
  const firmPath = `firms/${firmId}`;
  const firmRef = doc(db, 'firms', firmId);
  const ws = buildFirmWorkspacePayload(firmId, firmMeta, snapshot);

  const writePromise = updateDoc(firmRef, {
    firmName: ws.firmName,
    branchCode: ws.branchCode,
    address: ws.address,
    phone: ws.phone,
    email: ws.email,
    tagline: ws.tagline,
    headerText: ws.headerText,
    taxNumber: ws.taxNumber,
    currencySymbol: ws.currencySymbol,
    taxRatePercent: ws.taxRatePercent,
    isActive: ws.isActive,
    shopSettings: ws.shopSettings,
    monthlyBackupConfig: ws.monthlyBackupConfig,
    customBrands: ws.customBrands,
    syncVersion: ws.syncVersion,
    updatedAt: serverTimestamp()
  });

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!online) {
    writePromise
      .then(() => onServerAck?.())
      .catch((error) => {
        if (!isOfflineFirestoreError(error)) {
          try {
            handleFirestoreError(error, OperationType.UPDATE, firmPath);
          } catch (wrapped) {
            onAsyncError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      });
    return { fingerprint: ws.fingerprint, queuedOffline: true };
  }

  try {
    const outcome = await Promise.race([
      writePromise.then(() => 'committed' as const),
      new Promise<'queued'>((resolve) => window.setTimeout(() => resolve('queued'), 1800))
    ]);
    if (outcome === 'queued') {
      writePromise
        .then(() => onServerAck?.())
        .catch((error) => {
          if (!isOfflineFirestoreError(error)) {
            try {
              handleFirestoreError(error, OperationType.UPDATE, firmPath);
            } catch (wrapped) {
              onAsyncError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
            }
          }
        });
    } else {
      onServerAck?.();
    }
    return { fingerprint: ws.fingerprint, queuedOffline: outcome === 'queued' };
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return { fingerprint: ws.fingerprint, queuedOffline: true };
    }
    handleFirestoreError(error, OperationType.UPDATE, firmPath);
  }
}

export async function commitRecordDiffBatches(params: {
  firmId: string;
  desired: Map<string, FlattenedRecordEntry>;
  syncedFingerprints: Map<string, string>;
  knownCloudDocIds: Set<string>;
  allowDeletes?: boolean;
  onServerAck?: () => void;
  onAsyncError?: (err: Error) => void;
}): Promise<{ writes: number; deletes: number; queuedOffline: boolean }> {
  const {
    firmId,
    desired,
    syncedFingerprints,
    knownCloudDocIds,
    allowDeletes = true,
    onServerAck,
    onAsyncError
  } = params;

  const ops: Array<
    | { kind: 'set'; entry: FlattenedRecordEntry }
    | { kind: 'update'; entry: FlattenedRecordEntry }
    | { kind: 'delete'; docId: string; subcollection: FirmSubcollectionKey }
  > = [];

  desired.forEach((entry, docId) => {
    const prevFp = syncedFingerprints.get(docId);
    if (prevFp === entry.fingerprint) return;
    if (knownCloudDocIds.has(docId)) {
      ops.push({ kind: 'update', entry });
    } else {
      ops.push({ kind: 'set', entry });
    }
  });

  if (allowDeletes) {
    syncedFingerprints.forEach((_, docId) => {
      if (!desired.has(docId) && knownCloudDocIds.has(docId)) {
        const subcol = getSubcollectionFromDocId(docId);
        if (subcol) {
          ops.push({ kind: 'delete', docId, subcollection: subcol });
        }
      }
    });
  }

  if (ops.length === 0) return { writes: 0, deletes: 0, queuedOffline: false };

  const CHUNK_SIZE = 380;
  let writes = 0;
  let deletes = 0;
  let anyQueuedOffline = false;
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;

  const buildChunkBatch = (chunk: typeof ops, convertUpdateToSet: boolean) => {
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      const subcol = op.kind === 'delete' ? op.subcollection : op.entry.subcollection;
      const docId = op.kind === 'delete' ? op.docId : op.entry.docId;
      const recRef = doc(db, 'firms', firmId, subcol, docId);
      if (op.kind === 'set' || (op.kind === 'update' && convertUpdateToSet)) {
        batch.set(recRef, {
          firmId,
          collection: op.entry.collection,
          recordId: op.entry.docId,
          payload: op.entry.payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else if (op.kind === 'update') {
        batch.update(recRef, {
          payload: op.entry.payload,
          updatedAt: serverTimestamp()
        });
      } else {
        batch.delete(recRef);
      }
    });
    return batch;
  };

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const prevChunkState = chunk.map((op) => {
      const docId = op.kind === 'delete' ? op.docId : op.entry.docId;
      return {
        docId,
        hadFp: syncedFingerprints.has(docId),
        prevFp: syncedFingerprints.get(docId),
        wasKnown: knownCloudDocIds.has(docId)
      };
    });

    chunk.forEach((op) => {
      if (op.kind === 'delete') {
        deletes += 1;
        syncedFingerprints.delete(op.docId);
        knownCloudDocIds.delete(op.docId);
      } else {
        writes += 1;
        syncedFingerprints.set(op.entry.docId, op.entry.fingerprint);
        knownCloudDocIds.add(op.entry.docId);
      }
    });

    const rollbackChunk = () => {
      prevChunkState.forEach((prev) => {
        if (prev.hadFp && prev.prevFp !== undefined) {
          syncedFingerprints.set(prev.docId, prev.prevFp);
        } else {
          syncedFingerprints.delete(prev.docId);
        }
        if (prev.wasKnown) {
          knownCloudDocIds.add(prev.docId);
        } else {
          knownCloudDocIds.delete(prev.docId);
        }
      });
    };

    const isNotFoundErr = (error: unknown): boolean => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      const msg = error instanceof Error ? error.message : String(error);
      return code === 'not-found' || msg.includes('No document to update');
    };

    const isPermissionErr = (error: unknown): boolean => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      const msg = error instanceof Error ? error.message : String(error);
      return (
        code === 'permission-denied' ||
        msg.includes('Missing or insufficient permissions') ||
        msg.includes('PERMISSION_DENIED')
      );
    };

    const reconcileChunkIndividually = async () => {
      for (const op of chunk) {
        if (op.kind === 'delete') {
          const recRef = doc(db, 'firms', firmId, op.subcollection, op.docId);
          await deleteDoc(recRef).catch((delErr) => {
            if (!isNotFoundErr(delErr)) throw delErr;
          });
          continue;
        }
        const recRef = doc(db, 'firms', firmId, op.entry.subcollection, op.entry.docId);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(recRef);
          if (snap.exists()) {
            tx.update(recRef, {
              payload: op.entry.payload,
              updatedAt: serverTimestamp()
            });
          } else {
            tx.set(recRef, {
              firmId,
              collection: op.entry.collection,
              recordId: op.entry.docId,
              payload: op.entry.payload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }
        });
      }
    };

    const batch = buildChunkBatch(chunk, false);
    const commitPromise = batch.commit().catch(async (err) => {
      if (isNotFoundErr(err) || (isPermissionErr(err) && chunk.some((op) => op.kind === 'set'))) {
        await reconcileChunkIndividually();
        return;
      }
      throw err;
    });

    if (!online) {
      anyQueuedOffline = true;
      commitPromise
        .then(() => onServerAck?.())
        .catch((error) => {
          if (!isOfflineFirestoreError(error)) {
            rollbackChunk();
            try {
              handleFirestoreError(error, OperationType.WRITE, `firms/${firmId}`);
            } catch (wrapped) {
              onAsyncError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
            }
          }
        });
      continue;
    }

    try {
      const outcome = await Promise.race([
        commitPromise.then(() => 'committed' as const),
        new Promise<'queued'>((resolve) => window.setTimeout(() => resolve('queued'), 1800))
      ]);
      if (outcome === 'queued') {
        anyQueuedOffline = true;
        commitPromise
          .then(() => onServerAck?.())
          .catch((error) => {
            if (!isOfflineFirestoreError(error)) {
              rollbackChunk();
              try {
                handleFirestoreError(error, OperationType.WRITE, `firms/${firmId}`);
              } catch (wrapped) {
                onAsyncError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
              }
            }
          });
      }
    } catch (error) {
      if (isOfflineFirestoreError(error)) {
        anyQueuedOffline = true;
      } else {
        rollbackChunk();
        handleFirestoreError(error, OperationType.WRITE, `firms/${firmId}`);
      }
    }
  }

  return { writes, deletes, queuedOffline: anyQueuedOffline };
}

export async function fetchAllFirmCloudData(firmId: string): Promise<{
  firmBranch: FirmBranch | null;
  workspace: {
    shopSettings?: ShopSettings;
    monthlyBackupConfig?: MonthlyBackupConfig;
    customBrands?: string[];
    fingerprint: string;
  } | null;
  groupedRecords: Record<FirestoreCollectionKey, Record<string, unknown>[]>;
  fingerprints: Map<string, string>;
  knownDocIds: Set<string>;
  fromCache: boolean;
  hasPendingWrites: boolean;
}> {
  const firmRef = doc(db, 'firms', firmId);
  const subQueries = FIRM_SUBCOLLECTIONS.map((subcol) =>
    query(collection(db, 'firms', firmId, subcol), where('firmId', '==', firmId))
  );

  const groupedRecords = FIRESTORE_COLLECTION_KEYS.reduce(
    (acc, key) => {
      acc[key] = [];
      return acc;
    },
    {} as Record<FirestoreCollectionKey, Record<string, unknown>[]>
  );
  const fingerprints = new Map<string, string>();
  const knownDocIds = new Set<string>();

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;

  try {
    let wsSnap;
    let subSnaps;

    if (online) {
      try {
        [wsSnap, subSnaps] = await Promise.all([
          getDocFromServer(firmRef),
          Promise.all(subQueries.map((q) => getDocsFromServer(q)))
        ]);
      } catch (serverErr) {
        if (!isOfflineFirestoreError(serverErr)) {
          throw serverErr;
        }
        [wsSnap, subSnaps] = await Promise.all([
          getDoc(firmRef),
          Promise.all(subQueries.map((q) => getDocs(q)))
        ]);
      }
    } else {
      [wsSnap, subSnaps] = await Promise.all([
        getDoc(firmRef),
        Promise.all(subQueries.map((q) => getDocs(q)))
      ]);
    }

    let workspace: {
      shopSettings?: ShopSettings;
      monthlyBackupConfig?: MonthlyBackupConfig;
      customBrands?: string[];
      fingerprint: string;
    } | null = null;
    let firmBranch: FirmBranch | null = null;

    if (wsSnap.exists()) {
      const data = wsSnap.data() as Record<string, unknown>;
      firmBranch = parseFirmDocToBranch(firmId, data);
      const mergedSettings = firmBranchToShopSettings(
        firmBranch,
        (data.shopSettings as ShopSettings) || initialShopSettings
      );
      const wsCleaned = buildFirmWorkspacePayload(firmId, firmBranch, {
        shopSettings: mergedSettings,
        monthlyBackupConfig:
          (data.monthlyBackupConfig as MonthlyBackupConfig) || initialMonthlyBackupConfig,
        customBrands: Array.isArray(data.customBrands) ? (data.customBrands as string[]) : []
      });
      workspace = {
        shopSettings: mergedSettings,
        monthlyBackupConfig:
          (data.monthlyBackupConfig as MonthlyBackupConfig) || initialMonthlyBackupConfig,
        customBrands: Array.isArray(data.customBrands) ? (data.customBrands as string[]) : [],
        fingerprint: wsCleaned.fingerprint
      };
    }

    let fromCache = wsSnap.metadata.fromCache;
    let hasPendingWrites = wsSnap.metadata.hasPendingWrites;

    subSnaps.forEach((snap) => {
      if (snap.metadata.fromCache) fromCache = true;
      if (snap.metadata.hasPendingWrites) hasPendingWrites = true;
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const colKey = data.collection as FirestoreCollectionKey;
        const payload = data.payload as Record<string, unknown> | undefined;
        if (colKey && payload && groupedRecords[colKey]) {
          if (payload._deleted === true) {
            fingerprints.set(docSnap.id, '__TOMBSTONE__');
            knownDocIds.add(docSnap.id);
            return;
          }
          const cleaned = stripUndefinedDeep(payload);
          groupedRecords[colKey].push(cleaned);
          fingerprints.set(docSnap.id, JSON.stringify(cleaned));
          knownDocIds.add(docSnap.id);
        }
      });
    });

    return {
      firmBranch,
      workspace,
      groupedRecords,
      fingerprints,
      knownDocIds,
      fromCache,
      hasPendingWrites
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `firms/${firmId}`);
  }
}

export function subscribeToFirmCloudStore(params: {
  firmId: string;
  onWorkspaceChange: (data: {
    firmBranch: FirmBranch;
    shopSettings?: ShopSettings;
    monthlyBackupConfig?: MonthlyBackupConfig;
    customBrands?: string[];
    fingerprint: string;
    fromCache: boolean;
    hasPendingWrites: boolean;
  }) => void;
  onRecordsChange: (payload: {
    groupedRecords: Record<FirestoreCollectionKey, Record<string, unknown>[]>;
    fingerprints: Map<string, string>;
    knownDocIds: Set<string>;
    fromCache: boolean;
    hasPendingWrites: boolean;
  }) => void;
  onError: (error: Error) => void;
}): () => void {
  const { firmId, onWorkspaceChange, onRecordsChange, onError } = params;
  const firmPath = `firms/${firmId}`;

  const unsubFirmDoc = onSnapshot(
    doc(db, 'firms', firmId),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const firmBranch = parseFirmDocToBranch(firmId, data);
      const mergedSettings = firmBranchToShopSettings(
        firmBranch,
        (data.shopSettings as ShopSettings) || initialShopSettings
      );
      const wsCleaned = buildFirmWorkspacePayload(firmId, firmBranch, {
        shopSettings: mergedSettings,
        monthlyBackupConfig:
          (data.monthlyBackupConfig as MonthlyBackupConfig) || initialMonthlyBackupConfig,
        customBrands: Array.isArray(data.customBrands) ? (data.customBrands as string[]) : []
      });
      onWorkspaceChange({
        firmBranch,
        shopSettings: mergedSettings,
        monthlyBackupConfig:
          (data.monthlyBackupConfig as MonthlyBackupConfig) || initialMonthlyBackupConfig,
        customBrands: Array.isArray(data.customBrands) ? (data.customBrands as string[]) : [],
        fingerprint: wsCleaned.fingerprint,
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, firmPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  // Maintain per-subcollection snapshot cache so emitting merged groupedRecords never clears other subcollections
  const subcolCache: Record<
    FirmSubcollectionKey,
    {
      loaded: boolean;
      fromCache: boolean;
      hasPendingWrites: boolean;
      docs: Array<{
        id: string;
        collection: FirestoreCollectionKey;
        isTombstone: boolean;
        cleanedPayload?: Record<string, unknown>;
        fingerprint: string;
      }>;
    }
  > = {
    inventory: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] },
    sales: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] },
    purchases: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] },
    parties: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] },
    cashbook: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] },
    staff: { loaded: false, fromCache: false, hasPendingWrites: false, docs: [] }
  };

  const emitMerged = () => {
    const allLoaded = FIRM_SUBCOLLECTIONS.every((s) => subcolCache[s].loaded);
    if (!allLoaded) return;

    const groupedRecords = FIRESTORE_COLLECTION_KEYS.reduce(
      (acc, key) => {
        acc[key] = [];
        return acc;
      },
      {} as Record<FirestoreCollectionKey, Record<string, unknown>[]>
    );
    const fingerprints = new Map<string, string>();
    const knownDocIds = new Set<string>();
    let fromCache = false;
    let hasPendingWrites = false;

    FIRM_SUBCOLLECTIONS.forEach((subcol) => {
      const bucket = subcolCache[subcol];
      if (bucket.fromCache) fromCache = true;
      if (bucket.hasPendingWrites) hasPendingWrites = true;
      bucket.docs.forEach((d) => {
        knownDocIds.add(d.id);
        fingerprints.set(d.id, d.fingerprint);
        if (!d.isTombstone && d.cleanedPayload && groupedRecords[d.collection]) {
          groupedRecords[d.collection].push(d.cleanedPayload);
        }
      });
    });

    onRecordsChange({
      groupedRecords,
      fingerprints,
      knownDocIds,
      fromCache,
      hasPendingWrites
    });
  };

  const unsubSubcols = FIRM_SUBCOLLECTIONS.map((subcol) => {
    const subcolPath = `firms/${firmId}/${subcol}`;
    const q = query(collection(db, 'firms', firmId, subcol), where('firmId', '==', firmId));
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const docs: typeof subcolCache.inventory.docs = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const colKey = data.collection as FirestoreCollectionKey;
          const payload = data.payload as Record<string, unknown> | undefined;
          if (colKey && payload && COLLECTION_TO_SUBCOL[colKey] === subcol) {
            if (payload._deleted === true) {
              docs.push({
                id: docSnap.id,
                collection: colKey,
                isTombstone: true,
                fingerprint: '__TOMBSTONE__'
              });
              return;
            }
            const cleaned = stripUndefinedDeep(payload);
            docs.push({
              id: docSnap.id,
              collection: colKey,
              isTombstone: false,
              cleanedPayload: cleaned,
              fingerprint: JSON.stringify(cleaned)
            });
          }
        });

        subcolCache[subcol] = {
          loaded: true,
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          docs
        };
        emitMerged();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, subcolPath);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  });

  return () => {
    unsubFirmDoc();
    unsubSubcols.forEach((u) => u());
  };
}

// --- Multi-Firm Registry Helpers (/firms) ---

export function subscribeToFirmsRegistry(
  onUpdate: (firms: FirmBranch[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firmsQ = query(collection(db, 'firms'), where('syncVersion', '>=', 1));
  return onSnapshot(
    firmsQ,
    (snap) => {
      const list: FirmBranch[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        list.push(parseFirmDocToBranch(docSnap.id, data));
      });
      list.sort((a, b) => {
        if (a.id === DEFAULT_PRIMARY_FIRM_ID) return -1;
        if (b.id === DEFAULT_PRIMARY_FIRM_ID) return 1;
        return a.firmName.localeCompare(b.firmName);
      });
      onUpdate(list.length > 0 ? list : [DEFAULT_PRIMARY_FIRM]);
    },
    (err) => {
      if (isOfflineFirestoreError(err)) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'firms');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createFirmWorkspaceDoc(
  firm: FirmBranch,
  customBrands: string[]
): Promise<FirmBranch> {
  const firmPath = `firms/${firm.id}`;
  const firmRef = doc(db, 'firms', firm.id);
  const settings = firmBranchToShopSettings(firm, initialShopSettings);
  const ws = buildFirmWorkspacePayload(firm.id, firm, {
    shopSettings: settings,
    monthlyBackupConfig: initialMonthlyBackupConfig,
    customBrands
  });

  try {
    await setDoc(firmRef, {
      firmId: ws.firmId,
      firmName: ws.firmName,
      branchCode: ws.branchCode,
      address: ws.address,
      phone: ws.phone,
      email: ws.email,
      tagline: ws.tagline,
      headerText: ws.headerText,
      taxNumber: ws.taxNumber,
      currencySymbol: ws.currencySymbol,
      taxRatePercent: ws.taxRatePercent,
      isDefault: false,
      isActive: ws.isActive,
      shopSettings: ws.shopSettings,
      monthlyBackupConfig: ws.monthlyBackupConfig,
      customBrands: ws.customBrands,
      syncVersion: ws.syncVersion,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return parseFirmDocToBranch(firm.id, ws as unknown as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, firmPath);
  }
}

export async function updateFirmProfileMetadataDoc(
  firmId: string,
  updates: Partial<FirmBranch>,
  existingSettings?: ShopSettings,
  existingMonthlyConfig?: MonthlyBackupConfig,
  existingCustomBrands?: string[]
): Promise<void> {
  const firmPath = `firms/${firmId}`;
  const firmRef = doc(db, 'firms', firmId);
  try {
    let baseSettings = existingSettings;
    let baseMonthly = existingMonthlyConfig;
    let baseBrands = existingCustomBrands;

    if (!baseSettings) {
      const snap = await getDoc(firmRef);
      if (snap.exists()) {
        const d = snap.data();
        baseSettings = (d.shopSettings as ShopSettings) || initialShopSettings;
        baseMonthly = (d.monthlyBackupConfig as MonthlyBackupConfig) || initialMonthlyBackupConfig;
        baseBrands = Array.isArray(d.customBrands) ? (d.customBrands as string[]) : [];
      }
    }

    const mergedSettings = firmBranchToShopSettings(updates, baseSettings || initialShopSettings);
    const ws = buildFirmWorkspacePayload(firmId, updates, {
      shopSettings: mergedSettings,
      monthlyBackupConfig: baseMonthly || initialMonthlyBackupConfig,
      customBrands: baseBrands || []
    });

    await updateDoc(firmRef, {
      firmName: ws.firmName,
      branchCode: ws.branchCode,
      address: ws.address,
      phone: ws.phone,
      email: ws.email,
      tagline: ws.tagline,
      headerText: ws.headerText,
      taxNumber: ws.taxNumber,
      currencySymbol: ws.currencySymbol,
      taxRatePercent: ws.taxRatePercent,
      isActive: ws.isActive,
      shopSettings: ws.shopSettings,
      monthlyBackupConfig: ws.monthlyBackupConfig,
      customBrands: ws.customBrands,
      syncVersion: ws.syncVersion,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, firmPath);
  }
}

export async function deleteFirmWorkspaceDoc(firmId: string): Promise<void> {
  if (firmId === DEFAULT_PRIMARY_FIRM_ID) {
    throw new Error('Primary default firm cannot be deleted.');
  }
  const firmPath = `firms/${firmId}`;
  try {
    // Delete all records across the 6 subcollections first
    for (const subcol of FIRM_SUBCOLLECTIONS) {
      const snap = await getDocs(
        query(collection(db, 'firms', firmId, subcol), where('firmId', '==', firmId))
      );
      if (!snap.empty) {
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 350) {
          const batch = writeBatch(db);
          docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }
    await deleteDoc(doc(db, 'firms', firmId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, firmPath);
  }
}

// --- Global Staff Accounts Directory (/staff_accounts/{staffId}) ---

export function subscribeToStaffAccountsDirectory(
  onUpdate: (accounts: StaffUser[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'staff_accounts'), where('syncVersion', '>=', 1));
  return onSnapshot(
    q,
    (snap) => {
      const accounts: StaffUser[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        accounts.push({
          id: String(d.staffId || docSnap.id),
          firmId: String(d.firmId || DEFAULT_PRIMARY_FIRM_ID),
          isSuperAdmin: Boolean(d.isSuperAdmin),
          username: String(d.username || ''),
          name: String(d.name || 'Staff'),
          pin: String(d.pin || '1234'),
          role: (d.role as UserRole) || 'Salesman',
          phone: String(d.phone || ''),
          isActive: d.isActive !== undefined ? Boolean(d.isActive) : true,
          permissions: (d.permissions || {}) as StaffUser['permissions'],
          passwordExplicitlySet: Boolean(d.passwordExplicitlySet),
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString()
        });
      });
      onUpdate(accounts);
    },
    (err) => {
      if (isOfflineFirestoreError(err)) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'staff_accounts');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

const inFlightStaffUpsertMap = new Map<string, Promise<void>>();

export function upsertStaffAccountDoc(
  user: StaffUser,
  firmId: string
): Promise<void> {
  const staffId = String(user.id || '').trim();
  if (!staffId) return Promise.resolve();

  const previous = inFlightStaffUpsertMap.get(staffId) || Promise.resolve();
  const nextRun = previous
    .catch(() => {})
    .then(async () => {
      const isSuperAdmin = Boolean(user.isSuperAdmin || staffId === 'USR-ADMIN');
      const resolvedFirmId = isSuperAdmin ? SUPER_ADMIN_FIRM_SCOPE : firmId;
      const path = `staff_accounts/${staffId}`;
      const ref = doc(db, 'staff_accounts', staffId);

      const safeUsername = String(user.username || '').trim().slice(0, 64) || staffId.toLowerCase();
      const safeName = String(user.name || '').trim().slice(0, 120) || safeUsername;
      const safePin = String(user.pin || '1234').trim().slice(0, 64) || '1234';
      const safePhone = String(user.phone || '').trim().slice(0, 40);
      const safePermissions = stripUndefinedDeep(
        (user.permissions || {}) as unknown as Record<string, unknown>
      );

      try {
        await runTransaction(db, async (tx) => {
          const existingSnap = await tx.get(ref);
          if (existingSnap.exists()) {
            tx.update(ref, {
              username: safeUsername,
              name: safeName,
              pin: safePin,
              role: user.role,
              phone: safePhone,
              isActive: Boolean(user.isActive),
              permissions: safePermissions,
              passwordExplicitlySet: Boolean(user.passwordExplicitlySet),
              syncVersion: 1,
              updatedAt: serverTimestamp()
            });
          } else {
            tx.set(ref, {
              staffId,
              firmId: resolvedFirmId,
              username: safeUsername,
              name: safeName,
              pin: safePin,
              role: user.role,
              phone: safePhone,
              isSuperAdmin,
              isActive: Boolean(user.isActive),
              permissions: safePermissions,
              passwordExplicitlySet: Boolean(user.passwordExplicitlySet),
              syncVersion: 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }
        });
      } catch (error) {
        if (isOfflineFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    })
    .finally(() => {
      if (inFlightStaffUpsertMap.get(staffId) === nextRun) {
        inFlightStaffUpsertMap.delete(staffId);
      }
    });

  inFlightStaffUpsertMap.set(staffId, nextRun);
  return nextRun;
}

export async function deleteStaffAccountDoc(staffId: string): Promise<void> {
  if (!staffId || staffId === 'USR-ADMIN') return;
  const path = `staff_accounts/${staffId}`;
  try {
    await deleteDoc(doc(db, 'staff_accounts', staffId));
  } catch (error) {
    if (isOfflineFirestoreError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
