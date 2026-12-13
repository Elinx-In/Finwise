export type CategoryType = string;

export type BillingCycle = "weekly" | "monthly" | "quarterly" | "yearly";

export type PaymentMethod = string;

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  exchangeRateToUSD: number; // For conversions / analytics
}

export interface LineItem {
  name: string;
  quantity?: number;
  price: number;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  currency?: string; // e.g. "USD", "EUR", "GBP", "JPY", "INR", "CAD", "AUD"
  originalCurrency?: string;
  originalAmount?: number;
  exchangeRate?: number;
  date: string; // YYYY-MM-DD
  category: CategoryType;
  tags: string[]; // e.g. ["dining", "weekend", "tax-deductible"]
  paymentMethod: PaymentMethod;
  merchant?: string;
  isRecurring?: boolean;
  subscriptionId?: string;
  receiptImage?: string; // base64 or local data URL
  invoiceNumber?: string;
  taxAmount?: number;
  tipAmount?: number;
  items?: LineItem[];
  notes?: string;
  /** How the expense was added; "sms" ones also carry the bank reference used for duplicate checks. */
  source?: "manual" | "scan" | "sms" | "subscription" | "import";
  smsReference?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  currency?: string;
  billingCycle: BillingCycle;
  category: CategoryType;
  tags: string[];
  nextRenewalDate: string; // YYYY-MM-DD
  startDate?: string;
  paymentMethod?: PaymentMethod;
  status: "active" | "paused" | "cancelled";
  reminderDaysBefore: number;
  autoLogExpense: boolean;
  websiteUrl?: string;
  notes?: string;
  updatedAt?: string;
}

export interface BudgetLimit {
  id: string;
  category: CategoryType | "TOTAL";
  limitAmount: number;
  alertThresholdPercentage: number; // e.g. 80 for 80%
  notifyOnExceed: boolean;
  updatedAt?: string;
}

export interface TagMeta {
  name: string;
  color: string;
  count?: number;
  totalSpent?: number;
}

// App Settings & Parameter Configurations
export interface AppSettings {
  // Base Currency & Localization
  defaultCurrency: string; // e.g. "USD", "EUR", "INR"
  supportedCurrencies: CurrencyConfig[];
  defaultLanguage: string; // "en", "es", "fr", "de", "zh", "ja", "ar", "hi"
  supportedLanguages: { code: string; name: string; nativeName: string }[];
  
  // Custom configurable entries for parameters
  customCategories: {
    id: string;
    name: string;
    color: string;
    bgLight: string;
    icon: string;
  }[];
  customPaymentMethods: string[];
  customBillingCycles: { id: BillingCycle; label: string; monthsMultiplier: number }[];
}

// Global Floating Date Filter Types
export type TimeFilterMode =
  | "month"
  | "quarter"
  | "year"
  | "today"
  | "week"
  | "last30"
  | "custom"
  | "all";

export interface GlobalTimeFilterState {
  mode: TimeFilterMode;
  year: number;
  month: number; // 0-indexed: 0 = Jan, 11 = Dec
  quarter: 1 | 2 | 3 | 4;
  customStartDate?: string; // YYYY-MM-DD
  customEndDate?: string; // YYYY-MM-DD
}

export interface TimeFilterMeta {
  periodLabel: string;
  shortLabel: string;
  dateRangeLabel: string;
  startDate?: string;
  endDate?: string;
  isCurrentPeriod: boolean;
}
