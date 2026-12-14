import React from "react";
import { Wallet, Camera, Plus, Settings, MessageSquare, FileText } from "lucide-react";
import { useSms } from "../sms/SmsContext";
import { useExpenses } from "../context/ExpenseContext";
import { HeaderDateFilter } from "./HeaderDateFilter";
import { SyncStatusChip } from "./SyncStatusChip";

export type NavTab = "dashboard" | "expenses" | "groups" | "subscriptions" | "budgets" | "sms" | "statements" | "admin-settings";

interface NavbarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onOpenAddExpense: () => void;
  onOpenScanner: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenAddExpense,
  onOpenScanner,
}) => {
  const { activeCurrency } = useExpenses();
  const { reviewCount } = useSms();

  return (
    <header
      id="android-top-app-bar"
      className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] pt-[env(safe-area-inset-top,0px)] select-none"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 w-full">
          {/* Left: App Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setActiveTab("dashboard")}
              className="flex items-center gap-2 cursor-pointer focus:outline-hidden"
            >
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shadow-indigo-200">
                <Wallet className="w-4 h-4 stroke-[2.2]" />
              </div>
              <div className="flex flex-col text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-base text-slate-900 tracking-tight leading-none">
                    FinWise
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/60 leading-tight">
                    {activeCurrency.code}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                  Personal & shared expenses
                </span>
              </div>
            </button>
          </div>

          {/* Right: Actions (Date Filter, Attach Receipt, Add Expense, Settings) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Global Date Filter Pill */}
            <HeaderDateFilter />

            {/* Quick Receipt Photo Camera Button */}
            <button
              id="btn-header-attach-receipt"
              onClick={onOpenScanner}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              title="Attach Receipt Photo"
            >
              <Camera className="w-4 h-4 text-indigo-600" />
              <span className="hidden md:inline">Receipt</span>
            </button>

            {/* Add Expense Quick Action Button */}
            <button
              id="btn-header-add-expense"
              onClick={onOpenAddExpense}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">Add Expense</span>
            </button>

            <button
              id="btn-header-sms"
              onClick={() => setActiveTab("sms")}
              className={`relative p-2 rounded-xl transition-colors cursor-pointer ${
                activeTab === "sms" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              }`}
              title="Bank SMS"
              aria-label="Bank SMS"
            >
              <MessageSquare className="w-4 h-4" />
              {reviewCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-amber-500 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center">
                  {reviewCount}
                </span>
              )}
            </button>

            <button
              id="btn-header-statements"
              onClick={() => setActiveTab("statements")}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                activeTab === "statements" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              }`}
              title="Bank statements"
              aria-label="Bank statements"
            >
              <FileText className="w-4 h-4" />
            </button>

            <SyncStatusChip onClick={() => setActiveTab("admin-settings")} />

            {/* Settings Tab Button */}
            <button
              onClick={() => setActiveTab("admin-settings")}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                activeTab === "admin-settings"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              }`}
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
