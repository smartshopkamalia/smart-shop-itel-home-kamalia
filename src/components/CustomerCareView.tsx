import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  HeartHandshake,
  MessageCircle,
  Phone,
  RotateCcw,
  Search
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { CustomerCareStatus, SaleInvoice } from '../types/inventory';
import {
  buildCustomerCareQueue,
  CustomerCareQueueEntry
} from '../utils/customerCareHelpers';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface CustomerCareViewProps {
  onViewInvoice: (invoice: SaleInvoice) => void;
}

export const CustomerCareView: React.FC<CustomerCareViewProps> = ({ onViewInvoice }) => {
  const {
    invoices,
    customerCareFollowUps,
    markCustomerCareFollowedUp,
    ignoreCustomerCareFollowUp,
    reopenCustomerCareFollowUp,
    shopSettings
  } = useInventory();

  const [activeTab, setActiveTab] = useState<CustomerCareStatus>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest_due' | 'oldest_due'>('newest_due');
  const [previewEntry, setPreviewEntry] = useState<CustomerCareQueueEntry | null>(null);

  const cur = shopSettings.currencySymbol;
  const today = new Date().toISOString().split('T')[0];

  const queue = useMemo(
    () =>
      buildCustomerCareQueue({
        invoices,
        customerCareFollowUps,
        shopSettings,
        today
      }),
    [invoices, customerCareFollowUps, shopSettings, today]
  );

  const listForTab = useMemo(() => {
    const base =
      activeTab === 'pending'
        ? queue.pending
        : activeTab === 'followed_up'
        ? queue.followedUp
        : queue.ignored;

    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? base
      : base.filter(
          (entry) =>
            entry.customerName.toLowerCase().includes(q) ||
            entry.customerPhone.toLowerCase().includes(q) ||
            entry.invoice.invoiceNumber.toLowerCase().includes(q) ||
            entry.itemsSummary.toLowerCase().includes(q)
        );

    const sorted = [...filtered];
    if (activeTab === 'pending') {
      sorted.sort((a, b) =>
        sortOrder === 'newest_due'
          ? a.daysElapsed - b.daysElapsed
          : b.daysElapsed - a.daysElapsed
      );
    } else if (sortOrder === 'oldest_due') {
      sorted.sort((a, b) => b.daysElapsed - a.daysElapsed);
    }
    return sorted;
  }, [queue, activeTab, searchQuery, sortOrder]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>30-Day Customer Care &amp; Repeat Visit Tracker</span>
          </h2>
          <p className="text-xs text-[#475569] mt-1">
            Completed sales aged 30 days or more with a customer mobile number appear here automatically for friendly WhatsApp check-ins. Follow-up or ignore actions never change invoices or ledgers.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors shadow-xs ${
            activeTab === 'pending'
              ? 'border-indigo-400 ring-1 ring-indigo-200'
              : 'border-[#E2E8F0] hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-semibold text-indigo-700">Due for 30-Day Check-In</div>
          <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
            {queue.counts.pending}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            Ready for WhatsApp greeting &amp; repeat visit invite
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('followed_up')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors shadow-xs ${
            activeTab === 'followed_up'
              ? 'border-emerald-400 ring-1 ring-emerald-200'
              : 'border-[#E2E8F0] hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-semibold text-emerald-700">Followed Up</div>
          <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            {queue.counts.followedUp}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            WhatsApp check-in launched or completed
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ignored')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors shadow-xs ${
            activeTab === 'ignored'
              ? 'border-slate-400 ring-1 ring-slate-200'
              : 'border-[#E2E8F0] hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-semibold text-[#475569]">Ignored / Dismissed</div>
          <div className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
            {queue.counts.ignored}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            Removed from active due queue
          </div>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer name, phone, invoice #, or purchased item..."
              className="w-full min-h-[44px] md:min-h-[38px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest_due' | 'oldest_due')}
            aria-label="Sort follow-up queue"
            className="min-h-[44px] md:min-h-[38px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          >
            <option value="newest_due">Closest to 30 Days First</option>
            <option value="oldest_due">Longest Waiting First</option>
          </select>
        </div>

        {/* Status Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'pending', label: `Due Now (${queue.counts.pending})` },
              { id: 'followed_up', label: `Followed Up (${queue.counts.followedUp})` },
              { id: 'ignored', label: `Ignored (${queue.counts.ignored})` }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] md:min-h-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? tab.id === 'followed_up'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* List / Empty State */}
      {listForTab.length === 0 ? (
        <div className="bg-white border border-dashed border-[#E2E8F0] rounded-xl p-8 sm:p-10 text-center space-y-2">
          <CalendarClock className="w-9 h-9 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-[#0F172A]">
            {searchQuery.trim()
              ? 'No follow-up records match your search'
              : activeTab === 'pending'
              ? 'All 30-day customer follow-ups are caught up'
              : activeTab === 'followed_up'
              ? 'No customers marked Followed Up yet'
              : 'No ignored follow-up items'}
          </div>
          <p className="text-xs text-[#475569] max-w-md mx-auto">
            {activeTab === 'pending'
              ? 'Any completed Sale Invoice with a valid customer mobile number automatically enters this queue 30 days after the sale date.'
              : 'Use the tabs above to inspect customers due now, already followed up, or ignored.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Stacked Cards (< 1024px) */}
          <div className="space-y-3 lg:hidden">
            {listForTab.map((entry) => (
              <div
                key={entry.invoice.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#0F172A] truncate">
                      {entry.customerName}
                    </div>
                    <div className="text-xs font-mono text-indigo-700 mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span>{entry.customerPhone}</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onViewInvoice(entry.invoice)}
                        className="underline hover:text-indigo-900 font-semibold"
                      >
                        #{entry.invoice.invoiceNumber}
                      </button>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                      {entry.daysElapsed}d ago
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                      {entry.invoice.date}
                    </div>
                  </div>
                </div>

                {/* Purchased Items & Bill Total (NO cost/profit) */}
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    {entry.itemsSummary}
                  </div>
                  <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-2">
                    <span>
                      Bill Total:{' '}
                      <strong className="font-mono text-[#0F172A] tabular-nums">
                        {cur}
                        {entry.invoice.grandTotal.toLocaleString()}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.invoice.paymentMethod}</span>
                  </div>
                  {entry.followUpRecord?.actionByName && (
                    <div className="text-[11px] text-[#475569] pt-1">
                      {entry.status === 'followed_up' ? 'Followed up' : 'Ignored'} by{' '}
                      {entry.followUpRecord.actionByName} on{' '}
                      {(
                        entry.followUpRecord.followedUpAt ||
                        entry.followUpRecord.ignoredAt ||
                        entry.followUpRecord.updatedAt
                      ).split('T')[0]}
                    </div>
                  )}
                </div>

                {/* Mobile Touch Actions */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <a
                    href={entry.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      markCustomerCareFollowedUp(entry.invoice, entry.whatsappMessage)
                    }
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{entry.status === 'followed_up' ? 'Send Again' : 'Send WhatsApp'}</span>
                    <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                  </a>

                  <button
                    type="button"
                    onClick={() => setPreviewEntry(entry)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Preview / Edit</span>
                  </button>

                  <a
                    href={`tel:${entry.customerPhone.replace(/\s+/g, '')}`}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Call</span>
                  </a>

                  {entry.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => ignoreCustomerCareFollowUp(entry.invoice)}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Ban className="w-3.5 h-3.5 shrink-0" />
                      <span>Ignore</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => reopenCustomerCareFollowUp(entry.invoice.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>Move to Due</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= 1024px) */}
          <div className="hidden lg:block bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <th className="py-3 px-4">Customer &amp; Phone</th>
                    <th className="py-3 px-4">Purchased Item(s) / Model</th>
                    <th className="py-3 px-4">Invoice &amp; Sale Date</th>
                    <th className="py-3 px-4 text-right">Bill Amount</th>
                    <th className="py-3 px-4">Follow-Up Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {listForTab.map((entry) => (
                    <tr key={entry.invoice.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <div className="font-bold text-[#0F172A]">{entry.customerName}</div>
                        <div className="font-mono text-[11px] text-indigo-700 mt-0.5">
                          {entry.customerPhone}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top max-w-xs">
                        <div className="font-semibold text-[#0F172A]">{entry.itemsSummary}</div>
                        <div className="text-[11px] text-[#475569] mt-0.5">
                          {(entry.invoice.items || []).length} line item(s) ·{' '}
                          {entry.invoice.paymentMethod}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(entry.invoice)}
                          className="font-mono font-bold text-indigo-700 hover:underline"
                        >
                          #{entry.invoice.invoiceNumber}
                        </button>
                        <div className="text-[11px] text-[#475569] font-mono tabular-nums mt-0.5">
                          {entry.invoice.date} · {entry.daysElapsed} days ago
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                          {cur}
                          {entry.invoice.grandTotal.toLocaleString()}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        {entry.status === 'pending' ? (
                          <div className="text-[11px] font-semibold text-amber-700">
                            Due ({entry.daysElapsed} days elapsed)
                          </div>
                        ) : entry.status === 'followed_up' ? (
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Followed Up</span>
                            </div>
                            {entry.followUpRecord?.followedUpAt && (
                              <div className="text-[10px] text-[#475569] font-mono">
                                {entry.followUpRecord.followedUpAt.split('T')[0]}
                                {entry.followUpRecord.actionByName
                                  ? ` · ${entry.followUpRecord.actionByName}`
                                  : ''}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-semibold text-[#475569]">Ignored</div>
                            {entry.followUpRecord?.ignoredAt && (
                              <div className="text-[10px] text-[#475569] font-mono">
                                {entry.followUpRecord.ignoredAt.split('T')[0]}
                                {entry.followUpRecord.actionByName
                                  ? ` · ${entry.followUpRecord.actionByName}`
                                  : ''}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <a
                            href={entry.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              markCustomerCareFollowedUp(entry.invoice, entry.whatsappMessage)
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>
                              {entry.status === 'followed_up' ? 'Send Again' : 'Send WhatsApp'}
                            </span>
                          </a>

                          <button
                            type="button"
                            onClick={() => setPreviewEntry(entry)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-[11px] font-semibold"
                          >
                            Preview / Edit
                          </button>

                          {entry.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() => ignoreCustomerCareFollowUp(entry.invoice)}
                              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] text-[11px] font-semibold"
                            >
                              Ignore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => reopenCustomerCareFollowUp(entry.invoice.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reopen</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* WhatsApp Message Preview / Edit Modal */}
      <WhatsAppShareModal
        isOpen={Boolean(previewEntry)}
        onClose={() => setPreviewEntry(null)}
        title={
          previewEntry
            ? `30-Day Customer Care · ${previewEntry.customerName}`
            : '30-Day Customer Care'
        }
        subtitle={
          previewEntry
            ? `Invoice #${previewEntry.invoice.invoiceNumber} (${previewEntry.daysElapsed} days ago) · Edit text before sending`
            : undefined
        }
        initialPhone={previewEntry?.customerPhone || ''}
        initialMessage={previewEntry?.whatsappMessage || ''}
        shopSettings={shopSettings}
        onOpenWhatsApp={(finalMessage) => {
          if (previewEntry) {
            markCustomerCareFollowedUp(previewEntry.invoice, finalMessage);
            setPreviewEntry(null);
          }
        }}
      />
    </div>
  );
};
