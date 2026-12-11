import React, { useState } from 'react';
import {
  Wrench,
  Search,
  Plus,
  Phone,
  User,
  KeyRound,
  ChevronRight,
  Package
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { RepairTicket, RepairStatus } from '../types/inventory';

interface RepairsViewProps {
  onOpenNewRepair: () => void;
  onOpenRepairDetail: (ticket: RepairTicket) => void;
}

export const RepairsView: React.FC<RepairsViewProps> = ({
  onOpenNewRepair,
  onOpenRepairDetail
}) => {
  const { repairs, shopSettings } = useInventory();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('Active');

  const statusOptions = [
    'Active',
    'All',
    'Received',
    'Diagnosing',
    'Waiting For Parts',
    'In Repair',
    'Ready For Pickup',
    'Completed'
  ];

  const filteredTickets = repairs.filter((ticket) => {
    const matchesSearch =
      searchQuery === '' ||
      ticket.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ticket.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ticket.customerPhone.includes(searchQuery) ||
      ticket.deviceModel.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ticket.imeiOrSerial.includes(searchQuery) ||
      ticket.problemDescription.toLowerCase().includes(searchQuery.toLowerCase());

    if (selectedStatus === 'Active') {
      return (
        matchesSearch &&
        ticket.status !== 'Completed' &&
        ticket.status !== 'Cancelled'
      );
    }

    const matchesStatus =
      selectedStatus === 'All' || ticket.status === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: RepairStatus) => {
    switch (status) {
      case 'Received':
        return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'Diagnosing':
        return 'bg-purple-50 text-purple-700 border border-purple-200';
      case 'Waiting For Parts':
        return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'In Repair':
        return 'bg-indigo-50 text-indigo-700 border border-indigo-200';
      case 'Ready For Pickup':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'Completed':
        return 'bg-slate-100 text-[#475569] border border-[#E2E8F0]';
      default:
        return 'bg-slate-100 text-[#475569] border border-[#E2E8F0]';
    }
  };

  const activeCount = repairs.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Cancelled'
  ).length;

  const readyCount = repairs.filter((r) => r.status === 'Ready For Pickup').length;

  return (
    <div className="space-y-5">
      {/* Top Header & Metrics Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Wrench className="w-5 h-5 text-sky-600" />
            Repair & Service Job Cards
          </h2>
          <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{activeCount} Jobs in Progress</span>
            <span className="text-slate-300">·</span>
            <span className="text-emerald-600 font-semibold">{readyCount} Devices Ready For Pickup</span>
          </div>
        </div>

        <button
          onClick={onOpenNewRepair}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors self-stretch sm:self-auto"
        >
          <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          <span>New Repair Job Ticket</span>
        </button>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ticket ID (REP-...), customer, phone, device model, or IMEI..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>

          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status segmented buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[#E2E8F0]">
          {statusOptions.map((status) => (
            <button
              key={status}
              onClick={() => setSelectedStatus(status)}
              className={`px-3 py-2 sm:py-1 min-h-[40px] sm:min-h-0 text-xs rounded-md font-medium whitespace-nowrap transition-colors ${
                selectedStatus === status
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {status}
              <span className="ml-1 text-[10px] font-mono opacity-80">
                (
                {status === 'Active'
                  ? activeCount
                  : status === 'All'
                  ? repairs.length
                  : repairs.filter((r) => r.status === status).length}
                )
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Repairs List */}
      <div className="space-y-3">
        {filteredTickets.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center shadow-sm">
            <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#0F172A]">No repair tickets found</h4>
            <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto">
              No matching tickets found for the current search filter.
            </p>
            <button
              onClick={onOpenNewRepair}
              className="mt-4 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
            >
              Create Repair Ticket
            </button>
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const cost = ticket.finalCost ?? ticket.estimatedCost;
            const balanceDue = Math.max(0, cost - ticket.advancePaid);

            return (
              <div
                key={ticket.id}
                onClick={() => onOpenRepairDetail(ticket)}
                className="bg-white border border-[#E2E8F0] hover:border-slate-300 rounded-xl p-4 cursor-pointer transition-all shadow-sm group"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Left: Device & Issue */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                        {ticket.id}
                      </span>
                      <h3 className="font-bold text-sm text-[#0F172A] group-hover:text-indigo-600 transition-colors">
                        {ticket.deviceModel}
                      </h3>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded ${getStatusColor(
                          ticket.status
                        )}`}
                      >
                        {ticket.status}
                      </span>
                    </div>

                    <p className="text-xs text-[#475569] font-medium line-clamp-1">
                      {ticket.problemDescription}
                    </p>

                    <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 text-[#475569]" />
                        <strong className="text-[#0F172A]">{ticket.customerName}</strong>
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="flex items-center gap-1 font-mono text-[#475569]">
                        <Phone className="w-3 h-3 text-[#475569]" />
                        {ticket.customerPhone}
                      </span>
                      {ticket.devicePasscode && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="flex items-center gap-1 font-mono text-amber-700 font-semibold">
                            <KeyRound className="w-3 h-3 text-amber-600" />
                            Lock: {ticket.devicePasscode}
                          </span>
                        </>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="text-[#475569] font-mono">Recv: {ticket.dateReceived}</span>
                    </div>
                  </div>

                  {/* Right: Financial & Actions */}
                  <div className="flex items-center justify-between md:justify-end gap-6 pt-3 md:pt-0 border-t md:border-t-0 border-[#E2E8F0]">
                    <div className="text-right">
                      <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                        Estimated Cost
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                        {shopSettings.currencySymbol}{cost.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                        Adv: {shopSettings.currencySymbol}{ticket.advancePaid.toFixed(2)} ·{' '}
                        {balanceDue > 0 ? (
                          <span className="text-amber-600 font-semibold">
                            Due: {shopSettings.currencySymbol}{balanceDue.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-emerald-600 font-semibold">Paid in full</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenRepairDetail(ticket);
                        }}
                        className="px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] text-xs font-medium rounded-lg border border-[#E2E8F0] transition-colors flex items-center gap-1"
                      >
                        <span>Manage</span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#475569] group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Parts Used Summary if any */}
                {ticket.partsUsed.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] flex items-center gap-2 text-[11px] text-[#475569]">
                    <Package className="w-3 h-3 text-indigo-600 shrink-0" />
                    <span className="font-medium text-[#0F172A]">Parts consumed:</span>
                    <span className="truncate">
                      {ticket.partsUsed.map((p) => `${p.name} (${p.quantity}x)`).join(', ')}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
