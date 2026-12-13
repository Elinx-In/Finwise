import { describe, expect, it } from "vitest";
import { previewShares } from "./splits";

describe("previewShares", () => {
  it("splits equally and gives leftover cents to the first members", () => {
    const r = previewShares(100, "equal", { a: null, b: null, c: null });
    expect(r.error).toBeNull();
    expect(r.shares).toEqual({ a: 33.34, b: 33.33, c: 33.33 });
  });
  it("checks exact amounts add up", () => {
    expect(previewShares(50, "exact", { a: 20, b: 20 }).error).toMatch(
      /40.00, not 50.00/,
    );
    expect(previewShares(50, "exact", { a: 20, b: 30 }).shares).toEqual({
      a: 20,
      b: 30,
    });
  });
  it("needs percentages to total 100", () => {
    expect(previewShares(80, "percent", { a: 50, b: 40 }).error).toMatch(/90%/);
    expect(previewShares(80, "percent", { a: 75, b: 25 }).shares).toEqual({
      a: 60,
      b: 20,
    });
  });
  it("splits by shares", () => {
    expect(previewShares(10, "shares", { a: 2, b: 1 }).shares).toEqual({
      a: 6.67,
      b: 3.33,
    });
  });
});
