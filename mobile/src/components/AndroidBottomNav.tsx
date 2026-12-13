import React from "react";
import {
  LayoutDashboard,
  Receipt,
  Repeat,
  PieChart,
  Users,
  Camera,
  Plus,
} from "lucide-react";
import { NavTab } from "./Navbar";
import { useExpenses } from "../context/ExpenseContext";
import { useGroupBudgetWarnings } from "./GroupShared";

interface AndroidBottomNavProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onOpenScanner: () => void;
  onOpenAddExpense: () => void;
}

export const AndroidBottomNav: React.FC<AndroidBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenScanner,
  onOpenAddExpense,
}) => {
  const { activeBudgetWarningsCount } = useExpenses();
  const groupWarnings = useGroupBudgetWarnings();

  const navItems: { id: NavTab; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: "dashboard", label: "Home", icon: LayoutDashboard },
    { id: "expenses", label: "Expenses", icon: Receipt },
    { id: "groups", label: "Groups", icon: Users },
    { id: "subscriptions", label: "Subs", icon: Repeat },
    { id: "budgets", label: "Budgets", icon: PieChart, badge: activeBudgetWarningsCount + groupWarnings },
  ];

  return (
    <>
      {/* Android Floating Action Buttons (FABs); hidden on Groups, which has its own add button */}
      <div className={activeTab === "groups" || activeTab === "sms" ? "hidden" : undefined}>
      <div className="fixed bottom-20 sm:bottom-22 right-3.5 sm:right-8 z-40 flex flex-col items-end gap-2.5 sm:gap-3 pointer-events-none">
        {/* Quick Camera Scanner FAB */}
        <button
          id="android-fab-scanner"
          onClick={() => {
            if (navigator.vibrate) {
              try {
                navigator.vibrate(15);
              } catch {
                // ignore
              }
            }
            onOpenScanner();
          }}
          className="pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-slate-900 text-white shadow-xl shadow-slate-900/20 flex items-center justify-center hover:bg-slate-800 active:scale-95 transition-all border border-slate-700/60 cursor-pointer group"
          title="Attach Receipt Photo"
          aria-label="Attach Receipt"
        >
          <Camera className="w-5 h-5 text-indigo-300 group-hover:scale-110 transition-transform" />
        </button>

        {/* Primary Add Expense FAB */}
        <button
          id="android-fab-add-expense"
          onClick={() => {
            if (navigator.vibrate) {
              try {
                navigator.vibrate(20);
              } catch {
                // ignore
              }
            }
            onOpenAddExpense();
          }}
          className="pointer-events-auto w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-indigo-600 text-white shadow-2xl shadow-indigo-600/40 flex items-center justify-center hover:bg-indigo-500 active:scale-95 transition-all cursor-pointer group border border-indigo-400/30"
          title="Add New Expense"
          aria-label="Add Expense"
        >
          <Plus className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.5] group-hover:rotate-90 transition-transform duration-200" />
        </button>
      </div>
      </div>

      {/* Android Material Design 3 Bottom Navigation Bar */}
      <nav
        id="android-bottom-navigation-bar"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom,0px)] select-none"
        aria-label="Android Bottom Navigation"
      >
        <div className="max-w-md md:max-w-2xl mx-auto flex items-center justify-around px-2 py-1.5 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                id={`android-nav-${item.id}`}
                onClick={() => {
                  if (navigator.vibrate) {
                    try {
                      navigator.vibrate(10);
                    } catch {
                      // ignore
                    }
                  }
                  setActiveTab(item.id);
                }}
                className="flex-1 flex flex-col items-center justify-center py-1 px-1 transition-colors relative group select-none min-h-[48px] cursor-pointer"
              >
                {/* Active Indicator Pill */}
                <div
                  className={`flex items-center justify-center px-4 sm:px-6 py-1 rounded-full transition-all duration-200 ${
                    isActive
                      ? "bg-indigo-100 text-indigo-900 shadow-xs ring-1 ring-indigo-200"
                      : "text-slate-500 hover:text-slate-900 group-hover:bg-slate-100 active:bg-slate-200"
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? "text-indigo-600 stroke-[2.5]" : "text-slate-500"}`} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute top-1 right-1/2 translate-x-4 w-4 h-4 bg-rose-500 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center shadow-xs">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-semibold mt-0.5 tracking-tight transition-colors ${
                    isActive ? "text-indigo-700 font-bold" : "text-slate-500"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
