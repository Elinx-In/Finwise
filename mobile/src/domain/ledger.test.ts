import { describe, expect, it } from "vitest";
import type { Expense } from "../types";
import { computeTotalSpending, computeCategorySummaries } from "./ledger";

const exp = (over: Partial<Expense>): Expense => ({
  id: Math.random().toString(),
  title: "test",
  amount: 0,
  date: "2026-01-01",
  category: "Other",
  tags: [],
  paymentMethod: "Card",
  createdAt: "",
  ...over,
});

describe("Personal Ledger Calculations", () => {
  it("computes total spending correctly", () => {
    const expenses = [exp({ amount: 50.25 }), exp({ amount: 49.75 })];
    expect(computeTotalSpending(expenses)).toBe(100.0);
  });

  it("groups spending by category and orders by highest total", () => {
    const expenses = [
      exp({ category: "Food & Dining", amount: 40 }),
      exp({ category: "Groceries", amount: 100 }),
      exp({ category: "Food & Dining", amount: 20 }),
    ];
    const summaries = computeCategorySummaries(expenses);
    expect(summaries[0]).toEqual({ category: "Groceries", total: 100, count: 1 });
    expect(summaries[1]).toEqual({ category: "Food & Dining", total: 60, count: 2 });
  });
});
