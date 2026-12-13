import { CurrencyConfig, AppSettings } from "../types";

export const DEFAULT_CURRENCIES: CurrencyConfig[] = [
  { code: "USD", symbol: "$", name: "US Dollar", exchangeRateToUSD: 1.0 },
  { code: "EUR", symbol: "€", name: "Euro", exchangeRateToUSD: 1.08 },
  { code: "GBP", symbol: "£", name: "British Pound", exchangeRateToUSD: 1.28 },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", exchangeRateToUSD: 0.0067 },
  { code: "INR", symbol: "₹", name: "Indian Rupee", exchangeRateToUSD: 0.012 },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", exchangeRateToUSD: 0.74 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", exchangeRateToUSD: 0.65 },
  { code: "CHF", symbol: "CHF", name: "Swiss Franc", exchangeRateToUSD: 1.13 },
  { code: "CNY", symbol: "¥", name: "Chinese Yuan", exchangeRateToUSD: 0.14 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", exchangeRateToUSD: 0.75 },
  { code: "AED", symbol: "AED", name: "UAE Dirham", exchangeRateToUSD: 0.27 },
  { code: "BRL", symbol: "R$", name: "Brazilian Real", exchangeRateToUSD: 0.18 },
  { code: "MXN", symbol: "Mex$", name: "Mexican Peso", exchangeRateToUSD: 0.058 },
  { code: "SAR", symbol: "SAR", name: "Saudi Riyal", exchangeRateToUSD: 0.27 },
  { code: "MYR", symbol: "RM", name: "Malaysian Ringgit", exchangeRateToUSD: 0.22 },
  { code: "LKR", symbol: "Rs", name: "Sri Lankan Rupee", exchangeRateToUSD: 0.0033 },
];

export const DEFAULT_LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "fr", name: "French", nativeName: "Français" },
  { code: "de", name: "German", nativeName: "Deutsch" },
  { code: "it", name: "Italian", nativeName: "Italiano" },
  { code: "ja", name: "Japanese", nativeName: "日本語" },
  { code: "zh", name: "Chinese", nativeName: "中文" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "ar", name: "Arabic", nativeName: "العربية" },
  { code: "pt", name: "Portuguese", nativeName: "Português" },
];

export const DEFAULT_PAYMENT_METHODS = [
  "Credit Card",
  "Debit Card",
  "Cash",
  "Apple Pay",
  "Google Pay",
  "Bank Transfer",
  "PayPal",
  "Corporate Card",
  "Venmo / UPI",
  "Other",
];

export const DEFAULT_CATEGORIES = [
  { id: "Food & Dining", name: "Food & Dining", color: "#f97316", bgLight: "#fff7ed", icon: "Utensils" },
  { id: "Groceries", name: "Groceries", color: "#10b981", bgLight: "#ecfdf5", icon: "ShoppingCart" },
  { id: "Shopping", name: "Shopping", color: "#ec4899", bgLight: "#fdf2f8", icon: "ShoppingBag" },
  { id: "Transportation", name: "Transportation", color: "#3b82f6", bgLight: "#eff6ff", icon: "Car" },
  { id: "Utilities & Bills", name: "Utilities & Bills", color: "#eab308", bgLight: "#fefce8", icon: "Zap" },
  { id: "Entertainment", name: "Entertainment", color: "#8b5cf6", bgLight: "#f5f3ff", icon: "Film" },
  { id: "Health & Medical", name: "Health & Medical", color: "#06b6d4", bgLight: "#ecfeff", icon: "Activity" },
  { id: "Travel", name: "Travel", color: "#14b8a6", bgLight: "#f0fdfa", icon: "Plane" },
  { id: "Subscriptions", name: "Subscriptions", color: "#6366f1", bgLight: "#eef2ff", icon: "Repeat" },
  { id: "Business", name: "Business", color: "#64748b", bgLight: "#f8fafc", icon: "Briefcase" },
  { id: "Education", name: "Education", color: "#a855f7", bgLight: "#faf5ff", icon: "GraduationCap" },
  { id: "Personal Care", name: "Personal Care", color: "#f43f5e", bgLight: "#fff1f2", icon: "Sparkles" },
  { id: "Other", name: "Other", color: "#94a3b8", bgLight: "#f1f5f9", icon: "MoreHorizontal" },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultCurrency: "EUR",
  supportedCurrencies: DEFAULT_CURRENCIES,
  defaultLanguage: "en",
  supportedLanguages: DEFAULT_LANGUAGES,
  customCategories: DEFAULT_CATEGORIES,
  customPaymentMethods: DEFAULT_PAYMENT_METHODS,
  customBillingCycles: [
    { id: "weekly", label: "Weekly", monthsMultiplier: 4.33 },
    { id: "monthly", label: "Monthly", monthsMultiplier: 1.0 },
    { id: "quarterly", label: "Quarterly", monthsMultiplier: 0.333 },
    { id: "yearly", label: "Yearly", monthsMultiplier: 0.0833 },
  ],
};
