import React, { useState } from "react";
import {
  Settings as SettingsIcon,
  Globe,
  DollarSign,
  Layers,
  CreditCard,
  Plus,
  Trash2,
  Check,
  RotateCcw,
  HardDriveDownload,
  Upload,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { CurrencyConfig } from "../types";
import { ConfirmModal } from "./ConfirmModal";
import { AccountSyncCard } from "./AccountSyncCard";

export const AdminSettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetSettings,
    exportDataJSON,
    importDataJSON,
    exportExpensesCSV,
    resetToSampleData,
    expenses,
    subscriptions,
    budgets,
  } = useExpenses();

  const [activeTab, setActiveTab] = useState<"general" | "backup" | "categories" | "currencies" | "payment">("general");

  const [newCurrencyCode, setNewCurrencyCode] = useState("");
  const [newCurrencySymbol, setNewCurrencySymbol] = useState("");
  const [newCurrencyName, setNewCurrencyName] = useState("");
  const [newCurrencyRate, setNewCurrencyRate] = useState("1.0");

  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState("#6366f1");

  const [newPaymentMethod, setNewPaymentMethod] = useState("");

  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackNotice(msg);
    setTimeout(() => setFeedbackNotice(null), 3500);
  };

  const handleAddCurrency = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCurrencyCode.trim().toUpperCase();
    if (!code || !newCurrencySymbol.trim()) return;

    if (settings.supportedCurrencies.some((c) => c.code === code)) {
      showFeedback("This currency code is already registered.");
      return;
    }

    const newCurr: CurrencyConfig = {
      code,
      symbol: newCurrencySymbol.trim(),
      name: newCurrencyName.trim() || `${code} Currency`,
      exchangeRateToUSD: parseFloat(newCurrencyRate) || 1.0,
    };

    updateSettings({
      supportedCurrencies: [...settings.supportedCurrencies, newCurr],
    });

    setNewCurrencyCode("");
    setNewCurrencySymbol("");
    setNewCurrencyName("");
    setNewCurrencyRate("1.0");
    showFeedback(`Added currency ${code}`);
  };

  const handleRemoveCurrency = (code: string) => {
    if (code === settings.defaultCurrency) {
      showFeedback("Cannot remove the active base currency.");
      return;
    }
    updateSettings({
      supportedCurrencies: settings.supportedCurrencies.filter((c) => c.code !== code),
    });
    showFeedback(`Removed currency ${code}`);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;

    if (settings.customCategories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      showFeedback("This category already exists.");
      return;
    }

    const newCat = {
      id: name,
      name,
      color: newCategoryColor,
      bgLight: `${newCategoryColor}15`,
      icon: "Tag",
    };

    updateSettings({
      customCategories: [...settings.customCategories, newCat],
    });

    setNewCategoryName("");
    showFeedback(`Added custom category "${name}"`);
  };

  const handleRemoveCategory = (catId: string) => {
    if (settings.customCategories.length <= 1) {
      showFeedback("You must keep at least one category.");
      return;
    }
    updateSettings({
      customCategories: settings.customCategories.filter((c) => c.id !== catId),
    });
    showFeedback("Category removed");
  };

  const handleAddPaymentMethod = (e: React.FormEvent) => {
    e.preventDefault();
    const pm = newPaymentMethod.trim();
    if (!pm) return;
    if (settings.customPaymentMethods.includes(pm)) {
      showFeedback("This payment method is already in the list.");
      return;
    }
    updateSettings({
      customPaymentMethods: [...settings.customPaymentMethods, pm],
    });
    setNewPaymentMethod("");
    showFeedback(`Added payment method "${pm}"`);
  };

  const handleRemovePaymentMethod = (pm: string) => {
    if (settings.customPaymentMethods.length <= 1) {
      showFeedback("You must keep at least one payment method.");
      return;
    }
    updateSettings({
      customPaymentMethods: settings.customPaymentMethods.filter((m) => m !== pm),
    });
    showFeedback("Payment method removed");
  };

  const handleImportJSONFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = importDataJSON(content);
        if (success) {
          showFeedback("Successfully restored backup data!");
        } else {
          showFeedback("Failed to import: Invalid JSON backup file format.");
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 pb-28 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">App Settings & Local Data</h2>
            <p className="text-xs text-slate-500">
              Manage base currency, categories, local data backups, and parameters
            </p>
          </div>
        </div>

        {feedbackNotice && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200 animate-in fade-in">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{feedbackNotice}</span>
          </div>
        )}
      </div>

      <AccountSyncCard />

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white border border-slate-200 text-xs font-semibold overflow-x-auto shadow-2xs">
        <button
          onClick={() => setActiveTab("general")}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "general"
              ? "bg-indigo-600 text-white shadow-xs font-bold"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>General & Language</span>
        </button>

        <button
          onClick={() => setActiveTab("backup")}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "backup"
              ? "bg-indigo-600 text-white shadow-xs font-bold"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <HardDriveDownload className="w-3.5 h-3.5" />
          <span>Local Backup & Export</span>
        </button>

        <button
          onClick={() => setActiveTab("currencies")}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "currencies"
              ? "bg-indigo-600 text-white shadow-xs font-bold"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Currencies ({settings.supportedCurrencies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("categories")}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "categories"
              ? "bg-indigo-600 text-white shadow-xs font-bold"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Categories ({settings.customCategories.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("payment")}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === "payment"
              ? "bg-indigo-600 text-white shadow-xs font-bold"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payment Methods</span>
        </button>
      </div>

      {/* TAB 1: GENERAL & LANGUAGE */}
      {activeTab === "general" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5 text-xs">
          <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
            Base Currency & Regional Preference
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Base Currency
              </label>
              <select
                value={settings.defaultCurrency}
                onChange={(e) => updateSettings({ defaultCurrency: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-bold text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                {settings.supportedCurrencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Display Language
              </label>
              <select
                value={settings.defaultLanguage}
                onChange={(e) => updateSettings({ defaultLanguage: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-bold text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                {settings.supportedLanguages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOCAL BACKUP & EXPORT */}
      {activeTab === "backup" && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
              <HardDriveDownload className="w-4 h-4 text-indigo-600" />
              <span>Offline Backup & File Export</span>
            </h3>

            <p className="text-slate-600 leading-relaxed">
              Your financial records are stored 100% locally on your device. You can download a JSON backup file to move your data between devices or export your expenses to a CSV file.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {/* Export JSON */}
              <button
                onClick={exportDataJSON}
                className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/80 text-indigo-900 text-left transition-colors cursor-pointer space-y-1"
              >
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <HardDriveDownload className="w-4 h-4 text-indigo-600" />
                  <span>Backup to JSON File</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Save all expenses ({expenses.length}), subscriptions, and settings as a JSON file.
                </p>
              </button>

              {/* Import JSON */}
              <label className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 text-left transition-colors cursor-pointer space-y-1 block">
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <span>Restore from JSON</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Import data from a previously created FinWise JSON backup file.
                </p>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportJSONFile}
                  className="hidden"
                />
              </label>

              {/* Export CSV */}
              <button
                onClick={exportExpensesCSV}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 text-left transition-colors cursor-pointer space-y-1"
              >
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-purple-600" />
                  <span>Export Expenses to CSV</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Download spreadsheet CSV file for Excel or Numbers.
                </p>
              </button>
            </div>
          </div>

          {/* Reset Section */}
          <div className="bg-white p-6 rounded-2xl border border-red-200 shadow-xs space-y-3 text-xs">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm">
              <AlertCircle className="w-4 h-4" />
              <span>Reset Data to Sample Baseline</span>
            </div>
            <p className="text-slate-600">
              Restore initial sample expenses and default settings if you wish to reset your local data.
            </p>
            <button
              onClick={() => {
                setConfirmDialog({
                  isOpen: true,
                  title: "Reset to Sample Data",
                  message: "Are you sure you want to reset your local data to sample expenses? Any custom expenses logged will be replaced.",
                  confirmLabel: "Reset to Sample Data",
                  onConfirm: () => {
                    resetToSampleData();
                    showFeedback("Reset application data to sample baseline!");
                    setConfirmDialog(null);
                  },
                });
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Data to Sample Baseline</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: CURRENCIES */}
      {activeTab === "currencies" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Plus className="w-3.5 h-3.5 text-indigo-600" />
                <span>Register New Currency</span>
              </h4>

              <form onSubmit={handleAddCurrency} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Code (ISO)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      placeholder="e.g. AUD"
                      value={newCurrencyCode}
                      onChange={(e) => setNewCurrencyCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Symbol
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={3}
                      placeholder="e.g. A$"
                      value={newCurrencySymbol}
                      onChange={(e) => setNewCurrencySymbol(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Currency Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Australian Dollar"
                    value={newCurrencyName}
                    onChange={(e) => setNewCurrencyName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    FX Rate (1 Unit = X USD)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newCurrencyRate}
                    onChange={(e) => setNewCurrencyRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Add Currency
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm">Supported Global Currencies</h3>

              <div className="divide-y divide-slate-100">
                {settings.supportedCurrencies.map((c) => {
                  const isBase = c.code === settings.defaultCurrency;
                  return (
                    <div key={c.code} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold flex items-center justify-center">
                          {c.symbol}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-2">
                            <span>{c.code}</span>
                            <span className="text-slate-500 font-normal">({c.name})</span>
                            {isBase && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                BASE
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            1 {c.code} ≈ ${(c.exchangeRateToUSD || 1.0).toFixed(4)} USD
                          </div>
                        </div>
                      </div>

                      {!isBase && (
                        <button
                          onClick={() => handleRemoveCurrency(c.code)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove currency"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CATEGORIES */}
      {activeTab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>Create Custom Category</span>
              </h3>

              <form onSubmit={handleAddCategory} className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pet Care, Vacation, Gym"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newCategoryColor}
                      onChange={(e) => setNewCategoryColor(e.target.value)}
                      className="w-10 h-10 rounded-xl border border-slate-200 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={newCategoryColor}
                      onChange={(e) => setNewCategoryColor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Add Category
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm">Active Category Taxonomy</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {settings.customCategories.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 bg-slate-50/50"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="font-semibold text-xs text-slate-900">{c.name}</span>
                    </div>

                    {settings.customCategories.length > 1 && (
                      <button
                        onClick={() => handleRemoveCategory(c.id)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PAYMENT METHODS */}
      {activeTab === "payment" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>Add Payment Method</span>
              </h3>

              <form onSubmit={handleAddPaymentMethod} className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Method Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apple Card, PayPal, Revolut, UPI"
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Add Payment Method
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm">Supported Payment Accounts</h3>

              <div className="divide-y divide-slate-100">
                {settings.customPaymentMethods.map((pm) => (
                  <div key={pm} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="w-4 h-4 text-slate-500" />
                      <span className="font-bold text-slate-900">{pm}</span>
                    </div>

                    {settings.customPaymentMethods.length > 1 && (
                      <button
                        onClick={() => handleRemovePaymentMethod(pm)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <ConfirmModal
          isOpen={confirmDialog.isOpen}
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel={confirmDialog.confirmLabel}
          variant="danger"
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
    </div>
  );
};
