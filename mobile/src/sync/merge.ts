import type { BudgetLimit, Expense, Subscription } from "../types";
import type { OutboxChange, SyncEntity } from "./outbox";

interface Identified {
  id: string;
  updatedAt?: string;
}

export interface RemoteChange {
  entity: SyncEntity;
  id: string;
  deleted: boolean;
  version: number;
  data: Record<string, unknown> | null;
}

/** Fields that stay on the phone only (receipt photos are uploaded separately). */
const LOCAL_ONLY: Record<SyncEntity, string[]> = {
  expense: ["receiptImage"],
  subscription: [],
  budget: [],
};

/** Local record → change for the outbox. */
export function toChange(entity: SyncEntity, record: Identified, fallbackCurrency: string): OutboxChange {
  const data: Record<string, unknown> = { ...record };
  for (const k of [...LOCAL_ONLY[entity], "id"]) delete data[k];
  if (entity !== "budget" && !data.currency) data.currency = fallbackCurrency;
  return { entity, id: record.id, updatedAt: record.updatedAt || new Date().toISOString(), deleted: false, data };
}

/**
 * Changes between two versions of a list (state before and after a local edit).
 * Unchanged records keep their object identity in React state, so a reference check is enough.
 */
export function diffForOutbox<T extends Identified>(
  entity: SyncEntity,
  before: T[],
  after: T[],
  fallbackCurrency: string,
): OutboxChange[] {
  const prev = new Map(before.map((r) => [r.id, r]));
  const changes: OutboxChange[] = [];
  const now = new Date().toISOString();
  for (const r of after) {
    if (prev.get(r.id) !== r) changes.push(toChange(entity, r, fallbackCurrency));
    prev.delete(r.id);
  }
  for (const id of prev.keys()) changes.push({ entity, id, updatedAt: now, deleted: true });
  return changes;
}

/**
 * Applies server changes to a local list. Records with an unsent local change are skipped,
 * so a pending offline edit is never overwritten.
 */
export function applyRemote<T extends Identified>(
  list: T[],
  entity: SyncEntity,
  changes: RemoteChange[],
  hasPending: (entity: SyncEntity, id: string) => boolean,
): T[] {
  const relevant = changes.filter((c) => c.entity === entity && !hasPending(entity, c.id));
  if (relevant.length === 0) return list;
  const byId = new Map(list.map((r) => [r.id, r]));
  for (const c of relevant) {
    if (c.deleted || !c.data) {
      byId.delete(c.id);
      continue;
    }
    const local = byId.get(c.id) as Record<string, unknown> | undefined;
    const merged: Record<string, unknown> = { ...(local || {}) };
    for (const [k, v] of Object.entries(c.data)) {
      if (LOCAL_ONLY[entity].includes(k)) continue;
      // null from the server means the field was cleared on another device
      if (v === null || v === undefined) delete merged[k];
      else merged[k] = v;
    }
    byId.set(c.id, { ...merged, id: c.id } as unknown as T);
  }
  const merged = Array.from(byId.values());
  if (entity === "expense") {
    (merged as unknown as Expense[]).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }
  return merged;
}

export type SyncedLists = { expenses: Expense[]; subscriptions: Subscription[]; budgets: BudgetLimit[] };
