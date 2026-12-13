import { describe, expect, it } from "vitest";
import { budgetImpact, budgetState } from "./budgetImpact";
import type { BudgetLimit, Expense } from "../types";

const b = (category: string, limitAmount: number): BudgetLimit => ({ id: category, category, limitAmount, alertThresholdPercentage: 80, notifyOnExceed: true });
const e = (id: string, amount: number, category: string, date = "2026-12-05"): Expense => ({ id, title: id, amount, category, date, tags: [], paymentMethod: "UPI", createdAt: "" });

describe("budgetState", () => {
  it("uses green / amber / red bands", () => {
    expect(budgetState(79)).toBe("ok");
    expect(budgetState(80)).toBe("near");
    expect(budgetState(100)).toBe("near");
    expect(budgetState(101)).toBe("over");
  });
});

describe("budgetImpact", () => {
  const budgets = [b("Food & Dining", 6000), b("TOTAL", 40000), b("Travel", 5000)];
  const expenses = [e("a", 5200, "Food & Dining"), e("b", 30000, "Shopping"), e("old", 9000, "Food & Dining", "2026-11-30")];
  it("checks the category and overall caps for the expense's month", () => {
    const r = budgetImpact(budgets, expenses, { amount: 1200, category: "Food & Dining", date: "2026-12-13" });
    expect(r).toEqual([
      { category: "Food & Dining", limit: 6000, spentBefore: 5200, spentAfter: 6400, percentAfter: 107, state: "over" },
      { category: "Overall", limit: 40000, spentBefore: 35200, spentAfter: 36400, percentAfter: 91, state: "near" },
    ]);
  });
  it("leaves out the expense being edited", () => {
    const r = budgetImpact(budgets, expenses, { amount: 5200, category: "Food & Dining", date: "2026-12-13", excludeId: "a" });
    expect(r[0].spentAfter).toBe(5200);
  });
});
