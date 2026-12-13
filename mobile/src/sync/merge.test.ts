import { describe, expect, it } from "vitest";
import type { Expense } from "../types";
import { applyRemote, diffForOutbox, RemoteChange } from "./merge";

const exp = (id: string, over: Partial<Expense> = {}): Expense => ({
  id,
  title: "Tea",
  amount: 20,
  currency: "INR",
  date: "2026-12-13",
  category: "Food & Dining",
  tags: [],
  paymentMethod: "UPI",
  createdAt: "2026-12-13T08:00:00Z",
  updatedAt: "2026-12-13T08:00:00Z",
  ...over,
});

describe("diffForOutbox", () => {
  it("queues new, edited and deleted records but not unchanged ones", () => {
    const a = exp("a");
    const b = exp("b");
    const c = exp("c");
    const bEdited = { ...b, amount: 30, updatedAt: "2026-12-13T09:00:00Z" };
    const d = exp("d", { receiptImage: "data:image/png;base64,xx", currency: undefined });
    const changes = diffForOutbox("expense", [a, b, c], [a, bEdited, d], "EUR");
    expect(changes.map((x) => [x.id, x.deleted])).toEqual([
      ["b", false],
      ["d", false],
      ["c", true],
    ]);
    const dChange = changes.find((x) => x.id === "d")!;
    expect(dChange.data).not.toHaveProperty("receiptImage");
    expect(dChange.data?.currency).toBe("EUR");
  });
});

describe("applyRemote", () => {
  const remote = (id: string, data: object | null, deleted = false): RemoteChange => ({
    entity: "expense",
    id,
    deleted,
    version: 1,
    data: data as Record<string, unknown> | null,
  });

  it("adds, updates and deletes, keeping the local receipt photo", () => {
    const local = [exp("a", { receiptImage: "photo" }), exp("b")];
    const out = applyRemote(
      local,
      "expense",
      [remote("a", { ...exp("a"), amount: 99, notes: null }), remote("b", null, true), remote("c", exp("c", { date: "2026-12-14" }))],
      () => false,
    );
    expect(out.map((e) => e.id)).toEqual(["c", "a"]);
    expect(out[1].amount).toBe(99);
    expect(out[1].receiptImage).toBe("photo");
    expect(out[1]).not.toHaveProperty("notes");
  });

  it("clears a field the server sent as null", () => {
    const out = applyRemote([exp("a", { notes: "old note", merchant: "Cafe" })], "expense",
      [remote("a", { ...exp("a"), notes: null, merchant: null })], () => false);
    expect(out[0]).not.toHaveProperty("notes");
    expect(out[0]).not.toHaveProperty("merchant");
  });

  it("does not overwrite a record that has an unsent local edit", () => {
    const local = [exp("a", { amount: 5 })];
    const out = applyRemote(local, "expense", [remote("a", { ...exp("a"), amount: 99 })], () => true);
    expect(out).toBe(local);
  });
});
