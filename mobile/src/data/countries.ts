/** Bundled copy of db/migrations/V002__reference_data.sql so first-launch setup works offline. */
export interface CountryOption {
  code: string;
  name: string;
  currency: string;
  smsImport: boolean;
}

export const COUNTRIES: CountryOption[] = [
  { code: "IN", name: "India", currency: "INR", smsImport: true },
  { code: "US", name: "United States", currency: "USD", smsImport: false },
  { code: "GB", name: "United Kingdom", currency: "GBP", smsImport: false },
  { code: "DE", name: "Germany", currency: "EUR", smsImport: false },
  { code: "NL", name: "Netherlands", currency: "EUR", smsImport: false },
  { code: "ES", name: "Spain", currency: "EUR", smsImport: false },
  { code: "FR", name: "France", currency: "EUR", smsImport: false },
  { code: "IE", name: "Ireland", currency: "EUR", smsImport: false },
  { code: "CH", name: "Switzerland", currency: "CHF", smsImport: false },
  { code: "AE", name: "United Arab Emirates", currency: "AED", smsImport: false },
  { code: "SA", name: "Saudi Arabia", currency: "SAR", smsImport: false },
  { code: "SG", name: "Singapore", currency: "SGD", smsImport: false },
  { code: "MY", name: "Malaysia", currency: "MYR", smsImport: false },
  { code: "LK", name: "Sri Lanka", currency: "LKR", smsImport: false },
  { code: "AU", name: "Australia", currency: "AUD", smsImport: false },
  { code: "CA", name: "Canada", currency: "CAD", smsImport: false },
  { code: "JP", name: "Japan", currency: "JPY", smsImport: false },
];

/** Best guess from the phone's locale (e.g. "en-IN" → IN), falling back to India. */
/** Currencies the server knows (db/migrations/V002__reference_data.sql). */
export const SERVER_CURRENCIES = new Set([
  "INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "JPY", "CHF", "CNY", "SAR", "MYR", "LKR", "BRL", "MXN",
]);

export const guessCountry = (): CountryOption => {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    const found = COUNTRIES.find((c) => c.code === region);
    if (found) return found;
  } catch {
    /* ignore */
  }
  return COUNTRIES[0];
};
