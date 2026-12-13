import type { Expense } from "../types";

/**
 * Single-user Personal Ledger Mathematics & Analytics helpers.
 */

export interface CategorySummary {
  category: string;
  total: number;
  count: number;
}

export function computeTotalSpending(expenses: Expense[]): number {
  return Math.round(expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) * 100) / 100;
}

export function computeCategorySummaries(expenses: Expense[]): CategorySummary[] {
  const map: Record<string, { total: number; count: number }> = {};
  expenses.forEach((e) => {
    const cat = e.category || "Other";
    if (!map[cat]) map[cat] = { total: 0, count: 0 };
    map[cat].total += Number(e.amount) || 0;
    map[cat].count += 1;
  });

  return Object.entries(map)
    .map(([category, data]) => ({
      category,
      total: Math.round(data.total * 100) / 100,
      count: data.count,
    }))
    .sort((a, b) => b.total - a.total);
}
