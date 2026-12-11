import React from 'react';
import { Calendar } from 'lucide-react';
import {
  DatePreset,
  formatLocalDate,
  getDatePresetRange
} from '../utils/partyLedgerHelpers';

interface DateRangeFilterBarProps {
  fromDate: string;
  toDate: string;
  onChange: (range: { fromDate: string; toDate: string }) => void;
  compact?: boolean;
}

export const DateRangeFilterBar: React.FC<DateRangeFilterBarProps> = ({
  fromDate,
  toDate,
  onChange,
  compact = false
}) => {
  const isAll = !fromDate && !toDate;
  const thisMonthRange = getDatePresetRange('this_month');
  const last30Range = getDatePresetRange('last_30_days');

  const isThisMonth =
    fromDate === thisMonthRange.fromDate && toDate === thisMonthRange.toDate;
  const isLast30 =
    fromDate === last30Range.fromDate && toDate === last30Range.toDate;

  const applyPreset = (preset: DatePreset) => {
    onChange(getDatePresetRange(preset));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569]">
          <Calendar className="w-3.5 h-3.5 text-indigo-600" />
          <span>From</span>
        </span>
        <input
          type="date"
          value={fromDate}
          max={toDate || formatLocalDate(new Date())}
          onChange={(e) => onChange({ fromDate: e.target.value, toDate })}
          aria-label="From Date"
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
        />
        <span className="text-[11px] font-semibold text-[#475569]">To</span>
        <input
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(e) => onChange({ fromDate, toDate: e.target.value })}
          aria-label="To Date"
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
        />
      </div>

      <div className="inline-flex items-center p-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
        <button
          type="button"
          onClick={() => applyPreset('all')}
          className={`${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
          } rounded-md font-semibold transition-colors whitespace-nowrap ${
            isAll
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          All Dates
        </button>
        <button
          type="button"
          onClick={() => applyPreset('this_month')}
          className={`${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
          } rounded-md font-semibold transition-colors whitespace-nowrap ${
            isThisMonth
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          This Month
        </button>
        <button
          type="button"
          onClick={() => applyPreset('last_30_days')}
          className={`${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
          } rounded-md font-semibold transition-colors whitespace-nowrap ${
            isLast30
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Last 30 Days
        </button>
      </div>
    </div>
  );
};
