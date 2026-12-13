import type { Expense, Subscription } from "../types";
import type { SmsTransaction } from "./parseSms";

export type SmsDecision =
  | { kind: "already-imported"; expenseId: string }
  | { kind: "subscription-paid"; subscriptionId: string; expenseId: string }
  | { kind: "subscription-due"; subscriptionId: string }
  | { kind: "possible-duplicate"; expenseId: string }
  | { kind: "new" };

const DAY = 86_400_000;
const days = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / DAY;
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);

/** Does this payment look like the subscription (name in the SMS, amount within 5%)? */
export function matchesSubscription(sub: Subscription, txn: SmsTransaction, body: string): boolean {
  if (sub.status !== "active") return false;
  const hay = `${txn.merchant || ""} ${body}`.toLowerCase();
  const keys = words(sub.name);
  if (!keys.length || !keys.some((k) => hay.includes(k))) return false;
  return Math.abs(txn.amount - sub.amount) <= sub.amount * 0.05 + 0.01;
}

/**
 * What to do with a parsed bank SMS, checked against what's already in the ledger:
 * same bank reference -> skip; matches a subscription -> link or flag it as already paid;
 * same amount within 2 days -> ask the user (Add / Merge / Ignore).
 */
export function decide(txn: SmsTransaction, body: string, expenses: Expense[], subscriptions: Subscription[]): SmsDecision {
  if (txn.reference) {
    const same = expenses.find((e) => e.smsReference === txn.reference);
    if (same) return { kind: "already-imported", expenseId: same.id };
  }
  for (const sub of subscriptions) {
    if (!matchesSubscription(sub, txn, body)) continue;
    const paid = expenses.find((e) => e.subscriptionId === sub.id && Math.abs(days(e.date, txn.date)) <= 5 && !e.smsReference);
    if (paid) return { kind: "subscription-paid", subscriptionId: sub.id, expenseId: paid.id };
    const due = days(txn.date, sub.nextRenewalDate);
    if (due >= -3 && due <= 5) return { kind: "subscription-due", subscriptionId: sub.id };
  }
  const close = expenses.find(
    (e) => !e.smsReference && Math.abs(e.amount - txn.amount) < 0.01 && Math.abs(days(e.date, txn.date)) <= 2,
  );
  if (close) return { kind: "possible-duplicate", expenseId: close.id };
  return { kind: "new" };
}
