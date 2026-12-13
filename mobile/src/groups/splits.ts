import type { SplitType } from "./types";

const cents = (n: number) => Math.round(n * 100);

/**
 * Same rules as the server (backend/app/services/splits.py): shares are rounded down to cents and the
 * leftover cents go to the members with the largest rounding loss, so shares add up to the amount.
 */
export function previewShares(
  amount: number,
  type: SplitType,
  values: Record<string, number | null>,
): { shares: Record<string, number>; error: string | null } {
  const ids = Object.keys(values);
  const total = cents(amount);
  const out: Record<string, number> = {};
  if (!ids.length || total <= 0)
    return {
      shares: {},
      error: total <= 0 ? "Enter an amount" : "Pick at least one member",
    };

  if (type === "exact") {
    const sum = ids.reduce((s, id) => s + cents(values[id] || 0), 0);
    ids.forEach((id) => (out[id] = cents(values[id] || 0) / 100));
    return {
      shares: out,
      error:
        sum === total
          ? null
          : `Amounts add up to ${(sum / 100).toFixed(2)}, not ${(total / 100).toFixed(2)}`,
    };
  }

  let weights: number[];
  if (type === "equal") weights = ids.map(() => 1);
  else weights = ids.map((id) => Math.max(0, values[id] || 0));
  const wsum = weights.reduce((a, b) => a + b, 0);
  if (type === "percent" && Math.abs(wsum - 100) > 0.001)
    return { shares: {}, error: `Percentages add up to ${wsum}%, not 100%` };
  if (wsum <= 0) return { shares: {}, error: "Enter at least one share" };

  const exact = weights.map((w) => (total * w) / wsum);
  const raw = exact.map(Math.floor);
  const left = total - raw.reduce((a, b) => a + b, 0);
  ids
    .map((_, i) => i)
    .sort((a, b) => exact[b] - raw[b] - (exact[a] - raw[a]))
    .slice(0, left)
    .forEach((i) => (raw[i] += 1));
  ids.forEach((id, i) => (out[id] = raw[i] / 100));
  return { shares: out, error: null };
}
