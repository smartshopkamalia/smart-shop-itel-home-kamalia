import {
  CustomerCareFollowUpRecord,
  CustomerCareStatus,
  SaleInvoice,
  ShopSettings
} from '../types/inventory';
import { buildWhatsAppShareUrl } from './businessHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from './whatsappMessageHelpers';

export const CUSTOMER_CARE_THRESHOLD_DAYS = 30;

function parseYmdUtcMs(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return Date.UTC(year, month, day);
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Computes full calendar days elapsed from `dateStr` to `todayStr` (timezone-safe UTC math).
 */
export function computeDaysElapsedSince(dateStr?: string | null, todayStr?: string): number {
  const startMs = parseYmdUtcMs(dateStr);
  const todayRef = todayStr || new Date().toISOString().split('T')[0];
  const endMs = parseYmdUtcMs(todayRef);
  if (startMs === null || endMs === null) return 0;
  const diffDays = Math.floor((endMs - startMs) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function normalizeCarePhoneDigits(phone?: string | null): string {
  return (phone || '').replace(/\D/g, '');
}

/**
 * Ensures invoice has a usable phone number before entering the 30-Day Customer Care queue.
 */
export function isValidCustomerCarePhone(phone?: string | null): boolean {
  const trimmed = (phone || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower === 'n/a' || lower === 'na' || lower === '-' || lower === 'none') {
    return false;
  }
  return normalizeCarePhoneDigits(trimmed).length >= 7;
}

export function getInvoiceItemsSummaryText(invoice: SaleInvoice): string {
  const names = (invoice.items || [])
    .map((item) => (item.name || '').trim())
    .filter(Boolean);
  if (names.length === 0) return 'your recent purchase';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} (+${names.length - 2} more)`;
}

/**
 * Generates a personalized 30-day check-in & repeat-visit WhatsApp message
 * with the Store Name, Address (e.g. Rajana Road, Kamalia), and Phone automatically appended.
 * Strictly excludes purchase cost and profit margin figures.
 */
export function buildCustomerCareWhatsAppMessage(
  invoice: SaleInvoice,
  shopSettings?: Partial<ShopSettings> | null
): string {
  const storeContact = resolveStoreWhatsAppContact(shopSettings);
  const rawName = (invoice.customerName || '').trim();
  const greetingName =
    !rawName || rawName.toLowerCase() === 'walk-in customer' ? 'Valued Customer' : rawName;
  const itemSummary = getInvoiceItemsSummaryText(invoice);

  const body = [
    `Assalam-o-Alaikum ${greetingName},`,
    '',
    `Thank you for choosing *${storeContact.storeName}*! It has been about a month since your purchase of *${itemSummary}* (Invoice #${invoice.invoiceNumber} on ${invoice.date}).`,
    '',
    'We just wanted to check in and make sure everything is working smoothly for you. If you ever need accessories, protective gear, warranty assistance, or are planning an upgrade/trade-in, please visit us anytime — we always appreciate welcoming our returning customers!',
    '',
    `We look forward to seeing you again at ${storeContact.storeName}, ${storeContact.storeAddress}.`
  ].join('\n');

  return appendWhatsAppStoreFooter(body, shopSettings);
}

export interface CustomerCareQueueEntry {
  invoice: SaleInvoice;
  status: CustomerCareStatus;
  followUpRecord?: CustomerCareFollowUpRecord;
  daysElapsed: number;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  whatsappMessage: string;
  whatsappUrl: string;
}

export interface CustomerCareQueueResult {
  entries: CustomerCareQueueEntry[];
  pending: CustomerCareQueueEntry[];
  followedUp: CustomerCareQueueEntry[];
  ignored: CustomerCareQueueEntry[];
  counts: {
    pending: number;
    followedUp: number;
    ignored: number;
    totalEligible: number;
  };
}

export function buildCustomerCareQueue(params: {
  invoices: SaleInvoice[];
  customerCareFollowUps: CustomerCareFollowUpRecord[];
  shopSettings?: Partial<ShopSettings> | null;
  today?: string;
}): CustomerCareQueueResult {
  const { invoices, customerCareFollowUps, shopSettings, today } = params;
  const todayRef = today || new Date().toISOString().split('T')[0];

  const followUpByInvoiceId = new Map<string, CustomerCareFollowUpRecord>();
  const followUpByInvoiceNum = new Map<string, CustomerCareFollowUpRecord>();

  customerCareFollowUps.forEach((rec) => {
    if (rec.invoiceId) followUpByInvoiceId.set(rec.invoiceId, rec);
    if (rec.id && !followUpByInvoiceId.has(rec.id)) followUpByInvoiceId.set(rec.id, rec);
    if (rec.invoiceNumber) followUpByInvoiceNum.set(rec.invoiceNumber, rec);
  });

  const entries: CustomerCareQueueEntry[] = [];

  invoices.forEach((inv) => {
    if (!isValidCustomerCarePhone(inv.customerPhone)) return;
    const daysElapsed = computeDaysElapsedSince(inv.date, todayRef);
    if (daysElapsed < CUSTOMER_CARE_THRESHOLD_DAYS) return;

    const followUpRecord =
      followUpByInvoiceId.get(inv.id) || followUpByInvoiceNum.get(inv.invoiceNumber);
    const status: CustomerCareStatus = followUpRecord?.status || 'pending';
    const customerName = (inv.customerName || '').trim() || 'Valued Customer';
    const customerPhone = (inv.customerPhone || '').trim();
    const itemsSummary = getInvoiceItemsSummaryText(inv);
    const whatsappMessage = buildCustomerCareWhatsAppMessage(inv, shopSettings);
    const whatsappUrl = buildWhatsAppShareUrl(customerPhone, whatsappMessage);

    entries.push({
      invoice: inv,
      status,
      followUpRecord,
      daysElapsed,
      customerName,
      customerPhone,
      itemsSummary,
      whatsappMessage,
      whatsappUrl
    });
  });

  // Sort due/pending items closest to 30 days first by default (fresh 30-day arrivals), then by invoice date
  entries.sort((a, b) => {
    if (a.daysElapsed !== b.daysElapsed) return a.daysElapsed - b.daysElapsed;
    return (b.invoice.date || '').localeCompare(a.invoice.date || '');
  });

  const pending = entries.filter((e) => e.status === 'pending');
  const followedUp = entries
    .filter((e) => e.status === 'followed_up')
    .sort((a, b) =>
      (b.followUpRecord?.followedUpAt || b.followUpRecord?.updatedAt || '').localeCompare(
        a.followUpRecord?.followedUpAt || a.followUpRecord?.updatedAt || ''
      )
    );
  const ignored = entries
    .filter((e) => e.status === 'ignored')
    .sort((a, b) =>
      (b.followUpRecord?.ignoredAt || b.followUpRecord?.updatedAt || '').localeCompare(
        a.followUpRecord?.ignoredAt || a.followUpRecord?.updatedAt || ''
      )
    );

  return {
    entries,
    pending,
    followedUp,
    ignored,
    counts: {
      pending: pending.length,
      followedUp: followedUp.length,
      ignored: ignored.length,
      totalEligible: entries.length
    }
  };
}
