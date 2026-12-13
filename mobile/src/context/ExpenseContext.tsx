import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Expense,
  Subscription,
  BudgetLimit,
  CategoryType,
  AppSettings,
  CurrencyConfig,
  GlobalTimeFilterState,
  TimeFilterMeta,
} from "../types";
import {
  INITIAL_EXPENSES,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_BUDGETS,
  CATEGORIES,
} from "../data/initialData";
import { DEFAULT_APP_SETTINGS, DEFAULT_CURRENCIES } from "../data/defaultSettings";
import { storage } from "../lib/storage";
import { outbox } from "../sync/outbox";
import { applyRemote, diffForOutbox, RemoteChange, toChange } from "../sync/merge";
import { loadProfile } from "../sync/profile";

interface BudgetAlertInfo {
  category: CategoryType | "TOTAL";
  limitAmount: number;
  spentAmount: number;
  percentage: number;
  isExceeded: boolean;
  isWarning: boolean;
  baseMonthlyLimit: number;
}

interface ExpenseContextType {
  expenses: Expense[];
  subscriptions: Subscription[];
  budgets: BudgetLimit[];
  customTags: string[];
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;
  resetSettings: () => void;
  // Parameter helpers
  categoriesList: { id: string; name: string; color: string; bgLight: string; icon: string }[];
  paymentMethodsList: string[];
  activeCurrency: CurrencyConfig;
  formatCurrency: (amount: number, currencyCode?: string) => string;
  // Expense Actions
  addExpense: (expense: Omit<Expense, "id" | "createdAt"> & { id?: string }) => Expense;
  updateExpense: (id: string, updated: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  // Subscription Actions
  addSubscription: (sub: Omit<Subscription, "id">) => Subscription;
  updateSubscription: (id: string, updated: Partial<Subscription>) => void;
  deleteSubscription: (id: string) => void;
  logSubscriptionRenewal: (subscriptionId: string) => void;
  // Budget Actions
  updateBudget: (id: string, updated: Partial<BudgetLimit>) => void;
  addBudget: (budget: Omit<BudgetLimit, "id">) => void;
  deleteBudget: (id: string) => void;
  createCustomTag: (tag: string) => void;
  // Computed Metrics
  currentMonthKey: string; // "YYYY-MM"
  currentMonthExpenses: Expense[];
  currentMonthTotal: number;
  previousMonthTotal: number;
  monthOverMonthChange: number;
  dailyAverage: number;
  categorySpending: {
    category: CategoryType;
    amount: number;
    percentage: number;
    color: string;
    count: number;
  }[];
  tagSpending: {
    tag: string;
    amount: number;
    count: number;
    percentage: number;
  }[];
  budgetAlerts: BudgetAlertInfo[];
  activeBudgetWarningsCount: number;
  monthlySubscriptionCommitment: number;
  upcomingRenewals: {
    subscription: Subscription;
    daysRemaining: number;
    formattedDate: string;
  }[];
  // Global Time Filter
  timeFilter: GlobalTimeFilterState;
  setTimeFilter: (filter: GlobalTimeFilterState) => void;
  resetTimeFilter: () => void;
  timeFilterMeta: TimeFilterMeta;
  timeFilteredExpenses: Expense[];
  timeFilteredTotal: number;
  availableFilterYears: number[];
  // Local Backup / Restore / Export
  exportDataJSON: () => void;
  importDataJSON: (jsonString: string) => boolean;
  exportExpensesCSV: () => void;
  resetToSampleData: () => void;
  /** Sync: apply records pulled from the server without queueing them for upload again. */
  applyRemoteChanges: (changes: RemoteChange[]) => void;
  /** Sync: queue every local record for upload (first sign-in on this phone). */
  queueAllForSync: () => void;
}

const ExpenseContext = createContext<ExpenseContextType | undefined>(undefined);

const STORAGE_KEY_EXPENSES = "finwise_expenses_v3";
const STORAGE_KEY_SUBS = "finwise_subscriptions_v3";
const STORAGE_KEY_BUDGETS = "finwise_budgets_v3";
const STORAGE_KEY_TAGS = "finwise_custom_tags_v3";
const STORAGE_KEY_SETTINGS = "finwise_app_settings_v3";

export const ExpenseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // A new install starts empty instead of with demo data, so demo records are never synced to the server.
  const [isFreshInstall] = useState(() => storage.get(STORAGE_KEY_EXPENSES) === null && loadProfile() === null);

  const [settings, setSettings] = useState<AppSettings>(() => {
    return storage.getJSON(STORAGE_KEY_SETTINGS, DEFAULT_APP_SETTINGS);
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    return storage.getJSON(STORAGE_KEY_EXPENSES, isFreshInstall ? [] : INITIAL_EXPENSES);
  });

  const [subscriptions, setSubscriptions] = useState<Subscription[]>(() => {
    return storage.getJSON(STORAGE_KEY_SUBS, isFreshInstall ? [] : INITIAL_SUBSCRIPTIONS);
  });

  const [budgets, setBudgets] = useState<BudgetLimit[]>(() => {
    return storage.getJSON(STORAGE_KEY_BUDGETS, isFreshInstall ? [] : INITIAL_BUDGETS);
  });

  const [customTags, setCustomTags] = useState<string[]>(() => {
    const defaultTags = [
      "essentials",
      "dining-out",
      "groceries",
      "work-expense",
      "weekend",
      "coffee",
      "recurring",
      "wellness",
      "fitness",
      "streaming",
      "utilities",
      "tax-deductible",
    ];
    return storage.getJSON(STORAGE_KEY_TAGS, defaultTags);
  });

  // Persist to local storage
  useEffect(() => {
    storage.setJSON(STORAGE_KEY_SETTINGS, settings);
  }, [settings]);

  useEffect(() => {
    storage.setJSON(STORAGE_KEY_EXPENSES, expenses);
  }, [expenses]);

  useEffect(() => {
    storage.setJSON(STORAGE_KEY_SUBS, subscriptions);
  }, [subscriptions]);

  useEffect(() => {
    storage.setJSON(STORAGE_KEY_BUDGETS, budgets);
  }, [budgets]);

  useEffect(() => {
    storage.setJSON(STORAGE_KEY_TAGS, customTags);
  }, [customTags]);

  // Offline outbox: every local add/edit/delete is queued here and uploaded by SyncProvider when online.
  const syncedSnapshot = useRef({ expenses, subscriptions, budgets });
  const appliedFromServer = useRef(new Set<string>());
  useEffect(() => {
    const prev = syncedSnapshot.current;
    const currency = settings.defaultCurrency || "INR";
    const changes = [
      ...diffForOutbox("expense", prev.expenses, expenses, currency),
      ...diffForOutbox("subscription", prev.subscriptions, subscriptions, currency),
      ...diffForOutbox("budget", prev.budgets, budgets, currency),
    ].filter((c) => !appliedFromServer.current.has(`${c.entity}:${c.id}`));
    outbox.queue(changes);
    appliedFromServer.current.clear();
    syncedSnapshot.current = { expenses, subscriptions, budgets };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, subscriptions, budgets]);

  const applyRemoteChanges = useCallback((changes: RemoteChange[]) => {
    if (changes.length === 0) return;
    const pending = (entity: RemoteChange["entity"], id: string) => outbox.has(entity, id);
    changes.forEach((c) => {
      if (!pending(c.entity, c.id)) appliedFromServer.current.add(`${c.entity}:${c.id}`);
    });
    setExpenses((prev) => applyRemote(prev, "expense", changes, pending));
    setSubscriptions((prev) => applyRemote(prev, "subscription", changes, pending));
    setBudgets((prev) => applyRemote(prev, "budget", changes, pending));
  }, []);

  const queueAllForSync = useCallback(() => {
    const { expenses: e, subscriptions: s, budgets: b } = syncedSnapshot.current;
    const currency = settings.defaultCurrency || "INR";
    outbox.queue([
      ...e.map((r) => toChange("expense", r, currency)),
      ...s.map((r) => toChange("subscription", r, currency)),
      ...b.map((r) => toChange("budget", r, currency)),
    ]);
  }, [settings.defaultCurrency]);

  // Active Currency helper
  const activeCurrency = useMemo(() => {
    const defaultCode = settings.defaultCurrency || "EUR";
    const found = settings.supportedCurrencies?.find((c) => c.code === defaultCode);
    return found || DEFAULT_CURRENCIES.find((c) => c.code === defaultCode) || DEFAULT_CURRENCIES[1] || DEFAULT_CURRENCIES[0];
  }, [settings.supportedCurrencies, settings.defaultCurrency]);

  const formatCurrency = useCallback(
    (amount: number, currencyCode?: string) => {
      const code = currencyCode || settings.defaultCurrency || activeCurrency.code || "EUR";
      const curr = settings.supportedCurrencies?.find((c) => c.code === code) || activeCurrency;
      const formattedNum = (amount || 0).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `${curr.symbol || "€"}${formattedNum}`;
    },
    [settings.defaultCurrency, settings.supportedCurrencies, activeCurrency]
  );

  const categoriesList = useMemo(() => {
    return settings.customCategories && settings.customCategories.length > 0
      ? settings.customCategories
      : CATEGORIES;
  }, [settings.customCategories]);

  const paymentMethodsList = useMemo(() => {
    return settings.customPaymentMethods && settings.customPaymentMethods.length > 0
      ? settings.customPaymentMethods
      : DEFAULT_APP_SETTINGS.customPaymentMethods;
  }, [settings.customPaymentMethods]);

  // Current Month Key "YYYY-MM"
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentMonthKey = `${currentYear}-${currentMonth < 10 ? `0${currentMonth}` : currentMonth}`;

  // Global Time Filter State
  const [timeFilter, setTimeFilter] = useState<GlobalTimeFilterState>(() => {
    const n = new Date();
    const cYear = n.getFullYear();
    const cMonthIdx = n.getMonth();
    const cQuarter = (Math.floor(cMonthIdx / 3) + 1) as 1 | 2 | 3 | 4;
    return {
      mode: "month",
      year: cYear,
      month: cMonthIdx,
      quarter: cQuarter,
    };
  });

  const resetTimeFilter = useCallback(() => {
    const n = new Date();
    const cYear = n.getFullYear();
    const cMonthIdx = n.getMonth();
    const cQuarter = (Math.floor(cMonthIdx / 3) + 1) as 1 | 2 | 3 | 4;
    setTimeFilter({
      mode: "month",
      year: cYear,
      month: cMonthIdx,
      quarter: cQuarter,
    });
  }, []);

  const availableFilterYears = useMemo(() => {
    const yearsSet = new Set<number>([now.getFullYear()]);
    expenses.forEach((e) => {
      if (e.date && e.date.length >= 4) {
        const yr = parseInt(e.date.slice(0, 4), 10);
        if (!isNaN(yr)) yearsSet.add(yr);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [expenses, now]);

  const timeFilterMeta = useMemo<TimeFilterMeta>(() => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curQuarter = Math.floor(curMonth / 3) + 1;
    const todayStr = now.toISOString().split("T")[0];

    if (timeFilter.mode === "month") {
      const daysInSelectedMonth = new Date(timeFilter.year, timeFilter.month + 1, 0).getDate();
      const monthNum = timeFilter.month + 1;
      const startDate = `${timeFilter.year}-${pad(monthNum)}-01`;
      const endDate = `${timeFilter.year}-${pad(monthNum)}-${pad(daysInSelectedMonth)}`;
      const isCurrent = timeFilter.year === curYear && timeFilter.month === curMonth;

      return {
        periodLabel: `${monthNames[timeFilter.month]} ${timeFilter.year}`,
        shortLabel: `${monthShort[timeFilter.month]} ${timeFilter.year}`,
        dateRangeLabel: `${monthShort[timeFilter.month]} 1 – ${monthShort[timeFilter.month]} ${daysInSelectedMonth}, ${timeFilter.year}`,
        startDate,
        endDate,
        isCurrentPeriod: isCurrent,
      };
    }

    if (timeFilter.mode === "quarter") {
      const quarterMonths = {
        1: { startMonth: 1, endMonth: 3, label: "Jan – Mar" },
        2: { startMonth: 4, endMonth: 6, label: "Apr – Jun" },
        3: { startMonth: 7, endMonth: 9, label: "Jul – Sep" },
        4: { startMonth: 10, endMonth: 12, label: "Oct – Dec" },
      }[timeFilter.quarter];

      const lastDayOfQtr = new Date(timeFilter.year, quarterMonths.endMonth, 0).getDate();
      const startDate = `${timeFilter.year}-${pad(quarterMonths.startMonth)}-01`;
      const endDate = `${timeFilter.year}-${pad(quarterMonths.endMonth)}-${pad(lastDayOfQtr)}`;
      const isCurrent = timeFilter.year === curYear && timeFilter.quarter === curQuarter;

      return {
        periodLabel: `Q${timeFilter.quarter} ${timeFilter.year} (${quarterMonths.label})`,
        shortLabel: `Q${timeFilter.quarter} ${timeFilter.year}`,
        dateRangeLabel: `${monthShort[quarterMonths.startMonth - 1]} 1 – ${monthShort[quarterMonths.endMonth - 1]} ${lastDayOfQtr}, ${timeFilter.year}`,
        startDate,
        endDate,
        isCurrentPeriod: isCurrent,
      };
    }

    if (timeFilter.mode === "year") {
      const startDate = `${timeFilter.year}-01-01`;
      const endDate = `${timeFilter.year}-12-31`;
      const isCurrent = timeFilter.year === curYear;

      return {
        periodLabel: `Full Year ${timeFilter.year}`,
        shortLabel: `Year ${timeFilter.year}`,
        dateRangeLabel: `Jan 1 – Dec 31, ${timeFilter.year}`,
        startDate,
        endDate,
        isCurrentPeriod: isCurrent,
      };
    }

    if (timeFilter.mode === "today") {
      return {
        periodLabel: "Today",
        shortLabel: "Today",
        dateRangeLabel: todayStr,
        startDate: todayStr,
        endDate: todayStr,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "week") {
      const dayOfWeek = now.getDay();
      const distToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - distToMon);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      const startStr = startOfWeek.toISOString().split("T")[0];
      const endStr = endOfWeek.toISOString().split("T")[0];

      return {
        periodLabel: "This Week",
        shortLabel: "This Week",
        dateRangeLabel: `${monthShort[startOfWeek.getMonth()]} ${startOfWeek.getDate()} – ${monthShort[endOfWeek.getMonth()]} ${endOfWeek.getDate()}, ${endOfWeek.getFullYear()}`,
        startDate: startStr,
        endDate: endStr,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "last30") {
      const thirtyAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const startStr = thirtyAgo.toISOString().split("T")[0];

      return {
        periodLabel: "Last 30 Days",
        shortLabel: "Last 30d",
        dateRangeLabel: `${monthShort[thirtyAgo.getMonth()]} ${thirtyAgo.getDate()} – Today`,
        startDate: startStr,
        endDate: todayStr,
        isCurrentPeriod: true,
      };
    }

    if (timeFilter.mode === "custom") {
      const s = timeFilter.customStartDate || "";
      const e = timeFilter.customEndDate || "";
      let label = "Custom Range";
      let shortLabel = "Custom";
      let range = "Custom date selection";
      if (s && e) {
        range = `${s} → ${e}`;
        label = `Range: ${s} to ${e}`;
        shortLabel = `${s.slice(5)} - ${e.slice(5)}`;
      } else if (s) {
        range = `From ${s}`;
        label = `From ${s}`;
        shortLabel = `From ${s.slice(5)}`;
      } else if (e) {
        range = `Until ${e}`;
        label = `Until ${e}`;
        shortLabel = `To ${e.slice(5)}`;
      }

      return {
        periodLabel: label,
        shortLabel,
        dateRangeLabel: range,
        startDate: s || undefined,
        endDate: e || undefined,
        isCurrentPeriod: false,
      };
    }

    return {
      periodLabel: "All Time",
      shortLabel: "All Time",
      dateRangeLabel: "All recorded transactions",
      isCurrentPeriod: true,
    };
  }, [timeFilter, now]);

  const timeFilteredExpenses = useMemo(() => {
    if (timeFilter.mode === "all") return expenses;
    const { startDate, endDate } = timeFilterMeta;
    return expenses.filter((exp) => {
      if (startDate && exp.date < startDate) return false;
      if (endDate && exp.date > endDate) return false;
      return true;
    });
  }, [expenses, timeFilter.mode, timeFilterMeta]);

  const timeFilteredTotal = useMemo(() => {
    return timeFilteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [timeFilteredExpenses]);

  const currentMonthExpenses = useMemo(() => {
    return expenses.filter((e) => e.date.startsWith(currentMonthKey));
  }, [expenses, currentMonthKey]);

  const currentMonthTotal = useMemo(() => {
    return currentMonthExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [currentMonthExpenses]);

  const prevMonthDate = new Date(currentYear, now.getMonth() - 1, 1);
  const prevMonthKey = `${prevMonthDate.getFullYear()}-${
    prevMonthDate.getMonth() + 1 < 10 ? `0${prevMonthDate.getMonth() + 1}` : prevMonthDate.getMonth() + 1
  }`;

  const previousMonthTotal = useMemo(() => {
    return expenses
      .filter((e) => e.date.startsWith(prevMonthKey))
      .reduce((sum, e) => sum + e.amount, 0);
  }, [expenses, prevMonthKey]);

  const monthOverMonthChange = useMemo(() => {
    if (previousMonthTotal === 0) return 0;
    return Math.round(((currentMonthTotal - previousMonthTotal) / previousMonthTotal) * 100);
  }, [currentMonthTotal, previousMonthTotal]);

  const dailyAverage = useMemo(() => {
    const dayOfMonth = Math.max(1, now.getDate());
    return currentMonthTotal / dayOfMonth;
  }, [currentMonthTotal, now]);

  const categorySpending = useMemo(() => {
    const breakdown: { [key: string]: { amount: number; count: number } } = {};

    expenses.forEach((e) => {
      const cat = e.category || "Other";
      if (!breakdown[cat]) {
        breakdown[cat] = { amount: 0, count: 0 };
      }
      breakdown[cat].amount += e.amount;
      breakdown[cat].count += 1;
    });

    const total = expenses.reduce((sum, e) => sum + e.amount, 0) || 1;

    return Object.entries(breakdown)
      .map(([cat, data]) => {
        const catMeta = categoriesList.find((c) => c.name === cat || c.id === cat);
        return {
          category: cat as CategoryType,
          amount: Math.round(data.amount * 100) / 100,
          percentage: Math.round((data.amount / total) * 100),
          color: catMeta?.color || "#94a3b8",
          count: data.count,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [expenses, categoriesList]);

  const tagSpending = useMemo(() => {
    const tagMap: { [key: string]: { amount: number; count: number } } = {};

    expenses.forEach((e) => {
      const tags = e.tags && e.tags.length > 0 ? e.tags : ["untagged"];
      tags.forEach((tag) => {
        const cleanTag = tag.trim().toLowerCase().replace(/^#/, "");
        if (!tagMap[cleanTag]) {
          tagMap[cleanTag] = { amount: 0, count: 0 };
        }
        tagMap[cleanTag].amount += e.amount / tags.length;
        tagMap[cleanTag].count += 1;
      });
    });

    const total = expenses.reduce((sum, e) => sum + e.amount, 0) || 1;

    return Object.entries(tagMap)
      .map(([tag, data]) => ({
        tag,
        amount: Math.round(data.amount * 100) / 100,
        count: data.count,
        percentage: Math.round((data.amount / total) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  const budgetAlerts = useMemo<BudgetAlertInfo[]>(() => {
    const multiplier = (() => {
      if (timeFilter.mode === "month") return 1;
      if (timeFilter.mode === "quarter") return 3;
      if (timeFilter.mode === "year") return 12;
      if (timeFilter.mode === "today") return 1 / 30;
      if (timeFilter.mode === "week") return 7 / 30;
      if (timeFilter.mode === "last30") return 1;
      if (timeFilter.mode === "custom" && timeFilterMeta.startDate && timeFilterMeta.endDate) {
        const d1 = new Date(timeFilterMeta.startDate).getTime();
        const d2 = new Date(timeFilterMeta.endDate).getTime();
        const diffDays = Math.max(1, Math.round((d2 - d1) / (24 * 3600 * 1000)) + 1);
        return diffDays / 30;
      }
      return 1;
    })();

    return budgets.map((b) => {
      const scaledLimit = Math.max(1, Math.round(b.limitAmount * multiplier * 100) / 100);
      let spent = 0;
      if (b.category === "TOTAL") {
        spent = timeFilteredTotal;
      } else {
        spent = timeFilteredExpenses
          .filter((e) => e.category === b.category)
          .reduce((sum, e) => sum + e.amount, 0);
      }

      const percentage = scaledLimit > 0 ? (spent / scaledLimit) * 100 : 0;
      const isExceeded = spent > scaledLimit;
      const isWarning = !isExceeded && percentage >= b.alertThresholdPercentage;

      return {
        category: b.category,
        limitAmount: scaledLimit,
        baseMonthlyLimit: b.limitAmount,
        spentAmount: Math.round(spent * 100) / 100,
        percentage: Math.round(percentage),
        isExceeded,
        isWarning,
      };
    });
  }, [budgets, timeFilteredTotal, timeFilteredExpenses, timeFilter.mode, timeFilterMeta]);

  const activeBudgetWarningsCount = useMemo(() => {
    return budgetAlerts.filter((b) => b.isExceeded || b.isWarning).length;
  }, [budgetAlerts]);

  const monthlySubscriptionCommitment = useMemo(() => {
    return subscriptions
      .filter((s) => s.status === "active")
      .reduce((sum, s) => {
        let monthly = s.amount;
        if (s.billingCycle === "yearly") monthly = s.amount / 12;
        if (s.billingCycle === "quarterly") monthly = s.amount / 3;
        if (s.billingCycle === "weekly") monthly = s.amount * 4.33;
        return sum + monthly;
      }, 0);
  }, [subscriptions]);

  const upcomingRenewals = useMemo(() => {
    return subscriptions
      .filter((s) => s.status === "active" && s.nextRenewalDate)
      .map((s) => {
        const renewal = new Date(s.nextRenewalDate);
        const diffTime = renewal.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return {
          subscription: s,
          daysRemaining: diffDays,
          formattedDate: renewal.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        };
      })
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [subscriptions, now]);

  // CRUD Actions
  const addExpense = (data: Omit<Expense, "id" | "createdAt"> & { id?: string }): Expense => {
    const newExpense: Expense = {
      ...data,
      currency: data.currency || settings.defaultCurrency || "EUR",
      id: data.id || "exp-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setExpenses((prev) => [newExpense, ...prev]);

    if (newExpense.tags && newExpense.tags.length > 0) {
      const sanitizedTags = Array.from(
        new Set(newExpense.tags.map((t) => String(t).trim().toLowerCase().replace(/^#/, "")).filter(Boolean))
      );
      newExpense.tags = sanitizedTags;
      setCustomTags((prev) => Array.from(new Set([...prev, ...sanitizedTags])));
    }

    return newExpense;
  };

  const updateExpense = (id: string, updated: Partial<Expense>) => {
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updated, updatedAt: new Date().toISOString() } : e)));
  };

  const deleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const addSubscription = (data: Omit<Subscription, "id">): Subscription => {
    const newSub: Subscription = {
      ...data,
      currency: data.currency || settings.defaultCurrency || "EUR",
      id: "sub-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4),
      updatedAt: new Date().toISOString(),
    };
    setSubscriptions((prev) => [...prev, newSub]);
    return newSub;
  };

  const updateSubscription = (id: string, updated: Partial<Subscription>) => {
    setSubscriptions((prev) => prev.map((s) => (s.id === id ? { ...s, ...updated, updatedAt: new Date().toISOString() } : s)));
  };

  const deleteSubscription = (id: string) => {
    setSubscriptions((prev) => prev.filter((s) => s.id !== id));
  };

  const logSubscriptionRenewal = (subscriptionId: string) => {
    const sub = subscriptions.find((s) => s.id === subscriptionId);
    if (!sub) return;

    addExpense({
      title: `${sub.name} Renewal`,
      amount: sub.amount,
      currency: sub.currency || settings.defaultCurrency || "EUR",
      date: new Date().toISOString().split("T")[0],
      category: sub.category,
      tags: [...sub.tags, "subscription-auto"],
      paymentMethod: sub.paymentMethod || "Credit Card",
      merchant: sub.name,
      isRecurring: true,
      subscriptionId: sub.id,
      notes: `Automated recurring renewal logged for ${sub.name}`,
    });

    const nextDate = new Date(sub.nextRenewalDate);
    if (sub.billingCycle === "monthly") nextDate.setMonth(nextDate.getMonth() + 1);
    else if (sub.billingCycle === "yearly") nextDate.setFullYear(nextDate.getFullYear() + 1);
    else if (sub.billingCycle === "quarterly") nextDate.setMonth(nextDate.getMonth() + 3);
    else if (sub.billingCycle === "weekly") nextDate.setDate(nextDate.getDate() + 7);

    updateSubscription(subscriptionId, {
      nextRenewalDate: nextDate.toISOString().split("T")[0],
    });
  };

  const updateBudget = (id: string, updated: Partial<BudgetLimit>) => {
    setBudgets((prev) => prev.map((b) => (b.id === id ? { ...b, ...updated, updatedAt: new Date().toISOString() } : b)));
  };

  const addBudget = (budget: Omit<BudgetLimit, "id">) => {
    const newBudget: BudgetLimit = {
      ...budget,
      id: "b-" + Date.now(),
      updatedAt: new Date().toISOString(),
    };
    setBudgets((prev) => [...prev, newBudget]);
  };

  const deleteBudget = (id: string) => {
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  };

  const createCustomTag = (tag: string) => {
    const clean = tag.trim().toLowerCase().replace(/^#/, "");
    if (clean && !customTags.includes(clean)) {
      setCustomTags((prev) => [...prev, clean]);
    }
  };

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_APP_SETTINGS);
  };

  // Local Data Export & Restore helpers
  const exportDataJSON = () => {
    const exportObject = {
      app: "FinWise Expense Tracker",
      version: "3.0",
      exportedAt: new Date().toISOString(),
      settings,
      expenses,
      subscriptions,
      budgets,
      customTags,
    };
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(exportObject, null, 2))}`;
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", jsonString);
    downloadAnchor.setAttribute("download", `FinWise_Backup_${new Date().toISOString().split("T")[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const importDataJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.expenses && Array.isArray(parsed.expenses)) {
        setExpenses(parsed.expenses);
      }
      if (parsed.subscriptions && Array.isArray(parsed.subscriptions)) {
        setSubscriptions(parsed.subscriptions);
      }
      if (parsed.budgets && Array.isArray(parsed.budgets)) {
        setBudgets(parsed.budgets);
      }
      if (parsed.customTags && Array.isArray(parsed.customTags)) {
        setCustomTags(parsed.customTags);
      }
      if (parsed.settings && typeof parsed.settings === "object") {
        setSettings((prev) => ({ ...prev, ...parsed.settings }));
      }
      return true;
    } catch (e) {
      console.warn("Invalid backup file:", e);
      return false;
    }
  };

  const exportExpensesCSV = () => {
    const headers = ["ID", "Title", "Amount", "Currency", "Date", "Category", "Payment Method", "Merchant", "Tags", "Notes"];
    const rows = expenses.map((e) => [
      e.id,
      `"${(e.title || "").replace(/"/g, '""')}"`,
      e.amount,
      e.currency || settings.defaultCurrency,
      e.date,
      `"${(e.category || "").replace(/"/g, '""')}"`,
      `"${(e.paymentMethod || "").replace(/"/g, '""')}"`,
      `"${(e.merchant || "").replace(/"/g, '""')}"`,
      `"${(e.tags || []).join(", ").replace(/"/g, '""')}"`,
      `"${(e.notes || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `FinWise_Expenses_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const resetToSampleData = () => {
    setExpenses(INITIAL_EXPENSES);
    setSubscriptions(INITIAL_SUBSCRIPTIONS);
    setBudgets(INITIAL_BUDGETS);
    setSettings(DEFAULT_APP_SETTINGS);
    setCustomTags([
      "essentials",
      "dining-out",
      "groceries",
      "work-expense",
      "weekend",
      "coffee",
      "recurring",
      "wellness",
      "fitness",
      "streaming",
      "utilities",
      "tax-deductible",
    ]);
  };

  return (
    <ExpenseContext.Provider
      value={{
        expenses,
        subscriptions,
        budgets,
        customTags,
        settings,
        updateSettings,
        resetSettings,
        categoriesList,
        paymentMethodsList,
        activeCurrency,
        formatCurrency,
        // Expense & Budget Actions
        addExpense,
        updateExpense,
        deleteExpense,
        addSubscription,
        updateSubscription,
        deleteSubscription,
        logSubscriptionRenewal,
        updateBudget,
        addBudget,
        deleteBudget,
        createCustomTag,
        currentMonthKey,
        currentMonthExpenses,
        currentMonthTotal,
        previousMonthTotal,
        monthOverMonthChange,
        dailyAverage,
        categorySpending,
        tagSpending,
        budgetAlerts,
        activeBudgetWarningsCount,
        monthlySubscriptionCommitment,
        upcomingRenewals,
        // Global Time Filter
        timeFilter,
        setTimeFilter,
        resetTimeFilter,
        timeFilterMeta,
        timeFilteredExpenses,
        timeFilteredTotal,
        availableFilterYears,
        // Local Backup & Export
        exportDataJSON,
        importDataJSON,
        exportExpensesCSV,
        resetToSampleData,
        applyRemoteChanges,
        queueAllForSync,
      }}
    >
      {children}
    </ExpenseContext.Provider>
  );
};

export const useExpenses = () => {
  const context = useContext(ExpenseContext);
  if (!context) {
    throw new Error("useExpenses must be used within an ExpenseProvider");
  }
  return context;
};
