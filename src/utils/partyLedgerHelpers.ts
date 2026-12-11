import {
  DeviceItem,
  LedgerEntry,
  PurchaseBill,
  PurchaseReturn,
  SaleInvoice,
  SaleReturn,
  ShopSettings
} from '../types/inventory';

export interface ResolvedLedgerUnitItem {
  key: string;
  itemType: 'device' | 'accessory' | 'repair';
  title: string; // e.g. "Oppo A6K - 8GB/128GB"
  color?: string;
  imeis: string[];
  quantity: number;
  unitPrice: number;
  discount?: number;
  lineTotal: number;
  returnedImeis?: Set<string>;
}

export interface ResolvedLedgerBreakdown {
  sourceType: 'purchase' | 'purchase_return' | 'sale' | 'sale_return' | null;
  refNumber?: string;
  billDiscount?: number;
  items: ResolvedLedgerUnitItem[];
  searchableText: string;
}

export interface LedgerLookupData {
  purchaseBills: PurchaseBill[];
  purchaseReturns: PurchaseReturn[];
  invoices: SaleInvoice[];
  saleReturns: SaleReturn[];
  devices: DeviceItem[];
}

export function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatSettlementModeLabel(mode?: string): string {
  if (!mode) return '—';
  const trimmed = mode.trim();
  if (trimmed === 'Store Credit / Khata') return 'Store Credit / Ledger';
  if (trimmed === 'Adjusted in Khata') return 'Adjusted in Ledger';
  if (trimmed === 'khata') return 'Party Ledger';
  if (trimmed === 'Credit / Udhar') return 'Credit / On Account';
  if (trimmed === 'Credit (Udhar)') return 'Credit (On Account)';
  return trimmed;
}

export type DatePreset = 'all' | 'this_month' | 'last_30_days';

export function getDatePresetRange(preset: DatePreset): {
  fromDate: string;
  toDate: string;
} {
  if (preset === 'all') {
    return { fromDate: '', toDate: '' };
  }
  const now = new Date();
  const toDate = formatLocalDate(now);
  if (preset === 'this_month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return { fromDate: formatLocalDate(firstDay), toDate };
  }
  // last_30_days (inclusive of today: 29 days back + today = 30 days)
  const start = new Date(now);
  start.setDate(now.getDate() - 29);
  return { fromDate: formatLocalDate(start), toDate };
}

export function getLedgerEntrySignedDelta(
  entry: LedgerEntry,
  _partyType?: 'customer' | 'supplier'
): number {
  // Unified Vyapar Net Balance Formula across ALL parties (Customer, Supplier, Dual Party):
  // Net Balance = Receivables - Payables
  // +amount (increases Receivable / reduces Payable): sale, payment_out, purchase_return, adjustment
  // -amount (increases Payable / reduces Receivable): purchase, payment_in, sale_return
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

export interface ComputedStatementEntry {
  entry: LedgerEntry;
  runningBalance: number;
}

export interface FilteredPartyStatement {
  openingBalance: number;
  closingBalance: number;
  inRangeEntries: ComputedStatementEntry[];
  totalBilledOrIn: number;
  totalPaidOrOut: number;
  totalReturned: number;
  periodLabel: string;
  earliestEntryDate?: string;
}

export function computeFilteredPartyStatement(params: {
  partyType: 'customer' | 'supplier';
  rawEntries: LedgerEntry[];
  currentPartyBalance: number;
  fromDate: string;
  toDate: string;
}): FilteredPartyStatement {
  const { partyType, rawEntries, currentPartyBalance, fromDate, toDate } = params;

  // InventoryContext prepends newest entries at index 0, so reverse() restores insertion order (oldest first).
  // Then stable-sort by date ascending so backdated bills still calculate running balances chronologically.
  const indexed = [...rawEntries].reverse().map((entry, idx) => ({ entry, idx }));
  indexed.sort((a, b) => {
    const cmp = a.entry.date.localeCompare(b.entry.date);
    return cmp !== 0 ? cmp : a.idx - b.idx;
  });

  const chronological = indexed.map((x) => x.entry);
  const earliestEntryDate = chronological.length > 0 ? chronological[0].date : undefined;

  const totalDeltaAll = chronological.reduce(
    (sum, e) => sum + getLedgerEntrySignedDelta(e, partyType),
    0
  );
  const baseInitialBalance = currentPartyBalance - totalDeltaAll;

  let running = baseInitialBalance;
  let openingBalance = baseInitialBalance;
  let openingLocked = false;

  const inRangeEntries: ComputedStatementEntry[] = [];
  let totalBilledOrIn = 0;
  let totalPaidOrOut = 0;
  let totalReturned = 0;

  for (const entry of chronological) {
    const delta = getLedgerEntrySignedDelta(entry, partyType);

    if (fromDate && entry.date < fromDate) {
      running += delta;
      openingBalance = running;
      continue;
    }

    if (!openingLocked) {
      openingBalance = running;
      openingLocked = true;
    }

    if (toDate && entry.date > toDate) {
      continue;
    }

    running += delta;
    inRangeEntries.push({
      entry,
      runningBalance: running
    });

    if (partyType === 'customer') {
      if (entry.type === 'sale' || entry.type === 'payment_out') {
        totalBilledOrIn += entry.amount;
      } else if (entry.type === 'payment_in' || entry.type === 'scheme_claim') {
        totalPaidOrOut += entry.amount;
      } else if (entry.type === 'sale_return') {
        totalReturned += entry.amount;
      }
    } else {
      if (entry.type === 'purchase' || entry.type === 'payment_in') {
        totalBilledOrIn += entry.amount;
      } else if (
        entry.type === 'payment_out' ||
        entry.type === 'sale' ||
        entry.type === 'scheme_claim'
      ) {
        totalPaidOrOut += entry.amount;
      } else if (entry.type === 'purchase_return' || entry.type === 'sale_return') {
        totalReturned += entry.amount;
      }
    }
  }

  if (!openingLocked) {
    openingBalance = running;
  }

  const closingBalance =
    inRangeEntries.length > 0
      ? inRangeEntries[inRangeEntries.length - 1].runningBalance
      : openingBalance;

  let periodLabel = 'All Dates';
  if (fromDate && toDate) {
    periodLabel = `${fromDate} to ${toDate}`;
  } else if (fromDate) {
    periodLabel = `From ${fromDate}`;
  } else if (toDate) {
    periodLabel = `Up to ${toDate}`;
  }

  return {
    openingBalance,
    closingBalance,
    inRangeEntries,
    totalBilledOrIn,
    totalPaidOrOut,
    totalReturned,
    periodLabel,
    earliestEntryDate
  };
}

export function getBalanceDirectionLabel(
  balance: number,
  _partyType?: 'customer' | 'supplier'
): string {
  if (Math.abs(balance) < 0.005) return 'Settled';
  return balance > 0 ? 'You Will Get' : 'You Will Give';
}

export function getUnifiedBalanceMeta(balance: number) {
  if (Math.abs(balance) < 0.005) {
    return {
      direction: 'settled' as const,
      label: 'Settled',
      textClass: 'text-[#475569]',
      darkTextClass: 'text-[#475569]',
      badgeClass: 'bg-slate-100 text-[#475569] border-[#E2E8F0]',
      cardBorderClass: 'border-[#E2E8F0]',
      hexColor: '#475569'
    };
  }
  if (balance > 0) {
    return {
      direction: 'get' as const,
      label: 'You Will Get',
      textClass: 'text-emerald-600',
      darkTextClass: 'text-emerald-700',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      cardBorderClass: 'border-emerald-200',
      hexColor: '#047857'
    };
  }
  return {
    direction: 'give' as const,
    label: 'You Will Give',
    textClass: 'text-rose-600',
    darkTextClass: 'text-rose-700',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    cardBorderClass: 'border-rose-200',
    hexColor: '#BE123C'
  };
}

export function resolveLedgerBreakdown(
  entry: LedgerEntry,
  data: LedgerLookupData
): ResolvedLedgerBreakdown {
  const { purchaseBills, purchaseReturns, invoices, saleReturns, devices } = data;

  const returnedToSupplierImeis = new Set<string>();
  devices.forEach((d) => {
    if (d.status === 'Returned to Supplier') {
      returnedToSupplierImeis.add(d.imei1);
      if (d.imei2) returnedToSupplierImeis.add(d.imei2);
    }
  });
  purchaseReturns.forEach((pr) => {
    if (pr.imei) {
      pr.imei.split(',').forEach((s) => {
        const clean = s.trim();
        if (clean) returnedToSupplierImeis.add(clean);
      });
    }
    (pr.items || []).forEach((it) => {
      if (it.imei) returnedToSupplierImeis.add(it.imei.trim());
    });
  });

  if (entry.type === 'purchase') {
    const bill = purchaseBills.find(
      (b) =>
        b.supplierId === entry.partyId &&
        (b.billNumber === entry.referenceNumber || b.id === entry.referenceNumber)
    );
    if (bill) {
      const items: ResolvedLedgerUnitItem[] = bill.items.map((it, idx) => {
        const unitImeis =
          it.imeiEntries && it.imeiEntries.length > 0
            ? it.imeiEntries.map((ie) => {
                if (ie.chassisNumber) {
                  return ie.motorOrBatterySerial
                    ? `Chassis: ${ie.chassisNumber} / Motor: ${ie.motorOrBatterySerial}`
                    : `Chassis: ${ie.chassisNumber}`;
                }
                if (ie.serialNumber) return `SN: ${ie.serialNumber}`;
                return ie.imei2 ? `${ie.imei1} / ${ie.imei2}` : ie.imei1;
              })
            : it.imeis;
        const title = `${it.brand} ${it.modelName}${it.variant ? ` - ${it.variant}` : ''}`.trim();
        return {
          key: `${bill.id}-${it.id}-${idx}`,
          itemType: it.itemType,
          title,
          color: it.color,
          imeis: unitImeis,
          quantity: it.quantity,
          unitPrice: it.unitCostPrice,
          lineTotal: it.lineTotal,
          returnedImeis: returnedToSupplierImeis
        };
      });
      const searchableText = [
        bill.billNumber,
        bill.supplierName,
        ...items.flatMap((i) => [i.title, i.color || '', ...i.imeis])
      ]
        .join(' ')
        .toLowerCase();

      return {
        sourceType: 'purchase',
        refNumber: bill.billNumber,
        billDiscount: bill.discountReceived,
        items,
        searchableText
      };
    }
  }

  if (entry.type === 'purchase_return') {
    const pr = purchaseReturns.find(
      (r) =>
        r.supplierId === entry.partyId &&
        (r.returnNumber === entry.referenceNumber || r.id === entry.referenceNumber)
    );
    if (pr) {
      const items: ResolvedLedgerUnitItem[] =
        pr.items && pr.items.length > 0
          ? pr.items.map((it, idx) => ({
              key: `${pr.id}-${idx}`,
              itemType: it.itemType,
              title: it.name,
              imeis: it.imei ? [it.imei] : [],
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineTotal: it.returnAmount
            }))
          : [
              {
                key: `${pr.id}-summary`,
                itemType: pr.itemType,
                title: pr.itemName,
                imeis: pr.imei
                  ? pr.imei
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
                quantity: pr.quantity,
                unitPrice: pr.quantity > 0 ? pr.returnAmount / pr.quantity : pr.returnAmount,
                lineTotal: pr.returnAmount
              }
            ];

      const searchableText = [
        pr.returnNumber || pr.id,
        pr.purchaseBillNumber || '',
        ...items.flatMap((i) => [i.title, ...i.imeis])
      ]
        .join(' ')
        .toLowerCase();

      return {
        sourceType: 'purchase_return',
        refNumber: pr.returnNumber || pr.id,
        items,
        searchableText
      };
    }
  }

  if (entry.type === 'sale') {
    const inv = invoices.find(
      (i) => i.invoiceNumber === entry.referenceNumber || i.id === entry.referenceNumber
    );
    if (inv) {
      const items: ResolvedLedgerUnitItem[] = inv.items.map((it, idx) => {
        const liveDev =
          it.type === 'device'
            ? devices.find((d) => d.id === it.itemId || (it.imei && d.imei1 === it.imei))
            : undefined;
        const idTokens: string[] = [];
        if (it.chassisNumber) {
          idTokens.push(
            it.motorOrBatterySerial
              ? `Chassis: ${it.chassisNumber} / Motor: ${it.motorOrBatterySerial}`
              : `Chassis: ${it.chassisNumber}`
          );
        } else if (it.serialNumber && !it.imei) {
          idTokens.push(`SN: ${it.serialNumber}`);
        } else if (it.imei) {
          idTokens.push(it.imei);
        }
        return {
          key: `${inv.id}-${idx}`,
          itemType: it.type,
          title: it.name,
          color: liveDev?.color,
          imeis: idTokens,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discount: it.discount,
          lineTotal: it.total
        };
      });

      const searchableText = [
        inv.invoiceNumber,
        inv.customerName,
        ...items.flatMap((i) => [i.title, i.color || '', ...i.imeis])
      ]
        .join(' ')
        .toLowerCase();

      return {
        sourceType: 'sale',
        refNumber: inv.invoiceNumber,
        billDiscount: inv.discountAmount,
        items,
        searchableText
      };
    }
  }

  if (entry.type === 'sale_return') {
    const sr = saleReturns.find(
      (r) => r.returnNumber === entry.referenceNumber || r.id === entry.referenceNumber
    );
    if (sr) {
      const items: ResolvedLedgerUnitItem[] =
        sr.items && sr.items.length > 0
          ? sr.items.map((it, idx) => ({
              key: `${sr.id}-${idx}`,
              itemType: it.itemType,
              title: it.name,
              imeis: it.imei ? [it.imei] : [],
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineTotal: it.returnAmount
            }))
          : [
              {
                key: `${sr.id}-summary`,
                itemType: sr.itemType,
                title: sr.itemName,
                imeis: sr.imei
                  ? sr.imei
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
                quantity: sr.quantity,
                unitPrice: sr.quantity > 0 ? sr.refundAmount / sr.quantity : sr.refundAmount,
                lineTotal: sr.refundAmount
              }
            ];

      const searchableText = [
        sr.returnNumber || sr.id,
        sr.invoiceNumber || '',
        ...items.flatMap((i) => [i.title, ...i.imeis])
      ]
        .join(' ')
        .toLowerCase();

      return {
        sourceType: 'sale_return',
        refNumber: sr.returnNumber || sr.id,
        items,
        searchableText
      };
    }
  }

  return {
    sourceType: null,
    items: [],
    searchableText: [
      entry.description,
      entry.referenceNumber || '',
      entry.paymentMode || ''
    ]
      .join(' ')
      .toLowerCase()
  };
}

function escapeHtml(val: string | number | undefined | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadPartyStatementHtml(params: {
  partyType: 'customer' | 'supplier';
  party: {
    id: string;
    name: string;
    phone?: string;
    address?: string;
    balance: number;
  };
  rawEntries: LedgerEntry[];
  fromDate: string;
  toDate: string;
  shopSettings: ShopSettings;
  data: LedgerLookupData;
}) {
  const { partyType, party, rawEntries, fromDate, toDate, shopSettings, data } = params;
  const cur = shopSettings.currencySymbol || 'Rs.';

  const computed = computeFilteredPartyStatement({
    partyType,
    rawEntries,
    currentPartyBalance: party.balance,
    fromDate,
    toDate
  });

  const today = formatLocalDate(new Date());
  const fromFilePart = fromDate || computed.earliestEntryDate || 'All';
  const toFilePart = toDate || today;
  const safeName =
    party.name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Party';
  const fileName = `${safeName}_Statement_${fromFilePart}_to_${toFilePart}.html`;

  const formatMoney = (n: number) =>
    `${cur}${Math.abs(n).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    })}`;

  const getTypeBadge = (type: LedgerEntry['type']) => {
    switch (type) {
      case 'sale':
        return { label: 'Sale', bg: '#EEF2FF', color: '#4338CA', border: '#C7D2FE' };
      case 'purchase':
        return { label: 'Purchase', bg: '#FFF1F2', color: '#BE123C', border: '#FECDD3' };
      case 'payment_in':
        return { label: 'Payment In', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' };
      case 'payment_out':
        return { label: 'Payment Out', bg: '#FFF1F2', color: '#BE123C', border: '#FECDD3' };
      case 'sale_return':
        return { label: 'Sale Return', bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE' };
      case 'purchase_return':
        return { label: 'Pur. Return', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' };
      case 'scheme_claim':
        return { label: 'Scheme Claim', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' };
      default:
        return { label: type, bg: '#F8FAFC', color: '#334155', border: '#E2E8F0' };
    }
  };

  const rowsHtml = computed.inRangeEntries
    .map(({ entry, runningBalance }) => {
      const breakdown = resolveLedgerBreakdown(entry, data);
      const badge = getTypeBadge(entry.type);

      const isGreenCol =
        partyType === 'customer'
          ? entry.type === 'payment_in' ||
            entry.type === 'sale_return' ||
            entry.type === 'scheme_claim'
          : entry.type === 'sale' ||
            entry.type === 'payment_out' ||
            entry.type === 'purchase_return' ||
            entry.type === 'scheme_claim';

      const isRedCol =
        partyType === 'customer'
          ? entry.type === 'sale' || entry.type === 'payment_out'
          : entry.type === 'purchase' ||
            entry.type === 'payment_in' ||
            entry.type === 'sale_return';

      const itemsHtml =
        breakdown.items.length > 0
          ? `<div class="breakdown-box">
              ${breakdown.items
                .map((item) => {
                  const imeisHtml =
                    item.imeis.length > 0
                      ? `<div class="imei-list">
                          ${item.imeis
                            .map((im) => {
                              const primaryImei = im.split('/')[0].trim();
                              const isRet =
                                breakdown.sourceType === 'purchase' &&
                                item.returnedImeis?.has(primaryImei);
                              return `<span class="imei-chip ${
                                isRet ? 'imei-returned' : ''
                              }">IMEI: ${escapeHtml(im)}${
                                isRet ? ' <strong>(Returned to Supplier)</strong>' : ''
                              }</span>`;
                            })
                            .join('')}
                        </div>`
                      : '';
                  return `<div class="breakdown-item">
                    <div class="breakdown-row">
                      <span class="item-title">${escapeHtml(item.title)}${
                    item.color
                      ? ` <span class="color-tag">${escapeHtml(item.color)}</span>`
                      : ''
                  }</span>
                      <span class="item-math">${item.quantity} &times; ${escapeHtml(
                    formatMoney(item.unitPrice)
                  )}${
                    item.discount && item.discount > 0
                      ? ` <span class="disc-inline">(-${escapeHtml(
                          formatMoney(item.discount)
                        )})</span>`
                      : ''
                  } = <strong>${escapeHtml(formatMoney(item.lineTotal))}</strong></span>
                    </div>
                    ${imeisHtml}
                  </div>`;
                })
                .join('')}
              ${
                breakdown.billDiscount && breakdown.billDiscount > 0
                  ? `<div class="bill-disc">Bill Discount: -${escapeHtml(
                      formatMoney(breakdown.billDiscount)
                    )}</div>`
                  : ''
              }
            </div>`
          : '';

      const balDir = getBalanceDirectionLabel(runningBalance, partyType);
      const balColor =
        runningBalance > 0.004
          ? '#047857'
          : runningBalance < -0.004
          ? '#BE123C'
          : '#0F172A';

      return `<tr>
        <td class="mono nowrap muted">${escapeHtml(entry.date)}</td>
        <td>
          <div class="desc-head">
            <span class="type-pill" style="background:${badge.bg};color:${badge.color};border:1px solid ${badge.border};">${escapeHtml(
        badge.label
      )}</span>
            <span class="desc-text">${escapeHtml(entry.description)}</span>
          </div>
          ${
            entry.referenceNumber
              ? `<div class="ref-line">Ref#: ${escapeHtml(entry.referenceNumber)}</div>`
              : ''
          }
          ${itemsHtml}
        </td>
        <td class="nowrap"><span class="mode-tag">${escapeHtml(
          formatSettlementModeLabel(entry.paymentMode || 'Cash')
        )}</span></td>
        <td class="num green">${
          isGreenCol ? `+${escapeHtml(formatMoney(entry.amount))}` : '-'
        }</td>
        <td class="num red">${
          isRedCol ? `-${escapeHtml(formatMoney(entry.amount))}` : '-'
        }</td>
        <td class="num bold" style="color:${balColor};">
          ${escapeHtml(formatMoney(runningBalance))}
          <div class="bal-sub">${escapeHtml(balDir)}</div>
        </td>
      </tr>`;
    })
    .join('');

  const closingDir = getBalanceDirectionLabel(computed.closingBalance, partyType);
  const openingDir = getBalanceDirectionLabel(computed.openingBalance, partyType);

  const billedCardLabel =
    partyType === 'customer' ? 'Total Billed / You Gave' : 'Total Billed / Purchased';
  const paidCardLabel =
    partyType === 'customer' ? 'Total Paid / Received' : 'Total Paid / Out & Sales';

  const colGreenHeader =
    partyType === 'customer' ? 'Paid / Returned (Credit)' : 'Sales / Paid Out (Debit)';
  const colRedHeader =
    partyType === 'customer' ? 'Billed / Gave (Debit)' : 'Purchases / Recv (Credit)';

  const html = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(party.name)} - Ledger Statement (${escapeHtml(computed.periodLabel)})</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px;
      background: #F1F5F9;
      color: #0F172A;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.45;
    }
    .toolbar {
      max-width: 1020px;
      margin: 0 auto 14px auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 12px 16px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    }
    .toolbar-title { font-weight: 700; font-size: 13px; color: #0F172A; }
    .toolbar-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .btn-print {
      background: #4F46E5;
      color: #FFFFFF;
      border: none;
      border-radius: 8px;
      padding: 9px 16px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-print:hover { background: #4338CA; }
    .sheet {
      max-width: 1020px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      padding: 28px;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
    }
    .header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 16px;
      border-bottom: 2px solid #E2E8F0;
    }
    .shop-name { font-size: 22px; font-weight: 800; color: #0F172A; margin: 0; }
    .shop-tagline { font-size: 12px; color: #475569; margin: 2px 0 6px 0; }
    .shop-meta { font-size: 11px; color: #475569; }
    .stmt-badge {
      display: inline-block;
      background: #EEF2FF;
      color: #4338CA;
      border: 1px solid #C7D2FE;
      font-weight: 800;
      font-size: 11px;
      letter-spacing: 0.04em;
      padding: 4px 10px;
      border-radius: 6px;
    }
    .stmt-meta { text-align: right; }
    .period-box {
      margin-top: 8px;
      font-size: 12px;
      font-weight: 700;
      color: #0F172A;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      padding: 4px 10px;
      border-radius: 6px;
      display: inline-block;
    }
    .gen-date { font-size: 11px; color: #64748B; margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .party-card {
      margin-top: 16px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 14px 16px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .party-role { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #64748B; letter-spacing: 0.04em; }
    .party-name { font-size: 16px; font-weight: 800; color: #0F172A; margin-top: 2px; }
    .party-sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .summary-grid {
      margin-top: 14px;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
    }
    .sum-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 12px;
    }
    .sum-card.highlight { background: #F8FAFC; border-color: #CBD5E1; }
    .sum-label { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #475569; }
    .sum-val {
      margin-top: 4px;
      font-size: 17px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      color: #0F172A;
    }
    .sum-sub { font-size: 10px; color: #64748B; margin-top: 2px; }
    .table-wrap {
      margin-top: 16px;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      overflow-x: auto;
    }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }
    thead th {
      background: #F8FAFC;
      color: #475569;
      font-weight: 700;
      font-size: 11px;
      padding: 10px 12px;
      border-bottom: 1px solid #E2E8F0;
      white-space: nowrap;
    }
    tbody td, tfoot td {
      padding: 10px 12px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
    }
    tbody tr:last-child td { border-bottom: none; }
    .opening-row td { background: #F8FAFC; font-weight: 700; color: #0F172A; }
    .closing-row td { background: #EEF2FF; font-weight: 800; color: #0F172A; border-top: 2px solid #C7D2FE; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .nowrap { white-space: nowrap; }
    .muted { color: #475569; }
    .num {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      white-space: nowrap;
    }
    .green { color: #047857; }
    .red { color: #BE123C; }
    .bold { font-weight: 800; }
    .bal-sub { font-size: 10px; font-weight: 600; color: #64748B; font-family: inherit; }
    .desc-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .type-pill {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .desc-text { font-weight: 600; color: #0F172A; }
    .ref-line { font-size: 11px; color: #475569; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px; }
    .mode-tag {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      font-size: 11px;
      color: #334155;
    }
    .breakdown-box {
      margin-top: 8px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 10px;
    }
    .breakdown-item {
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1px dashed #CBD5E1;
    }
    .breakdown-item:last-child { padding-bottom: 0; margin-bottom: 0; border-bottom: none; }
    .breakdown-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
    }
    .item-title { font-weight: 700; color: #0F172A; }
    .color-tag {
      display: inline-block;
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 0 5px;
      font-size: 10px;
      font-weight: 600;
      color: #475569;
    }
    .item-math { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; color: #334155; }
    .disc-inline { color: #047481; }
    .imei-list { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
    .imei-chip {
      display: inline-block;
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      color: #3730A3;
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 10.5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .imei-returned { background: #FFF1F2; border-color: #FECDD3; color: #BE123C; }
    .bill-disc { text-align: right; font-size: 10.5px; font-weight: 700; color: #047857; margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .footer-note {
      margin-top: 16px;
      text-align: center;
      font-size: 11px;
      color: #64748B;
    }
    @media (max-width: 720px) {
      .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sheet { padding: 16px; }
      .stmt-meta { text-align: left; }
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .no-print { display: none !important; }
      .sheet { box-shadow: none; border: none; padding: 0; max-width: none; }
      .table-wrap { overflow: visible; }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <div>
      <div class="toolbar-title">Ledger Account Statement — ${escapeHtml(party.name)}</div>
      <div class="toolbar-sub">Period: ${escapeHtml(computed.periodLabel)} &middot; ${computed.inRangeEntries.length} transaction(s)</div>
    </div>
    <button type="button" class="btn-print" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="shop-name">${escapeHtml(shopSettings.shopName)}</h1>
        ${shopSettings.tagline ? `<p class="shop-tagline">${escapeHtml(shopSettings.tagline)}</p>` : ''}
        <div class="shop-meta">
          ${escapeHtml(shopSettings.address || '')}${shopSettings.phone ? ` &middot; ${escapeHtml(shopSettings.phone)}` : ''}${shopSettings.email ? ` &middot; ${escapeHtml(shopSettings.email)}` : ''}
        </div>
      </div>
      <div class="stmt-meta">
        <span class="stmt-badge">${partyType === 'supplier' ? 'SUPPLIER / DUAL PARTY STATEMENT' : 'CUSTOMER LEDGER STATEMENT'}</span>
        <div><span class="period-box">Period: ${escapeHtml(computed.periodLabel)}</span></div>
        <div class="gen-date">Generated: ${escapeHtml(today)}</div>
      </div>
    </div>

    <div class="party-card">
      <div>
        <div class="party-role">${partyType === 'supplier' ? 'Supplier / Dealer Account' : 'Customer Account'}</div>
        <div class="party-name">${escapeHtml(party.name)}</div>
        <div class="party-sub">
          ID: <span class="mono">${escapeHtml(party.id)}</span>
          ${party.phone ? ` &middot; Phone: <span class="mono">${escapeHtml(party.phone)}</span>` : ''}
          ${party.address ? ` &middot; ${escapeHtml(party.address)}` : ''}
        </div>
      </div>
      <div style="text-align:right;">
        <div class="party-role">Opening / Brought-Forward Balance</div>
        <div class="mono bold" style="font-size:16px;margin-top:2px;">
          ${escapeHtml(formatMoney(computed.openingBalance))}
          <span style="font-size:11px;font-weight:600;color:#475569;">(${escapeHtml(openingDir)})</span>
        </div>
      </div>
    </div>

    <div class="summary-grid">
      <div class="sum-card">
        <div class="sum-label">${escapeHtml(billedCardLabel)}</div>
        <div class="sum-val red">${escapeHtml(formatMoney(computed.totalBilledOrIn))}</div>
        <div class="sum-sub">Within selected period</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">${escapeHtml(paidCardLabel)}</div>
        <div class="sum-val green">${escapeHtml(formatMoney(computed.totalPaidOrOut))}</div>
        <div class="sum-sub">Within selected period</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Total Returned</div>
        <div class="sum-val" style="color:#B45309;">${escapeHtml(formatMoney(computed.totalReturned))}</div>
        <div class="sum-sub">Returns in period</div>
      </div>
      <div class="sum-card highlight">
        <div class="sum-label">Closing Net Balance Due</div>
        <div class="sum-val" style="color:${
          Math.abs(computed.closingBalance) < 0.005
            ? '#0F172A'
            : computed.closingBalance > 0
            ? '#047857'
            : '#BE123C'
        };">${escapeHtml(formatMoney(computed.closingBalance))}</div>
        <div class="sum-sub" style="font-weight:700;color:${
          Math.abs(computed.closingBalance) < 0.005
            ? '#64748B'
            : computed.closingBalance > 0
            ? '#047857'
            : '#BE123C'
        };">${escapeHtml(closingDir)} (${escapeHtml(computed.periodLabel)})</div>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Transaction &amp; Itemized Phone / IMEI Breakdown</th>
            <th>Mode</th>
            <th style="text-align:right;color:#047857;">${escapeHtml(colGreenHeader)}</th>
            <th style="text-align:right;color:#BE123C;">${escapeHtml(colRedHeader)}</th>
            <th style="text-align:right;">Running Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr class="opening-row">
            <td class="mono nowrap">${escapeHtml(fromDate || computed.earliestEntryDate || today)}</td>
            <td colspan="4">Opening / Brought-Forward Balance ${fromDate ? `(before ${escapeHtml(fromDate)})` : '(Initial)'}</td>
            <td class="num" style="color:${
              Math.abs(computed.openingBalance) < 0.005
                ? '#0F172A'
                : computed.openingBalance > 0
                ? '#047857'
                : '#BE123C'
            };">
              ${escapeHtml(formatMoney(computed.openingBalance))}
              <div class="bal-sub">${escapeHtml(openingDir)}</div>
            </td>
          </tr>
          ${
            computed.inRangeEntries.length === 0
              ? `<tr><td colspan="6" style="text-align:center;padding:28px;color:#64748B;">No transactions recorded within ${escapeHtml(computed.periodLabel)}.</td></tr>`
              : rowsHtml
          }
        </tbody>
        <tfoot>
          <tr class="closing-row">
            <td class="mono nowrap">${escapeHtml(toDate || today)}</td>
            <td colspan="4">Closing Net Balance ${toDate ? `(as of ${escapeHtml(toDate)})` : '(Current)'}</td>
            <td class="num" style="color:${
              Math.abs(computed.closingBalance) < 0.005
                ? '#0F172A'
                : computed.closingBalance > 0
                ? '#047857'
                : '#BE123C'
            };">
              ${escapeHtml(formatMoney(computed.closingBalance))}
              <div class="bal-sub">${escapeHtml(closingDir)}</div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="footer-note">
      Statement generated by ${escapeHtml(shopSettings.shopName)} &middot; Open this file in any browser and click "Print / Save as PDF" for a hard copy.
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
