import React, { useState, useEffect } from "react";
import {
  X,
  Check,
  Plus,
  Trash2,
  Upload,
  DollarSign,
  Tag,
  CreditCard,
  Store,
  FileText,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { budgetImpact } from "../budgets/budgetImpact";
import { Expense, CategoryType, PaymentMethod, LineItem } from "../types";
import { ConfirmModal } from "./ConfirmModal";

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialExpense?: Expense | null;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  initialExpense,
}) => {
  const {
    addExpense,
    updateExpense,
    deleteExpense,
    customTags,
    createCustomTag,
    categoriesList,
    paymentMethodsList,
    settings,
    formatCurrency,
    budgets,
    expenses,
  } = useExpenses();

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState<string>("");
  const [currency, setCurrency] = useState<string>(settings.defaultCurrency);
  const [originalAmount, setOriginalAmount] = useState<string>("");
  const [originalCurrency, setOriginalCurrency] = useState<string>(settings.defaultCurrency);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [category, setCategory] = useState<CategoryType>(categoriesList[0]?.name || "Food & Dining");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(paymentMethodsList[0] || "Credit Card");
  const [merchant, setMerchant] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [notes, setNotes] = useState("");
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [items, setItems] = useState<LineItem[]>([]);
  const [newTagInput, setNewTagInput] = useState("");

  // Initialize or reset form
  useEffect(() => {
    if (initialExpense) {
      setTitle(initialExpense.title);
      setAmount(initialExpense.amount.toString());
      setCurrency(initialExpense.currency || settings.defaultCurrency);
      setOriginalAmount(initialExpense.originalAmount ? initialExpense.originalAmount.toString() : "");
      setOriginalCurrency(initialExpense.originalCurrency || initialExpense.currency || settings.defaultCurrency);
      setDate(initialExpense.date);
      setCategory(initialExpense.category);
      setSelectedTags(initialExpense.tags || []);
      setPaymentMethod(initialExpense.paymentMethod || paymentMethodsList[0] || "Credit Card");
      setMerchant(initialExpense.merchant || "");
      setIsRecurring(Boolean(initialExpense.isRecurring));
      setNotes(initialExpense.notes || "");
      setReceiptImage(initialExpense.receiptImage);
      setItems(initialExpense.items || []);
    } else {
      setTitle("");
      setAmount("");
      setCurrency(settings.defaultCurrency);
      setOriginalAmount("");
      setOriginalCurrency(settings.defaultCurrency);
      setDate(new Date().toISOString().split("T")[0]);
      setCategory(categoriesList[0]?.name || "Food & Dining");
      setSelectedTags(["essentials"]);
      setPaymentMethod(paymentMethodsList[0] || "Credit Card");
      setMerchant("");
      setIsRecurring(false);
      setNotes("");
      setReceiptImage(undefined);
      setItems([]);
    }
  }, [initialExpense, isOpen, settings.defaultCurrency, categoriesList, paymentMethodsList]);

  const handleAddTag = (tagToAdd: string) => {
    const clean = tagToAdd.trim().toLowerCase().replace(/^#/, "");
    if (!clean) return;
    if (!selectedTags.includes(clean)) {
      setSelectedTags([...selectedTags, clean]);
      createCustomTag(clean);
    }
    setNewTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setSelectedTags(selectedTags.filter((t) => t !== tagToRemove));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setReceiptImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) return;

    const numOrigAmount = parseFloat(originalAmount);

    const payload = {
      title: title.trim() || `${merchant || category} Expense`,
      amount: numAmount,
      currency: currency || settings.defaultCurrency,
      originalAmount: !isNaN(numOrigAmount) && numOrigAmount > 0 ? numOrigAmount : undefined,
      originalCurrency: originalCurrency !== currency ? originalCurrency : undefined,
      date,
      category,
      tags: selectedTags,
      paymentMethod,
      merchant: merchant.trim() || undefined,
      isRecurring,
      notes: notes.trim() || undefined,
      receiptImage,
      items: items.filter((i) => i.name.trim().length > 0),
    };

    if (initialExpense) {
      updateExpense(initialExpense.id, payload);
    } else {
      addExpense(payload);
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div>
            <h2 className="font-bold text-slate-900 text-base">
              {initialExpense ? "Edit Expense" : "Record New Expense"}
            </h2>
            <p className="text-xs text-slate-500">Capture transaction amount, category, tags, and receipt</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 flex-1 text-xs">
          {/* Amount & Currency */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              >
                {settings.supportedCurrencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-8">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold font-mono text-base text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
              />
            </div>
          </div>

          {/* Title / Description */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Title / Description *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Weekly organic groceries, Electricity bill"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
            />
          </div>

          {/* Category & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              >
                {categoriesList.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Merchant & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Merchant / Store
              </label>
              <input
                type="text"
                placeholder="e.g. Trader Joe's, Uber, Amazon"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              >
                {paymentMethodsList.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom Tags Section */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Custom Categorization Tags
            </label>
            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1.5 min-h-[44px]">
              {Array.from(new Set(selectedTags)).map((tag, idx) => (
                <span
                  key={`selected-tag-${tag}-${idx}`}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="hover:text-rose-600 ml-0.5 text-xs font-bold"
                  >
                    &times;
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-1 flex-1 min-w-[130px]">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      handleAddTag(newTagInput);
                    }
                  }}
                  placeholder="+ Add new tag..."
                  className="w-full bg-transparent px-1.5 py-0.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Receipt Image Attachment */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Receipt Photo Attachment
            </label>
            <div className="flex items-center gap-3">
              {receiptImage ? (
                <div className="relative group">
                  <img
                    src={receiptImage}
                    alt="Receipt preview"
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => setReceiptImage(undefined)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center text-xs font-bold shadow-xs hover:bg-rose-600"
                  >
                    &times;
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/40 text-slate-600 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-indigo-600" />
                  <span className="font-semibold">Upload Photo/Receipt</span>
                  <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                </label>
              )}
              <span className="text-[11px] text-slate-400">
                Receipt images are stored locally on your device.
              </span>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Notes / Context
            </label>
            <textarea
              rows={2}
              placeholder="Additional details, tax deduction notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Budget warning before saving (uses data on the phone, so it also works offline) */}
          {(() => {
            const amt = parseFloat(amount);
            if (!(amt > 0)) return null;
            const hits = budgetImpact(budgets, expenses, { amount: amt, category, date, excludeId: initialExpense?.id }).filter((h) => h.state !== "ok");
            if (!hits.length) return null;
            const over = hits.some((h) => h.state === "over");
            return (
              <div
                id="expense-budget-warning"
                className={`rounded-xl border p-3 space-y-1 ${over ? "bg-rose-50 border-rose-200 text-rose-800" : "bg-amber-50 border-amber-200 text-amber-900"}`}
              >
                {hits.map((h) => (
                  <div key={h.category} className="text-xs">
                    <b>{h.state === "over" ? "Exceeded" : "Near limit"}: {h.category}</b> budget will be at {h.percentAfter}% (
                    {formatCurrency(h.spentAfter, currency)} of {formatCurrency(h.limit, currency)}).
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div>
              {initialExpense && (
                <button
                  type="button"
                  id="expense-modal-delete-btn"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Expense</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                id="expense-modal-submit-btn"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs shadow-indigo-200 transition-all flex items-center gap-1.5 text-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{initialExpense ? "Save Changes" : "Record Expense"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="Delete Expense"
        message={`Are you sure you want to delete "${initialExpense?.title}" (${formatCurrency(initialExpense?.amount || 0, initialExpense?.currency)})? This action cannot be undone.`}
        confirmLabel="Delete Expense"
        variant="danger"
        onConfirm={() => {
          if (initialExpense) {
            deleteExpense(initialExpense.id);
            setShowDeleteConfirm(false);
            onClose();
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
};
