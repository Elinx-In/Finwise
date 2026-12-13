import React, { useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
  Clock,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export type TimeFilterMode = "month" | "quarter" | "year" | "all";

export interface TimeFilterState {
  mode: TimeFilterMode;
  year: number;
  month: number; // 0-indexed: 0 = Jan, 11 = Dec
  quarter: 1 | 2 | 3 | 4;
}

interface DashboardTimeFilterProps {
  filter: TimeFilterState;
  onChange: (newFilter: TimeFilterState) => void;
  availableYears: number[];
  periodLabel: string;
  dateRangeLabel: string;
  totalTransactionsCount: number;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const QUARTER_NAMES: Record<1 | 2 | 3 | 4, { label: string; months: string }> = {
  1: { label: "Q1", months: "Jan – Mar" },
  2: { label: "Q2", months: "Apr – Jun" },
  3: { label: "Q3", months: "Jul – Sep" },
  4: { label: "Q4", months: "Oct – Dec" },
};

export const DashboardTimeFilter: React.FC<DashboardTimeFilterProps> = ({
  filter,
  onChange,
  availableYears,
  periodLabel,
  dateRangeLabel,
  totalTransactionsCount,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentQuarter = (Math.floor(currentMonth / 3) + 1) as 1 | 2 | 3 | 4;

  const isCurrentSelection =
    (filter.mode === "month" && filter.year === currentYear && filter.month === currentMonth) ||
    (filter.mode === "quarter" && filter.year === currentYear && filter.quarter === currentQuarter) ||
    (filter.mode === "year" && filter.year === currentYear);

  // Quick reset to present
  const handleResetToCurrent = () => {
    onChange({
      mode: filter.mode,
      year: currentYear,
      month: currentMonth,
      quarter: currentQuarter,
    });
  };

  // Previous navigation
  const handlePrev = () => {
    if (filter.mode === "month") {
      if (filter.month === 0) {
        onChange({ ...filter, year: filter.year - 1, month: 11 });
      } else {
        onChange({ ...filter, month: filter.month - 1 });
      }
    } else if (filter.mode === "quarter") {
      if (filter.quarter === 1) {
        onChange({ ...filter, year: filter.year - 1, quarter: 4 });
      } else {
        onChange({ ...filter, quarter: (filter.quarter - 1) as 1 | 2 | 3 | 4 });
      }
    } else if (filter.mode === "year") {
      onChange({ ...filter, year: filter.year - 1 });
    }
  };

  // Next navigation
  const handleNext = () => {
    if (filter.mode === "month") {
      if (filter.month === 11) {
        onChange({ ...filter, year: filter.year + 1, month: 0 });
      } else {
        onChange({ ...filter, month: filter.month + 1 });
      }
    } else if (filter.mode === "quarter") {
      if (filter.quarter === 4) {
        onChange({ ...filter, year: filter.year + 1, quarter: 1 });
      } else {
        onChange({ ...filter, quarter: (filter.quarter + 1) as 1 | 2 | 3 | 4 });
      }
    } else if (filter.mode === "year") {
      onChange({ ...filter, year: filter.year + 1 });
    }
  };

  const yearsToDisplay = availableYears.length > 0
    ? Array.from(new Set([currentYear, ...availableYears])).sort((a, b) => b - a)
    : [currentYear, currentYear - 1, currentYear - 2];

  return (
    <div
      id="dashboard-time-filter"
      className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3"
    >
      {/* Top row: Mode Pills & Period Info */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        {/* Left: Mode Tabs & Expandable Trigger */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Mode Selector Segmented Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 shrink-0">
            <button
              id="time-filter-mode-month"
              type="button"
              onClick={() => onChange({ ...filter, mode: "month" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter.mode === "month"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Monthly
            </button>
            <button
              id="time-filter-mode-quarter"
              type="button"
              onClick={() => onChange({ ...filter, mode: "quarter" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter.mode === "quarter"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Quarterly
            </button>
            <button
              id="time-filter-mode-year"
              type="button"
              onClick={() => onChange({ ...filter, mode: "year" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter.mode === "year"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Yearly
            </button>
            <button
              id="time-filter-mode-all"
              type="button"
              onClick={() => onChange({ ...filter, mode: "all" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter.mode === "all"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Time
            </button>
          </div>
        </div>

        {/* Current Active Period Badge, Reset, and Expand/Collapse Icon */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-100 rounded-xl text-xs transition-colors cursor-pointer"
            title="Click to expand / collapse date selectors"
          >
            <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="font-bold text-indigo-900">{periodLabel}</span>
            <span className="text-slate-400">&bull;</span>
            <span className="text-indigo-700/80 text-[11px] font-medium">{dateRangeLabel}</span>
            <span className="text-slate-400">&bull;</span>
            <span className="text-indigo-800 font-mono font-semibold text-[11px]">
              {totalTransactionsCount} {totalTransactionsCount === 1 ? "expense" : "expenses"}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-indigo-600 transition-transform duration-200 ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </button>

          {!isCurrentSelection && filter.mode !== "all" && (
            <button
              id="time-filter-reset-btn"
              type="button"
              onClick={handleResetToCurrent}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
              title="Reset to current time period"
            >
              <RotateCcw className="w-3 h-3 text-slate-500" />
              <span>Current</span>
            </button>
          )}
        </div>
      </div>

      {/* Secondary Row: Specific Navigation Controls based on Mode (when expanded) */}
      {isExpanded && filter.mode !== "all" && (
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {/* Previous / Next Stepper */}
          <div className="flex items-center gap-1.5">
            <button
              id="time-filter-prev-btn"
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
              title="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-800 min-w-[130px] text-center px-1">
              {periodLabel}
            </span>
            <button
              id="time-filter-next-btn"
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
              title="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Selectors */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* MONTH MODE CONTROLS */}
            {filter.mode === "month" && (
              <>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-medium">Month:</span>
                  <select
                    id="time-filter-month-select"
                    value={filter.month}
                    onChange={(e) =>
                      onChange({ ...filter, month: parseInt(e.target.value, 10) })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={`month-opt-${idx}`} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-medium">Year:</span>
                  <select
                    id="time-filter-month-year-select"
                    value={filter.year}
                    onChange={(e) =>
                      onChange({ ...filter, year: parseInt(e.target.value, 10) })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    {yearsToDisplay.map((yr) => (
                      <option key={`yr-opt-${yr}`} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* QUARTER MODE CONTROLS */}
            {filter.mode === "quarter" && (
              <>
                <div className="flex items-center gap-1">
                  {([1, 2, 3, 4] as const).map((q) => {
                    const isSelected = filter.quarter === q;
                    return (
                      <button
                        key={`q-btn-${q}`}
                        type="button"
                        onClick={() => onChange({ ...filter, quarter: q })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        {QUARTER_NAMES[q].label} ({QUARTER_NAMES[q].months})
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 text-xs ml-1">
                  <span className="text-slate-400 font-medium">Year:</span>
                  <select
                    id="time-filter-quarter-year-select"
                    value={filter.year}
                    onChange={(e) =>
                      onChange({ ...filter, year: parseInt(e.target.value, 10) })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    {yearsToDisplay.map((yr) => (
                      <option key={`q-yr-opt-${yr}`} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* YEAR MODE CONTROLS */}
            {filter.mode === "year" && (
              <div className="flex items-center gap-1">
                {yearsToDisplay.slice(0, 5).map((yr) => {
                  const isSelected = filter.year === yr;
                  return (
                    <button
                      key={`year-pill-${yr}`}
                      type="button"
                      onClick={() => onChange({ ...filter, year: yr })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
