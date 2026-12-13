/**
 * Tiny safe wrapper around localStorage.
 *
 * localStorage can throw (private mode, quota exceeded, storage disabled) and can be absent
 * (unit tests / SSR). Every read/write in the app goes through here so a storage problem can
 * never crash the UI; it degrades to an in-memory store instead.
 */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStore implements KeyValueStore {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

const memory = new MemoryStore();
let override: KeyValueStore | null = null;

/** Test hook. */
export const __setStorageForTests = (store: KeyValueStore | null) => {
  override = store;
};

const backing = (): KeyValueStore => {
  if (override) return override;
  try {
    if (typeof localStorage !== "undefined") {
      // Probe: accessing localStorage can itself throw (SecurityError).
      const probe = "__finwise_probe__";
      localStorage.setItem(probe, "1");
      localStorage.removeItem(probe);
      return localStorage;
    }
  } catch {
    /* fall through to memory */
  }
  return memory;
};

export const storage = {
  get(key: string): string | null {
    try {
      return backing().getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): boolean {
    try {
      backing().setItem(key, value);
      return true;
    } catch (e) {
      console.warn(`[storage] could not persist "${key}"`, e);
      return false;
    }
  },
  remove(key: string): void {
    try {
      backing().removeItem(key);
    } catch {
      /* ignore */
    }
  },
  getJSON<T>(key: string, fallback: T): T {
    const raw = this.get(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  setJSON(key: string, value: unknown): boolean {
    try {
      return this.set(key, JSON.stringify(value));
    } catch (e) {
      console.warn(`[storage] could not serialise "${key}"`, e);
      return false;
    }
  },
};
