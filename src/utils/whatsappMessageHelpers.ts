import {
  PurchaseBill,
  SaleInvoice,
  SellerVerificationRecord,
  ShopSettings
} from '../types/inventory';
import { getSaleItemIdentifierLines } from './categoryHelpers';
import { buildDefaultTradeInAffidavitText } from './sellerVerificationHelpers';

export const DEFAULT_WHATSAPP_STORE_NAME = 'Smart Shop / Itel Home';
export const DEFAULT_WHATSAPP_STORE_ADDRESS = 'Rajana Road, Kamalia';
export const DEFAULT_WHATSAPP_STORE_PHONE = '0300-1234567';

export interface ResolvedStoreWhatsAppContact {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  currencySymbol: string;
}

/**
 * Resolves Store Name, Physical Address, and Contact Phone directly from Store Settings,
 * cleanly falling back to default Smart Shop / Itel Home Kamalia details whenever any field is blank.
 */
export function resolveStoreWhatsAppContact(
  shopSettings?: Partial<ShopSettings> | null
): ResolvedStoreWhatsAppContact {
  const storeName = shopSettings?.shopName?.trim() || DEFAULT_WHATSAPP_STORE_NAME;
  const storeAddress = shopSettings?.address?.trim() || DEFAULT_WHATSAPP_STORE_ADDRESS;
  const storePhone = shopSettings?.phone?.trim() || DEFAULT_WHATSAPP_STORE_PHONE;
  const currencySymbol = shopSettings?.currencySymbol?.trim() || 'Rs.';

  return {
    storeName,
    storeAddress,
    storePhone,
    currencySymbol
  };
}

/**
 * Builds the standardized store contact footer block appended to WhatsApp messages.
 */
export function buildWhatsAppStoreFooter(
  shopSettings?: Partial<ShopSettings> | null
): string {
  const { storeName, storeAddress, storePhone } = resolveStoreWhatsAppContact(shopSettings);
  return [
    '--------------------------------',
    `*${storeName}*`,
    `Address: ${storeAddress}`,
    `Phone: ${storePhone}`
  ].join('\n');
}

/**
 * Appends the automatic Store Name, Address, and Phone footer to any WhatsApp message body,
 * avoiding duplicate footer blocks if already present.
 */
export function appendWhatsAppStoreFooter(
  messageBody: string,
  shopSettings?: Partial<ShopSettings> | null
): string {
  const trimmed = (messageBody || '').trim();
  const { storeName, storeAddress, storePhone } = resolveStoreWhatsAppContact(shopSettings);
  const footer = buildWhatsAppStoreFooter(shopSettings);
  if (!trimmed) return footer;

  const hasAddressAndPhone =
    trimmed.includes(`Address: ${storeAddress}`) && trimmed.includes(`Phone: ${storePhone}`);
  if (hasAddressAndPhone && trimmed.includes(storeName)) {
    return trimmed;
  }

  return `${trimmed}\n\n${footer}`;
}

/**
 * Generates a formatted WhatsApp Sale Invoice Receipt (including Trade-In details when present)
 * with the Store Name header and automatic Store Name / Address / Phone footer.
 */
export function buildSaleInvoiceWhatsAppMessage(
  invoice: SaleInvoice,
  shopSettings?: Partial<ShopSettings> | null
): string {
  const { storeName, currencySymbol: cur } = resolveStoreWhatsAppContact(shopSettings);
  const lines: string[] = [
    `*SALE INVOICE #${invoice.invoiceNumber}*`,
    `*${storeName}*`,
    `Date: ${invoice.date}`,
    `Customer: ${invoice.customerName}`,
    invoice.customerPhone ? `Customer Phone: ${invoice.customerPhone}` : '',
    `Payment: ${invoice.paymentMethod}`
  ];

  if (invoice.paymentMethod === 'Split Payment' && invoice.paymentDetails) {
    const cashPart = invoice.paymentDetails.cashAmount ?? 0;
    const bankPart =
      invoice.paymentDetails.bankAmount ?? invoice.paymentDetails.cardOrUpiAmount ?? 0;
    const bankLabel = invoice.paymentDetails.bankName || 'Bank';
    lines.push(
      `Split Breakdown: Cash ${cur}${cashPart.toLocaleString()} + ${bankLabel} ${cur}${bankPart.toLocaleString()}`
    );
  }

  lines.push('--------------------------------');
  lines.push('*Items Purchased:*');

  (invoice.items || []).forEach((item, idx) => {
    const idLines = getSaleItemIdentifierLines(item);
    const idSummary = idLines.map((l) => `${l.label}: ${l.value}`).join(' | ');
    const warrantyNote =
      item.warrantyMonths && item.warrantyMonths > 0
        ? ` | Warranty: ${item.warrantyMonths}m`
        : '';
    lines.push(
      `${idx + 1}. *${item.name}* (${item.quantity} x ${cur}${item.unitPrice.toLocaleString()}) = *${cur}${item.total.toLocaleString()}*`
    );
    if (idSummary || warrantyNote) {
      lines.push(`   ${[idSummary, warrantyNote.replace(/^ \| /, '')].filter(Boolean).join(' | ')}`);
    }
  });

  lines.push('--------------------------------');
  lines.push(`Subtotal: ${cur}${invoice.subtotal.toLocaleString()}`);
  if (invoice.discountAmount > 0) {
    lines.push(`Discount: -${cur}${invoice.discountAmount.toLocaleString()}`);
  }
  if (invoice.taxAmount > 0) {
    lines.push(`Tax (${invoice.taxRatePercent}%): ${cur}${invoice.taxAmount.toLocaleString()}`);
  }
  lines.push(`*Grand Total: ${cur}${invoice.grandTotal.toLocaleString()}*`);

  if (invoice.tradeInTotal && invoice.tradeInTotal > 0) {
    const netAfterTradeIn =
      invoice.netPayableAfterTradeIn ?? Math.max(0, invoice.grandTotal - invoice.tradeInTotal);
    lines.push(
      `Trade-In Credit (${invoice.tradeInItems?.length || 1}): -${cur}${invoice.tradeInTotal.toLocaleString()}`
    );
    lines.push(`*Net Payable: ${cur}${netAfterTradeIn.toLocaleString()}*`);

    if (invoice.tradeInItems && invoice.tradeInItems.length > 0) {
      lines.push('');
      lines.push('*Trade-In / Exchanged Device(s):*');
      invoice.tradeInItems.forEach((ti, tIdx) => {
        const svText = ti.sellerVerification?.affidavitConfirmed
          ? ' | Ownership Affidavit Verified'
          : '';
        lines.push(
          `- ${tIdx + 1}. ${ti.brand} ${ti.modelName} (IMEI: ${ti.imei1}) — Credit: ${cur}${ti.tradeInValue.toLocaleString()}${svText}`
        );
      });
    }
  }

  if (invoice.balanceDue !== undefined && invoice.balanceDue > 0) {
    lines.push(`Paid Now: ${cur}${(invoice.paidAmount ?? 0).toLocaleString()}`);
    lines.push(`*Balance Due (Ledger): ${cur}${invoice.balanceDue.toLocaleString()}*`);
    if (invoice.dueDate) {
      lines.push(`Due Date: ${invoice.dueDate}`);
    }
  }

  lines.push('');
  lines.push('Retain this digital receipt for IMEI / warranty claims. Thank you for your business!');

  return appendWhatsAppStoreFooter(lines.filter((l) => l !== undefined).join('\n'), shopSettings);
}

/**
 * Generates a formatted WhatsApp Used Phone Purchase / Trade-In Ownership Affidavit message
 * with Seller, Device/IMEI, Affidavit Declaration, and automatic Store Name / Address / Phone footer.
 */
export function buildTradeInAffidavitWhatsAppMessage(
  params: {
    mode?: 'trade_in' | 'used_purchase';
    referenceLabel?: string;
    date?: string;
    sellerName: string;
    sellerPhone?: string;
    sellerCnic?: string;
    brand: string;
    modelName: string;
    variant?: string;
    color?: string;
    condition?: string;
    imei1: string;
    imei2?: string;
    agreedValue: number;
    affidavitText?: string;
    affidavitConfirmed?: boolean;
    affidavitSignedName?: string;
    notes?: string;
  },
  shopSettings?: Partial<ShopSettings> | null
): string {
  const { storeName, currencySymbol: cur } = resolveStoreWhatsAppContact(shopSettings);
  const isUsedPurchase = params.mode === 'used_purchase';
  const heading = isUsedPurchase
    ? 'USED PHONE PURCHASE & OWNERSHIP AFFIDAVIT'
    : 'TRADE-IN DEVICE & OWNERSHIP AFFIDAVIT';

  const resolvedAffidavitBody =
    params.affidavitText?.trim() ||
    buildDefaultTradeInAffidavitText({
      shopName: storeName,
      sellerName: params.sellerName,
      sellerCnic: params.sellerCnic,
      sellerPhone: params.sellerPhone,
      brand: params.brand,
      modelName: params.modelName,
      imei1: params.imei1,
      tradeInValue: params.agreedValue,
      currencySymbol: cur,
      mode: params.mode
    });

  const deviceSpecs = [params.variant, params.color, params.condition].filter(Boolean).join(' · ');
  const imeiLine = params.imei2 ? `${params.imei1} / ${params.imei2}` : params.imei1;

  const lines: string[] = [
    `*${heading}*`,
    `*${storeName}*`,
    params.referenceLabel ? `Reference: ${params.referenceLabel}` : '',
    params.date ? `Date: ${params.date}` : '',
    '--------------------------------',
    `*Seller Name:* ${params.sellerName || 'Not Recorded'}`,
    params.sellerCnic ? `CNIC: ${params.sellerCnic}` : '',
    params.sellerPhone ? `Seller Phone: ${params.sellerPhone}` : '',
    `*Device:* ${params.brand} ${params.modelName}${deviceSpecs ? ` (${deviceSpecs})` : ''}`,
    `IMEI / Serial: ${imeiLine || 'Not Recorded'}`,
    `${isUsedPurchase ? 'Purchase Amount' : 'Trade-In Credit'}: *${cur}${(params.agreedValue || 0).toLocaleString()}*`,
    `Verification Status: ${params.affidavitConfirmed ? 'Verified & Signed' : 'Pending Signature'}`,
    params.affidavitSignedName ? `Signed By: ${params.affidavitSignedName}` : '',
    '--------------------------------',
    '*Affidavit Declaration:*',
    resolvedAffidavitBody,
    params.notes ? `Notes: ${params.notes}` : ''
  ].filter(Boolean);

  return appendWhatsAppStoreFooter(lines.join('\n'), shopSettings);
}

/**
 * Generates a formatted WhatsApp Purchase Bill Receipt (supporting both Brand New & Used / Second-Hand bills)
 * with Seller Verification summary when applicable and the automatic Store Name / Address / Phone footer.
 */
export function buildPurchaseBillWhatsAppMessage(
  bill: PurchaseBill,
  shopSettings?: Partial<ShopSettings> | null,
  sellerVerification?: SellerVerificationRecord
): string {
  const { storeName, currencySymbol: cur } = resolveStoreWhatsAppContact(shopSettings);
  const isUsed = bill.stockType === 'used';
  const sv = sellerVerification || bill.sellerVerification;

  const lines: string[] = [
    `*${isUsed ? 'USED PHONE PURCHASE BILL' : 'PURCHASE BILL'} #${bill.billNumber}*`,
    `*${storeName}*`,
    `Date: ${bill.date}`,
    `${isUsed ? 'Seller' : 'Supplier'}: ${bill.supplierName}`,
    bill.supplierPhone ? `Phone: ${bill.supplierPhone}` : '',
    bill.sellerCnic ? `CNIC: ${bill.sellerCnic}` : '',
    '--------------------------------',
    '*Items Recorded:*'
  ].filter(Boolean);

  (bill.items || []).forEach((item, idx) => {
    const specs = [item.variant, item.color, item.condition].filter(Boolean).join(' · ');
    const imeis =
      item.imeiEntries && item.imeiEntries.length > 0
        ? item.imeiEntries
            .map((u) => u.chassisNumber || u.serialNumber || u.imei1)
            .filter(Boolean)
            .join(', ')
        : (item.imeis || []).join(', ');
    lines.push(
      `${idx + 1}. *${item.brand} ${item.modelName}*${specs ? ` (${specs})` : ''} — Qty ${item.quantity} = *${cur}${item.lineTotal.toLocaleString()}*`
    );
    if (imeis) {
      lines.push(`   IMEI / Serial: ${imeis}`);
    }
  });

  lines.push('--------------------------------');
  lines.push(`Subtotal (${bill.totalItems} units): ${cur}${bill.subtotal.toLocaleString()}`);
  if (bill.discountReceived > 0) {
    lines.push(`Discount Received: -${cur}${bill.discountReceived.toLocaleString()}`);
  }
  lines.push(`*Grand Total: ${cur}${bill.grandTotal.toLocaleString()}*`);
  lines.push(`Paid Amount: ${cur}${bill.paidAmount.toLocaleString()}`);
  if (bill.remainingBalance > 0) {
    lines.push(`*Balance Due (Ledger): ${cur}${bill.remainingBalance.toLocaleString()}*`);
  } else {
    lines.push('Status: Fully Paid');
  }

  if (isUsed && sv) {
    lines.push('--------------------------------');
    lines.push(
      `Ownership Affidavit: ${sv.affidavitConfirmed ? 'Verified & Signed' : 'Recorded'}${
        sv.affidavitSignedName ? ` (${sv.affidavitSignedName})` : ''
      }`
    );
    if (sv.affidavitText) {
      lines.push(sv.affidavitText);
    }
  }

  if (bill.notes) {
    lines.push(`Notes: ${bill.notes}`);
  }

  return appendWhatsAppStoreFooter(lines.join('\n'), shopSettings);
}
