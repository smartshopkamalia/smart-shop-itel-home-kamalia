import React, { useState } from 'react';
import {
  Wallet,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Search,
  Trash2,
  DollarSign,
  FileSpreadsheet,
  X,
  Calculator,
  AlertCircle
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { CashBankTransaction } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { formatPeriodMonthLabel } from '../utils/businessHelpers';

interface CashBankViewProps {
  onOpenCashClosing?: () => void;
}

export const CashBankView: React.FC<CashBankViewProps> = ({ onOpenCashClosing }) => {
  const {
    cashBankTransactions,
    addCashBankTransaction,
    deleteCashBankTransaction,
    addBankAccount,
    getLockedPeriodForDate,
    hasPermission,
    shopSettings
  } = useInventory();

  const canRecordCashBank = hasPermission('recordCashBank');
  const canDeleteCashBank = hasPermission('recordCashBank') && hasPermission('editDeleteRecords');

  const [activeSubTab, setActiveSubTab] = useState<'all' | 'cash' | 'bank'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType] = useState<'all' | 'in' | 'out'>('all');
  const [deleteTarget, setDeleteTarget] = useState<CashBankTransaction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // New Transaction Modal
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txAccountType, setTxAccountType] = useState<'cash' | 'bank'>('cash');
  const [txBankName, setTxBankName] = useState('EasyPaisa');
  const [txType, setTxType] = useState<'in' | 'out'>('in');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<CashBankTransaction['category']>('sale');
  const [txDescription, setTxDescription] = useState('');
  const [txPartyName, setTxPartyName] = useState('');

  // Add Bank Account Modal
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [bankAccName, setBankAccName] = useState('');
  const [bankAccNumber, setBankAccNumber] = useState('');
  const [bankOpeningBal, setBankOpeningBal] = useState('0');

  // Financial calculations
  const totalCashIn = cashBankTransactions
    .filter((t) => t.accountType === 'cash' && t.type === 'in')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalCashOut = cashBankTransactions
    .filter((t) => t.accountType === 'cash' && t.type === 'out')
    .reduce((sum, t) => sum + t.amount, 0);

  const cashInHand = totalCashIn - totalCashOut;

  const totalBankIn = cashBankTransactions
    .filter((t) => t.accountType === 'bank' && t.type === 'in')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalBankOut = cashBankTransactions
    .filter((t) => t.accountType === 'bank' && t.type === 'out')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalBankBalance = totalBankIn - totalBankOut;

  const netLiquidCapital = cashInHand + totalBankBalance;

  // Filtered transactions
  const filteredTxs = cashBankTransactions.filter((tx) => {
    const matchesTab =
      activeSubTab === 'all' || tx.accountType === activeSubTab;

    const matchesType =
      filterType === 'all' || tx.type === filterType;

    const matchesSearch =
      searchQuery === '' ||
      tx.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tx.partyName && tx.partyName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (tx.bankName && tx.bankName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (tx.reference && tx.reference.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesTab && matchesType && matchesSearch;
  });

  const handleCreateTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(txAmount);
    if (!amt || amt <= 0) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const lock = getLockedPeriodForDate(todayStr);
    if (lock) {
      setActionError(
        `${formatPeriodMonthLabel(lock.month)} is locked. Cannot post Cash & Bank entry for ${todayStr}.`
      );
      setIsTxModalOpen(false);
      return;
    }

    addCashBankTransaction({
      date: todayStr,
      accountType: txAccountType,
      bankName: txAccountType === 'bank' ? txBankName : undefined,
      type: txType,
      amount: amt,
      category: txCategory,
      description:
        txDescription.trim() ||
        (txType === 'in' ? 'Cash / Bank Received' : 'Expense / Payment Out'),
      partyName: txPartyName.trim() || undefined
    });

    setActionError(null);
    setTxAmount('');
    setTxDescription('');
    setTxPartyName('');
    setIsTxModalOpen(false);
  };

  const handleCreateBankAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankAccName.trim()) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const opBal = parseFloat(bankOpeningBal) || 0;
    if (opBal > 0) {
      const lock = getLockedPeriodForDate(todayStr);
      if (lock) {
        setActionError(
          `${formatPeriodMonthLabel(lock.month)} is locked. Unlock it in Settings to post opening cash/bank balance.`
        );
        setIsBankModalOpen(false);
        return;
      }
    }

    addBankAccount({
      accountName: bankAccName.trim(),
      accountNumber: bankAccNumber.trim(),
      openingBalance: opBal,
      currentBalance: opBal
    });

    // If opening balance > 0, log opening transaction
    if (opBal > 0) {
      addCashBankTransaction({
        date: todayStr,
        accountType: 'bank',
        bankName: bankAccName.trim(),
        type: 'in',
        amount: opBal,
        category: 'deposit',
        description: `Opening Balance for ${bankAccName.trim()}`
      });
    }

    setActionError(null);
    setBankAccName('');
    setBankAccNumber('');
    setBankOpeningBal('0');
    setIsBankModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {actionError && (
        <div className="px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 hover:bg-rose-100 rounded text-rose-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Top Banner - Vyapar Style Cash & Bank summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Cash in Hand / Cash Drawer */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div className="space-y-1">
            <div className="text-xs text-[#475569] font-medium flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Cash in Hand (Cash Drawer)</span>
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                cashInHand >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {shopSettings.currencySymbol}{cashInHand.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569]">
              In: {shopSettings.currencySymbol}{totalCashIn.toLocaleString()} · Out: {shopSettings.currencySymbol}{totalCashOut.toLocaleString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        {/* Bank & Wallets Balance */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div className="space-y-1">
            <div className="text-xs text-[#475569] font-medium flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <span>Bank &amp; Mobile Wallets</span>
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                totalBankBalance >= 0 ? 'text-indigo-600' : 'text-rose-600'
              }`}
            >
              {shopSettings.currencySymbol}{totalBankBalance.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569]">
              In: {shopSettings.currencySymbol}{totalBankIn.toLocaleString()} · Out: {shopSettings.currencySymbol}{totalBankOut.toLocaleString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        {/* Net Business Capital */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div className="space-y-1">
            <div className="text-xs text-[#475569] font-medium flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-amber-600" />
              <span>Total Available Funds</span>
            </div>
            <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums">
              {shopSettings.currencySymbol}{netLiquidCapital.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569]">
              Cash + Bank combined liquidity
            </div>
          </div>
          {canRecordCashBank && (
            <button
              onClick={() => setIsBankModalOpen(true)}
              className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-indigo-600 rounded-lg text-xs font-semibold flex items-center gap-1 border border-[#E2E8F0]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Bank</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Action Buttons */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        {/* Segmented Tab: All, Cash, Bank */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] text-xs">
          <button
            onClick={() => setActiveSubTab('all')}
            className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-md font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'all'
                ? 'bg-indigo-600 text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            All Accounts ({cashBankTransactions.length})
          </button>

          <button
            onClick={() => setActiveSubTab('cash')}
            className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-md font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeSubTab === 'cash'
                ? 'bg-emerald-600 text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Cash in Hand ({cashBankTransactions.filter((t) => t.accountType === 'cash').length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('bank')}
            className={`px-3 py-2 md:py-1.5 min-h-[40px] md:min-h-0 rounded-md font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeSubTab === 'bank'
                ? 'bg-indigo-600 text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Bank & Wallets ({cashBankTransactions.filter((t) => t.accountType === 'bank').length})</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search narration, party, bank..."
            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 md:py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
          />
        </div>

        {/* Quick Action Button: Record In / Out & Z-Report Closing */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {onOpenCashClosing && (
            <button
              type="button"
              onClick={onOpenCashClosing}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Daily Cash Closing (Z-Report)</span>
            </button>
          )}
          {canRecordCashBank && (
            <>
              <button
                onClick={() => {
                  setTxType('in');
                  setIsTxModalOpen(true);
                }}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Cash / Money In</span>
              </button>

              <button
                onClick={() => {
                  setTxType('out');
                  setIsTxModalOpen(true);
                }}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] md:min-h-0 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Cash / Money Out</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Transactions Register Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
        <div className="p-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <span>Daily Cashbook &amp; Bank Statement</span>
          </h3>
          <span className="text-xs font-mono text-[#475569]">
            {filteredTxs.length} Transactions Recorded
          </span>
        </div>

        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {filteredTxs.length === 0 ? (
            <div className="text-center py-12 px-4 text-[#475569] text-xs">
              <Wallet className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              No cash or bank entries found.
            </div>
          ) : (
            filteredTxs.map((tx) => {
              const isMoneyIn = tx.type === 'in';
              return (
                <div key={tx.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            tx.accountType === 'cash'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {tx.accountType === 'cash' ? (
                            <>
                              <Wallet className="w-3 h-3" /> Cash
                            </>
                          ) : (
                            <>
                              <Building2 className="w-3 h-3" /> {tx.bankName || 'Bank'}
                            </>
                          )}
                        </span>
                        <span className="text-[11px] font-mono text-[#475569]">{tx.date}</span>
                      </div>
                      <div className="font-semibold text-sm text-[#0F172A] mt-1">
                        {tx.description}
                      </div>
                      <div className="text-[11px] text-[#475569] capitalize">
                        {tx.category.replace('_', ' ')}
                        {tx.partyName ? ` · ${tx.partyName}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                      <span
                        className={`font-mono font-bold text-sm tabular-nums ${
                          isMoneyIn ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isMoneyIn ? '+' : '-'}
                        {shopSettings.currencySymbol}
                        {tx.amount.toLocaleString()}
                      </span>
                      {canDeleteCashBank && (
                        <button
                          onClick={() => setDeleteTarget(tx)}
                          aria-label="Delete entry"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Account</th>
                <th className="py-2.5 px-3">Category & Details</th>
                <th className="py-2.5 px-3">Party / Reference</th>
                <th className="py-2.5 px-3 text-right text-emerald-600">Money In (Credit)</th>
                <th className="py-2.5 px-3 text-right text-rose-600">Money Out (Debit)</th>
                <th className="py-2.5 px-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] font-mono">
              {filteredTxs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-[#475569] font-sans">
                    <Wallet className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    No cash or bank entries found.
                    <div className="mt-1 text-xs text-slate-400">
                      Transactions are automatically logged here from POS sales, repairs, and customer/supplier payments, or you can add manual cash in/out entries.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTxs.map((tx) => {
                  const isMoneyIn = tx.type === 'in';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-[#475569] font-sans whitespace-nowrap">
                        {tx.date}
                      </td>

                      {/* Account Badge */}
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            tx.accountType === 'cash'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {tx.accountType === 'cash' ? (
                            <>
                              <Wallet className="w-3 h-3" /> Cash
                            </>
                          ) : (
                            <>
                              <Building2 className="w-3 h-3" /> {tx.bankName || 'Bank'}
                            </>
                          )}
                        </span>
                      </td>

                      {/* Description & Category */}
                      <td className="py-2.5 px-3 font-sans text-[#0F172A]">
                        <div className="font-medium text-xs text-[#0F172A]">{tx.description}</div>
                        <div className="text-[10px] text-[#475569] flex flex-wrap items-center gap-2 capitalize">
                          <span>{tx.category.replace('_', ' ')}</span>
                          {tx.createdByName && (
                            <span className="normal-case text-slate-500">
                              · By: {tx.createdByName} ({tx.createdByRole || 'Staff'})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Party / Reference */}
                      <td className="py-2.5 px-3 font-sans text-[#475569]">
                        {tx.partyName || tx.reference || '-'}
                      </td>

                      {/* Money In (Green) */}
                      <td className="py-2.5 px-3 text-right text-emerald-600 font-bold tabular-nums">
                        {isMoneyIn ? `+${shopSettings.currencySymbol}${tx.amount.toFixed(2)}` : '-'}
                      </td>

                      {/* Money Out (Red) */}
                      <td className="py-2.5 px-3 text-right text-rose-600 font-bold tabular-nums">
                        {!isMoneyIn ? `-${shopSettings.currencySymbol}${tx.amount.toFixed(2)}` : '-'}
                      </td>

                      {/* Delete Action */}
                      <td className="py-2.5 px-2 text-right">
                        {canDeleteCashBank && (
                          <button
                            onClick={() => setDeleteTarget(tx)}
                            className="p-1 text-[#475569] hover:text-rose-600 rounded"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Cash In / Out Transaction Modal */}
      {isTxModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 pb-safe shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                {txType === 'in' ? (
                  <>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                    <span>Cash / Money In (Receipt)</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-rose-600" />
                    <span>Cash / Money Out (Payment / Expense)</span>
                  </>
                )}
              </h3>
              <button
                onClick={() => setIsTxModalOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTransaction} className="space-y-3 text-xs">
              {/* Account Type Selector (Cash vs Bank) */}
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Select Account</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTxAccountType('cash')}
                    className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      txAccountType === 'cash'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Cash in Hand</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTxAccountType('bank')}
                    className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      txAccountType === 'bank'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Bank / Wallet</span>
                  </button>
                </div>
              </div>

              {/* If bank, choose bank name */}
              {txAccountType === 'bank' && (
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Bank / Wallet Name</label>
                  <select
                    value={txBankName}
                    onChange={(e) => setTxBankName(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="EasyPaisa">EasyPaisa</option>
                    <option value="JazzCash">JazzCash</option>
                    <option value="Meezan Bank">Meezan Bank</option>
                    <option value="Habib Bank (HBL)">Habib Bank (HBL)</option>
                    <option value="Bank Alfalah">Bank Alfalah</option>
                    <option value="MCB Bank">MCB Bank</option>
                    <option value="UBL">UBL</option>
                    <option value="Other Bank">Other Bank</option>
                  </select>
                </div>
              )}

              {/* Amount */}
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Amount *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] font-mono font-bold">
                    {shopSettings.currencySymbol}
                  </span>
                  <input
                    type="number"
                    step="any"
                    required
                    autoFocus
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-3 py-2 text-[#0F172A] font-mono text-sm focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Category */}
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Category</label>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value as CashBankTransaction['category'])}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                >
                  {txType === 'in' ? (
                    <>
                      <option value="sale">Cash Sale</option>
                      <option value="customer_payment">Customer Ledger Payment</option>
                      <option value="repair">Repair Service Income</option>
                      <option value="deposit">Owner Cash Deposit / Capital</option>
                      <option value="other">Other Income</option>
                    </>
                  ) : (
                    <>
                      <option value="expense">Shop Expense / Utility Bill</option>
                      <option value="purchase">Stock Purchase Bill</option>
                      <option value="supplier_payment">Supplier Payment</option>
                      <option value="withdrawal">Personal / Owner Draw</option>
                      <option value="other">Other Expense</option>
                    </>
                  )}
                </select>
              </div>

              {/* Description */}
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Description / Note</label>
                <input
                  type="text"
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  placeholder={
                    txType === 'in'
                      ? 'e.g. Received daily cash or customer payment'
                      : 'e.g. Tea, electricity bill, shop rent, or lunch'
                  }
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              {/* Party Name */}
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Party Name (Optional)</label>
                <input
                  type="text"
                  value={txPartyName}
                  onChange={(e) => setTxPartyName(e.target.value)}
                  placeholder="e.g. Electrician, Landlord, Customer"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsTxModalOpen(false)}
                  className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-lg text-white font-bold shadow-sm transition-colors ${
                    txType === 'in'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Bank Account Modal */}
      {isBankModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 pb-safe shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>Add Bank / Mobile Wallet Account</span>
              </h3>
              <button
                onClick={() => setIsBankModalOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBankAccount} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Account Title / Bank Name *</label>
                <input
                  type="text"
                  required
                  value={bankAccName}
                  onChange={(e) => setBankAccName(e.target.value)}
                  placeholder="e.g. Meezan Bank / EasyPaisa 0300..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Account / IBAN / Mobile Number</label>
                <input
                  type="text"
                  value={bankAccNumber}
                  onChange={(e) => setBankAccNumber(e.target.value)}
                  placeholder="e.g. 010101010101 or 03001234567"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Opening Balance</label>
                <input
                  type="number"
                  step="any"
                  value={bankOpeningBal}
                  onChange={(e) => setBankOpeningBal(e.target.value)}
                  placeholder="0"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsBankModalOpen(false)}
                  className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  Add Bank Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Cash & Bank Entry"
        itemLabel={deleteTarget ? deleteTarget.description : ''}
        warningText="Permanently deletes this transaction from Cash & Bank Book and recalculates account liquidity."
        details={
          deleteTarget
            ? [
                { label: 'Date', value: deleteTarget.date },
                {
                  label: 'Account',
                  value:
                    deleteTarget.accountType === 'cash'
                      ? 'Cash in Hand'
                      : deleteTarget.bankName || 'Bank'
                },
                {
                  label: 'Amount',
                  value: `${deleteTarget.type === 'in' ? '+' : '-'}${shopSettings.currencySymbol}${deleteTarget.amount.toLocaleString()}`
                }
              ]
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deleteCashBankTransaction(deleteTarget.id);
            if (!res.ok) {
              setActionError(res.error || 'Could not delete Cash & Bank entry.');
            } else {
              setActionError(null);
            }
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
