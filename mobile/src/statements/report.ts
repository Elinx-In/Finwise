import type { Expense } from "../types";
import type { ParsedTxn } from "./parseStatement";

export interface StatementTxn extends ParsedTxn {
  id: string;
  statementId: string;
  currency: string;
  /** Same transaction in two overlapping statements has the same key, so it's kept once. */
  key: string;
  /** Later uploads that also contain this transaction; it is kept until all of them are removed. */
  alsoIn?: string[];
  expenseId?: string;
}

export interface StatementFile {
  id: string;
  fileName: string;
  bank: string | null;
  currency: string;
  from: string;
  to: string;
  count: number;
  importedAt: string;
}

export const txnKey = (t: Pick<ParsedTxn, "date" | "type" | "amount" | "description">, currency: string) =>
  [t.date, t.type, t.amount.toFixed(2), currency, t.description.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")].join("|");

/** Keys for one statement's rows; identical rows in the same file (two equal ATM withdrawals in a day) are numbered so both are kept. */
export function statementKeys(txns: ParsedTxn[], currency: string): string[] {
  const seen = new Map<string, number>();
  return txns.map((t) => {
    const base = txnKey(t, currency);
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base}#${n}` : base;
  });
}

export const merchantKey = (m: string) => m.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export const monthLabel = (month: string, style: "long" | "short" = "long") => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: style, year: style === "long" ? "numeric" : "2-digit", timeZone: "UTC" });
};

export function monthsWithData(txns: StatementTxn[], currency: string): string[] {
  return [...new Set(txns.filter((t) => t.currency === currency).map((t) => t.date.slice(0, 7)))].sort().reverse();
}

const DAY = 86_400_000;
/**
 * Pairs statement debits with expenses already in FinWise (same amount and currency, within 2 days).
 * Each expense pairs with one debit at most, so of two equal payments only one counts as logged.
 */
export function matchExpenses(txns: StatementTxn[], expenses: Expense[]): Map<string, Expense> {
  const byId = new Map(expenses.map((e) => [e.id, e]));
  const out = new Map<string, Expense>();
  const taken = new Set<string>();
  for (const t of txns) {
    const e = t.expenseId ? byId.get(t.expenseId) : undefined;
    if (e && !taken.has(e.id)) {
      out.set(t.id, e);
      taken.add(e.id);
    }
  }
  // Closest dates pair first, so a payment on the 30th can't take the expense logged for an equal payment on the 1st.
  const pairs: { t: StatementTxn; e: Expense; gap: number }[] = [];
  for (const t of txns) {
    if (t.type !== "debit" || out.has(t.id)) continue;
    for (const e of expenses) {
      const gap = Math.abs(Date.parse(e.date) - Date.parse(t.date));
      if (!taken.has(e.id) && (e.currency || t.currency) === t.currency && Math.abs(e.amount - t.amount) < 0.01 && gap <= 2 * DAY)
        pairs.push({ t, e, gap });
    }
  }
  pairs.sort((a, b) => a.gap - b.gap || a.t.date.localeCompare(b.t.date));
  for (const { t, e } of pairs) {
    if (out.has(t.id) || taken.has(e.id)) continue;
    out.set(t.id, e);
    taken.add(e.id);
  }
  return out;
}

export interface CategoryLine {
  category: string;
  amount: number;
  count: number;
  share: number;
  prev: number;
}

export interface MonthReport {
  month: string;
  spent: number;
  received: number;
  count: number;
  prevSpent: number | null;
  prevReceived: number | null;
  /** Average spend of up to 3 earlier months that have statement data. */
  avgSpent: number | null;
  avgMonths: number;
  categories: CategoryLine[];
  income: CategoryLine[];
  merchants: { merchant: string; amount: number; count: number }[];
  trend: { month: string; spent: number; received: number; hasData: boolean }[];
  /** Spend logged in FinWise for the same month and currency (from expenses on this phone). */
  logged: number;
  notInExpenses: StatementTxn[];
}

const sum = (xs: StatementTxn[]) => Math.round(xs.reduce((s, t) => s + t.amount, 0) * 100) / 100;

function byCategory(now: StatementTxn[], prev: StatementTxn[]): CategoryLine[] {
  const total = sum(now) || 1;
  const map = new Map<string, CategoryLine>();
  for (const t of now) {
    const l = map.get(t.category) || { category: t.category, amount: 0, count: 0, share: 0, prev: 0 };
    l.amount += t.amount;
    l.count++;
    map.set(t.category, l);
  }
  for (const t of prev) {
    const l = map.get(t.category);
    if (l) l.prev += t.amount;
  }
  return [...map.values()]
    .map((l) => ({ ...l, amount: Math.round(l.amount * 100) / 100, prev: Math.round(l.prev * 100) / 100, share: l.amount / total }))
    .sort((a, b) => b.amount - a.amount);
}

export function buildReport(txns: StatementTxn[], expenses: Expense[], month: string, currency: string): MonthReport {
  const mine = txns.filter((t) => t.currency === currency);
  const inMonth = (m: string) => mine.filter((t) => t.date.startsWith(m));
  const months = new Set(mine.map((t) => t.date.slice(0, 7)));
  const now = inMonth(month);
  const debits = now.filter((t) => t.type === "debit");
  const credits = now.filter((t) => t.type === "credit");
  const prevMonth = shiftMonth(month, -1);
  const prev = inMonth(prevMonth);
  const prevHas = months.has(prevMonth);

  const earlier = [...months].filter((m) => m < month).sort().reverse().slice(0, 3);
  const avgSpent = earlier.length
    ? Math.round((earlier.reduce((s, m) => s + sum(inMonth(m).filter((t) => t.type === "debit")), 0) / earlier.length) * 100) / 100
    : null;

  const merchants = new Map<string, { merchant: string; amount: number; count: number }>();
  for (const t of debits) {
    const m = merchants.get(t.merchant) || { merchant: t.merchant, amount: 0, count: 0 };
    m.amount += t.amount;
    m.count++;
    merchants.set(t.merchant, m);
  }

  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    const xs = inMonth(m);
    return { month: m, spent: sum(xs.filter((t) => t.type === "debit")), received: sum(xs.filter((t) => t.type === "credit")), hasData: months.has(m) };
  });

  const monthExpenses = expenses.filter((e) => e.date.startsWith(month) && (e.currency || currency) === currency);
  const matches = matchExpenses(mine, expenses);
  const notInExpenses = debits.filter((t) => !matches.has(t.id));

  return {
    month,
    spent: sum(debits),
    received: sum(credits),
    count: now.length,
    prevSpent: prevHas ? sum(prev.filter((t) => t.type === "debit")) : null,
    prevReceived: prevHas ? sum(prev.filter((t) => t.type === "credit")) : null,
    avgSpent,
    avgMonths: earlier.length,
    categories: byCategory(debits, prev.filter((t) => t.type === "debit")),
    income: byCategory(credits, prev.filter((t) => t.type === "credit")),
    merchants: [...merchants.values()].sort((a, b) => b.amount - a.amount).slice(0, 5).map((m) => ({ ...m, amount: Math.round(m.amount * 100) / 100 })),
    trend,
    logged: Math.round(monthExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100,
    notInExpenses,
  };
}
