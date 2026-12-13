import { findDate, suggestCategory, toNumber } from "../scan/parseReceipt";
import type { SmsTemplate } from "./templates";

export interface SmsTransaction {
  amount: number;
  currency: string;
  merchant: string | null;
  account: string | null;
  /** Bank reference (UPI ref etc.), prefixed with the bank so two banks can't collide. */
  reference: string | null;
  date: string;
  bank: string | null;
  category: string | null;
  /** False when no bank template matched and the generic reader was used: the user should check it. */
  fromTemplate: boolean;
}

const compiled = new Map<string, RegExp | null>();
const re = (pattern: string) => {
  if (!compiled.has(pattern)) {
    try {
      compiled.set(pattern, new RegExp(pattern, "i"));
    } catch {
      compiled.set(pattern, null); // a bad template from the server must not break the import
    }
  }
  return compiled.get(pattern)!;
};

const toIso = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function cleanMerchant(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let m = raw.trim().replace(/[.;,]+$/, "");
  if (m.includes("@")) m = m.split("@")[0]; // VPA like swiggy@icici
  m = m.replace(/[._-]+/g, " ").replace(/\s{2,}/g, " ").trim();
  if (!m) return null;
  return m === m.toUpperCase() || m === m.toLowerCase() ? m.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : m;
}

const DEBIT = /\b(debited|spent|sent|paid|withdrawn|purchase|txn of|transaction of|dr\b)/i;
const CREDIT_ONLY = /\b(credited to your|received|refund|cashback|deposited)\b/i;
const OTP = /\b(otp|one time password|verification code)\b/i;
const MONEY = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;

/** Turns a bank SMS into a debit transaction, or null if it isn't one (OTP, credit, promo...). */
export function parseBankSms(
  sender: string,
  body: string,
  receivedAt: number,
  templates: SmsTemplate[],
  currency = "INR",
): SmsTransaction | null {
  if (OTP.test(body)) return null;
  for (const t of templates) {
    const s = re(t.senderPattern);
    const b = re(t.bodyPattern);
    if (!s || !b || !s.test(sender)) continue;
    const m = body.match(b);
    if (!m?.groups?.amount) continue;
    if (t.type !== "debit") return null;
    const amount = toNumber(m.groups.amount);
    if (!amount) continue;
    const merchant = cleanMerchant(m.groups.merchant);
    return {
      amount,
      currency,
      merchant,
      account: m.groups.account || null,
      reference: m.groups.ref ? `${t.bank}:${m.groups.ref}` : null,
      date: (m.groups.date && findDate(m.groups.date)) || toIso(receivedAt),
      bank: t.bank,
      category: suggestCategory(merchant, body),
      fromTemplate: true,
    };
  }
  // No template: only take messages that clearly look like a debit, and let the user confirm.
  if (!DEBIT.test(body) || (CREDIT_ONLY.test(body) && !/debited/i.test(body))) return null;
  const money = body.match(MONEY);
  const amount = money ? toNumber(money[1]) : null;
  if (!amount) return null;
  const ref = body.match(/(?:ref(?:erence)?\s*(?:no\.?|number)?|upi)[:\s#.]*(\d{6,})/i);
  const to = body.match(/\b(?:to|at)\s+(?:vpa\s+)?([\w@.&' -]{3,40}?)(?=\s+(?:on|ref|upi|via|for|avl|bal)\b|[.;,(]|$)/i);
  const merchant = cleanMerchant(to?.[1]);
  return {
    amount,
    currency,
    merchant,
    account: body.match(/a\/?c\s*(?:no\.?)?\s*[xX*]*(\d{3,6})/i)?.[1] || null,
    reference: ref ? `${sender.replace(/^[A-Z]{2}-/, "")}:${ref[1]}` : null,
    date: findDate(body) || toIso(receivedAt),
    bank: null,
    category: suggestCategory(merchant, body),
    fromTemplate: false,
  };
}
