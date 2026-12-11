import React, { useMemo, useState } from 'react';
import { Clock, Activity, Search, Download } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DateRangeFilterBar } from './DateRangeFilterBar';
import { ActivityModule } from '../types/inventory';

const formatDuration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

export const ShiftLogPanel: React.FC = () => {
  const { shiftSessions, staffUsers } = useInventory();
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const filteredShifts = useMemo(() => {
    return shiftSessions.filter((s) => {
      if (selectedUserId !== 'all' && s.userId !== selectedUserId) return false;
      if (fromDate && s.date < fromDate) return false;
      if (toDate && s.date > toDate) return false;
      return true;
    });
  }, [shiftSessions, selectedUserId, fromDate, toDate]);

  const computeMinutes = (loginTime: string, logoutTime?: string, stored?: number) => {
    if (stored !== undefined) return stored;
    const end = logoutTime ? new Date(logoutTime).getTime() : Date.now();
    return Math.max(1, Math.round((end - new Date(loginTime).getTime()) / 60000));
  };

  const totalMinutes = useMemo(
    () =>
      filteredShifts.reduce(
        (sum, s) => sum + computeMinutes(s.loginTime, s.logoutTime, s.durationMinutes),
        0
      ),
    [filteredShifts]
  );

  const onlineNowCount = filteredShifts.filter((s) => s.status === 'online').length;

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-xs font-medium text-emerald-700">Currently Online Shifts</div>
          <div className="text-xl font-bold font-mono text-emerald-600 tabular-nums mt-1">
            {onlineNowCount}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Active terminal sessions</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-xs font-medium text-[#475569]">Total Shift Sessions</div>
          <div className="text-xl font-bold font-mono text-[#0F172A] tabular-nums mt-1">
            {filteredShifts.length}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Matching selected filters</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm">
          <div className="text-xs font-medium text-[#475569]">Total Logged Work Time</div>
          <div className="text-xl font-bold font-mono text-indigo-600 tabular-nums mt-1">
            {formatDuration(totalMinutes)}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">Cumulative staff online duration</div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Staff Shift & Online Attendance Log
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] font-medium focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Staff Members</option>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>

            <DateRangeFilterBar
              fromDate={fromDate}
              toDate={toDate}
              onChange={({ fromDate: f, toDate: t }) => {
                setFromDate(f);
                setToDate(t);
              }}
              compact
            />
          </div>
        </div>

        {filteredShifts.length === 0 ? (
          <p className="text-xs text-[#475569] text-center py-8">
            No shift sessions match the selected filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="pb-2 font-semibold">Staff Member</th>
                  <th className="pb-2 font-semibold">Role</th>
                  <th className="pb-2 font-semibold">Date</th>
                  <th className="pb-2 font-semibold">Login Time</th>
                  <th className="pb-2 font-semibold">Logout Time</th>
                  <th className="pb-2 font-semibold text-right">Duration</th>
                  <th className="pb-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredShifts.map((s) => {
                  const mins = computeMinutes(s.loginTime, s.logoutTime, s.durationMinutes);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-semibold text-[#0F172A]">{s.userName}</td>
                      <td className="py-2.5 text-[#475569]">{s.userRole}</td>
                      <td className="py-2.5 font-mono text-[#475569]">{s.date}</td>
                      <td className="py-2.5 font-mono text-[#0F172A]">
                        {new Date(s.loginTime).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-2.5 font-mono text-[#475569]">
                        {s.logoutTime
                          ? new Date(s.logoutTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : 'Active Now'}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                        {formatDuration(mins)}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            s.status === 'online'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                          }`}
                        >
                          {s.status === 'online' ? 'Online' : 'Offline'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const AuditLogPanel: React.FC = () => {
  const { activityLogs, staffUsers, shopSettings } = useInventory();
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const modules: ActivityModule[] = [
    'POS / Sales',
    'Sale Return',
    'Purchases',
    'Purchase Return',
    'Inventory',
    'Customers Khata',
    'Suppliers Khata',
    'Cash & Bank',
    'Repairs',
    'Backup & Restore',
    'Staff & Security'
  ];

  const formatModuleLabel = (mod: ActivityModule | string) => {
    if (mod === 'Customers Khata') return 'Customer Ledgers';
    if (mod === 'Suppliers Khata') return 'Supplier Ledgers';
    return mod;
  };

  const filteredLogs = useMemo(() => {
    return activityLogs.filter((log) => {
      if (selectedUserId !== 'all' && log.userId !== selectedUserId) return false;
      if (selectedModule !== 'all' && log.module !== selectedModule) return false;
      if (fromDate && log.date < fromDate) return false;
      if (toDate && log.date > toDate) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          log.summary.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.userName.toLowerCase().includes(q) ||
          (log.referenceId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activityLogs, selectedUserId, selectedModule, fromDate, toDate, searchQuery]);

  const handleExportAuditCsv = () => {
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Timestamp', 'Staff Name', 'Role', 'Module', 'Action', 'Reference', 'Summary', 'Amount'];
    const rows = filteredLogs.map((l) => [
      new Date(l.timestamp).toLocaleString(),
      l.userName,
      l.userRole,
      l.module,
      l.action,
      l.referenceId || '',
      l.summary,
      l.amount !== undefined ? l.amount.toFixed(2) : ''
    ]);
    const csv =
      '\uFEFF' +
      [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff_audit_log_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-600" />
            <span>Activity & Sales Audit Log (Who Sold / Bought / Edited What & When)</span>
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            Every sale, purchase, return, ledger adjustment, code-protected delete, and backup action is attributed automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAuditCsv}
          className="px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-indigo-600" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search IMEI, bill #, customer, item, or action..."
            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          />
        </div>

        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] font-medium"
        >
          <option value="all">All Staff Users</option>
          {staffUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.role})
            </option>
          ))}
        </select>

        <select
          value={selectedModule}
          onChange={(e) => setSelectedModule(e.target.value)}
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] font-medium"
        >
          <option value="all">All Modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {formatModuleLabel(m)}
            </option>
          ))}
        </select>
      </div>

      <DateRangeFilterBar
        fromDate={fromDate}
        toDate={toDate}
        onChange={({ fromDate: f, toDate: t }) => {
          setFromDate(f);
          setToDate(t);
        }}
        compact
      />

      {filteredLogs.length === 0 ? (
        <p className="text-xs text-[#475569] text-center py-8">
          No audit events recorded matching your filters yet. Sales, purchases, edits, and deletions will appear here automatically.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="pb-2 font-semibold">Date & Time</th>
                <th className="pb-2 font-semibold">Staff Member</th>
                <th className="pb-2 font-semibold">Module / Action</th>
                <th className="pb-2 font-semibold">Details / IMEI / Party</th>
                <th className="pb-2 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredLogs.slice(0, 120).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50 align-top">
                  <td className="py-2.5 font-mono text-[11px] text-[#475569] whitespace-nowrap pr-3">
                    <div>{log.date}</div>
                    <div>
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <div className="font-semibold text-[#0F172A]">{log.userName}</div>
                    <div className="text-[11px] text-[#475569]">{log.userRole}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-indigo-700">{log.action}</div>
                    <div className="text-[11px] text-[#475569]">
                      {formatModuleLabel(log.module)}
                      {log.referenceId ? ` · #${log.referenceId}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 text-[#0F172A] max-w-md">{log.summary}</td>
                  <td className="py-2.5 text-right font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                    {log.amount !== undefined
                      ? `${shopSettings.currencySymbol}${log.amount.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2
                        })}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
