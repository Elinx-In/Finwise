import React, { useEffect, useState } from "react";
import { Wallet, Mail, Globe, Coins, User, ArrowRight } from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { COUNTRIES, SERVER_CURRENCIES, guessCountry } from "../data/countries";
import { pickGoogleAccountEmail } from "../lib/accountPicker";
import { isNative } from "../lib/platform";
import { useSync } from "../sync/SyncContext";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-semibold text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white";
const labelClass = "flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase mb-1";

/** First-launch setup: country, home currency and email (default: the phone's Google / Play Store account). */
export const OnboardingView: React.FC = () => {
  const { settings } = useExpenses();
  const { completeOnboarding } = useSync();
  const [country, setCountry] = useState(() => guessCountry());
  const [currency, setCurrency] = useState(country.currency);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const chooseAccount = async () => {
    const picked = await pickGoogleAccountEmail();
    if (picked) setEmail(picked);
  };

  useEffect(() => {
    if (isNative()) void chooseAccount();
  }, []);

  const onCountryChange = (code: string) => {
    const next = COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];
    setCountry(next);
    setCurrency(next.currency);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    completeOnboarding({ email, displayName: name, countryCode: country.code, currency });
  };

  return (
    <div className="min-h-screen bg-slate-100/70 flex items-center justify-center px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <form onSubmit={submit} className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shadow-indigo-200">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">Welcome to FinWise</h1>
            <p className="text-xs text-slate-500">Set up your account to start tracking expenses</p>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="onb-email">
            <Mail className="w-3.5 h-3.5 text-indigo-600" /> Email
          </label>
          <input
            id="onb-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="you@gmail.com"
            className={inputClass}
          />
          {isNative() && (
            <button
              type="button"
              onClick={() => void chooseAccount()}
              className="mt-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
            >
              Use a Google account on this phone
            </button>
          )}
          {error && <p className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
        </div>

        <div>
          <label className={labelClass} htmlFor="onb-name">
            <User className="w-3.5 h-3.5 text-indigo-600" /> Name <span className="normal-case font-medium text-slate-400">(optional)</span>
          </label>
          <input id="onb-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={inputClass} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="onb-country">
              <Globe className="w-3.5 h-3.5 text-indigo-600" /> Country
            </label>
            <select id="onb-country" value={country.code} onChange={(e) => onCountryChange(e.target.value)} className={inputClass}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="onb-currency">
              <Coins className="w-3.5 h-3.5 text-indigo-600" /> Currency
            </label>
            <select id="onb-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
              {settings.supportedCurrencies.filter((c) => SERVER_CURRENCIES.has(c.code)).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
        >
          Continue <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Your expenses are saved on this phone and work offline. They sync to the FinWise server when you are online.
        </p>
      </form>
    </div>
  );
};
