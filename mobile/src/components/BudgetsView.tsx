import React, { useState } from "react";
import {
  PieChart,
  Plus,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  Trash2,
  Edit2,
  X,
  Sparkles,
  DollarSign,
  Info,
  ChevronDown,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { BudgetLimit, CategoryType } from "../types";
import { CATEGORIES } from "../data/initialData";
import { ConfirmModal } from "./ConfirmModal";
import { GroupBudgetsCard } from "./GroupShared";

export const BudgetsView: React.FC = () => {
  const {
    budgets,
    budgetAlerts,
    addBudget,
    updateBudget,
    deleteBudget,
    timeFilterMeta,
    formatCurrency,
    activeCurrency,
  } = useExpenses();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetLimit | null>(null);
  const [budgetToDelete, setBudgetToDelete] = useState<{ id: string; category: string } | null>(null);

  const [category, setCategory] = useState<CategoryType | "TOTAL">("TOTAL");
  const [limitAmount, setLimitAmount] = useState<string>("");
  const [alertThresholdPercentage, setAlertThresholdPercentage] = useState<number>(80);

  // Compact expansion state
  const [expandedBudgetKeys, setExpandedBudgetKeys] = useState<Set<string>>(new Set());

  const toggleBudgetExpand = (key: string) => {
    setExpandedBudgetKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedBudgetKeys(new Set(budgetAlerts.map((b) => b.category)));
  };

  const collapseAll = () => {
    setExpandedBudgetKeys(new Set());
  };

  const now = new Date();
  const daysRemaining = (() => {
    if (timeFilterMeta.endDate) {
      const end = new Date(timeFilterMeta.endDate + "T23:59:59");
      const diffMs = end.getTime() - now.getTime();
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      return Math.max(1, days);
    }
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Math.max(1, daysInMonth - now.getDate() + 1);
  })();

  const handleOpenAdd = () => {
    setEditingBudget(null);
    setCategory("TOTAL");
    setLimitAmount("");
    setAlertThresholdPercentage(80);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (b: BudgetLimit) => {
    setEditingBudget(b);
    setCategory(b.category);
    setLimitAmount(b.limitAmount.toString());
    setAlertThresholdPercentage(b.alertThresholdPercentage);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(limitAmount);
    if (isNaN(num) || num <= 0) return;

    if (editingBudget) {
      updateBudget(editingBudget.id, {
        category,
        limitAmount: num,
        alertThresholdPercentage,
        notifyOnExceed: true,
      });
    } else {
      addBudget({
        category,
        limitAmount: num,
        alertThresholdPercentage,
        notifyOnExceed: true,
      });
    }

    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-28 animate-in fade-in duration-300">
      {/* Android Material 3 Budgets Header Banner */}
      <div
        id="android-budgets-page-header"
        className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-linear-to-br from-slate-900 via-slate-850 to-indigo-950 text-white shadow-xl border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-400/30">
              Budgets & Caps
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold text-slate-300 bg-white/10 border border-white/10 shrink-0">
              {budgetAlerts.length} limits defined
            </span>
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
            Budgets & Spending Limits
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            Active period: <strong className="text-white">{timeFilterMeta.periodLabel}</strong> &bull; Days remaining: <strong className="text-white font-mono">{daysRemaining}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl sm:rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-[11px] sm:text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>New Budget Limit</span>
          </button>
        </div>
      </div>

      {/* Compact & Expandable Budget Lines */}
      <div className="space-y-2">
        {budgetAlerts.map((b) => {
          const remaining = Math.max(0, b.limitAmount - b.spentAmount);
          const dailyAllowance = remaining / daysRemaining;
          const isExpanded = expandedBudgetKeys.has(b.category);
          const budgetItem = budgets.find((x) => x.category === b.category);

          return (
            <div
              key={b.category}
              className={`bg-white rounded-xl border transition-all duration-150 overflow-hidden shadow-2xs ${
                isExpanded
                  ? "border-indigo-300 ring-2 ring-indigo-50/50"
                  : b.isExceeded
                  ? "border-rose-300 bg-rose-50/10"
                  : b.isWarning
                  ? "border-amber-300 bg-amber-50/10"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              {/* Compact Line Row (Always Visible) */}
              <div
                onClick={() => toggleBudgetExpand(b.category)}
                className="px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 transition-colors select-none"
              >
                {/* Left Side: Icon, Category Name, Badges, Mini Progress */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                      b.isExceeded
                        ? "bg-rose-100 text-rose-700 border border-rose-200"
                        : b.isWarning
                        ? "bg-amber-100 text-amber-700 border border-amber-200"
                        : "bg-indigo-50 text-indigo-700 border border-indigo-100"
                    }`}
                  >
                    <PieChart className="w-4 h-4" />
                  </div>

                  <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[150px] sm:max-w-[220px]">
                      {b.category === "TOTAL" ? "Overall Monthly Spend" : b.category}
                    </span>

                    {b.category === "TOTAL" && (
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 uppercase shrink-0">
                        Master Cap
                      </span>
                    )}

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        b.isExceeded
                          ? "bg-rose-100 text-rose-800 border-rose-200"
                          : b.isWarning
                          ? "bg-amber-100 text-amber-800 border-amber-200"
                          : "bg-emerald-100 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {b.isExceeded ? "Exceeded" : b.isWarning ? "Near Limit" : "On Track"}
                    </span>

                    {/* Mini Progress Bar in Compact Line */}
                    <div className="hidden sm:flex items-center gap-2 shrink-0 w-32">
                      <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            b.isExceeded ? "bg-rose-500" : b.isWarning ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(100, b.percentage)}%` }}
                        />
                      </div>
                      <span className="font-mono font-semibold text-[11px] text-slate-500 w-8 text-right">
                        {Math.round(b.percentage)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Side: Amount & Expand Chevron */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                      {formatCurrency(b.spentAmount)}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono hidden xs:inline">
                      {" "}/ {formatCurrency(b.limitAmount)}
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

              {/* Expanded Details Panel */}
              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/60 p-3.5 sm:p-4 animate-in fade-in slide-in-from-top-1 duration-150 space-y-3.5">
                  {/* Full Progress Bar with percentage */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">
                        {timeFilterMeta.shortLabel} Utilization ({Math.round(b.percentage)}%)
                      </span>
                      <span className="text-slate-500 font-mono">
                        Alert threshold at {budgetItem?.alertThresholdPercentage || 80}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          b.isExceeded
                            ? "bg-rose-500"
                            : b.isWarning
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.min(100, b.percentage)}%` }}
                      />
                    </div>
                  </div>

                  {/* Grid Metrics Breakdown */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Spent in Period</span>
                      <div className="text-sm font-bold font-mono text-slate-900">{formatCurrency(b.spentAmount)}</div>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Period Limit</span>
                      <div className="text-sm font-bold font-mono text-slate-900">{formatCurrency(b.limitAmount)}</div>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">
                        {b.isExceeded ? "Amount Exceeded" : "Remaining Allowance"}
                      </span>
                      <div
                        className={`text-sm font-bold font-mono ${
                          b.isExceeded ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {b.isExceeded
                          ? `+${formatCurrency(b.spentAmount - b.limitAmount)}`
                          : formatCurrency(remaining)}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Safe Daily Pace</span>
                      <div className="text-sm font-bold font-mono text-slate-800">
                        {b.isExceeded ? "$0.00 / day" : `${formatCurrency(dailyAllowance)} / day`}
                      </div>
                      <div className="text-[10px] text-slate-400">{daysRemaining} days left in period</div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  {budgetItem && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(budgetItem);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Edit Limit</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBudgetToDelete({ id: budgetItem.id, category: b.category });
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Budget Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
              <h3 className="font-bold text-slate-900 text-base">
                {editingBudget ? "Edit Spending Limit" : "Create Budget Limit"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Budget Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-medium"
                >
                  <option value="TOTAL">Overall Monthly Spending Cap (Total)</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Monthly Limit Amount ({activeCurrency.symbol}) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold">{activeCurrency.symbol}</span>
                  <input
                    type="number"
                    step="1"
                    required
                    placeholder="e.g. 500"
                    value={limitAmount}
                    onChange={(e) => setLimitAmount(e.target.value)}
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-bold font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase">
                    Warning Alert Trigger
                  </label>
                  <span className="font-bold text-indigo-700">{alertThresholdPercentage}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="5"
                  value={alertThresholdPercentage}
                  onChange={(e) => setAlertThresholdPercentage(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  FinWise will display a warning banner when you reach {alertThresholdPercentage}% of your cap.
                </span>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs"
                >
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Budget Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(budgetToDelete)}
        title="Delete Budget Limit"
        message={
          budgetToDelete
            ? `Are you sure you want to delete the budget limit for ${budgetToDelete.category}?`
            : ""
        }
        confirmLabel="Delete Budget"
        variant="danger"
        onConfirm={() => {
          if (budgetToDelete) {
            deleteBudget(budgetToDelete.id);
            setBudgetToDelete(null);
          }
        }}
        onCancel={() => setBudgetToDelete(null)}
      />
      <GroupBudgetsCard />
    </div>
  );
};
