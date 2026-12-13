import React, { useState } from "react";
import {
  Sparkles,
  Plus,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { CategoryType } from "../types";

export const QuickExpenseInput: React.FC = () => {
  const { addExpense, createCustomTag, formatCurrency, settings } = useExpenses();
  const [inputQuery, setInputQuery] = useState("");
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputQuery.trim();
    if (!query) return;

    // Fast local regex parser: extract amount ($XX.XX or XX.XX), tags (#tag), and text description
    const amountMatch = query.match(/\$?(\d+(?:\.\d{1,2})?)/);
    const amount = amountMatch ? parseFloat(amountMatch[1]) : 0;

    if (amount <= 0) {
      return;
    }

    // Extract tags
    const tagMatches = query.match(/#([\w-]+)/g);
    const tags = tagMatches
      ? tagMatches.map((t) => t.replace(/^#/, "").toLowerCase())
      : ["quick-entry"];

    // Clean title
    let title = query
      .replace(/#[\w-]+/g, "")
      .replace(/\$?(\d+(?:\.\d{1,2})?)/g, "")
      .trim();

    if (!title) {
      title = "Quick Expense";
    }

    // Auto-category heuristic
    let category: CategoryType = "Other";
    const lower = query.toLowerCase();
    if (/dinner|lunch|breakfast|coffee|cafe|food|restaurant|burger|pizza/i.test(lower)) {
      category = "Food & Dining";
    } else if (/groceries|supermarket|market|trader|whole foods/i.test(lower)) {
      category = "Groceries";
    } else if (/uber|lyft|gas|fuel|transit|parking|car/i.test(lower)) {
      category = "Transportation";
    } else if (/netflix|spotify|hulu|subscription|membership/i.test(lower)) {
      category = "Subscriptions";
    } else if (/shopping|amazon|target|clothes/i.test(lower)) {
      category = "Shopping";
    } else if (/electricity|power|utility|water|bill|internet|fiber/i.test(lower)) {
      category = "Utilities & Bills";
    } else if (/gym|pharmacy|doctor|medical|vitamins/i.test(lower)) {
      category = "Health & Medical";
    }

    // Add expense
    addExpense({
      title,
      amount,
      currency: settings.defaultCurrency,
      date: new Date().toISOString().split("T")[0],
      category,
      tags,
      paymentMethod: "Credit Card",
    });

    tags.forEach((t) => createCustomTag(t));

    setSuccessToast(`Logged "${title}" (${formatCurrency(amount)}) under ${category}`);
    setTimeout(() => setSuccessToast(null), 3500);
    setInputQuery("");
  };

  return (
    <div className="bg-gradient-to-r from-indigo-900/5 via-indigo-600/5 to-purple-600/5 rounded-2xl p-3.5 sm:p-4 border border-indigo-100 shadow-xs space-y-2">
      <form onSubmit={handleQuickAdd} className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-indigo-600">
            <Zap className="w-4 h-4 text-indigo-600" />
          </div>
          <input
            type="text"
            id="input-quick-expense"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder='Quick log expense: e.g. "$25 lunch at Chipotle #food" or "Coffee 4.50"'
            className="w-full pl-10 pr-24 py-2.5 rounded-xl border border-indigo-200/80 bg-white shadow-xs text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
          />
          <button
            type="submit"
            id="btn-parse-nlp-expense"
            disabled={!inputQuery.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Quick Log</span>
          </button>
        </div>
      </form>

      {successToast && (
        <div className="text-xs text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200 flex items-center gap-1.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}
    </div>
  );
};
