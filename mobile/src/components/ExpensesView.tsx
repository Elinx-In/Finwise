import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Download,
  Plus,
  Trash2,
  Edit2,
  Receipt,
  FileText,
  ChevronDown,
  X,
  RotateCcw,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { Expense } from "../types";
import { CATEGORIES } from "../data/initialData";
import { QuickExpenseInput } from "./QuickExpenseInput";
import { ConfirmModal } from "./ConfirmModal";

interface ExpensesViewProps {
  onOpenAddExpense: () => void;
  onOpenEditExpense: (expense: Expense) => void;
  onOpenReceiptViewer: (expense: Expense) => void;
  initialTagFilter?: string | null;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  onOpenAddExpense,
  onOpenEditExpense,
  onOpenReceiptViewer,
  initialTagFilter,
}) => {
  const {
    timeFilteredExpenses,
    deleteExpense,
    customTags,
    formatCurrency,
    exportExpensesCSV,
  } = useExpenses();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedTag, setSelectedTag] = useState<string>(initialTagFilter || "ALL");
  const [sortBy, setSortBy] = useState<"DATE_DESC" | "DATE_ASC" | "AMOUNT_DESC" | "AMOUNT_ASC">("DATE_DESC");

  const [expandedExpenseIds, setExpandedExpenseIds] = useState<Set<string>>(new Set());
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  const toggleExpenseExpand = (id: string) => {
    setExpandedExpenseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const expandAll = () => {
    setExpandedExpenseIds(new Set(filteredExpenses.map((e) => e.id)));
  };

  const collapseAll = () => {
    setExpandedExpenseIds(new Set());
  };

  useEffect(() => {
    if (initialTagFilter) {
      setSelectedTag(initialTagFilter);
    }
  }, [initialTagFilter]);

  const filteredExpenses = useMemo(() => {
    return timeFilteredExpenses
      .filter((exp) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesTitle = exp.title.toLowerCase().includes(q);
          const matchesMerchant = exp.merchant?.toLowerCase().includes(q);
          const matchesNotes = exp.notes?.toLowerCase().includes(q);
          const matchesTags = exp.tags?.some((t) => t.toLowerCase().includes(q));
          if (!matchesTitle && !matchesMerchant && !matchesNotes && !matchesTags) {
            return false;
          }
        }

        if (selectedCategory !== "ALL" && exp.category !== selectedCategory) {
          return false;
        }

        if (selectedTag !== "ALL") {
          const hasTag = exp.tags?.some((t) => t.toLowerCase() === selectedTag.toLowerCase());
          if (!hasTag) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "DATE_DESC") return b.date.localeCompare(a.date);
        if (sortBy === "DATE_ASC") return a.date.localeCompare(b.date);
        if (sortBy === "AMOUNT_DESC") return b.amount - a.amount;
        if (sortBy === "AMOUNT_ASC") return a.amount - b.amount;
        return 0;
      });
  }, [
    timeFilteredExpenses,
    searchQuery,
    selectedCategory,
    selectedTag,
    sortBy,
  ]);

  const totalFilteredAmount = useMemo(() => {
    return filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [filteredExpenses]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
    setSelectedTag("ALL");
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedCategory !== "ALL" ||
    selectedTag !== "ALL";

  return (
    <div className="space-y-6 pb-28 animate-in fade-in duration-300">
      {/* Top Natural Language Phrase Expense Logger */}
      <QuickExpenseInput />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Expenses Ledger
          </h2>
          <span className="font-mono text-[11px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            {filteredExpenses.length} items &bull; {formatCurrency(totalFilteredAmount)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 self-start sm:self-auto flex-wrap">
          {filteredExpenses.length > 0 && (
            <div className="hidden xs:flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={expandAll}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Expand All
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          )}

          <button
            onClick={() => exportExpensesCSV()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200 shadow-xs transition-colors cursor-pointer"
            title="Download CSV export"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Export CSV</span>
          </button>

          <button
            onClick={onOpenAddExpense}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs shadow-indigo-200 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          {/* Search Input */}
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search expenses, tags, stores, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-900"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Category Filter */}
            <div className="flex-1 xs:flex-initial min-w-[120px]">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Tag Filter */}
            <div className="flex-1 xs:flex-initial min-w-[110px]">
              <select
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Tags</option>
                {customTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Order Selector */}
            <div className="flex-1 xs:flex-initial min-w-[130px]">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="DATE_DESC">Newest First</option>
                <option value="DATE_ASC">Oldest First</option>
                <option value="AMOUNT_DESC">Highest Amount</option>
                <option value="AMOUNT_ASC">Lowest Amount</option>
              </select>
            </div>

            {/* Clear All Filters Button */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="p-2 text-xs rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 transition-colors cursor-pointer"
                title="Reset active ledger filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Expense List */}
      <div className="space-y-2">
        {filteredExpenses.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Receipt className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-800 text-sm">No expenses found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No transactions match your active filters.
            </p>
            <button
              onClick={onOpenAddExpense}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 shadow-xs transition-all cursor-pointer"
            >
              Add Expense
            </button>
          </div>
        ) : (
          filteredExpenses.map((expense) => {
            const isExpanded = expandedExpenseIds.has(expense.id);

            return (
              <div
                key={expense.id}
                className={`group bg-white rounded-xl border transition-all duration-150 overflow-hidden shadow-2xs ${
                  isExpanded ? "border-indigo-300 ring-2 ring-indigo-50/50" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                {/* Compact Line Row */}
                <div
                  onClick={() => toggleExpenseExpand(expense.id)}
                  className="px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 transition-colors select-none"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>

                    <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[150px] sm:max-w-[240px] md:max-w-[320px]">
                        {expense.title}
                      </span>

                      {expense.category && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-600 shrink-0">
                          {expense.category}
                        </span>
                      )}

                      <span className="text-[11px] font-mono text-slate-400 shrink-0 hidden md:inline">
                        {expense.date}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {expense.receiptImage && (
                      <span
                        title="Receipt attached"
                        className="p-1 rounded-md bg-indigo-50 text-indigo-600"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </span>
                    )}

                    <div className="text-right">
                      <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                        {formatCurrency(expense.amount, expense.currency)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        id={`btn-quick-edit-${expense.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenEditExpense(expense);
                        }}
                        title="Edit expense"
                        className="p-1 rounded-md hover:bg-slate-200 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        id={`btn-quick-delete-${expense.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpenseToDelete(expense);
                        }}
                        title="Delete expense"
                        className="p-1 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
                  <div className="border-t border-slate-100 bg-slate-50/60 p-3.5 sm:p-4 animate-in fade-in slide-in-from-top-1 duration-150 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase">Transaction Date</span>
                        <div className="font-mono font-medium text-slate-800">{expense.date}</div>
                        {expense.merchant && (
                          <div className="text-slate-500 text-[11px]">Merchant: <strong className="text-slate-700">{expense.merchant}</strong></div>
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase">Payment Details</span>
                        <div className="font-medium text-slate-800">{expense.paymentMethod || "Standard Payment"}</div>
                        {expense.originalAmount && (
                          <div className="text-[11px] text-slate-500 font-mono">
                            Orig: {expense.originalAmount} {expense.originalCurrency}
                          </div>
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase">Category</span>
                        <div className="font-medium text-slate-800">{expense.category || "Unassigned"}</div>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase">Notes & Details</span>
                        <div className="text-slate-700 text-xs italic line-clamp-2">
                          {expense.notes || "No notes recorded"}
                        </div>
                        {expense.taxAmount && (
                          <div className="text-[11px] text-slate-500 font-mono">
                            Tax/VAT: {formatCurrency(expense.taxAmount)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Tags List */}
                    {expense.tags && expense.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-slate-400 mr-1">Tags:</span>
                        {expense.tags.map((t) => (
                          <button
                            key={`tag-${expense.id}-${t}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTag(t);
                            }}
                            className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-white text-indigo-700 border border-slate-200 hover:border-indigo-300 transition-colors cursor-pointer"
                          >
                            #{t}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Actions Bar & Receipt Viewer */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 flex-wrap gap-2">
                      <div>
                        {expense.receiptImage && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenReceiptViewer(expense);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>View Full Receipt</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEditExpense(expense);
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          id={`btn-delete-exp-${expense.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpenseToDelete(expense);
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Delete Expense Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(expenseToDelete)}
        title="Delete Expense"
        message={
          expenseToDelete
            ? `Are you sure you want to delete "${expenseToDelete.title}" (${formatCurrency(expenseToDelete.amount, expenseToDelete.currency)})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Expense"
        variant="danger"
        onConfirm={() => {
          if (expenseToDelete) {
            deleteExpense(expenseToDelete.id);
            setExpenseToDelete(null);
          }
        }}
        onCancel={() => setExpenseToDelete(null)}
      />
    </div>
  );
};
