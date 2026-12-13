import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError, apiRequest } from "../lib/api";
import { storage } from "../lib/storage";
import { useSync } from "../sync/SyncContext";
import type {
  Group,
  GroupBalances,
  GroupBudgets,
  GroupExpense,
  GroupRecurring,
  GroupRecurringInput,
  GroupExpenseInput,
  GroupKind,
  FailedGroupExpense,
  PendingGroupExpense,
  SettlementInput,
} from "./types";

const GROUPS_KEY = "finwise_groups_v1";
const DETAILS_KEY = "finwise_group_details_v1";
const OUTBOX_KEY = "finwise_group_outbox_v1";
const FAILED_KEY = "finwise_group_failed_v1";

interface GroupDetail {
  expenses: GroupExpense[];
  balances: GroupBalances | null;
  recurring?: GroupRecurring[];
  budgets?: GroupBudgets | null;
  fetchedAt: string | null;
}

interface GroupsContextType {
  groups: Group[];
  details: Record<string, GroupDetail>;
  pending: PendingGroupExpense[];
  /** Group expenses the server refused; shown in the group so they can be fixed. */
  failed: FailedGroupExpense[];
  loading: boolean;
  error: string | null;
  myUserId: string | undefined;
  refreshGroups: () => Promise<void>;
  refreshGroup: (groupId: string) => Promise<void>;
  createGroup: (input: {
    name: string;
    kind: GroupKind;
    baseCurrency: string;
    memberEmails: string[];
  }) => Promise<string[]>;
  addMember: (groupId: string, email: string) => Promise<void>;
  /** Saved on the phone at once; sent to the server now or when the phone is next online. */
  addGroupExpense: (groupId: string, input: GroupExpenseInput, photo?: string) => void;
  /** Sends an edited copy of a refused expense (keeping its photo). */
  resendFailed: (expenseId: string, input: GroupExpenseInput) => void;
  discardFailed: (expenseId: string) => void;
  /** The bill photo of a group expense, as a data URL. */
  getPhoto: (expenseId: string) => Promise<string>;
  settleUp: (groupId: string, input: SettlementInput) => Promise<void>;
  addRecurring: (groupId: string, input: GroupRecurringInput) => Promise<void>;
  stopRecurring: (groupId: string, recurringId: string) => Promise<void>;
  saveBudgets: (
    groupId: string,
    caps: { category: string; limitAmount: number; alertThresholdPercentage: number }[],
  ) => Promise<void>;
}

const GroupsContext = createContext<GroupsContextType | undefined>(undefined);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const GroupsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { profile, status } = useSync();
  const token = profile?.token;
  const [groups, setGroups] = useState<Group[]>(() =>
    storage.getJSON<Group[]>(GROUPS_KEY, []),
  );
  const [details, setDetails] = useState<Record<string, GroupDetail>>(() =>
    storage.getJSON(DETAILS_KEY, {}),
  );
  const [pending, setPending] = useState<PendingGroupExpense[]>(() =>
    storage.getJSON(OUTBOX_KEY, []),
  );
  const [failed, setFailed] = useState<FailedGroupExpense[]>(() =>
    storage.getJSON(FAILED_KEY, []),
  );
  const photos = useRef(new Map<string, string>());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flushing = useRef(false);
  const refreshGroupRef = useRef<(groupId: string) => Promise<void>>(
    async () => {},
  );

  useEffect(() => {
    storage.setJSON(GROUPS_KEY, groups);
  }, [groups]);
  useEffect(() => {
    storage.setJSON(DETAILS_KEY, details);
  }, [details]);
  useEffect(() => {
    storage.setJSON(OUTBOX_KEY, pending);
  }, [pending]);
  useEffect(() => {
    storage.setJSON(FAILED_KEY, failed);
  }, [failed]);

  const call = useCallback(
    <T,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => {
      if (!token) throw new ApiError("Not connected to the server yet", 0);
      return apiRequest<T>(method, `/api/v1${path}`, { token, body });
    },
    [token],
  );

  const refreshGroups = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const list = await call<Group[]>("GET", "/groups");
      setGroups(list);
      setError(null);
      await Promise.all(list.map((g) => refreshGroupRef.current(g.id)));
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [call, token]);

  const refreshGroup = useCallback(
    async (groupId: string) => {
      if (!token) return;
      try {
        // Recurring first: the server adds any expense that has come due before listing.
        const recurring = await call<GroupRecurring[]>("GET", `/groups/${groupId}/recurring`).catch(() => []);
        const [expenses, balances, budgets] = await Promise.all([
          call<GroupExpense[]>("GET", `/groups/${groupId}/expenses`),
          call<GroupBalances>("GET", `/groups/${groupId}/balances`),
          call<GroupBudgets>("GET", `/groups/${groupId}/budgets`).catch(() => null),
        ]);
        setDetails((d) => ({
          ...d,
          [groupId]: {
            expenses,
            balances,
            recurring,
            budgets,
            fetchedAt: new Date().toISOString(),
          },
        }));
        setGroups((gs) =>
          gs.map((g) =>
            g.id === groupId ? { ...g, members: balances.members } : g,
          ),
        );
        setError(null);
      } catch (e) {
        setError(message(e));
      }
    },
    [call, token],
  );

  refreshGroupRef.current = refreshGroup;

  const flush = useCallback(async () => {
    if (flushing.current || !token) return;
    const queue = storage.getJSON<PendingGroupExpense[]>(OUTBOX_KEY, []);
    if (!queue.length) return;
    flushing.current = true;
    const touched = new Set<string>();
    try {
      const offline = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500);
      for (const item of queue) {
        let refused = false;
        try {
          // A retry after a lost reply returns the saved expense, so re-sending is safe.
          await call("POST", `/groups/${item.groupId}/expenses`, item.body);
        } catch (e) {
          // Network problem: keep the rest for later. A 4xx means the server refused it: keep it to fix.
          if (offline(e)) break;
          setFailed((f) => [...f.filter((x) => x.body.id !== item.body.id), { ...item, error: message(e) }]);
          refused = true;
        }
        if (item.photo && !refused) {
          try {
            await call("PUT", `/expenses/${item.body.id}/photo`, { image: item.photo });
            photos.current.set(item.body.id, item.photo);
          } catch (e) {
            if (offline(e)) break;
            setError(`Bill photo for "${item.body.title}" was not saved: ${message(e)}`);
          }
        }
        touched.add(item.groupId);
        setPending((p) => p.filter((x) => x.body.id !== item.body.id));
      }
    } finally {
      flushing.current = false;
    }
    await Promise.all([...touched].map(refreshGroup));
  }, [call, refreshGroup, token]);

  // Send queued group expenses and refresh the list whenever the phone is online and signed in.
  useEffect(() => {
    if (token && status === "idle") {
      void flush().then(refreshGroups);
    }
  }, [token, status, flush, refreshGroups]);

  const createGroup: GroupsContextType["createGroup"] = async (input) => {
    const res = await call<Group & { notRegistered: string[] }>(
      "POST",
      "/groups",
      input,
    );
    const { notRegistered, ...group } = res;
    setGroups((gs) => [...gs, group]);
    return notRegistered;
  };

  const addMember = async (groupId: string, email: string) => {
    const res = await call<{ members: Group["members"] }>(
      "POST",
      `/groups/${groupId}/members`,
      { email },
    );
    setGroups((gs) =>
      gs.map((g) => (g.id === groupId ? { ...g, members: res.members } : g)),
    );
  };

  const addGroupExpense = (groupId: string, input: GroupExpenseInput, photo?: string) => {
    const item: PendingGroupExpense = photo ? { groupId, body: input, photo } : { groupId, body: input };
    storage.setJSON(OUTBOX_KEY, [
      ...storage.getJSON<PendingGroupExpense[]>(OUTBOX_KEY, []),
      item,
    ]);
    setPending((p) => [...p, item]);
    void flush();
  };

  const discardFailed = (expenseId: string) =>
    setFailed((f) => f.filter((x) => x.body.id !== expenseId));

  const resendFailed = (expenseId: string, input: GroupExpenseInput) => {
    const item = failed.find((x) => x.body.id === expenseId);
    discardFailed(expenseId);
    if (item) addGroupExpense(item.groupId, input, item.photo);
  };

  const getPhoto = async (expenseId: string) => {
    const cached = photos.current.get(expenseId);
    if (cached) return cached;
    const { image } = await call<{ image: string }>("GET", `/expenses/${expenseId}/photo`);
    photos.current.set(expenseId, image);
    return image;
  };

  const settleUp = async (groupId: string, input: SettlementInput) => {
    await call("POST", `/groups/${groupId}/settlements`, input);
    await refreshGroup(groupId);
  };

  const addRecurring = async (groupId: string, input: GroupRecurringInput) => {
    await call("POST", `/groups/${groupId}/recurring`, input);
    await refreshGroup(groupId);
  };

  const stopRecurring = async (groupId: string, recurringId: string) => {
    await call("DELETE", `/groups/${groupId}/recurring/${recurringId}`);
    await refreshGroup(groupId);
  };

  const saveBudgets: GroupsContextType["saveBudgets"] = async (groupId, caps) => {
    const budgets = await call<GroupBudgets>("PUT", `/groups/${groupId}/budgets`, caps);
    setDetails((d) => (d[groupId] ? { ...d, [groupId]: { ...d[groupId], budgets } } : d));
  };

  return (
    <GroupsContext.Provider
      value={{
        groups,
        details,
        pending,
        failed,
        loading,
        error,
        myUserId: profile?.userId,
        refreshGroups,
        refreshGroup,
        createGroup,
        addMember,
        addGroupExpense,
        resendFailed,
        discardFailed,
        getPhoto,
        settleUp,
        addRecurring,
        stopRecurring,
        saveBudgets,
      }}
    >
      {children}
    </GroupsContext.Provider>
  );
};

export const useGroups = () => {
  const ctx = useContext(GroupsContext);
  if (!ctx) throw new Error("useGroups must be used inside GroupsProvider");
  return ctx;
};

/** Your net balance per currency over all groups (positive: you are owed). */
export function myTotals(
  details: Record<string, GroupDetail>,
  me: string | undefined,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!me) return out;
  for (const d of Object.values(details)) {
    for (const c of d.balances?.currencies || []) {
      const v = c.net[me];
      if (v)
        out[c.currency] = Math.round(((out[c.currency] || 0) + v) * 100) / 100;
    }
  }
  return out;
}
