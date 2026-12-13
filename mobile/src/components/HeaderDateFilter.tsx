import React, { useState, useRef, useEffect } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  Check,
  CalendarRange,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { GlobalTimeFilterState, TimeFilterMode } from "../types";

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

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const QUARTERS: Array<{ q: 1 | 2 | 3 | 4; label: string; months: string }> = [
  { q: 1, label: "Q1", months: "Jan – Mar" },
  { q: 2, label: "Q2", months: "Apr – Jun" },
  { q: 3, label: "Q3", months: "Jul – Sep" },
  { q: 4, label: "Q4", months: "Oct – Dec" },
];

export const HeaderDateFilter: React.FC = () => {
  const {
    timeFilter,
    setTimeFilter,
    resetTimeFilter,
    timeFilterMeta,
    timeFilteredExpenses,
    timeFilteredTotal,
    availableFilterYears,
    formatCurrency,
  } = useExpenses();

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentQuarter = (Math.floor(currentMonth / 3) + 1) as 1 | 2 | 3 | 4;

  // Custom date range local inputs
  const [customStart, setCustomStart] = useState(timeFilter.customStartDate || "");
  const [customEnd, setCustomEnd] = useState(timeFilter.customEndDate || "");

  // Sync custom date state when timeFilter changes
  useEffect(() => {
    if (timeFilter.customStartDate) setCustomStart(timeFilter.customStartDate);
    if (timeFilter.customEndDate) setCustomEnd(timeFilter.customEndDate);
  }, [timeFilter.customStartDate, timeFilter.customEndDate]);

  // Close floating dropdown on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const yearsToDisplay =
    availableFilterYears.length > 0
      ? Array.from(new Set([currentYear, ...availableFilterYears])).sort((a, b) => b - a)
      : [currentYear, currentYear - 1, currentYear - 2];

  // Set mode handler
  const handleSelectMode = (mode: TimeFilterMode) => {
    if (mode === "custom") {
      setTimeFilter({
        ...timeFilter,
        mode: "custom",
        customStartDate: customStart || undefined,
        customEndDate: customEnd || undefined,
      });
    } else {
      setTimeFilter({
        ...timeFilter,
        mode,
      });
    }
  };

  // Month navigation
  const handlePrevMonth = () => {
    if (timeFilter.month === 0) {
      setTimeFilter({ ...timeFilter, mode: "month", year: timeFilter.year - 1, month: 11 });
    } else {
      setTimeFilter({ ...timeFilter, mode: "month", month: timeFilter.month - 1 });
    }
  };

  const handleNextMonth = () => {
    if (timeFilter.month === 11) {
      setTimeFilter({ ...timeFilter, mode: "month", year: timeFilter.year + 1, month: 0 });
    } else {
      setTimeFilter({ ...timeFilter, mode: "month", month: timeFilter.month + 1 });
    }
  };

  const handleApplyCustomRange = () => {
    setTimeFilter({
      ...timeFilter,
      mode: "custom",
      customStartDate: customStart || undefined,
      customEndDate: customEnd || undefined,
    });
    setIsOpen(false);
  };

  const handleQuickPreset = (preset: "today" | "week" | "month" | "last30" | "quarter" | "year" | "all") => {
    if (preset === "month") {
      setTimeFilter({
        mode: "month",
        year: currentYear,
        month: currentMonth,
        quarter: currentQuarter,
      });
    } else if (preset === "quarter") {
      setTimeFilter({
        mode: "quarter",
        year: currentYear,
        month: currentMonth,
        quarter: currentQuarter,
      });
    } else if (preset === "year") {
      setTimeFilter({
        mode: "year",
        year: currentYear,
        month: currentMonth,
        quarter: currentQuarter,
      });
    } else {
      setTimeFilter({
        ...timeFilter,
        mode: preset,
      });
    }
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef} id="header-date-filter-container">
      {/* Floating Trigger Button in Header */}
      <button
        id="btn-header-date-filter"
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer select-none min-w-0 ${
          isOpen
            ? "bg-indigo-50 border-indigo-300 text-indigo-900 shadow-sm ring-2 ring-indigo-500/20"
            : !timeFilterMeta.isCurrentPeriod && timeFilter.mode !== "all"
            ? "bg-amber-50/90 hover:bg-amber-100/90 border-amber-200 text-amber-900 shadow-2xs"
            : "bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs"
        }`}
        title="Change date filter across all pages"
      >
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          <Calendar
            className={`w-3.5 h-3.5 shrink-0 ${
              isOpen
                ? "text-indigo-600"
                : !timeFilterMeta.isCurrentPeriod && timeFilter.mode !== "all"
                ? "text-amber-600"
                : "text-indigo-600"
            }`}
          />
          <span className="font-bold tracking-tight text-slate-900 text-[11px] sm:text-xs max-w-[70px] xs:max-w-[110px] sm:max-w-[160px] truncate min-w-0">
            {timeFilterMeta.shortLabel}
          </span>
        </div>

        {/* Expenses Count Pill */}
        <span className="hidden xs:inline-flex items-center px-1.5 py-0.2 rounded-md bg-slate-100 text-[9px] sm:text-[10px] font-mono font-medium text-slate-600 border border-slate-200 shrink-0">
          {timeFilteredExpenses.length}
        </span>

        <ChevronDown
          className={`w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 transition-transform duration-200 shrink-0 ${
            isOpen ? "rotate-180 text-indigo-600" : ""
          }`}
        />
      </button>

      {/* Floating Dropdown Overlay Panel */}
      {isOpen && (
        <div
          id="floating-date-filter-overlay"
          className="fixed inset-x-2 sm:inset-x-auto sm:right-0 md:left-1/2 md:-translate-x-1/2 top-14 sm:top-16 mt-1 sm:mt-2 w-auto sm:w-[520px] max-w-[calc(100vw-1rem)] max-h-[85vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 sm:p-5 z-50 animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-label="Date Range Filter"
        >
          {/* Header row in floating card */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
                <CalendarRange className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 tracking-tight">
                  Global Period & Date Filter
                </h4>
                <p className="text-[11px] text-slate-500">
                  Applies to Dashboard, Ledger, Budgets & Reports
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Close filter"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Presets Bar */}
          <div className="py-3">
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Quick Presets
              </span>
              {!timeFilterMeta.isCurrentPeriod && timeFilter.mode !== "all" && (
                <button
                  type="button"
                  onClick={resetTimeFilter}
                  className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset to Current Month</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
              {[
                { id: "today", label: "Today" },
                { id: "week", label: "Week" },
                { id: "month", label: "Month" },
                { id: "last30", label: "30 Days" },
                { id: "quarter", label: "Quarter" },
                { id: "year", label: "Year" },
                { id: "all", label: "All Time" },
                { id: "custom", label: "Custom" },
              ].map((p) => {
                const isActive = timeFilter.mode === p.id;
                return (
                  <button
                    key={p.id}
                    id={`quick-preset-${p.id}`}
                    type="button"
                    onClick={() => {
                      if (p.id === "custom") {
                        handleSelectMode("custom");
                      } else {
                        handleQuickPreset(p.id as any);
                      }
                    }}
                    className={`py-1.5 px-1 rounded-lg text-xs font-semibold transition-all text-center cursor-pointer ${
                      isActive
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100/80 hover:bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Granular Selector Modes */}
          <div className="pt-2 pb-3 border-t border-slate-100">
            {/* MONTH VIEW */}
            {timeFilter.mode === "month" && (
              <div className="space-y-3">
                {/* Year Navigation Bar */}
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() =>
                      setTimeFilter({ ...timeFilter, year: timeFilter.year - 1 })
                    }
                    className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                    title="Previous year"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {timeFilter.year}
                    </span>
                    {timeFilter.year === currentYear && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 font-bold">
                        Current Year
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setTimeFilter({ ...timeFilter, year: timeFilter.year + 1 })
                    }
                    className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                    title="Next year"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* 12-Month Interactive Grid */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {MONTH_NAMES.map((name, idx) => {
                    const isSelected =
                      timeFilter.month === idx && timeFilter.year === timeFilter.year;
                    const isCurrent =
                      currentMonth === idx && currentYear === timeFilter.year;

                    return (
                      <button
                        key={idx}
                        id={`month-grid-btn-${idx}`}
                        type="button"
                        onClick={() => {
                          setTimeFilter({
                            ...timeFilter,
                            mode: "month",
                            month: idx,
                          });
                        }}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : isCurrent
                            ? "bg-indigo-50/70 hover:bg-indigo-100 border-indigo-200 text-indigo-900 font-bold"
                            : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                        }`}
                      >
                        <span className="truncate">{MONTH_SHORT[idx]}</span>
                        {isCurrent && !isSelected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* QUARTER VIEW */}
            {timeFilter.mode === "quarter" && (
              <div className="space-y-3">
                {/* Year Navigation Bar */}
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() =>
                      setTimeFilter({ ...timeFilter, year: timeFilter.year - 1 })
                    }
                    className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-bold text-sm text-slate-900">
                    {timeFilter.year}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTimeFilter({ ...timeFilter, year: timeFilter.year + 1 })
                    }
                    className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* 4 Quarter Cards */}
                <div className="grid grid-cols-2 gap-2">
                  {QUARTERS.map(({ q, label, months }) => {
                    const isSelected = timeFilter.quarter === q;
                    const isCurrent =
                      currentQuarter === q && currentYear === timeFilter.year;

                    return (
                      <button
                        key={q}
                        id={`quarter-btn-${q}`}
                        type="button"
                        onClick={() => {
                          setTimeFilter({
                            ...timeFilter,
                            mode: "quarter",
                            quarter: q,
                          });
                        }}
                        className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : isCurrent
                            ? "bg-indigo-50 border-indigo-200 text-indigo-900"
                            : "bg-white hover:bg-slate-50 border-slate-200 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">{label}</span>
                          {isCurrent && (
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                                isSelected
                                  ? "bg-indigo-500 text-white"
                                  : "bg-indigo-100 text-indigo-700"
                              }`}
                            >
                              Current
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-1 ${
                            isSelected ? "text-indigo-100" : "text-slate-500"
                          }`}
                        >
                          {months}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* YEAR VIEW */}
            {timeFilter.mode === "year" && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {yearsToDisplay.map((yr) => {
                    const isSelected = timeFilter.year === yr;
                    const isCurrent = yr === currentYear;

                    return (
                      <button
                        key={yr}
                        id={`year-btn-${yr}`}
                        type="button"
                        onClick={() => {
                          setTimeFilter({
                            ...timeFilter,
                            mode: "year",
                            year: yr,
                          });
                        }}
                        className={`p-3 rounded-xl text-center border font-bold text-sm transition-all cursor-pointer ${
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : isCurrent
                            ? "bg-indigo-50 border-indigo-200 text-indigo-900"
                            : "bg-white hover:bg-slate-50 border-slate-200 text-slate-800"
                        }`}
                      >
                        <div>{yr}</div>
                        {isCurrent && (
                          <div
                            className={`text-[9px] uppercase font-semibold mt-0.5 ${
                              isSelected ? "text-indigo-200" : "text-indigo-600"
                            }`}
                          >
                            Current
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CUSTOM DATE RANGE PICKER */}
            {timeFilter.mode === "custom" && (
              <div className="space-y-3 bg-slate-50/70 p-3 rounded-xl border border-slate-200/80">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      From (Start Date)
                    </label>
                    <input
                      id="custom-filter-start-date"
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      To (End Date)
                    </label>
                    <input
                      id="custom-filter-end-date"
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 7);
                        setCustomStart(d.toISOString().split("T")[0]);
                        setCustomEnd(new Date().toISOString().split("T")[0]);
                      }}
                      className="text-[10px] font-semibold px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                    >
                      Last 7d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 30);
                        setCustomStart(d.toISOString().split("T")[0]);
                        setCustomEnd(new Date().toISOString().split("T")[0]);
                      }}
                      className="text-[10px] font-semibold px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                    >
                      Last 30d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 90);
                        setCustomStart(d.toISOString().split("T")[0]);
                        setCustomEnd(new Date().toISOString().split("T")[0]);
                      }}
                      className="text-[10px] font-semibold px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                    >
                      Last 90d
                    </button>
                  </div>

                  <button
                    id="btn-apply-custom-dates"
                    type="button"
                    onClick={handleApplyCustomRange}
                    className="w-full sm:w-auto px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer text-center"
                  >
                    Apply Range
                  </button>
                </div>
              </div>
            )}

            {/* PRESETS VIEW (TODAY / WEEK / 30 DAYS / ALL TIME) */}
            {(timeFilter.mode === "today" ||
              timeFilter.mode === "week" ||
              timeFilter.mode === "last30" ||
              timeFilter.mode === "all") && (
              <div className="bg-indigo-50/50 p-3 rounded-xl border border-indigo-100 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-indigo-950">
                    Active Mode: {timeFilterMeta.periodLabel}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {timeFilterMeta.dateRangeLabel}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Floating Dropdown Footer Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            {/* Active Range & Metrics preview */}
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {timeFilteredExpenses.length}{" "}
                {timeFilteredExpenses.length === 1 ? "expense" : "expenses"}
              </span>
              <span>&bull;</span>
              <span className="font-mono font-bold text-indigo-700">
                {formatCurrency(timeFilteredTotal)}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                id="btn-close-date-filter"
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full sm:w-auto px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
