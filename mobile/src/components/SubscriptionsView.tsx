import React, { useState } from "react";
import {
  Repeat,
  Plus,
  Calendar,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Edit2,
  X,
  ExternalLink,
  Sparkles,
  Clock,
  Zap,
  ChevronDown,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { Subscription, BillingCycle, CategoryType, PaymentMethod } from "../types";
import { CATEGORIES } from "../data/initialData";
import { ConfirmModal } from "./ConfirmModal";
import { GroupSubscriptionsCard } from "./GroupShared";

export const SubscriptionsView: React.FC = () => {
  const {
    subscriptions,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    logSubscriptionRenewal,
    monthlySubscriptionCommitment,
    upcomingRenewals,
    customTags,
    formatCurrency,
    activeCurrency,
  } = useExpenses();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [subToDelete, setSubToDelete] = useState<Subscription | null>(null);

  // Form State
  const [name, setName] = useState("");
  const [amount, setAmount] = useState<string>("");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [category, setCategory] = useState<CategoryType>("Subscriptions");
  const [tags, setTags] = useState<string[]>(["streaming"]);
  const [nextRenewalDate, setNextRenewalDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Credit Card");
  const [autoLogExpense, setAutoLogExpense] = useState(true);
  const [reminderDaysBefore, setReminderDaysBefore] = useState(3);
  const [notes, setNotes] = useState("");
  const [newTagInput, setNewTagInput] = useState("");

  // Compact expansion state
  const [expandedSubIds, setExpandedSubIds] = useState<Set<string>>(new Set());

  const toggleSubExpand = (id: string) => {
    setExpandedSubIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedSubIds(new Set(subscriptions.map((s) => s.id)));
  };

  const collapseAll = () => {
    setExpandedSubIds(new Set());
  };

  const handleOpenAdd = () => {
    setEditingSub(null);
    setName("");
    setAmount("");
    setBillingCycle("monthly");
    setCategory("Subscriptions");
    setTags(["recurring"]);
    setNextRenewalDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]);
    setPaymentMethod("Credit Card");
    setAutoLogExpense(true);
    setReminderDaysBefore(3);
    setNotes("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (sub: Subscription) => {
    setEditingSub(sub);
    setName(sub.name);
    setAmount(sub.amount.toString());
    setBillingCycle(sub.billingCycle);
    setCategory(sub.category);
    setTags(sub.tags || []);
    setNextRenewalDate(sub.nextRenewalDate);
    setPaymentMethod(sub.paymentMethod || "Credit Card");
    setAutoLogExpense(sub.autoLogExpense);
    setReminderDaysBefore(sub.reminderDaysBefore);
    setNotes(sub.notes || "");
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!name.trim() || isNaN(numAmount) || numAmount <= 0) return;

    const payload = {
      name: name.trim(),
      amount: numAmount,
      billingCycle,
      category,
      tags,
      nextRenewalDate,
      paymentMethod,
      status: "active" as const,
      autoLogExpense,
      reminderDaysBefore,
      notes: notes.trim() || undefined,
    };

    if (editingSub) {
      updateSubscription(editingSub.id, payload);
    } else {
      addSubscription(payload);
    }

    setIsModalOpen(false);
  };

  const handleAddTag = (tagToAdd: string) => {
    const clean = tagToAdd.trim().toLowerCase().replace(/^#/, "");
    if (clean && !tags.includes(clean)) {
      setTags([...tags, clean]);
    }
    setNewTagInput("");
  };

  return (
    <div className="space-y-6 pb-28 animate-in fade-in duration-300">
      {/* Android Material 3 Subscriptions Header Banner */}
      <div
        id="android-subs-page-header"
        className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-linear-to-br from-slate-900 via-slate-850 to-indigo-950 text-white shadow-xl border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-400/30">
              Recurring Bills & Subs
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold text-slate-300 bg-white/10 border border-white/10 shrink-0">
              {subscriptions.length} active
            </span>
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
            Subscriptions & Bills
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            Monthly commitment: <strong className="text-white font-mono">{formatCurrency(monthlySubscriptionCommitment)}</strong> &bull; Annual: <strong className="text-white font-mono">{formatCurrency(monthlySubscriptionCommitment * 12)}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl sm:rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-[11px] sm:text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Add Subscription</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Monthly Commitment</span>
          <div className="text-2xl font-black font-mono text-slate-900">
            {formatCurrency(monthlySubscriptionCommitment)}
            <span className="text-xs text-slate-400 font-normal"> / mo</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Annual Projection</span>
          <div className="text-2xl font-black font-mono text-purple-700">
            {formatCurrency(monthlySubscriptionCommitment * 12)}
            <span className="text-xs text-slate-400 font-normal"> / year</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Upcoming in 30 Days</span>
          <div className="text-2xl font-black font-mono text-amber-600">
            {upcomingRenewals.length}
            <span className="text-xs text-slate-400 font-normal"> renewals</span>
          </div>
        </div>
      </div>

      {/* Compact & Expandable Subscriptions Lines */}
      <div className="space-y-2">
        {subscriptions.map((sub) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const renewal = new Date(sub.nextRenewalDate + "T00:00:00");
          const diffMs = renewal.getTime() - today.getTime();
          const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
          const isExpanded = expandedSubIds.has(sub.id);

          return (
            <div
              key={sub.id}
              className={`bg-white rounded-xl border transition-all duration-150 overflow-hidden shadow-2xs ${
                isExpanded ? "border-indigo-300 ring-2 ring-indigo-50/50" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              {/* Compact Line Row (Always Visible) */}
              <div
                onClick={() => toggleSubExpand(sub.id)}
                className="px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 transition-colors select-none"
              >
                {/* Left Side: Icon, Name, Cycle, Category, Badge */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-700 font-bold text-xs border border-purple-100 shrink-0">
                    {sub.name.charAt(0)}
                  </div>

                  <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[140px] sm:max-w-[220px]">
                      {sub.name}
                    </span>

                    <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-purple-50 text-purple-700 border border-purple-100 uppercase shrink-0">
                      {sub.billingCycle}
                    </span>

                    <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-600 shrink-0 hidden xs:inline">
                      {sub.category}
                    </span>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        daysRemaining <= 3
                          ? "bg-rose-100 text-rose-800 border-rose-200 animate-pulse"
                          : daysRemaining <= 7
                          ? "bg-amber-100 text-amber-800 border-amber-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {daysRemaining < 0
                        ? "Past Due"
                        : daysRemaining === 0
                        ? "Renews Today"
                        : `in ${daysRemaining}d`}
                    </span>
                  </div>
                </div>

                {/* Right Side: Amount, Quick Log Renewal, Chevron */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                      {formatCurrency(sub.amount)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal hidden sm:inline">
                      /{sub.billingCycle === "yearly" ? "yr" : "mo"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      logSubscriptionRenewal(sub.id);
                    }}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200 transition-colors cursor-pointer"
                    title="Log renewal transaction into expense ledger"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Log</span>
                  </button>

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
                    {/* Next Renewal & Cycle */}
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Next Billing Date</span>
                      <div className="font-mono font-bold text-slate-800">{sub.nextRenewalDate}</div>
                      <div className="text-[11px] text-slate-500">
                        {daysRemaining < 0 ? "Past due for renewal" : `${daysRemaining} days remaining`}
                      </div>
                    </div>

                    {/* Annualized Projection */}
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Annualized Cost</span>
                      <div className="font-mono font-bold text-purple-700">
                        {formatCurrency(sub.billingCycle === "yearly" ? sub.amount : sub.amount * 12)} / year
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Auto-log into ledger: <strong className="text-slate-700">{sub.autoLogExpense ? "Enabled" : "Manual"}</strong>
                      </div>
                    </div>

                    {/* Payment & Category */}
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Payment & Category</span>
                      <div className="font-medium text-slate-800">{sub.paymentMethod || "Credit Card"}</div>
                      <div className="text-[11px] text-slate-500">
                        Reminder notice: {sub.reminderDaysBefore} days before
                      </div>
                    </div>

                    {/* Notes & Description */}
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase">Notes & Info</span>
                      <div className="text-slate-700 text-xs italic line-clamp-2">
                        {sub.notes || "No notes recorded"}
                      </div>
                    </div>
                  </div>

                  {/* Tags */}
                  {sub.tags && sub.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-slate-400 mr-1">Tags:</span>
                      {Array.from(new Set(sub.tags)).map((t, idx) => (
                        <span
                          key={`sub-exp-tag-${sub.id}-${t}-${idx}`}
                          className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-white text-slate-700 border border-slate-200"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        logSubscriptionRenewal(sub.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Log Renewal to Ledger</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(sub);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSubToDelete(sub);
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
        })}
      </div>

      {/* Subscription Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
              <h3 className="font-bold text-slate-900 text-base">
                {editingSub ? "Edit Subscription" : "Add Recurring Subscription"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Service Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Netflix, Spotify, AWS"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Amount ({activeCurrency.symbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-bold font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Billing Cycle
                  </label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-medium"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly (3 months)</option>
                    <option value="yearly">Yearly (Annual)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Next Renewal Date
                  </label>
                  <input
                    type="date"
                    required
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-medium"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Custom Tags
                </label>
                <div className="p-2 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1.5 min-h-[38px]">
                  {Array.from(new Set(tags)).map((t, idx) => (
                    <span
                      key={`sub-edit-tag-${t}-${idx}`}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => setTags(tags.filter((x) => x !== t))}
                        className="ml-0.5 hover:text-rose-600"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    placeholder="+ Tag..."
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        handleAddTag(newTagInput);
                      }
                    }}
                    className="flex-1 bg-transparent px-1 py-0.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden min-w-[80px]"
                  />
                </div>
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
                  {editingSub ? "Update Subscription" : "Save Subscription"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Subscription Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(subToDelete)}
        title="Delete Subscription"
        message={
          subToDelete
            ? `Are you sure you want to delete "${subToDelete.name}" (${formatCurrency(subToDelete.amount, subToDelete.currency)}/${subToDelete.billingCycle})?`
            : ""
        }
        confirmLabel="Delete Subscription"
        variant="danger"
        onConfirm={() => {
          if (subToDelete) {
            deleteSubscription(subToDelete.id);
            setSubToDelete(null);
          }
        }}
        onCancel={() => setSubToDelete(null)}
      />
      <GroupSubscriptionsCard />
    </div>
  );
};
