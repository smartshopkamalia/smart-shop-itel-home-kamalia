import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  Building2,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Printer,
  Download,
  Save,
  History,
  Trash2,
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  ArrowDownLeft,
  ArrowUpRight
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  CashDenominationEntry,
  CashVarianceStatus,
  DailyCashClosingRecord,
  DailyClosingAccountRow
} from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';

const PKR_DENOMINATIONS = [5000, 1000, 500, 100, 50, 20, 10, 5, 2, 1];

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface DailyCashClosingViewProps {
  onBackToCashBank?: () => void;
}

export const DailyCashClosingView: React.FC<DailyCashClosingViewProps> = ({
  onBackToCashBank
}) => {
  const {
    cashBankTransactions,
    bankAccounts,
    dailyCashClosings,
    saveDailyCashClosing,
    deleteDailyCashClosing,
    shopSettings,
    currentUser,
    hasPermission
  } = useInventory();

  const canRecord = hasPermission('recordCashBank') || hasPermission('viewCashBank');
  const canAdjustOrDelete = hasPermission('editDeleteRecords') || hasPermission('recordCashBank');

  const todayStr = new Date().toISOString().split('T')[0];
  const cur = shopSettings.currencySymbol;

  const [subTab, setSubTab] = useState<'closing' | 'history'>('closing');
  const [closingDate, setClosingDate] = useState<string>(todayStr);
  const [shiftLabel, setShiftLabel] = useState<string>('Night / End of Day Closing');
  const [varianceReason, setVarianceReason] = useState<string>('');
  const [postVarianceAdjustment, setPostVarianceAdjustment] = useState<boolean>(false);

  // Denomination Counter
  const [showDenomCounter, setShowDenomCounter] = useState<boolean>(true);
  const [denomCounts, setDenomCounts] = useState<Record<number, string>>(() => {
    const init: Record<number, string> = {};
    PKR_DENOMINATIONS.forEach((d) => {
      init[d] = '';
    });
    return init;
  });

  // Actual Counted Inputs per accountKey
  const [actualInputs, setActualInputs] = useState<Record<string, string>>({});
  const [accountNotes, setAccountNotes] = useState<Record<string, string>>({});

  // History & Preview State
  const [historySearch, setHistorySearch] = useState<string>('');
  const [viewingRecord, setViewingRecord] = useState<DailyCashClosingRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DailyCashClosingRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fmt = (n: number) => {
    const absVal = Math.abs(n).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return n < 0 ? `-${cur}${absVal}` : `${cur}${absVal}`;
  };

  // Discover all accounts (Cash in Hand + configured BankAccounts + any bankName used in transactions)
  const expectedAccounts = useMemo(() => {
    const bankNamesMap = new Map<string, string>();
    bankAccounts.forEach((b) => {
      const clean = b.accountName.trim();
      if (clean && !bankNamesMap.has(clean.toLowerCase())) {
        bankNamesMap.set(clean.toLowerCase(), clean);
      }
    });
    cashBankTransactions.forEach((tx) => {
      if (tx.accountType === 'bank') {
        const clean = (tx.bankName || 'Bank Transfer').trim();
        if (clean && !bankNamesMap.has(clean.toLowerCase())) {
          bankNamesMap.set(clean.toLowerCase(), clean);
        }
      }
    });

    const accountsMeta: Array<{
      accountKey: string;
      accountName: string;
      accountType: 'cash' | 'bank';
    }> = [
      {
        accountKey: 'cash',
        accountName: 'Cash in Hand (Cash Drawer)',
        accountType: 'cash'
      },
      ...Array.from(bankNamesMap.entries()).map(([lower, display]) => ({
        accountKey: `bank:${lower}`,
        accountName: display,
        accountType: 'bank' as const
      }))
    ];

    return accountsMeta.map((meta) => {
      let openingBalance = 0;
      let dayIn = 0;
      let dayOut = 0;

      cashBankTransactions.forEach((tx) => {
        const matchesAccount =
          meta.accountType === 'cash'
            ? tx.accountType === 'cash'
            : tx.accountType === 'bank' &&
              (tx.bankName || 'Bank Transfer').trim().toLowerCase() ===
                meta.accountName.toLowerCase();
        if (!matchesAccount) return;

        if (tx.date < closingDate) {
          openingBalance += tx.type === 'in' ? tx.amount : -tx.amount;
        } else if (tx.date === closingDate) {
          if (tx.type === 'in') dayIn += tx.amount;
          else if (tx.type === 'out') dayOut += tx.amount;
        }
      });

      openingBalance = +openingBalance.toFixed(2);
      dayIn = +dayIn.toFixed(2);
      dayOut = +dayOut.toFixed(2);
      const expectedClosing = +(openingBalance + dayIn - dayOut).toFixed(2);

      return {
        ...meta,
        openingBalance,
        dayIn,
        dayOut,
        expectedClosing
      };
    });
  }, [cashBankTransactions, bankAccounts, closingDate]);

  // Reset actual inputs whenever closingDate changes so user never accidentally reuses yesterday's counted numbers
  useEffect(() => {
    const nextInputs: Record<string, string> = {};
    expectedAccounts.forEach((acc) => {
      // Leave Cash in Hand empty so cashier enters physical count; default bank accounts to expected (editable)
      nextInputs[acc.accountKey] =
        acc.accountType === 'cash' ? '' : String(acc.expectedClosing);
    });
    setActualInputs(nextInputs);
    setAccountNotes({});
    setFeedback(null);
  }, [closingDate]);

  const denominationTotal = useMemo(() => {
    return PKR_DENOMINATIONS.reduce((sum, denom) => {
      const cnt = Math.max(0, parseInt(denomCounts[denom] || '0', 10) || 0);
      return sum + denom * cnt;
    }, 0);
  }, [denomCounts]);

  const computedRows: DailyClosingAccountRow[] = useMemo(() => {
    return expectedAccounts.map((acc) => {
      const raw = actualInputs[acc.accountKey];
      const hasInput = raw !== undefined && raw.trim() !== '';
      const actualCounted = hasInput ? +(parseFloat(raw) || 0).toFixed(2) : 0;
      const variance = +(actualCounted - acc.expectedClosing).toFixed(2);
      const status: CashVarianceStatus =
        Math.abs(variance) < 0.01 ? 'matched' : variance < 0 ? 'shortage' : 'excess';

      return {
        ...acc,
        actualCounted,
        variance,
        status,
        notes: accountNotes[acc.accountKey]?.trim() || undefined
      };
    });
  }, [expectedAccounts, actualInputs, accountNotes]);

  const totals = useMemo(() => {
    const totalOpening = +computedRows.reduce((s, r) => s + r.openingBalance, 0).toFixed(2);
    const totalDayIn = +computedRows.reduce((s, r) => s + r.dayIn, 0).toFixed(2);
    const totalDayOut = +computedRows.reduce((s, r) => s + r.dayOut, 0).toFixed(2);
    const totalExpected = +computedRows.reduce((s, r) => s + r.expectedClosing, 0).toFixed(2);
    const totalActual = +computedRows.reduce((s, r) => s + r.actualCounted, 0).toFixed(2);
    const totalVariance = +(totalActual - totalExpected).toFixed(2);
    const status: CashVarianceStatus =
      Math.abs(totalVariance) < 0.01 ? 'matched' : totalVariance < 0 ? 'shortage' : 'excess';

    return {
      totalOpening,
      totalDayIn,
      totalDayOut,
      totalExpected,
      totalActual,
      totalVariance,
      status
    };
  }, [computedRows]);

  const dayTransactions = useMemo(() => {
    return cashBankTransactions.filter((tx) => tx.date === closingDate);
  }, [cashBankTransactions, closingDate]);

  const dayCategoryBreakdown = useMemo(() => {
    const map: Record<string, { inAmt: number; outAmt: number; count: number }> = {};
    dayTransactions.forEach((tx) => {
      const key = tx.category || 'other';
      if (!map[key]) map[key] = { inAmt: 0, outAmt: 0, count: 0 };
      if (tx.type === 'in') map[key].inAmt += tx.amount;
      else map[key].outAmt += tx.amount;
      map[key].count += 1;
    });
    return Object.entries(map).map(([category, vals]) => ({
      category,
      ...vals
    }));
  }, [dayTransactions]);

  const applyDenominationsToCash = () => {
    setActualInputs((prev) => ({
      ...prev,
      cash: String(denominationTotal)
    }));
  };

  const handleFillAllExpected = () => {
    const next: Record<string, string> = {};
    expectedAccounts.forEach((acc) => {
      next[acc.accountKey] = String(acc.expectedClosing);
    });
    setActualInputs(next);
  };

  const handleClearActuals = () => {
    const next: Record<string, string> = {};
    expectedAccounts.forEach((acc) => {
      next[acc.accountKey] = '';
    });
    setActualInputs(next);
  };

  const handleSaveClosing = () => {
    const cashInput = actualInputs['cash'];
    if (cashInput === undefined || cashInput.trim() === '') {
      setFeedback({
        type: 'error',
        message: 'Please enter the Actual Counted Cash in Hand before saving the Z-Report.'
      });
      return;
    }

    const activeDenoms: CashDenominationEntry[] = PKR_DENOMINATIONS.map((d) => ({
      denomination: d,
      count: Math.max(0, parseInt(denomCounts[d] || '0', 10) || 0)
    })).filter((d) => d.count > 0);

    const res = saveDailyCashClosing({
      date: closingDate,
      shiftLabel,
      accounts: computedRows,
      denominations: activeDenoms,
      varianceReason,
      postVarianceAdjustment
    });

    if (res.ok && res.record) {
      setFeedback({
        type: 'success',
        message: `Z-Report ${res.record.closingNumber} saved (${res.record.date}) · Variance: ${
          res.record.totalVariance === 0
            ? 'Matched (Rs. 0)'
            : `${res.record.totalVariance > 0 ? '+' : ''}${fmt(res.record.totalVariance)}`
        }.`
      });
      setVarianceReason('');
      setPostVarianceAdjustment(false);
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Could not save daily cash closing.'
      });
    }
  };

  const downloadZReportHtml = (record: {
    closingNumber?: string;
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
    closedByName: string;
    closedByRole: string;
    closedAt: string;
  }) => {
    const statusText =
      record.status === 'matched'
        ? 'MATCHED (Rs. 0)'
        : record.status === 'shortage'
        ? `SHORTAGE: ${fmt(record.totalVariance)}`
        : `EXCESS: +${fmt(record.totalVariance)}`;

    const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(shopSettings.shopName)} - Z-Report (${escapeHtml(record.date)})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 28px; color: #0f172a; }
  h1 { margin: 0; font-size: 20px; }
  .meta { color: #475569; font-size: 12px; margin: 6px 0 18px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .kpi .lbl { font-size: 11px; color: #475569; }
  .kpi .val { font-size: 16px; font-weight: 700; margin-top: 4px; font-family: monospace; }
  .green { color: #059669; }
  .red { color: #dc2626; }
  .amber { color: #d97706; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  .right { text-align: right; font-family: monospace; }
  .footer { margin-top: 24px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <h1>${escapeHtml(shopSettings.shopName)} — Daily Cash Counter Closing (Z-Report)</h1>
  <div class="meta">
    Report #: <strong>${escapeHtml(record.closingNumber || 'LIVE-PREVIEW')}</strong> &middot;
    Date: <strong>${escapeHtml(record.date)}</strong> &middot;
    Shift: <strong>${escapeHtml(record.shiftLabel || 'End of Day Closing')}</strong> &middot;
    Closed By: <strong>${escapeHtml(record.closedByName)} (${escapeHtml(record.closedByRole)})</strong>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="lbl">Opening Balance</div><div class="val">${escapeHtml(fmt(record.totalOpening))}</div></div>
    <div class="kpi"><div class="lbl">Expected Closing</div><div class="val">${escapeHtml(fmt(record.totalExpected))}</div></div>
    <div class="kpi"><div class="lbl">Actual Counted</div><div class="val">${escapeHtml(fmt(record.totalActual))}</div></div>
    <div class="kpi"><div class="lbl">Reconciliation Status</div><div class="val ${
      record.status === 'matched' ? 'green' : record.status === 'shortage' ? 'red' : 'amber'
    }">${escapeHtml(statusText)}</div></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Account</th>
        <th class="right">Opening</th>
        <th class="right">Day In (+)</th>
        <th class="right">Day Out (-)</th>
        <th class="right">Expected Closing</th>
        <th class="right">Actual Counted</th>
        <th class="right">Variance</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${record.accounts
        .map(
          (a) => `<tr>
            <td><strong>${escapeHtml(a.accountName)}</strong></td>
            <td class="right">${escapeHtml(fmt(a.openingBalance))}</td>
            <td class="right green">+${escapeHtml(fmt(a.dayIn))}</td>
            <td class="right red">-${escapeHtml(fmt(a.dayOut))}</td>
            <td class="right"><strong>${escapeHtml(fmt(a.expectedClosing))}</strong></td>
            <td class="right"><strong>${escapeHtml(fmt(a.actualCounted))}</strong></td>
            <td class="right ${
              a.status === 'matched' ? 'green' : a.status === 'shortage' ? 'red' : 'amber'
            }">${a.variance > 0 ? '+' : ''}${escapeHtml(fmt(a.variance))}</td>
            <td>${escapeHtml(
              a.status === 'matched'
                ? 'Matched (Rs. 0)'
                : a.status === 'shortage'
                ? 'Shortage'
                : 'Excess'
            )}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  ${
    record.denominations && record.denominations.length > 0
      ? `<h3 style="margin-top:20px;font-size:13px;">Currency Note Denomination Breakdown</h3>
         <table>
           <thead><tr><th>Denomination</th><th class="right">Notes Count</th><th class="right">Subtotal</th></tr></thead>
           <tbody>
             ${record.denominations
               .map(
                 (d) => `<tr>
                   <td>${escapeHtml(cur)}${d.denomination.toLocaleString()}</td>
                   <td class="right">${d.count}</td>
                   <td class="right">${escapeHtml(fmt(d.denomination * d.count))}</td>
                 </tr>`
               )
               .join('')}
           </tbody>
         </table>`
      : ''
  }

  ${
    record.varianceReason
      ? `<p style="margin-top:14px;font-size:12px;"><strong>Variance / Shift Notes:</strong> ${escapeHtml(
          record.varianceReason
        )}</p>`
      : ''
  }

  <div class="footer">
    <span>Generated at ${escapeHtml(new Date(record.closedAt).toLocaleString())}</span>
    <span>Cashier Signature: ______________________</span>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Z_Report_${record.date}_${(record.closingNumber || 'Live').replace(/[^A-Za-z0-9_-]/g, '')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return dailyCashClosings.filter((c) => {
      if (!q) return true;
      return (
        c.closingNumber.toLowerCase().includes(q) ||
        c.date.includes(q) ||
        c.closedByName.toLowerCase().includes(q) ||
        (c.shiftLabel && c.shiftLabel.toLowerCase().includes(q)) ||
        (c.varianceReason && c.varianceReason.toLowerCase().includes(q))
      );
    });
  }, [dailyCashClosings, historySearch]);

  const renderVarianceBadge = (status: CashVarianceStatus, variance: number) => {
    if (status === 'matched') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          Matched ({cur}0)
        </span>
      );
    }
    if (status === 'shortage') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Shortage {fmt(variance)}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <TrendingUp className="w-3 h-3" />
        Excess +{fmt(variance)}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Header & Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Calculator className="w-5 h-5 text-indigo-600" />
            <span>Daily Cash Counter Closing &amp; Z-Report</span>
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Reconcile expected Cash in Hand &amp; Bank/Wallet balances against actual physical cash and digital counts at shift end.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setSubTab('closing')}
              className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-md font-semibold transition-colors whitespace-nowrap ${
                subTab === 'closing'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Counter Closing
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-md font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Closing History ({dailyCashClosings.length})</span>
            </button>
          </div>

          {onBackToCashBank && (
            <button
              type="button"
              onClick={onBackToCashBank}
              className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              Cash &amp; Bank Book
            </button>
          )}
        </div>
      </div>

      {subTab === 'closing' && (
        <div className="space-y-5">
          {/* Date, Shift & Quick Actions Toolbar */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm flex flex-col xl:flex-row xl:items-end justify-between gap-4 no-print">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Closing Date
                </label>
                <input
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Shift / Counter Name
                </label>
                <input
                  type="text"
                  value={shiftLabel}
                  onChange={(e) => setShiftLabel(e.target.value)}
                  placeholder="e.g. Night Closing / Morning Shift"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Closing Staff
                </label>
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] font-medium">
                  {currentUser ? `${currentUser.name} (${currentUser.role})` : 'Store Admin'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleFillAllExpected}
                className="px-3 py-2 min-h-[40px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                Copy Expected to Actual
              </button>
              <button
                type="button"
                onClick={handleClearActuals}
                className="px-3 py-2 min-h-[40px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#475569] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                Clear Actuals
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-[#475569]" />
                <span>Print Z-Report</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadZReportHtml({
                    date: closingDate,
                    shiftLabel,
                    accounts: computedRows,
                    denominations: PKR_DENOMINATIONS.map((d) => ({
                      denomination: d,
                      count: Math.max(0, parseInt(denomCounts[d] || '0', 10) || 0)
                    })).filter((d) => d.count > 0),
                    ...totals,
                    varianceReason,
                    closedByName: currentUser?.name || 'Store Admin',
                    closedByRole: currentUser?.role || 'Admin',
                    closedAt: new Date().toISOString()
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .html</span>
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 no-print ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-1 rounded hover:bg-black/5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Printable Z-Report Area */}
          <div className="printable-area space-y-5">
            {/* Print-Only Header */}
            <div className="hidden print-only border-b border-slate-300 pb-3 mb-3">
              <div className="text-lg font-bold text-slate-900">
                {shopSettings.shopName} — Daily Cash Counter Closing (Z-Report)
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Date: {closingDate} · Shift: {shiftLabel} · Closed By:{' '}
                {currentUser ? `${currentUser.name} (${currentUser.role})` : 'Store Admin'}
              </div>
            </div>

            {/* 4-Card KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">System Expected Closing</div>
                <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
                  {fmt(totals.totalExpected)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1 font-mono tabular-nums">
                  Opening {fmt(totals.totalOpening)} · Net Day {totals.totalDayIn - totals.totalDayOut >= 0 ? '+' : ''}
                  {fmt(totals.totalDayIn - totals.totalDayOut)}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">Actual Counted Total</div>
                <div className="text-xl font-bold font-mono text-indigo-700 tabular-nums mt-1">
                  {fmt(totals.totalActual)}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Across {computedRows.length} cash &amp; bank accounts
                </div>
              </div>

              <div
                className={`border rounded-xl p-4 shadow-sm ${
                  totals.status === 'matched'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : totals.status === 'shortage'
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="text-xs font-medium text-[#475569]">
                  Net Variance (Actual − Expected)
                </div>
                <div
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    totals.status === 'matched'
                      ? 'text-emerald-700'
                      : totals.status === 'shortage'
                      ? 'text-rose-700'
                      : 'text-amber-800'
                  }`}
                >
                  {totals.totalVariance > 0 ? '+' : ''}
                  {fmt(totals.totalVariance)}
                </div>
                <div className="mt-1.5">
                  {renderVarianceBadge(totals.status, totals.totalVariance)}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
                <div className="text-xs font-medium text-[#475569]">
                  {closingDate} Cashflow Activity
                </div>
                <div className="flex items-center gap-3 mt-1.5 font-mono text-sm font-bold tabular-nums">
                  <span className="text-emerald-600 inline-flex items-center gap-1">
                    <ArrowDownLeft className="w-3.5 h-3.5" />+{fmt(totals.totalDayIn)}
                  </span>
                  <span className="text-rose-600 inline-flex items-center gap-1">
                    <ArrowUpRight className="w-3.5 h-3.5" />-{fmt(totals.totalDayOut)}
                  </span>
                </div>
                <div className="text-[11px] text-[#475569] mt-1.5">
                  {dayTransactions.length} transaction(s) logged on {closingDate}
                </div>
              </div>
            </div>

            {/* Optional Currency Note Denomination Counter */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm no-print">
              <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
                <button
                  type="button"
                  onClick={() => setShowDenomCounter((p) => !p)}
                  className="flex items-center gap-2 text-xs font-bold text-[#0F172A]"
                >
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  <span>Currency Note Denomination Counter (Optional)</span>
                  {showDenomCounter ? (
                    <ChevronUp className="w-4 h-4 text-[#475569]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#475569]" />
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#475569]">
                    Counted Cash Total:{' '}
                    <strong className="font-mono text-emerald-700 tabular-nums">
                      {fmt(denominationTotal)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={applyDenominationsToCash}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-semibold whitespace-nowrap"
                  >
                    Apply to Cash in Hand
                  </button>
                </div>
              </div>

              {showDenomCounter && (
                <div className="p-4 grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
                  {PKR_DENOMINATIONS.map((denom) => {
                    const cnt = Math.max(0, parseInt(denomCounts[denom] || '0', 10) || 0);
                    return (
                      <div
                        key={denom}
                        className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2 flex flex-col gap-1"
                      >
                        <div className="text-[11px] font-bold text-[#0F172A] font-mono">
                          {cur}
                          {denom.toLocaleString()}
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={denomCounts[denom] || ''}
                          onChange={(e) =>
                            setDenomCounts((prev) => ({ ...prev, [denom]: e.target.value }))
                          }
                          placeholder="0"
                          className="w-full bg-white border border-[#E2E8F0] rounded px-2 py-1 text-xs font-mono text-center text-[#0F172A] focus:outline-none focus:border-indigo-500"
                        />
                        <div className="text-[10px] font-mono text-[#475569] text-right tabular-nums">
                          {cur}
                          {(denom * cnt).toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Account-by-Account Reconciliation Table */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
                  Account-by-Account Cash &amp; Bank Reconciliation
                </h3>
                <span className="text-[11px] text-[#475569]">
                  Variance = Actual Counted − Expected Closing
                </span>
              </div>

              {/* Mobile Account Reconciliation Cards (< 768px) */}
              <div className="md:hidden divide-y divide-[#E2E8F0] no-print">
                {computedRows.map((row) => {
                  const rawInput = actualInputs[row.accountKey] ?? '';
                  const isCashPending = row.accountType === 'cash' && rawInput.trim() === '';
                  return (
                    <div key={row.accountKey} className="p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                          {row.accountType === 'cash' ? (
                            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                          )}
                          <span>{row.accountName}</span>
                        </div>
                        {isCashPending ? (
                          <span className="text-[11px] font-medium text-slate-400">
                            Awaiting Count
                          </span>
                        ) : (
                          renderVarianceBadge(row.status, row.variance)
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 font-mono text-[11px] tabular-nums">
                        <div>
                          <span className="text-[#475569]">Open: </span>
                          <span className="font-semibold">{fmt(row.openingBalance)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[#475569]">Expected: </span>
                          <span className="font-bold text-[#0F172A]">{fmt(row.expectedClosing)}</span>
                        </div>
                        <div className="text-emerald-600">In: +{fmt(row.dayIn)}</div>
                        <div className="text-right text-rose-600">Out: -{fmt(row.dayOut)}</div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-[#475569]">
                          Actual Counted ({cur})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={rawInput}
                          onChange={(e) =>
                            setActualInputs((prev) => ({
                              ...prev,
                              [row.accountKey]: e.target.value
                            }))
                          }
                          placeholder={row.accountType === 'cash' ? 'Enter counted cash' : '0'}
                          className="w-40 min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-right font-mono font-bold text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="p-3.5 bg-[#F8FAFC] border-t-2 border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#0F172A]">TOTAL (ALL ACCOUNTS)</div>
                    <div className="font-mono text-[11px] text-[#475569] tabular-nums">
                      Exp {fmt(totals.totalExpected)} · Act {fmt(totals.totalActual)}
                    </div>
                  </div>
                  {renderVarianceBadge(totals.status, totals.totalVariance)}
                </div>
              </div>

              {/* Desktop Reconciliation Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Account</th>
                      <th className="py-2.5 px-3 text-right">Opening Balance</th>
                      <th className="py-2.5 px-3 text-right text-emerald-700">Payment In (+)</th>
                      <th className="py-2.5 px-3 text-right text-rose-700">Payment Out (-)</th>
                      <th className="py-2.5 px-3 text-right">Expected Closing</th>
                      <th className="py-2.5 px-3 text-right">Actual Counted ({cur})</th>
                      <th className="py-2.5 px-3 text-right">Variance</th>
                      <th className="py-2.5 px-3">Reconciliation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {computedRows.map((row) => {
                      const rawInput = actualInputs[row.accountKey] ?? '';
                      const isCashPending = row.accountType === 'cash' && rawInput.trim() === '';
                      return (
                        <tr key={row.accountKey} className="hover:bg-slate-50">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                              {row.accountType === 'cash' ? (
                                <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                              )}
                              <span>{row.accountName}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                            {fmt(row.openingBalance)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                            +{fmt(row.dayIn)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 font-semibold">
                            -{fmt(row.dayOut)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F172A]">
                            {fmt(row.expectedClosing)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <input
                                type="number"
                                step="0.01"
                                value={rawInput}
                                onChange={(e) =>
                                  setActualInputs((prev) => ({
                                    ...prev,
                                    [row.accountKey]: e.target.value
                                  }))
                                }
                                placeholder={
                                  row.accountType === 'cash' ? 'Enter counted cash' : '0'
                                }
                                className="w-36 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-right font-mono font-bold text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 no-print"
                              />
                              <span className="hidden print-only font-mono font-bold tabular-nums">
                                {fmt(row.actualCounted)}
                              </span>
                            </div>
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${
                              row.status === 'matched'
                                ? 'text-emerald-600'
                                : row.status === 'shortage'
                                ? 'text-rose-600'
                                : 'text-amber-700'
                            }`}
                          >
                            {isCashPending
                              ? '—'
                              : `${row.variance > 0 ? '+' : ''}${fmt(row.variance)}`}
                          </td>
                          <td className="py-3 px-3">
                            {isCashPending ? (
                              <span className="text-[11px] font-medium text-slate-400">
                                Awaiting Count
                              </span>
                            ) : (
                              renderVarianceBadge(row.status, row.variance)
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] font-bold text-xs">
                    <tr>
                      <td className="py-3 px-3 text-[#0F172A]">TOTAL (ALL ACCOUNTS)</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {fmt(totals.totalOpening)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                        +{fmt(totals.totalDayIn)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700">
                        -{fmt(totals.totalDayOut)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {fmt(totals.totalExpected)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-indigo-700">
                        {fmt(totals.totalActual)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          totals.status === 'matched'
                            ? 'text-emerald-700'
                            : totals.status === 'shortage'
                            ? 'text-rose-700'
                            : 'text-amber-800'
                        }`}
                      >
                        {totals.totalVariance > 0 ? '+' : ''}
                        {fmt(totals.totalVariance)}
                      </td>
                      <td className="py-3 px-3">
                        {renderVarianceBadge(totals.status, totals.totalVariance)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Day's Category Summary + Save Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Day Category Breakdown */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3">
                <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
                  {closingDate} Cashflow Breakdown by Category
                </h3>
                {dayCategoryBreakdown.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4">
                    No cash or bank transactions recorded on {closingDate}.
                  </p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <tr>
                        <th className="py-2 px-2.5 text-left">Category</th>
                        <th className="py-2 px-2.5 text-right">Entries</th>
                        <th className="py-2 px-2.5 text-right text-emerald-700">In (+)</th>
                        <th className="py-2 px-2.5 text-right text-rose-700">Out (-)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {dayCategoryBreakdown.map((c) => (
                        <tr key={c.category}>
                          <td className="py-2 px-2.5 font-medium text-[#0F172A] capitalize">
                            {c.category.replace('_', ' ')}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                            {c.count}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                            {c.inAmt > 0 ? `+${fmt(c.inAmt)}` : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-rose-600 font-semibold">
                            {c.outAmt > 0 ? `-${fmt(c.outAmt)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Save Z-Report Form */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3 no-print">
                <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
                  Finalize &amp; Save Daily Closing Record
                </h3>

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Variance Reason / Closing Notes
                  </label>
                  <textarea
                    rows={2}
                    value={varianceReason}
                    onChange={(e) => setVarianceReason(e.target.value)}
                    placeholder="Explain any shortage/excess (e.g., pending tea/petty cash slip, unposted transfer, or All Cash Matched)..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                {canAdjustOrDelete && Math.abs(totals.totalVariance) >= 0.01 && (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postVarianceAdjustment}
                      onChange={(e) => setPostVarianceAdjustment(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      <strong>Also post Cash/Bank adjustment entry</strong> so system balances match counted actuals (optional).
                    </span>
                  </label>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  {canRecord ? (
                    <button
                      type="button"
                      onClick={handleSaveClosing}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save Daily Closing (Z-Report)</span>
                    </button>
                  ) : (
                    <span className="text-xs text-amber-700">
                      Read-only mode: recording cash closings requires Cash &amp; Bank permission.
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CLOSING HISTORY TAB */}
      {subTab === 'history' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm space-y-0">
          <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Daily Cash Closing History ({filteredHistory.length})
              </h3>
              <p className="text-xs text-[#475569]">
                Audit trail of saved Z-Reports with Expected vs. Actual totals and variance notes.
              </p>
            </div>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search Z-Report #, Date, Staff, Notes..."
              className="w-full sm:w-72 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          {/* Mobile Closing History Cards (< 768px) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredHistory.length === 0 ? (
              <div className="text-center py-12 px-4 text-xs text-[#475569]">
                No saved Z-Reports yet. Complete a Counter Closing to record your first daily reconciliation.
              </div>
            ) : (
              filteredHistory.map((rec) => (
                <div key={rec.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-sm text-[#0F172A]">
                        {rec.closingNumber}
                      </div>
                      <div className="text-[11px] font-mono text-[#475569]">{rec.date}</div>
                      <div className="font-semibold text-[#0F172A] mt-0.5">
                        {rec.shiftLabel || 'End of Day Closing'}
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        {rec.closedByName} ({rec.closedByRole})
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {renderVarianceBadge(rec.status, rec.totalVariance)}
                      <div className="text-[11px] font-mono text-[#475569] mt-1">
                        Exp: {fmt(rec.totalExpected)}
                      </div>
                      <div className="text-xs font-mono font-bold text-indigo-700">
                        Act: {fmt(rec.totalActual)}
                      </div>
                    </div>
                  </div>

                  {rec.varianceReason && (
                    <div className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
                      {rec.varianceReason}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingRecord(rec)}
                      className="flex-1 min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Report</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadZReportHtml(rec)}
                      aria-label="Download .html Z-Report"
                      className="min-h-[44px] min-w-[44px] px-3 py-2 text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-lg inline-flex items-center justify-center"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canAdjustOrDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rec)}
                        aria-label="Delete Closing Record"
                        className="min-h-[44px] min-w-[44px] px-3 py-2 text-rose-600 bg-rose-50 border border-rose-200 rounded-lg inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop History Table (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Date &amp; Z-Report #</th>
                  <th className="py-2.5 px-3">Shift / Closed By</th>
                  <th className="py-2.5 px-3 text-right">Expected</th>
                  <th className="py-2.5 px-3 text-right">Actual Counted</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                  <th className="py-2.5 px-3">Status &amp; Reason</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-[#475569]">
                      No saved Z-Reports yet. Complete a Counter Closing to record your first daily reconciliation.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-[#0F172A]">{rec.closingNumber}</div>
                        <div className="text-[11px] text-[#475569] font-mono">{rec.date}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0F172A]">
                          {rec.shiftLabel || 'End of Day Closing'}
                        </div>
                        <div className="text-[11px] text-[#475569]">
                          {rec.closedByName} ({rec.closedByRole}) ·{' '}
                          {new Date(rec.closedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {fmt(rec.totalExpected)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-indigo-700">
                        {fmt(rec.totalActual)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${
                          rec.status === 'matched'
                            ? 'text-emerald-600'
                            : rec.status === 'shortage'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {rec.totalVariance > 0 ? '+' : ''}
                        {fmt(rec.totalVariance)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-1">
                          {renderVarianceBadge(rec.status, rec.totalVariance)}
                          {rec.varianceReason && (
                            <div className="text-[11px] text-[#475569] max-w-xs truncate">
                              {rec.varianceReason}
                            </div>
                          )}
                          {rec.adjustmentPosted && (
                            <div className="text-[10px] text-indigo-700 font-semibold">
                              Cash/Bank adjustment posted
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(rec)}
                            title="View Details"
                            className="p-1.5 text-[#475569] hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadZReportHtml(rec)}
                            title="Download .html Z-Report"
                            className="p-1.5 text-[#475569] hover:text-emerald-600 hover:bg-emerald-50 rounded"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canAdjustOrDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              title="Delete Closing Record"
                              className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Historical Z-Report Detail Modal */}
      {viewingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto shadow-2xl pb-safe">
            <div className="p-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 sticky top-0 bg-white z-10 no-print">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Z-Report {viewingRecord.closingNumber} ({viewingRecord.date})
                </h3>
                <p className="text-xs text-[#475569]">
                  {viewingRecord.shiftLabel} · Closed by {viewingRecord.closedByName} (
                  {viewingRecord.closedByRole})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadZReportHtml(viewingRecord)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .html</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingRecord(null)}
                  className="p-1.5 text-[#475569] hover:text-[#0F172A] rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 printable-area">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Opening</div>
                  <div className="font-mono font-bold text-sm text-[#0F172A] mt-0.5 tabular-nums">
                    {fmt(viewingRecord.totalOpening)}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Expected Closing</div>
                  <div className="font-mono font-bold text-sm text-[#0F172A] mt-0.5 tabular-nums">
                    {fmt(viewingRecord.totalExpected)}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Actual Counted</div>
                  <div className="font-mono font-bold text-sm text-indigo-700 mt-0.5 tabular-nums">
                    {fmt(viewingRecord.totalActual)}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[#475569]">Variance</div>
                  <div className="mt-1">
                    {renderVarianceBadge(viewingRecord.status, viewingRecord.totalVariance)}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <tr>
                      <th className="py-2 px-3">Account</th>
                      <th className="py-2 px-3 text-right">Opening</th>
                      <th className="py-2 px-3 text-right">In (+)</th>
                      <th className="py-2 px-3 text-right">Out (-)</th>
                      <th className="py-2 px-3 text-right">Expected</th>
                      <th className="py-2 px-3 text-right">Actual</th>
                      <th className="py-2 px-3 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {viewingRecord.accounts.map((acc) => (
                      <tr key={acc.accountKey}>
                        <td className="py-2 px-3 font-semibold text-[#0F172A]">
                          {acc.accountName}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {fmt(acc.openingBalance)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600">
                          +{fmt(acc.dayIn)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">
                          -{fmt(acc.dayOut)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                          {fmt(acc.expectedClosing)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">
                          {fmt(acc.actualCounted)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                          {acc.variance > 0 ? '+' : ''}
                          {fmt(acc.variance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {viewingRecord.denominations && viewingRecord.denominations.length > 0 && (
                <div className="border border-[#E2E8F0] rounded-xl p-3 bg-[#F8FAFC]">
                  <div className="text-xs font-bold text-[#0F172A] mb-2">
                    Currency Note Denominations Counted
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {viewingRecord.denominations.map((d) => (
                      <div
                        key={d.denomination}
                        className="px-2.5 py-1 bg-white border border-[#E2E8F0] rounded-md font-mono"
                      >
                        {cur}
                        {d.denomination} × {d.count} ={' '}
                        <strong>{fmt(d.denomination * d.count)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viewingRecord.varianceReason && (
                <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900">
                  <strong>Shift Notes / Variance Reason:</strong> {viewingRecord.varianceReason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Daily Cash Closing Record"
        itemLabel={deleteTarget ? `${deleteTarget.closingNumber} (${deleteTarget.date})` : ''}
        warningText={
          deleteTarget?.adjustmentPosted
            ? 'Linked Cash/Bank variance adjustment entries will also be reversed.'
            : 'This saved Z-Report record will be permanently removed.'
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deleteDailyCashClosing(deleteTarget.id);
            if (!res.ok) {
              setFeedback({
                type: 'error',
                message: res.error || 'Could not delete closing record.'
              });
            }
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
