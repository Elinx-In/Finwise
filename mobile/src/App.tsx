import React, { useState, useEffect, useRef } from "react";
import { App as CapApp } from "@capacitor/app";
import { ExpenseProvider } from "./context/ExpenseContext";
import { SyncProvider, useSync } from "./sync/SyncContext";
import { OnboardingView } from "./components/OnboardingView";
import { Navbar, NavTab } from "./components/Navbar";
import { DashboardView } from "./components/DashboardView";
import { ExpensesView } from "./components/ExpensesView";
import { SubscriptionsView } from "./components/SubscriptionsView";
import { GroupsView } from "./components/GroupsView";
import { GroupsProvider } from "./groups/GroupsContext";
import { SmsProvider } from "./sms/SmsContext";
import { SmsInboxView } from "./components/SmsInboxView";
import { StatementsProvider } from "./statements/StatementsContext";
import { StatementsView } from "./components/StatementsView";
import { BudgetsView } from "./components/BudgetsView";
import { AdminSettingsView } from "./components/AdminSettingsView";
import { CameraScannerModal } from "./components/CameraScannerModal";
import { ExpenseModal } from "./components/ExpenseModal";
import { ReceiptViewerModal } from "./components/ReceiptViewerModal";
import { AndroidBottomNav } from "./components/AndroidBottomNav";
import { Expense } from "./types";

function AppGate() {
  const { profile } = useSync();
  return profile ? <MainApp /> : <OnboardingView />;
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewingReceiptExpense, setViewingReceiptExpense] = useState<Expense | null>(null);
  const [tagFilterForLedger, setTagFilterForLedger] = useState<string | null>(null);

  // Handle PWA shortcut actions from Android App Launcher
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const action = urlParams.get("action");
      if (action === "scan") {
        setIsScannerOpen(true);
      } else if (action === "add") {
        setEditingExpense(null);
        setIsExpenseModalOpen(true);
      }
    } catch {
      // ignore
    }
  }, []);

  // Handle Android Native Hardware Back Button & Browser History Back Button
  useEffect(() => {
    const handleBackAction = () => {
      if (isScannerOpen) {
        setIsScannerOpen(false);
        return true;
      }
      if (isExpenseModalOpen) {
        setIsExpenseModalOpen(false);
        setEditingExpense(null);
        return true;
      }
      if (viewingReceiptExpense) {
        setViewingReceiptExpense(null);
        return true;
      }
      if (activeTab !== "dashboard") {
        setActiveTab("dashboard");
        return true;
      }
      return false;
    };

    // Capacitor Native Android Back Button Listener
    let backListenerPromise: Promise<any> | null = null;
    try {
      backListenerPromise = CapApp.addListener("backButton", () => {
        const handled = handleBackAction();
        if (!handled) {
          void CapApp.minimizeApp();
        }
      });
    } catch (e) {
      console.warn("Capacitor App backButton listener init notice:", e);
    }

    // Web Browser PopState Listener
    const handlePopState = () => {
      handleBackAction();
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (backListenerPromise) {
        backListenerPromise.then((listener) => {
          if (listener && typeof listener.remove === "function") {
            listener.remove();
          }
        }).catch(() => {});
      }
    };
  }, [isScannerOpen, isExpenseModalOpen, viewingReceiptExpense, activeTab]);

  // Tab switcher with history state push for back button support
  const handleSelectTab = (tab: NavTab) => {
    if (tab !== activeTab) {
      try {
        window.history.pushState({ tab }, "", "");
      } catch {
        // ignore
      }
      setActiveTab(tab);
    }
  };

  const handleOpenAddExpense = () => {
    try {
      window.history.pushState({ modal: "addExpense" }, "", "");
    } catch {
      // ignore
    }
    setEditingExpense(null);
    setIsExpenseModalOpen(true);
  };

  const handleOpenEditExpense = (expense: Expense) => {
    try {
      window.history.pushState({ modal: "editExpense" }, "", "");
    } catch {
      // ignore
    }
    setEditingExpense(expense);
    setIsExpenseModalOpen(true);
  };

  const handleOpenScanner = () => {
    try {
      window.history.pushState({ modal: "scanner" }, "", "");
    } catch {
      // ignore
    }
    setIsScannerOpen(true);
  };

  const handleOpenReceiptViewer = (exp: Expense) => {
    try {
      window.history.pushState({ modal: "receipt" }, "", "");
    } catch {
      // ignore
    }
    setViewingReceiptExpense(exp);
  };

  const handleSelectTagFilter = (tag: string) => {
    setTagFilterForLedger(tag);
    handleSelectTab("expenses");
  };

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900 font-sans antialiased flex flex-col overflow-x-hidden w-full select-none md:select-auto">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        onOpenScanner={handleOpenScanner}
        onOpenAddExpense={handleOpenAddExpense}
      />

      {/* Main Page Body with Android Bottom Nav safe spacing */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 md:pb-8 overflow-x-hidden">
        {activeTab === "dashboard" && (
          <DashboardView
            setActiveTab={handleSelectTab}
            onOpenAddExpense={handleOpenAddExpense}
            onOpenScanner={handleOpenScanner}
            onSelectTagFilter={handleSelectTagFilter}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesView
            onOpenAddExpense={handleOpenAddExpense}
            onOpenEditExpense={handleOpenEditExpense}
            onOpenReceiptViewer={handleOpenReceiptViewer}
            initialTagFilter={tagFilterForLedger}
          />
        )}

        {activeTab === "groups" && <GroupsView />}

        {activeTab === "sms" && <SmsInboxView onEditExpense={handleOpenEditExpense} />}

        {activeTab === "statements" && <StatementsView />}

        {activeTab === "subscriptions" && <SubscriptionsView />}

        {activeTab === "budgets" && <BudgetsView />}

        {activeTab === "admin-settings" && <AdminSettingsView />}
      </main>

      {/* Android Material Design 3 Bottom Navigation Bar for Mobile */}
      <AndroidBottomNav
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        onOpenScanner={handleOpenScanner}
        onOpenAddExpense={handleOpenAddExpense}
      />

      {/* Modals */}
      <CameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
      />

      <ExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        initialExpense={editingExpense}
      />

      <ReceiptViewerModal
        expense={viewingReceiptExpense}
        onClose={() => setViewingReceiptExpense(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ExpenseProvider>
      <SyncProvider>
        <GroupsProvider>
          <SmsProvider>
            <StatementsProvider>
              <AppGate />
            </StatementsProvider>
          </SmsProvider>
        </GroupsProvider>
      </SyncProvider>
    </ExpenseProvider>
  );
}
