import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { registerPlugin } from "@capacitor/core";
import { useExpenses } from "../context/ExpenseContext";
import { useSync } from "../sync/SyncContext";
import { apiRequest } from "../lib/api";
import { isNative } from "../lib/platform";
import { storage } from "../lib/storage";
import type { Expense, Subscription } from "../types";
import { BUILT_IN_TEMPLATES, type SmsTemplate } from "./templates";
import { parseBankSms, type SmsTransaction } from "./parseSms";
import { decide, type SmsDecision } from "./duplicates";

interface SmsReaderPlugin {
  checkPermissions(): Promise<{ sms: string }>;
  requestPermissions(): Promise<{ sms: string }>;
  readInbox(o: { since: number; limit?: number }): Promise<{ messages: { id: string; sender: string; body: string; date: number }[] }>;
}
const SmsReader = registerPlugin<SmsReaderPlugin>("SmsReader");

export type SmsStatus = "added" | "review" | "ignored" | "merged";

/** A bank SMS the app has looked at. Kept on the phone only (never synced). */
export interface DetectedSms {
  id: string;
  sender: string;
  body: string;
  receivedAt: number;
  txn: SmsTransaction;
  reason: SmsDecision["kind"];
  status: SmsStatus;
  expenseId?: string;
  subscriptionId?: string;
  matchExpenseId?: string;
}

interface SmsSettings {
  enabled: boolean;
  autoAdd: boolean;
  lastScanAt: number;
}

interface SmsContextType {
  items: DetectedSms[];
  settings: SmsSettings;
  reviewCount: number;
  permission: "granted" | "denied" | "prompt" | "unavailable";
  scanning: boolean;
  setEnabled: (on: boolean) => Promise<void>;
  setAutoAdd: (on: boolean) => void;
  scanNow: () => Promise<void>;
  /** Processes one pasted message, for testing templates or banks without SMS access. */
  processPasted: (sender: string, body: string) => DetectedSms | null;
  addAnyway: (id: string) => void;
  merge: (id: string) => void;
  ignore: (id: string) => void;
  undo: (id: string) => void;
}

const ITEMS_KEY = "finwise_sms_detected_v1";
const SETTINGS_KEY = "finwise_sms_settings_v1";
const TEMPLATES_KEY = "finwise_sms_templates_v1";
const FIRST_SCAN_DAYS = 30;

const SmsContext = createContext<SmsContextType | undefined>(undefined);

const advance = (sub: Subscription, by = 1): string => {
  const d = new Date(sub.nextRenewalDate + "T00:00:00");
  if (sub.billingCycle === "weekly") d.setDate(d.getDate() + 7 * by);
  else if (sub.billingCycle === "quarterly") d.setMonth(d.getMonth() + 3 * by);
  else if (sub.billingCycle === "yearly") d.setFullYear(d.getFullYear() + by);
  else d.setMonth(d.getMonth() + by);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const SmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { expenses, subscriptions, addExpense, updateExpense, deleteExpense, updateSubscription, paymentMethodsList, categoriesList, settings: appSettings } =
    useExpenses();
  const { profile, status } = useSync();
  const [items, setItems] = useState<DetectedSms[]>(() => storage.getJSON(ITEMS_KEY, []));
  const [settings, setSettings] = useState<SmsSettings>(() =>
    storage.getJSON(SETTINGS_KEY, { enabled: false, autoAdd: true, lastScanAt: 0 }),
  );
  const [templates, setTemplates] = useState<SmsTemplate[]>(() => storage.getJSON(TEMPLATES_KEY, BUILT_IN_TEMPLATES));
  const [permission, setPermission] = useState<SmsContextType["permission"]>(isNative() ? "prompt" : "unavailable");
  const [scanning, setScanning] = useState(false);
  const scanningRef = useRef(false);

  useEffect(() => { storage.setJSON(ITEMS_KEY, items); }, [items]);
  useEffect(() => { storage.setJSON(SETTINGS_KEY, settings); }, [settings]);
  useEffect(() => { storage.setJSON(TEMPLATES_KEY, templates); }, [templates]);

  // Fresh templates from the server whenever online, so bank wording changes need no app update.
  useEffect(() => {
    if (!profile?.token || status !== "idle") return;
    apiRequest<SmsTemplate[]>("GET", "/api/v1/sms-templates", { token: profile.token })
      .then((list) => list.length && setTemplates(list))
      .catch(() => undefined);
  }, [profile?.token, status]);

  useEffect(() => {
    if (!isNative()) return;
    SmsReader.checkPermissions()
      .then((p) => setPermission(p.sms === "granted" ? "granted" : p.sms === "denied" ? "denied" : "prompt"))
      .catch(() => setPermission("unavailable"));
  }, []);

  const paymentMethod = paymentMethodsList.find((m) => /upi/i.test(m)) || paymentMethodsList.find((m) => /bank|debit/i.test(m)) || paymentMethodsList[0] || "UPI";

  const toExpense = useCallback(
    (d: Pick<DetectedSms, "id" | "txn" | "subscriptionId">, sub?: Subscription): Expense => {
      const t = d.txn;
      const category = sub?.category || (t.category && categoriesList.some((c) => c.name === t.category) ? t.category : "Other");
      return addExpense({
        // Same bank reference -> same id on every phone, so two imports of one debit merge on sync.
        id: t.reference ? `sms-${t.reference.replace(/[^A-Za-z0-9:]/g, "")}` : undefined,
        title: sub ? `${sub.name} payment` : t.merchant || `${t.bank || "Bank"} payment`,
        amount: t.amount,
        currency: t.currency,
        date: t.date,
        category,
        tags: sub ? ["sms", "subscription"] : ["sms"],
        paymentMethod,
        merchant: t.merchant || undefined,
        subscriptionId: sub?.id,
        isRecurring: !!sub,
        source: "sms",
        smsReference: t.reference || `sms:${d.id}`,
        notes: [t.bank, t.account ? `a/c ••${t.account}` : null].filter(Boolean).join(" · ") || undefined,
      });
    },
    [addExpense, categoriesList, paymentMethod],
  );

  /** Decides what to do with each message; `known` grows as expenses are added in the same batch. */
  const process = useCallback(
    (messages: { id: string; sender: string; body: string; date: number }[], seen: Set<string>): DetectedSms[] => {
      const known = [...expenses];
      const out: DetectedSms[] = [];
      const subs = new Map(subscriptions.map((s) => [s.id, s]));
      for (const m of [...messages].sort((a, b) => a.date - b.date)) {
        if (seen.has(m.id)) continue;
        const txn = parseBankSms(m.sender, m.body, m.date, templates); // v1 templates are Indian banks: INR
        if (!txn) continue;
        const dec = decide(txn, m.body, known, [...subs.values()]);
        if (dec.kind === "already-imported") continue;
        const item: DetectedSms = { id: m.id, sender: m.sender, body: m.body, receivedAt: m.date, txn, reason: dec.kind, status: "review" };
        if (dec.kind === "subscription-paid") {
          item.subscriptionId = dec.subscriptionId;
          item.matchExpenseId = dec.expenseId;
        } else if (dec.kind === "possible-duplicate") {
          item.matchExpenseId = dec.expenseId;
        } else if (dec.kind === "subscription-due") {
          item.subscriptionId = dec.subscriptionId;
        }
        const autoOk = settings.autoAdd && txn.fromTemplate && (dec.kind === "new" || dec.kind === "subscription-due");
        if (autoOk) {
          const sub = item.subscriptionId ? subs.get(item.subscriptionId) : undefined;
          const e = toExpense(item, sub);
          known.push(e);
          item.status = "added";
          item.expenseId = e.id;
          if (sub) {
            const next = { ...sub, nextRenewalDate: advance(sub) };
            subs.set(sub.id, next);
            updateSubscription(sub.id, { nextRenewalDate: next.nextRenewalDate });
          }
        }
        out.push(item);
      }
      return out;
    },
    [expenses, subscriptions, templates, settings.autoAdd, toExpense, updateSubscription],
  );

  const scanNow = useCallback(async () => {
    if (!isNative() || !settings.enabled || scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    try {
      // Oldest first, one page at a time, so a busy inbox never skips older bank alerts.
      let since = settings.lastScanAt || Date.now() - FIRST_SCAN_DAYS * 86_400_000;
      const PAGE = 500;
      const all: { id: string; sender: string; body: string; date: number }[] = [];
      for (;;) {
        const { messages } = await SmsReader.readInbox({ since, limit: PAGE });
        all.push(...messages);
        if (messages.length) since = Math.max(since, ...messages.map((m) => m.date));
        if (messages.length < PAGE) break;
      }
      const fresh = process(all, new Set(items.map((i) => i.id)));
      if (fresh.length) setItems((prev) => [...fresh.reverse(), ...prev].slice(0, 300));
      setSettings((s) => ({ ...s, lastScanAt: since }));
    } catch (e) {
      console.warn("SMS scan failed:", e);
      setPermission("denied");
    } finally {
      scanningRef.current = false;
      setScanning(false);
    }
  }, [settings.enabled, settings.lastScanAt, process, items]);

  // Check the inbox when the app opens and each time it comes back to the front.
  const scanRef = useRef(scanNow);
  scanRef.current = scanNow;
  useEffect(() => {
    if (!isNative() || !settings.enabled || permission !== "granted") return;
    void scanRef.current();
    const sub = CapApp.addListener("resume", () => void scanRef.current());
    return () => {
      void sub.then((h) => h.remove());
    };
  }, [settings.enabled, permission]);

  const setEnabled = async (on: boolean) => {
    if (on && isNative()) {
      const p = await SmsReader.requestPermissions().catch(() => ({ sms: "denied" }));
      const state = p.sms === "granted" ? "granted" : "denied";
      setPermission(state);
      if (state !== "granted") return;
    }
    setSettings((s) => ({ ...s, enabled: on }));
  };

  const update = (id: string, patch: Partial<DetectedSms>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const find = (id: string) => items.find((i) => i.id === id);

  const value: SmsContextType = {
    items,
    settings,
    reviewCount: items.filter((i) => i.status === "review").length,
    permission,
    scanning,
    setEnabled,
    setAutoAdd: (on) => setSettings((s) => ({ ...s, autoAdd: on })),
    scanNow,
    processPasted: (sender, body) => {
      const [item] = process([{ id: `paste-${Date.now()}`, sender: sender.trim() || "PASTED", body, date: Date.now() }], new Set());
      if (item) setItems((prev) => [item, ...prev]);
      return item || null;
    },
    addAnyway: (id) => {
      const item = find(id);
      if (!item) return;
      const sub = item.reason === "subscription-due" ? subscriptions.find((s) => s.id === item.subscriptionId) : undefined;
      const e = toExpense(item, sub);
      if (sub) updateSubscription(sub.id, { nextRenewalDate: advance(sub) });
      update(id, { status: "added", expenseId: e.id });
    },
    merge: (id) => {
      const item = find(id);
      const target = item && expenses.find((e) => e.id === item.matchExpenseId);
      if (!item || !target) return;
      updateExpense(target.id, {
        smsReference: item.txn.reference || `sms:${item.id}`,
        merchant: target.merchant || item.txn.merchant || undefined,
      });
      update(id, { status: "merged", expenseId: target.id });
    },
    ignore: (id) => update(id, { status: "ignored" }),
    undo: (id) => {
      const item = find(id);
      if (item?.expenseId && item.status === "added") {
        deleteExpense(item.expenseId);
        // A payment matched to a due subscription moved its renewal date on; move it back.
        const sub = item.reason === "subscription-due" ? subscriptions.find((s) => s.id === item.subscriptionId) : undefined;
        if (sub) updateSubscription(sub.id, { nextRenewalDate: advance(sub, -1) });
      }
      update(id, { status: "ignored", expenseId: undefined });
    },
  };

  return <SmsContext.Provider value={value}>{children}</SmsContext.Provider>;
};

export const useSms = () => {
  const ctx = useContext(SmsContext);
  if (!ctx) throw new Error("useSms must be used inside SmsProvider");
  return ctx;
};
