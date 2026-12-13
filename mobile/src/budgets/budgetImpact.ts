import type { BudgetLimit, Expense } from "../types";

export type BudgetState = "ok" | "near" | "over";

export interface BudgetImpact {
  category: string;
  limit: number;
  spentBefore: number;
  spentAfter: number;
  percentAfter: number;
  state: BudgetState;
}

/** Green below the alert threshold (default 80%), amber from the threshold to 100%, red above 100%. */
export const budgetState = (percent: number, threshold = 80): BudgetState =>
  percent > 100 ? "over" : percent >= threshold ? "near" : "ok";

/**
 * What a new or edited expense does to the monthly budgets of its month: the category cap and the overall cap.
 * Works on the phone's own data, so the warning also shows offline.
 */
export function budgetImpact(
  budgets: BudgetLimit[],
  expenses: Expense[],
  draft: { amount: number; category: string; date: string; excludeId?: string },
): BudgetImpact[] {
  const month = draft.date.slice(0, 7);
  const inMonth = expenses.filter((e) => e.date.startsWith(month) && e.id !== draft.excludeId);
  return budgets
    .filter((b) => b.limitAmount > 0 && (b.category === "TOTAL" || b.category === draft.category))
    .map((b) => {
      const spentBefore = inMonth.filter((e) => b.category === "TOTAL" || e.category === b.category).reduce((s, e) => s + e.amount, 0);
      const spentAfter = spentBefore + draft.amount;
      const percentAfter = (spentAfter / b.limitAmount) * 100;
      return {
        category: b.category === "TOTAL" ? "Overall" : b.category,
        limit: b.limitAmount,
        spentBefore: Math.round(spentBefore * 100) / 100,
        spentAfter: Math.round(spentAfter * 100) / 100,
        percentAfter: Math.round(percentAfter),
        state: budgetState(percentAfter, b.alertThresholdPercentage || 80),
      };
    });
}
