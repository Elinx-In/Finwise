import { storage } from "../lib/storage";

export type SyncEntity = "expense" | "subscription" | "budget";

export interface OutboxChange {
  entity: SyncEntity;
  id: string;
  updatedAt: string;
  deleted: boolean;
  data?: Record<string, unknown>;
}

const OUTBOX_KEY = "finwise_outbox_v1";
const CURSOR_KEY = "finwise_sync_cursor_v1";

type Listener = () => void;
const listeners = new Set<Listener>();

const keyOf = (entity: SyncEntity, id: string) => `${entity}:${id}`;

const read = (): Record<string, OutboxChange> => storage.getJSON<Record<string, OutboxChange>>(OUTBOX_KEY, {});

const write = (box: Record<string, OutboxChange>) => {
  storage.setJSON(OUTBOX_KEY, box);
  listeners.forEach((l) => l());
};

/**
 * Pending local changes, kept on the phone until the server confirms them.
 * Only the latest change per record is kept, so editing a record 5 times offline uploads it once.
 */
export const outbox = {
  queue(changes: OutboxChange[]) {
    if (changes.length === 0) return;
    const box = read();
    for (const c of changes) box[keyOf(c.entity, c.id)] = c;
    write(box);
  },
  list(): OutboxChange[] {
    return Object.values(read());
  },
  size(): number {
    return Object.keys(read()).length;
  },
  has(entity: SyncEntity, id: string): boolean {
    return keyOf(entity, id) in read();
  },
  /** Removes sent changes, unless the record was changed again while the request was in flight. */
  confirm(sent: OutboxChange[]) {
    const box = read();
    let removed = false;
    for (const c of sent) {
      const k = keyOf(c.entity, c.id);
      if (box[k] && box[k].updatedAt === c.updatedAt && box[k].deleted === c.deleted) {
        delete box[k];
        removed = true;
      }
    }
    if (removed) write(box);
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getCursor(): number {
    return Number(storage.get(CURSOR_KEY) || 0);
  },
  setCursor(cursor: number) {
    storage.set(CURSOR_KEY, String(cursor));
  },
  clear() {
    write({});
    storage.remove(CURSOR_KEY);
  },
};
