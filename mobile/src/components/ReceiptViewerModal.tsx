import React from "react";
import { X, Receipt, Download, Calendar, DollarSign, Tag, Store, FileText } from "lucide-react";
import { Expense } from "../types";
import { useExpenses } from "../context/ExpenseContext";

interface ReceiptViewerModalProps {
  expense: Expense | null;
  onClose: () => void;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({ expense, onClose }) => {
  const { formatCurrency } = useExpenses();

  if (!expense || !expense.receiptImage) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">{expense.title} - Scanned Receipt</h3>
              <p className="text-xs text-slate-500">{expense.date} &bull; {expense.merchant || expense.category}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Image Preview */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center max-h-[380px]">
              <img
                src={expense.receiptImage}
                alt="Receipt Full"
                className="w-full h-full object-contain max-h-[380px]"
              />
            </div>

            {/* Metadata & Line Items */}
            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-500 font-medium">Total Amount:</span>
                  <span className="text-lg font-bold font-mono text-slate-900">
                    {formatCurrency(expense.amount, expense.currency)}
                  </span>
                </div>
                {expense.taxAmount ? (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Sales Tax:</span>
                    <span className="font-mono text-slate-700">
                      {formatCurrency(expense.taxAmount, expense.currency)}
                    </span>
                  </div>
                ) : null}
                {expense.tipAmount ? (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tip:</span>
                    <span className="font-mono text-slate-700">
                      {formatCurrency(expense.tipAmount, expense.currency)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-slate-500">Category:</span>
                  <span className="font-semibold text-slate-800">{expense.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment:</span>
                  <span className="text-slate-700">{expense.paymentMethod}</span>
                </div>
              </div>

              {/* Tags */}
              {expense.tags && expense.tags.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    Custom Tags
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {Array.from(new Set(expense.tags)).map((t, idx) => (
                      <span
                        key={`receipt-tag-${expense.id}-${t}-${idx}`}
                        className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Line items if extracted */}
              {expense.items && expense.items.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-3 bg-white max-h-40 overflow-y-auto space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    Extracted Items ({expense.items.length})
                  </span>
                  {expense.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-[11px] text-slate-600 border-b border-slate-50 pb-1">
                      <span className="truncate pr-2">{item.name}</span>
                      <span className="font-mono font-medium">
                        {formatCurrency(item.price, expense.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
