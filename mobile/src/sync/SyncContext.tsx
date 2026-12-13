import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { useExpenses } from "../context/ExpenseContext";
import { ApiError, apiRequest, getApiBaseUrl, setApiBaseUrl } from "../lib/api";
import { isNative } from "../lib/platform";
import { storage } from "../lib/storage";
import type { RemoteChange } from "./merge";
import { outbox } from "./outbox";
import { UserProfile, loadProfile, newDeviceId, saveProfile } from "./profile";

export type SyncStatus = "idle" | "syncing" | "offline" | "error" | "no-server";

interface SyncContextType {
  profile: UserProfile | null;
  status: SyncStatus;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  serverUrl: string;
  completeOnboarding: (input: { email: string; displayName?: string; countryCode: string; currency: string }) => void;
  syncNow: () => Promise<void>;
  /** Saves a new server address (e.g. a new ngrok URL) after checking that it answers. */
  changeServerUrl: (url: string) => Promise<void>;
}

interface SyncResponse {
  results: { entity: string; id: string; status: "applied" | "stale" | "rejected"; error: string | null }[];
  changes: RemoteChange[];
  cursor: number;
  hasMore: boolean;
}

const LAST_SYNC_KEY = "finwise_last_sync_v1";
const BATCH_SIZE = 200;
const PERIODIC_SYNC_MS = 60_000;
const DEBOUNCE_MS = 1_500;

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { applyRemoteChanges, queueAllForSync, updateSettings } = useExpenses();
  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfile());
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [pendingCount, setPendingCount] = useState(() => outbox.size());
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => storage.get(LAST_SYNC_KEY));
  const [lastError, setLastError] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());

  const running = useRef(false);
  const rerun = useRef(false);
  const latest = useRef({ profile, applyRemoteChanges, queueAllForSync });
  latest.current = { profile, applyRemoteChanges, queueAllForSync };

  const runSync = useCallback(async () => {
    if (running.current) {
      rerun.current = true;
      return;
    }
    let current = latest.current.profile;
    if (!current) return;
    if (!getApiBaseUrl()) {
      setStatus("no-server");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
      return;
    }
    running.current = true;
    setStatus("syncing");
    try {
      if (!current.token) {
        const reg = await apiRequest<{ token: string; user: { id: string } }>("POST", "/api/v1/auth/register", {
          body: {
            email: current.email,
            displayName: current.displayName || null,
            countryCode: current.countryCode,
            currency: current.currency,
            deviceId: current.deviceId,
            platform: isNative() ? "android" : "web",
          },
        });
        current = { ...current, token: reg.token, userId: reg.user.id };
        saveProfile(current);
        setProfile(current);
        latest.current.profile = current;
        outbox.setCursor(0);
        latest.current.queueAllForSync();
      }

      const rejected: string[] = [];
      for (let round = 0; round < 50; round++) {
        const batch = outbox.list().slice(0, BATCH_SIZE);
        const res = await apiRequest<SyncResponse>("POST", "/api/v1/sync", {
          token: current.token,
          body: { cursor: outbox.getCursor(), changes: batch },
        });
        // applied and stale are both done; rejected records are dropped so they cannot block the queue.
        outbox.confirm(batch);
        res.results.filter((r) => r.status === "rejected").forEach((r) => rejected.push(`${r.id}: ${r.error}`));
        latest.current.applyRemoteChanges(res.changes);
        outbox.setCursor(res.cursor);
        if (!res.hasMore && outbox.size() === 0) break;
      }
      const now = new Date().toISOString();
      storage.set(LAST_SYNC_KEY, now);
      setLastSyncedAt(now);
      setLastError(rejected.length ? `Server rejected ${rejected.length} record(s): ${rejected.slice(0, 3).join("; ")}` : null);
      setStatus(rejected.length ? "error" : "idle");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && current) {
        // Token revoked or database reset: register again on the next run.
        const reset = { ...current, token: undefined, userId: undefined };
        saveProfile(reset);
        setProfile(reset);
        latest.current.profile = reset;
        rerun.current = true;
      }
      setLastError(e instanceof Error ? e.message : String(e));
      setStatus(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error");
    } finally {
      running.current = false;
      setPendingCount(outbox.size());
      if (rerun.current) {
        rerun.current = false;
        setTimeout(() => void runSync(), DEBOUNCE_MS);
      }
    }
  }, []);

  // Triggers: start-up, back online, app resumed, every minute, and shortly after any local change.
  useEffect(() => {
    if (!profile) return;
    void runSync();
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = outbox.subscribe(() => {
      setPendingCount(outbox.size());
      clearTimeout(debounce);
      debounce = setTimeout(() => void runSync(), DEBOUNCE_MS);
    });
    const onOnline = () => void runSync();
    const onOffline = () => setStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const timer = setInterval(() => void runSync(), PERIODIC_SYNC_MS);
    let resumeListener: Promise<{ remove: () => void }> | null = null;
    try {
      resumeListener = CapApp.addListener("resume", () => void runSync());
    } catch {
      /* browser */
    }
    return () => {
      unsubscribe();
      clearTimeout(debounce);
      clearInterval(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      resumeListener?.then((l) => l.remove()).catch(() => {});
    };
    // Re-run only when the user is (re)set, not on every profile token update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.email, runSync]);

  const completeOnboarding: SyncContextType["completeOnboarding"] = (input) => {
    const next: UserProfile = {
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName?.trim() || undefined,
      countryCode: input.countryCode,
      currency: input.currency,
      deviceId: profile?.deviceId || newDeviceId(),
    };
    saveProfile(next);
    updateSettings({ defaultCurrency: input.currency });
    setProfile(next);
  };

  const changeServerUrl = async (url: string) => {
    const clean = url.trim().replace(/\/+$/, "");
    if (!/^https?:\/\/[^\s/]+/i.test(clean)) throw new Error("Enter a full address, e.g. https://xxxx.ngrok-free.app");
    await apiRequest<{ status: string }>("GET", "/health", { baseUrl: clean });
    setApiBaseUrl(clean);
    setServerUrl(getApiBaseUrl());
    void runSync();
  };

  return (
    <SyncContext.Provider
      value={{
        profile,
        status,
        pendingCount,
        lastSyncedAt,
        lastError,
        serverUrl,
        completeOnboarding,
        syncNow: runSync,
        changeServerUrl,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
};

export const useSync = (): SyncContextType => {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync must be used inside SyncProvider");
  return ctx;
};
