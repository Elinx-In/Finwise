import React, { useState, useMemo } from "react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  AlertTriangle,
  Repeat,
  Tag,
  PieChart as PieChartIcon,
  Receipt,
  ChevronRight,
  FileText,
  ChevronDown,
  BarChart3,
  ExternalLink,
  Plus,
  Camera,
  Users,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from "recharts";
import { useGroups, myTotals } from "../groups/GroupsContext";
import { useExpenses } from "../context/ExpenseContext";
import { NavTab } from "./Navbar";
import { CategoryType } from "../types";

interface DashboardViewProps {
  setActiveTab: (tab: NavTab) => void;
  onOpenAddExpense: () => void;
  onOpenScanner: () => void;
  onSelectTagFilter?: (tag: string) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const QUARTER_SHORT: Record<1 | 2 | 3 | 4, string> = {
  1: "Jan – Mar",
  2: "Apr – Jun",
  3: "Jul – Sep",
  4: "Oct – Dec",
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  setActiveTab,
  onOpenAddExpense,
  onOpenScanner,
  onSelectTagFilter,
}) => {
  const {
    expenses,
    categoriesList,
    budgetAlerts,
    activeBudgetWarningsCount,
    monthlySubscriptionCommitment,
    upcomingRenewals,
    logSubscriptionRenewal,
    formatCurrency,
    timeFilter,
    availableFilterYears,
    timeFilterMeta,
  } = useExpenses();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentQuarter = (Math.floor(currentMonth / 3) + 1) as 1 | 2 | 3 | 4;

  const availableYears = availableFilterYears;

  // Compact expansion state for Dashboard transactions
  const [expandedDashboardExpenseIds, setExpandedDashboardExpenseIds] = useState<Set<string>>(new Set());

  const toggleDashboardExpenseExpand = (id: string) => {
    setExpandedDashboardExpenseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAllDashboard = (ids: string[]) => {
    setExpandedDashboardExpenseIds(new Set(ids));
  };

  const collapseAllDashboard = () => {
    setExpandedDashboardExpenseIds(new Set());
  };

  // Compute period boundaries & labels based on global timeFilter
  const periodMeta = useMemo(() => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

    if (timeFilter.mode === "month") {
      const daysInSelectedMonth = new Date(
        timeFilter.year,
        timeFilter.month + 1,
        0
      ).getDate();
      const monthNum = timeFilter.month + 1;
      const startDate = `${timeFilter.year}-${pad(monthNum)}-01`;
      const endDate = `${timeFilter.year}-${pad(monthNum)}-${pad(daysInSelectedMonth)}`;

      const prevDate = new Date(timeFilter.year, timeFilter.month - 1, 1);
      const prevYear = prevDate.getFullYear();
      const prevMonth = prevDate.getMonth();
      const prevDays = new Date(prevYear, prevMonth + 1, 0).getDate();
      const prevStartDate = `${prevYear}-${pad(prevMonth + 1)}-01`;
      const prevEndDate = `${prevYear}-${pad(prevMonth + 1)}-${pad(prevDays)}`;

      return {
        startDate,
        endDate,
        prevStartDate,
        prevEndDate,
        periodLabel: `${MONTH_NAMES[timeFilter.month]} ${timeFilter.year}`,
        dateRangeLabel: `${MONTH_SHORT[timeFilter.month]} 1 – ${MONTH_SHORT[timeFilter.month]} ${daysInSelectedMonth}, ${timeFilter.year}`,
        prevPeriodLabel: `vs ${MONTH_SHORT[prevMonth]} ${prevYear}`,
        daysInPeriod: daysInSelectedMonth,
        budgetMultiplier: 1,
        isCurrentPeriod:
          timeFilter.year === currentYear && timeFilter.month === currentMonth,
      };
    }

    if (timeFilter.mode === "quarter") {
      const startMonth = (timeFilter.quarter - 1) * 3;
      const endMonth = startMonth + 2;
      const daysInEndMonth = new Date(
        timeFilter.year,
        endMonth + 1,
        0
      ).getDate();

      const startDate = `${timeFilter.year}-${pad(startMonth + 1)}-01`;
      const endDate = `${timeFilter.year}-${pad(endMonth + 1)}-${pad(daysInEndMonth)}`;

      let prevQ = (timeFilter.quarter - 1) as 1 | 2 | 3 | 4;
      let prevYr = timeFilter.year;
      if (timeFilter.quarter === 1) {
        prevQ = 4;
        prevYr = timeFilter.year - 1;
      }
      const prevStartMonth = (prevQ - 1) * 3;
      const prevEndMonth = prevStartMonth + 2;
      const prevDaysInEnd = new Date(prevYr, prevEndMonth + 1, 0).getDate();
      const prevStartDate = `${prevYr}-${pad(prevStartMonth + 1)}-01`;
      const prevEndDate = `${prevYr}-${pad(prevEndMonth + 1)}-${pad(prevDaysInEnd)}`;

      return {
        startDate,
        endDate,
        prevStartDate,
        prevEndDate,
        periodLabel: `Q${timeFilter.quarter} ${timeFilter.year} (${QUARTER_SHORT[timeFilter.quarter]})`,
        dateRangeLabel: `${MONTH_SHORT[startMonth]} 1 – ${MONTH_SHORT[endMonth]} ${daysInEndMonth}, ${timeFilter.year}`,
        prevPeriodLabel: `vs Q${prevQ} ${prevYr}`,
        daysInPeriod: 91,
        budgetMultiplier: 3,
        isCurrentPeriod:
          timeFilter.year === currentYear &&
          timeFilter.quarter === currentQuarter,
      };
    }

    if (timeFilter.mode === "year") {
      const startDate = `${timeFilter.year}-01-01`;
      const endDate = `${timeFilter.year}-12-31`;
      const prevStartDate = `${timeFilter.year - 1}-01-01`;
      const prevEndDate = `${timeFilter.year - 1}-12-31`;

      return {
        startDate,
        endDate,
        prevStartDate,
        prevEndDate,
        periodLabel: `Year ${timeFilter.year}`,
        dateRangeLabel: `Jan 1 – Dec 31, ${timeFilter.year}`,
        prevPeriodLabel: `vs ${timeFilter.year - 1}`,
        daysInPeriod: 365,
        budgetMultiplier: 12,
        isCurrentPeriod: timeFilter.year === currentYear,
      };
    }

    if (timeFilter.mode === "today") {
      const todayStr = now.toISOString().split("T")[0];
      const yest = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const yestStr = yest.toISOString().split("T")[0];
      return {
        startDate: todayStr,
        endDate: todayStr,
        prevStartDate: yestStr,
        prevEndDate: yestStr,
        periodLabel: "Today",
        dateRangeLabel: todayStr,
        prevPeriodLabel: "vs Yesterday",
        daysInPeriod: 1,
        budgetMultiplier: 1 / 30,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "week") {
      const dayOfWeek = now.getDay();
      const distToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - distToMon);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      const startStr = startOfWeek.toISOString().split("T")[0];
      const endStr = endOfWeek.toISOString().split("T")[0];

      const prevStart = new Date(startOfWeek);
      prevStart.setDate(prevStart.getDate() - 7);
      const prevEnd = new Date(endOfWeek);
      prevEnd.setDate(prevEnd.getDate() - 7);

      return {
        startDate: startStr,
        endDate: endStr,
        prevStartDate: prevStart.toISOString().split("T")[0],
        prevEndDate: prevEnd.toISOString().split("T")[0],
        periodLabel: "This Week",
        dateRangeLabel: `${MONTH_SHORT[startOfWeek.getMonth()]} ${startOfWeek.getDate()} – ${MONTH_SHORT[endOfWeek.getMonth()]} ${endOfWeek.getDate()}, ${endOfWeek.getFullYear()}`,
        prevPeriodLabel: "vs Last Week",
        daysInPeriod: 7,
        budgetMultiplier: 7 / 30,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "last30") {
      const thirtyAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const startStr = thirtyAgo.toISOString().split("T")[0];
      const todayStr = now.toISOString().split("T")[0];

      const sixtyAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      const prevStart = sixtyAgo.toISOString().split("T")[0];

      return {
        startDate: startStr,
        endDate: todayStr,
        prevStartDate: prevStart,
        prevEndDate: startStr,
        periodLabel: "Last 30 Days",
        dateRangeLabel: `${MONTH_SHORT[thirtyAgo.getMonth()]} ${thirtyAgo.getDate()} – Today`,
        prevPeriodLabel: "vs Prior 30 Days",
        daysInPeriod: 30,
        budgetMultiplier: 1,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "custom") {
      const s = timeFilter.customStartDate || "1970-01-01";
      const e = timeFilter.customEndDate || "2099-12-31";
      return {
        startDate: s,
        endDate: e,
        prevStartDate: "1970-01-01",
        prevEndDate: "1970-01-01",
        periodLabel: "Custom Range",
        dateRangeLabel: `${s} → ${e}`,
        prevPeriodLabel: "Custom",
        daysInPeriod: 30,
        budgetMultiplier: 1,
        isCurrentPeriod: false,
      };
    }

    // All Time
    return {
      startDate: "1970-01-01",
      endDate: "2099-12-31",
      prevStartDate: "1970-01-01",
      prevEndDate: "1970-01-01",
      periodLabel: "All-Time Overview",
      dateRangeLabel: "Full recorded history",
      prevPeriodLabel: "All records",
      daysInPeriod: 365,
      budgetMultiplier: 12,
      isCurrentPeriod: false,
    };
  }, [timeFilter, currentYear, currentMonth, currentQuarter, now]);

  // Filtered expenses for active period
  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => e.date >= periodMeta.startDate && e.date <= periodMeta.endDate)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, periodMeta.startDate, periodMeta.endDate]);

  // Period total spend
  const periodTotal = useMemo(() => {
    return filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [filteredExpenses]);

  // Previous comparative period total
  const prevPeriodTotal = useMemo(() => {
    if (timeFilter.mode === "all") return 0;
    return expenses
      .filter(
        (e) =>
          e.date >= periodMeta.prevStartDate && e.date <= periodMeta.prevEndDate
      )
      .reduce((sum, e) => sum + e.amount, 0);
  }, [expenses, periodMeta.prevStartDate, periodMeta.prevEndDate, timeFilter.mode]);

  // Period-over-period change percentage
  const periodOverPeriodChange = useMemo(() => {
    if (prevPeriodTotal === 0) return 0;
    return Math.round(((periodTotal - prevPeriodTotal) / prevPeriodTotal) * 100);
  }, [periodTotal, prevPeriodTotal]);

  // Spending velocity (daily or monthly average)
  const velocityMetric = useMemo(() => {
    if (timeFilter.mode === "month") {
      const daysCount = periodMeta.isCurrentPeriod
        ? Math.max(1, now.getDate())
        : periodMeta.daysInPeriod;
      const avg = periodTotal / daysCount;
      return {
        amount: avg,
        unit: "/ day",
        label: "Daily Average",
        projection: periodMeta.isCurrentPeriod
          ? `Projected month-end: ${formatCurrency(avg * periodMeta.daysInPeriod)}`
          : `Full month total: ${formatCurrency(periodTotal)}`,
      };
    }
    if (timeFilter.mode === "quarter") {
      const monthsCount = periodMeta.isCurrentPeriod
        ? Math.max(1, (currentMonth % 3) + 1)
        : 3;
      const monthlyAvg = periodTotal / monthsCount;
      return {
        amount: monthlyAvg,
        unit: "/ mo",
        label: "Monthly Average in Qtr",
        projection: `Daily burn rate: ${formatCurrency(periodTotal / (monthsCount * 30))}/day`,
      };
    }
    if (timeFilter.mode === "year") {
      const monthsCount = periodMeta.isCurrentPeriod
        ? Math.max(1, currentMonth + 1)
        : 12;
      const monthlyAvg = periodTotal / monthsCount;
      return {
        amount: monthlyAvg,
        unit: "/ mo",
        label: "Monthly Average in Year",
        projection: `Annualized estimate: ${formatCurrency(monthlyAvg * 12)}`,
      };
    }
    return {
      amount: periodTotal / Math.max(1, availableYears.length),
      unit: "/ yr",
      label: "Annual Average",
      projection: `${filteredExpenses.length} total transactions recorded`,
    };
  }, [
    timeFilter.mode,
    periodMeta,
    periodTotal,
    now,
    currentMonth,
    availableYears.length,
    filteredExpenses.length,
  ]);

  // Budget comparison scaled for period
  const totalBudgetConfig = budgetAlerts.find((b) => b.category === "TOTAL");
  const scaledBudgetLimit = totalBudgetConfig
    ? totalBudgetConfig.limitAmount * periodMeta.budgetMultiplier
    : 0;
  const budgetHeadroom = scaledBudgetLimit - periodTotal;
  const budgetPct = scaledBudgetLimit > 0 ? (periodTotal / scaledBudgetLimit) * 100 : 0;

  // Category color mapping lookup
  const categoryColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    categoriesList.forEach((c) => {
      map[c.name] = c.color;
      map[c.id] = c.color;
    });
    return map;
  }, [categoriesList]);

  // Active categories present in the filtered period
  const activeCategoriesInPeriod = useMemo(() => {
    const catMap: Record<string, { name: string; color: string; total: number }> = {};
    filteredExpenses.forEach((exp) => {
      const cat = exp.category || "Other";
      if (!catMap[cat]) {
        catMap[cat] = {
          name: cat,
          color: categoryColorMap[cat] || "#94a3b8",
          total: 0,
        };
      }
      catMap[cat].total += exp.amount;
    });
    return Object.values(catMap).sort((a, b) => b.total - a.total);
  }, [filteredExpenses, categoryColorMap]);

  // Visual Spending Trend Chart Dataset with Category Breakdown
  const trendChartData = useMemo(() => {
    if (timeFilter.mode === "month") {
      const daysCount = periodMeta.daysInPeriod;
      const dailyMap: Record<number, { total: number; categories: Record<string, number> }> = {};
      for (let d = 1; d <= daysCount; d++) {
        dailyMap[d] = { total: 0, categories: {} };
      }
      filteredExpenses.forEach((exp) => {
        const d = parseInt(exp.date.slice(8, 10), 10);
        if (!isNaN(d) && dailyMap[d] !== undefined) {
          dailyMap[d].total += exp.amount;
          const cat = exp.category || "Other";
          dailyMap[d].categories[cat] = (dailyMap[d].categories[cat] || 0) + exp.amount;
        }
      });
      return Object.entries(dailyMap).map(([dayStr, data]) => {
        const row: any = {
          label: `${MONTH_NAMES[timeFilter.month]} ${dayStr}, ${timeFilter.year}`,
          shortLabel: `${dayStr}`,
          amount: Number(data.total.toFixed(2)),
          totalAmount: Number(data.total.toFixed(2)),
          categoryBreakdown: Object.entries(data.categories).map(([cat, amt]) => ({
            category: cat,
            amount: Number(amt.toFixed(2)),
            color: categoryColorMap[cat] || "#94a3b8",
          })),
        };
        Object.entries(data.categories).forEach(([cat, amt]) => {
          row[cat] = Number(amt.toFixed(2));
        });
        return row;
      });
    }

    if (timeFilter.mode === "quarter") {
      const startMonth = (timeFilter.quarter - 1) * 3;
      const months = [startMonth, startMonth + 1, startMonth + 2];
      const monthMap: Record<number, { total: number; categories: Record<string, number> }> = {};
      months.forEach((m) => {
        monthMap[m] = { total: 0, categories: {} };
      });
      filteredExpenses.forEach((exp) => {
        const m = parseInt(exp.date.slice(5, 7), 10) - 1;
        if (monthMap[m] !== undefined) {
          monthMap[m].total += exp.amount;
          const cat = exp.category || "Other";
          monthMap[m].categories[cat] = (monthMap[m].categories[cat] || 0) + exp.amount;
        }
      });
      return months.map((m) => {
        const data = monthMap[m] || { total: 0, categories: {} };
        const row: any = {
          label: `${MONTH_NAMES[m]} ${timeFilter.year}`,
          shortLabel: MONTH_SHORT[m],
          amount: Number(data.total.toFixed(2)),
          totalAmount: Number(data.total.toFixed(2)),
          categoryBreakdown: Object.entries(data.categories).map(([cat, amt]) => ({
            category: cat,
            amount: Number(amt.toFixed(2)),
            color: categoryColorMap[cat] || "#94a3b8",
          })),
        };
        Object.entries(data.categories).forEach(([cat, amt]) => {
          row[cat] = Number(amt.toFixed(2));
        });
        return row;
      });
    }

    if (timeFilter.mode === "year") {
      const monthMap: Record<number, { total: number; categories: Record<string, number> }> = {};
      for (let m = 0; m < 12; m++) {
        monthMap[m] = { total: 0, categories: {} };
      }
      filteredExpenses.forEach((exp) => {
        const m = parseInt(exp.date.slice(5, 7), 10) - 1;
        if (monthMap[m] !== undefined) {
          monthMap[m].total += exp.amount;
          const cat = exp.category || "Other";
          monthMap[m].categories[cat] = (monthMap[m].categories[cat] || 0) + exp.amount;
        }
      });
      return Array.from({ length: 12 }, (_, m) => {
        const data = monthMap[m] || { total: 0, categories: {} };
        const row: any = {
          label: `${MONTH_NAMES[m]} ${timeFilter.year}`,
          shortLabel: MONTH_SHORT[m],
          amount: Number(data.total.toFixed(2)),
          totalAmount: Number(data.total.toFixed(2)),
          categoryBreakdown: Object.entries(data.categories).map(([cat, amt]) => ({
            category: cat,
            amount: Number(amt.toFixed(2)),
            color: categoryColorMap[cat] || "#94a3b8",
          })),
        };
        Object.entries(data.categories).forEach(([cat, amt]) => {
          row[cat] = Number(amt.toFixed(2));
        });
        return row;
      });
    }

    // All-time: Group by year
    const yrMap: Record<number, { total: number; categories: Record<string, number> }> = {};
    availableYears.forEach((yr) => {
      yrMap[yr] = { total: 0, categories: {} };
    });
    filteredExpenses.forEach((exp) => {
      const yr = parseInt(exp.date.slice(0, 4), 10);
      if (!isNaN(yr) && yrMap[yr] !== undefined) {
        yrMap[yr].total += exp.amount;
        const cat = exp.category || "Other";
        yrMap[yr].categories[cat] = (yrMap[yr].categories[cat] || 0) + exp.amount;
      }
    });
    return availableYears
      .sort((a, b) => a - b)
      .map((yr) => {
        const data = yrMap[yr] || { total: 0, categories: {} };
        const row: any = {
          label: `Year ${yr}`,
          shortLabel: `${yr}`,
          amount: Number(data.total.toFixed(2)),
          totalAmount: Number(data.total.toFixed(2)),
          categoryBreakdown: Object.entries(data.categories).map(([cat, amt]) => ({
            category: cat,
            amount: Number(amt.toFixed(2)),
            color: categoryColorMap[cat] || "#94a3b8",
          })),
        };
        Object.entries(data.categories).forEach(([cat, amt]) => {
          row[cat] = Number(amt.toFixed(2));
        });
        return row;
      });
  }, [timeFilter, periodMeta, filteredExpenses, availableYears, categoryColorMap]);

  // Category breakdown for filtered period
  const filteredCategorySpending = useMemo(() => {
    const map: Record<string, { amount: number; count: number }> = {};
    filteredExpenses.forEach((exp) => {
      if (!map[exp.category]) {
        map[exp.category] = { amount: 0, count: 0 };
      }
      map[exp.category].amount += exp.amount;
      map[exp.category].count += 1;
    });

    return Object.entries(map)
      .map(([catName, data]) => {
        const catConfig = categoriesList.find((c) => c.name === catName);
        return {
          category: catName as CategoryType,
          amount: data.amount,
          count: data.count,
          percentage: periodTotal > 0 ? (data.amount / periodTotal) * 100 : 0,
          color: catConfig?.color || "#94a3b8",
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses, periodTotal, categoriesList]);

  // Tag spending breakdown for filtered period
  const filteredTagSpending = useMemo(() => {
    const map: Record<string, { amount: number; count: number }> = {};
    filteredExpenses.forEach((exp) => {
      const tags = exp.tags && exp.tags.length > 0 ? exp.tags : ["untagged"];
      tags.forEach((tag) => {
        const clean = tag.trim().toLowerCase();
        if (!map[clean]) {
          map[clean] = { amount: 0, count: 0 };
        }
        map[clean].amount += exp.amount;
        map[clean].count += 1;
      });
    });

    return Object.entries(map)
      .map(([tag, data]) => ({
        tag,
        amount: data.amount,
        count: data.count,
        percentage: periodTotal > 0 ? (data.amount / periodTotal) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses, periodTotal]);

  const { details: groupDetails, myUserId } = useGroups();
  const groupLines = Object.entries(myTotals(groupDetails, myUserId)).filter(
    ([, v]) => Math.abs(v) >= 0.01,
  );

  return (
    <div className="space-y-4 pb-28 animate-in fade-in duration-300">
      {/* Home summary card */}
      <div
        id="android-dashboard-page-header"
        className="p-4 sm:p-6 rounded-3xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-lg shadow-indigo-600/20"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-indigo-100">
            Spent · {timeFilterMeta.periodLabel}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15">
            {filteredExpenses.length} transactions
          </span>
        </div>
        <div className="text-3xl font-extrabold tracking-tight mt-1">
          {formatCurrency(periodTotal)}
        </div>
        {scaledBudgetLimit > 0 ? (
          <>
            <div className="h-2 rounded-full bg-white/20 mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full ${budgetPct > 100 ? "bg-rose-400" : budgetPct >= 80 ? "bg-amber-300" : "bg-emerald-300"}`}
                style={{ width: `${Math.min(100, budgetPct)}%` }}
              />
            </div>
            <div className="text-[11px] text-indigo-100 mt-1.5">
              {Math.round(budgetPct)}% of {formatCurrency(scaledBudgetLimit)}{" "}
              budget ·{" "}
              {budgetHeadroom >= 0
                ? `${formatCurrency(budgetHeadroom)} left`
                : `${formatCurrency(-budgetHeadroom)} over`}
            </div>
          </>
        ) : (
          <button
            onClick={() => setActiveTab("budgets")}
            className="text-[11px] text-indigo-100 underline mt-2 cursor-pointer"
          >
            Set a monthly budget
          </button>
        )}
        <div className="flex gap-2 mt-4">
          <button
            onClick={onOpenAddExpense}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white text-indigo-700 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add expense
          </button>
          <button
            onClick={onOpenScanner}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Scan bill
          </button>
          <button
            onClick={() => setActiveTab("groups")}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            <Users className="w-4 h-4" /> Groups
          </button>
        </div>
      </div>

      <button
        id="btn-home-statements"
        onClick={() => setActiveTab("statements")}
        className="w-full flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 text-left cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-slate-900">Bank statements</div>
          <div className="text-[11px] text-slate-500">Upload PDF or Excel statements for a monthly report</div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400" />
      </button>

      {groupLines.length > 0 && (
        <button
          onClick={() => setActiveTab("groups")}
          className="w-full flex items-center justify-between bg-white border border-slate-200 rounded-2xl px-4 py-3 text-left cursor-pointer"
        >
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Groups
            </div>
            <div className="flex flex-wrap gap-x-3 text-sm font-bold">
              {groupLines.map(([cur, v]) => (
                <span
                  key={cur}
                  className={v > 0 ? "text-emerald-700" : "text-rose-700"}
                >
                  {v > 0 ? "You are owed" : "You owe"}{" "}
                  {formatCurrency(Math.abs(v), cur)}
                </span>
              ))}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      )}

      {/* Critical Budget Alert Banners */}
      {activeBudgetWarningsCount > 0 && (
        <div
          id="dashboard-budget-alerts"
          className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700 shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-amber-900 text-sm">
                  {activeBudgetWarningsCount} Active Budget Limit Alert
                  {activeBudgetWarningsCount > 1 ? "s" : ""}
                </h4>
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-amber-800">
                  {budgetAlerts
                    .filter((b) => b.isExceeded || b.isWarning)
                    .map((alert, idx) => (
                      <span
                        key={`budget-alert-${alert.category}-${idx}`}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold border ${
                          alert.isExceeded
                            ? "bg-rose-100 text-rose-800 border-rose-200"
                            : "bg-amber-100 text-amber-900 border-amber-300"
                        }`}
                      >
                        <span>{alert.category}</span>
                        <span className="font-mono">
                          {Math.round(alert.percentage)}% ({formatCurrency(alert.spentAmount)} / {formatCurrency(alert.limitAmount)})
                        </span>
                      </span>
                    ))}
                </div>
              </div>
            </div>

            <button
              id="dashboard-manage-budgets-link"
              onClick={() => setActiveTab("budgets")}
              className="text-xs font-bold text-amber-900 hover:text-amber-950 underline flex items-center gap-1 shrink-0 mt-1 cursor-pointer"
            >
              <span>Manage Budgets</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* KPI Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Period Spend Card */}
        <div
          id="kpi-period-spend-card"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {timeFilter.mode === "month"
                ? "Monthly Spend"
                : timeFilter.mode === "quarter"
                ? "Quarterly Spend"
                : timeFilter.mode === "year"
                ? "Annual Spend"
                : "Total Spend"}
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">
              {formatCurrency(periodTotal)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {timeFilter.mode !== "all" ? (
              <>
                {periodOverPeriodChange >= 0 ? (
                  <span className="inline-flex items-center font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                    <TrendingUp className="w-3 h-3 mr-0.5" />
                    +{periodOverPeriodChange}%
                  </span>
                ) : (
                  <span className="inline-flex items-center font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                    <TrendingDown className="w-3 h-3 mr-0.5" />
                    {periodOverPeriodChange}%
                  </span>
                )}
                <span className="text-slate-500 truncate">
                  {periodMeta.prevPeriodLabel} ({formatCurrency(prevPeriodTotal)})
                </span>
              </>
            ) : (
              <span className="text-slate-500 font-medium">Across all records</span>
            )}
          </div>
        </div>

        {/* Velocity Card (Daily or Monthly Average) */}
        <div
          id="kpi-spending-velocity-card"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {velocityMetric.label}
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">
              {formatCurrency(velocityMetric.amount)}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {velocityMetric.unit}
            </span>
          </div>
          <p className="text-xs text-slate-500 truncate">{velocityMetric.projection}</p>
        </div>

        {/* Subscriptions Run-rate */}
        <div
          id="kpi-subscriptions-card"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Active Subscriptions
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Repeat className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">
              {formatCurrency(monthlySubscriptionCommitment)}
            </span>
            <span className="text-xs text-slate-400 font-medium">/ mo</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {formatCurrency(monthlySubscriptionCommitment * 12)} / year
            </span>
            <button
              id="kpi-view-subs-btn"
              onClick={() => setActiveTab("subscriptions")}
              className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
            >
              View list &rarr;
            </button>
          </div>
        </div>

        {/* Budget Headroom Scaled for Period */}
        <div
          id="kpi-budget-headroom-card"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {timeFilter.mode === "month"
                ? "Monthly Budget"
                : timeFilter.mode === "quarter"
                ? "Quarterly Budget"
                : timeFilter.mode === "year"
                ? "Annual Budget"
                : "Budget Cap"}
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600">
              <PieChartIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">
              {scaledBudgetLimit > 0
                ? formatCurrency(Math.max(0, budgetHeadroom))
                : "N/A"}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {budgetHeadroom >= 0 ? "headroom" : "over budget"}
            </span>
          </div>
          {scaledBudgetLimit > 0 && (
            <div className="space-y-1">
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    budgetPct >= 100
                      ? "bg-rose-500"
                      : budgetPct >= 80
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min(100, budgetPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>{Math.round(budgetPct)}% spent</span>
                <span>Cap: {formatCurrency(scaledBudgetLimit)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Spending Visual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Time-Filtered Spending Trend Chart */}
        <div
          id="dashboard-trend-chart-panel"
          className="lg:col-span-8 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  {timeFilter.mode === "month"
                    ? `Daily Spending (${periodMeta.periodLabel})`
                    : timeFilter.mode === "quarter"
                    ? `Quarterly Progression (${periodMeta.periodLabel})`
                    : timeFilter.mode === "year"
                    ? `Monthly Trajectory (${periodMeta.periodLabel})`
                    : "All-Time Annual Progression"}
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                {timeFilter.mode === "month"
                  ? "Day-by-day expense logs throughout this month"
                  : timeFilter.mode === "quarter"
                  ? "Month-by-month spending in this quarter"
                  : timeFilter.mode === "year"
                  ? "12-month spending distribution across the year"
                  : "Historical expenditure breakdown"}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="text-xs font-bold text-slate-500">
                Category Breakdown
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            {trendChartData.length > 0 && periodTotal > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trendChartData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f1f5f9"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tickLine={false}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    tickFormatter={(val) => `$${val}`}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const data = payload[0]?.payload;
                      if (!data) return null;
                      const total = data.totalAmount ?? data.amount ?? 0;
                      const breakdowns: any[] = data.categoryBreakdown || [];

                      return (
                        <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-xl border border-slate-700/60 text-xs min-w-[210px] space-y-2 z-50">
                          <div className="flex items-center justify-between border-b border-slate-700/60 pb-1.5">
                            <span className="font-semibold text-slate-200">{data.label || label}</span>
                            <span className="font-bold text-white text-sm">{formatCurrency(total)}</span>
                          </div>
                          {breakdowns.length > 0 ? (
                            <div className="space-y-1.5 pt-0.5">
                              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                Category Breakdown
                              </div>
                              {breakdowns.map((b, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-3 text-[11px]">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-xs"
                                      style={{ backgroundColor: b.color }}
                                    />
                                    <span className="text-slate-300 truncate max-w-[120px]">{b.category}</span>
                                  </div>
                                  <div className="font-semibold text-slate-100 flex items-center gap-1">
                                    <span>{formatCurrency(b.amount)}</span>
                                    {total > 0 && (
                                      <span className="text-[10px] text-slate-400 font-normal">
                                        ({Math.round((b.amount / total) * 100)}%)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-slate-400 text-[11px]">No categorical spending logged</div>
                          )}
                        </div>
                      );
                    }}
                  />
                  {activeCategoriesInPeriod.length > 0 ? (
                    activeCategoriesInPeriod.map((cat, idx) => (
                      <Bar
                        key={cat.name}
                        dataKey={cat.name}
                        stackId="spending"
                        fill={cat.color}
                        name={cat.name}
                        radius={idx === activeCategoriesInPeriod.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                        maxBarSize={timeFilter.mode === "month" ? 22 : 44}
                      />
                    ))
                  ) : (
                    <Bar
                      dataKey="amount"
                      fill="#6366f1"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={timeFilter.mode === "month" ? 24 : 48}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                No expense logs recorded in this period.
              </div>
            )}
          </div>

          {/* Color Code Category Legend Strip */}
          {activeCategoriesInPeriod.length > 0 && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                Categories:
              </span>
              {activeCategoriesInPeriod.map((cat) => (
                <div
                  key={cat.name}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{cat.name}</span>
                  <span className="text-[10px] text-slate-500 font-bold ml-0.5">
                    ({formatCurrency(cat.total)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category Breakdown Donut */}
        <div
          id="dashboard-category-donut-panel"
          className="lg:col-span-4 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3 flex flex-col justify-between"
        >
          <div>
            <h3 className="font-bold text-slate-900 text-base">Category Breakdown</h3>
            <p className="text-xs text-slate-500">
              Distribution for {periodMeta.periodLabel}
            </p>
          </div>

          <div className="h-48 w-full relative flex items-center justify-center">
            {filteredCategorySpending.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={filteredCategorySpending}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={75}
                      paddingAngle={3}
                      dataKey="amount"
                    >
                      {filteredCategorySpending.map((entry, index) => (
                        <Cell key={`donut-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [
                        formatCurrency(Number(val)),
                        "Spent",
                      ]}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "none",
                        borderRadius: "12px",
                        color: "#fff",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center metric */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    Total
                  </span>
                  <span className="text-sm font-black font-mono text-slate-900">
                    {formatCurrency(periodTotal)}
                  </span>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400 italic">
                No expenses to categorize in this period.
              </div>
            )}
          </div>

          {/* Top categories legend */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            {filteredCategorySpending.slice(0, 4).map((cat) => (
              <div
                key={`cat-legend-${cat.category}`}
                className="flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="font-medium text-slate-700 truncate max-w-[120px]">
                    {cat.category}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <span className="font-bold text-slate-900">
                    {formatCurrency(cat.amount)}
                  </span>
                  <span className="text-slate-400 text-[10px]">
                    ({Math.round(cat.percentage)}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Custom Tags Matrix & Upcoming Subscriptions Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Custom Tags Spending Matrix */}
        <div
          id="dashboard-tags-matrix-panel"
          className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  Custom Tags Analytics
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Granular spending breakdown for {periodMeta.periodLabel}
              </p>
            </div>
            <button
              id="dashboard-filter-ledger-link"
              onClick={() => setActiveTab("expenses")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              Filter in Ledger &rarr;
            </button>
          </div>

          <div className="space-y-3">
            {filteredTagSpending.length > 0 ? (
              filteredTagSpending.slice(0, 6).map((item, idx) => (
                <div
                  key={`dashboard-tag-${item.tag}-${idx}`}
                  onClick={() => onSelectTagFilter && onSelectTagFilter(item.tag)}
                  className="group p-2.5 rounded-xl hover:bg-indigo-50/40 border border-slate-100 hover:border-indigo-100 transition-all cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                        #{item.tag}
                      </span>
                      <span className="text-slate-400 text-[11px]">
                        {item.count} transaction{item.count > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-bold text-slate-900">
                        {formatCurrency(item.amount)}
                      </span>
                      <span className="text-slate-400 text-[11px] w-10 text-right">
                        {Math.round(item.percentage)}%
                      </span>
                    </div>
                  </div>
                  {/* Visual bar */}
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all"
                      style={{ width: `${Math.min(100, item.percentage * 2)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic py-4">
                No tagged transactions in this time period.
              </p>
            )}
          </div>
        </div>

        {/* Upcoming Renewals & Receipt Attachment Banner */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Subscriptions widget */}
          <div
            id="dashboard-upcoming-renewals-panel"
            className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Upcoming Renewals
                </h3>
              </div>
              <button
                id="dashboard-manage-subs-btn"
                onClick={() => setActiveTab("subscriptions")}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                Manage &rarr;
              </button>
            </div>

            {upcomingRenewals.length > 0 ? (
              <div className="space-y-2.5">
                {upcomingRenewals
                  .slice(0, 3)
                  .map(({ subscription, daysRemaining, formattedDate }) => (
                    <div
                      key={`renewal-${subscription.id}`}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {subscription.name}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              daysRemaining <= 3
                                ? "bg-rose-100 text-rose-800 border border-rose-200"
                                : daysRemaining <= 7
                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {daysRemaining === 0
                              ? "Today"
                              : `in ${daysRemaining}d`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                          Due: {formattedDate} &bull; {subscription.billingCycle}
                        </p>
                      </div>

                      <div className="text-right flex items-center gap-2">
                        <span className="font-bold font-mono text-slate-900">
                          {formatCurrency(subscription.amount)}
                        </span>
                        <button
                          onClick={() =>
                            logSubscriptionRenewal(subscription.id)
                          }
                          className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold border border-indigo-200 transition-colors cursor-pointer"
                          title="Log this renewal as paid"
                        >
                          Log
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic py-2">
                No renewals due in the next 30 days.
              </p>
            )}
          </div>

          {/* Quick Action Banner for Receipt Attachment */}
          <div className="bg-gradient-to-r from-emerald-500 to-teal-600 rounded-2xl p-4 text-white shadow-xs flex items-center justify-between">
            <div className="space-y-0.5">
              <h4 className="font-bold text-sm flex items-center gap-1.5">
                <Receipt className="w-4 h-4" />
                <span>Paper or Digital Receipt?</span>
              </h4>
              <p className="text-xs text-emerald-50">
                Attach receipt photos directly to your offline expenses
              </p>
            </div>
            <button
              id="dashboard-scan-receipt-cta"
              onClick={onOpenScanner}
              className="px-3.5 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-bold shadow-xs transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              Attach Photo
            </button>
          </div>
        </div>
      </div>

      {/* Period Transactions Snapshot */}
      <div
        id="dashboard-period-transactions-panel"
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-slate-900 text-base">
              Transactions in {periodMeta.periodLabel}
            </h3>
            <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              {filteredExpenses.length} items &bull; {formatCurrency(periodTotal)}
            </span>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {filteredExpenses.length > 0 && (
              <div className="hidden xs:flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={() => expandAllDashboard(filteredExpenses.slice(0, 8).map((e) => e.id))}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Expand All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={collapseAllDashboard}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Collapse All
                </button>
              </div>
            )}

            <button
              id="dashboard-view-ledger-cta"
              onClick={() => setActiveTab("expenses")}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
            >
              <span>View Full Ledger</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {filteredExpenses.length > 0 ? (
          <div className="space-y-2">
            {filteredExpenses.slice(0, 8).map((exp) => {
              const isExpanded = expandedDashboardExpenseIds.has(exp.id);
              return (
                <div
                  key={`dashboard-period-exp-${exp.id}`}
                  className={`bg-white rounded-xl border transition-all duration-150 overflow-hidden shadow-2xs ${
                    isExpanded
                      ? "border-indigo-300 ring-2 ring-indigo-50/50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {/* Compact Single Line Row */}
                  <div
                    onClick={() => toggleDashboardExpenseExpand(exp.id)}
                    className="px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 transition-colors select-none text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-xs shrink-0 border border-slate-200/60">
                        {exp.merchant ? exp.merchant.charAt(0) : exp.title.charAt(0)}
                      </div>

                      <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                        <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[140px] sm:max-w-[220px]">
                          {exp.title}
                        </span>

                        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-600 shrink-0">
                          {exp.category}
                        </span>

                        <span className="text-[11px] text-slate-400 font-mono shrink-0 hidden xs:inline">
                          {exp.date}
                        </span>

                        {exp.receiptImage && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 shrink-0">
                            Receipt
                          </span>
                        )}

                        {exp.tags && exp.tags.length > 0 && (
                          <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50/80 px-1.5 py-0.5 rounded shrink-0 hidden sm:inline">
                            #{exp.tags[0]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                          {formatCurrency(exp.amount)}
                        </span>
                        <span className="text-[11px] text-slate-400 block hidden xs:block">
                          {exp.paymentMethod}
                        </span>
                      </div>

                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 transition-transform duration-200 ${
                          isExpanded ? "rotate-180 text-indigo-600 bg-indigo-50" : ""
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  {/* Expanded Detail Panel */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/60 p-3.5 sm:p-4 animate-in fade-in slide-in-from-top-1 duration-150 space-y-3 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Merchant</span>
                          <span className="font-semibold text-slate-800">{exp.merchant || "Not specified"}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Date</span>
                          <span className="font-semibold font-mono text-slate-800">{exp.date}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Payment Method</span>
                          <span className="font-semibold text-slate-800">{exp.paymentMethod}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Category</span>
                          <span className="font-semibold text-slate-800">{exp.category}</span>
                        </div>
                      </div>

                      {exp.notes && (
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200/80 text-slate-700">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Notes</span>
                          <p className="text-xs leading-relaxed">{exp.notes}</p>
                        </div>
                      )}

                      {exp.tags && exp.tags.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Tags:</span>
                          {exp.tags.map((t) => (
                            <span
                              key={t}
                              className="text-[11px] font-semibold px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md border border-indigo-100"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-end pt-2 border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab("expenses");
                          }}
                          className="flex items-center gap-1.5 text-indigo-600 hover:text-indigo-800 font-bold text-xs cursor-pointer"
                        >
                          <span>Manage in Expenses Ledger</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400">
            No expenses found for {periodMeta.periodLabel}. Use the Add Expense button above to record your transactions!
          </div>
        )}
      </div>
    </div>
  );
};
