import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Home,
  Plane,
  Plus,
  RefreshCw,
  Users,
  UserPlus,
  Heart,
  Shapes,
  X,
  CloudOff,
  Repeat,
  Trash2,
  PieChart,
  Camera,
  AlertTriangle,
} from "lucide-react";
import { compressImage } from "../scan/ocr";
import { useExpenses } from "../context/ExpenseContext";
import { useSync } from "../sync/SyncContext";
import { useGroups, myTotals } from "../groups/GroupsContext";
import { previewShares } from "../groups/splits";
import type { Group, GroupBudgetLine, GroupKind, GroupMember, RepeatCycle, SplitType } from "../groups/types";
import { SERVER_CURRENCIES } from "../data/countries";

const KINDS: {
  id: GroupKind;
  label: string;
  icon: React.FC<{ className?: string }>;
  tint: string;
}[] = [
  {
    id: "family",
    label: "Family",
    icon: Heart,
    tint: "bg-rose-50 text-rose-600",
  },
  {
    id: "friends",
    label: "Friends",
    icon: Users,
    tint: "bg-indigo-50 text-indigo-600",
  },
  { id: "trip", label: "Trip", icon: Plane, tint: "bg-sky-50 text-sky-600" },
  { id: "flat", label: "Flat", icon: Home, tint: "bg-amber-50 text-amber-600" },
  {
    id: "other",
    label: "Other",
    icon: Shapes,
    tint: "bg-slate-100 text-slate-600",
  },
];
const AVATAR = [
  "bg-indigo-500",
  "bg-sky-500",
  "bg-orange-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-rose-500",
  "bg-teal-500",
];
const SPLITS: { id: SplitType; label: string }[] = [
  { id: "equal", label: "Equal" },
  { id: "exact", label: "Exact" },
  { id: "percent", label: "%" },
  { id: "shares", label: "Shares" },
];

const newId = () =>
  "gexp-" +
  (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const memberName = (m: GroupMember | undefined, me?: string) =>
  !m
    ? "Someone"
    : m.userId === me
      ? "You"
      : m.displayName || m.email.split("@")[0];

const Avatar: React.FC<{
  m: GroupMember | undefined;
  i: number;
  me?: string;
}> = ({ m, i, me }) => (
  <div
    className={`w-8 h-8 rounded-full ${AVATAR[i % AVATAR.length]} text-white text-xs font-bold flex items-center justify-center shrink-0`}
  >
    {memberName(m, me).slice(0, 2).toUpperCase()}
  </div>
);

const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className = "",
  children,
}) => (
  <div
    className={`bg-white border border-slate-200 rounded-2xl p-4 ${className}`}
  >
    {children}
  </div>
);
const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
    {children}
  </div>
);
const inputCls =
  "w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus:outline-hidden focus:border-indigo-500";
const btnPrimary =
  "w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl py-3 text-sm font-bold cursor-pointer";

const Seg = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) => (
  <div className="flex bg-slate-200/70 rounded-xl p-1">
    {options.map((o) => (
      <button
        key={o.id}
        type="button"
        onClick={() => onChange(o.id)}
        className={`flex-1 text-xs font-semibold py-1.5 rounded-lg cursor-pointer ${value === o.id ? "bg-white text-indigo-800 shadow-xs" : "text-slate-600"}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

const ScreenHeader: React.FC<{
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
}> = ({ title, onBack, right }) => (
  <div className="flex items-center justify-between mb-4">
    <div className="flex items-center gap-2 min-w-0">
      {onBack && (
        <button
          onClick={onBack}
          className="p-1.5 -ml-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      )}
      <h1 className="text-lg font-bold text-slate-900 truncate">{title}</h1>
    </div>
    {right}
  </div>
);

type Screen =
  | { name: "list" }
  | { name: "detail"; id: string }
  | { name: "add"; id: string; retryId?: string }
  | { name: "budgets"; id: string }
  | {
      name: "settle";
      id: string;
      from?: string;
      to?: string;
      amount?: number;
      currency?: string;
    };

export const GroupsView: React.FC = () => {
  const [screen, setScreen] = useState<Screen>({ name: "list" });
  if (screen.name === "detail")
    return <GroupDetail id={screen.id} go={setScreen} />;
  if (screen.name === "add")
    return <AddGroupExpense key={screen.retryId || "new"} id={screen.id} retryId={screen.retryId} go={setScreen} />;
  if (screen.name === "budgets")
    return <GroupBudgetEditor id={screen.id} go={setScreen} />;
  if (screen.name === "settle")
    return <SettleUp screen={screen} go={setScreen} />;
  return <GroupList go={setScreen} />;
};

const OnlineNote: React.FC = () => {
  const { status } = useSync();
  const { error } = useGroups();
  if (status === "offline")
    return (
      <div className="flex items-center gap-2 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-xl px-3 py-2 mb-3">
        <CloudOff className="w-4 h-4 shrink-0" /> Offline: showing saved data.
        New group expenses are sent when you are back online.
      </div>
    );
  if (error)
    return (
      <div className="text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-xl px-3 py-2 mb-3">
        {error}
      </div>
    );
  return null;
};

const GroupList: React.FC<{ go: (s: Screen) => void }> = ({ go }) => {
  const { groups, details, myUserId, refreshGroups, loading } = useGroups();
  const { formatCurrency } = useExpenses();
  const [creating, setCreating] = useState(false);

  return (
    <div className="max-w-xl mx-auto pb-24">
      <ScreenHeader
        title="Groups"
        right={
          <div className="flex gap-2">
            <button
              onClick={() => void refreshGroups()}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Refresh"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
            <button
              onClick={() => setCreating(true)}
              className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full bg-indigo-100 text-indigo-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New group
            </button>
          </div>
        }
      />
      <OnlineNote />
      {groups.length === 0 && (
        <Card className="text-center py-8">
          <Users className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
          <div className="font-semibold text-sm">No groups yet</div>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Create a group for family, friends, a trip or flatmates and split
            expenses.
          </p>
          <button
            onClick={() => setCreating(true)}
            className="bg-indigo-600 text-white text-sm font-bold px-4 py-2 rounded-xl cursor-pointer"
          >
            Create a group
          </button>
        </Card>
      )}
      <div className="space-y-2.5">
        {groups.map((g) => {
          const kind = KINDS.find((k) => k.id === g.kind) || KINDS[4];
          const Icon = kind.icon;
          const mine = myTotals(
            {
              [g.id]: details[g.id] || {
                expenses: [],
                balances: null,
                fetchedAt: null,
              },
            },
            myUserId,
          );
          const entries = Object.entries(mine).filter(
            ([, v]) => Math.abs(v) >= 0.01,
          );
          return (
            <button
              key={g.id}
              onClick={() => go({ name: "detail", id: g.id })}
              className="w-full text-left cursor-pointer"
            >
              <Card className="flex items-center gap-3 hover:border-indigo-300">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${kind.tint}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{g.name}</div>
                  <div className="text-xs text-slate-500">
                    {g.members.length} members · {kind.label} · {g.baseCurrency}
                  </div>
                </div>
                <div className="text-right text-xs">
                  {entries.length === 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                      Settled
                    </span>
                  ) : (
                    entries.map(([cur, v]) => (
                      <div
                        key={cur}
                        className={v > 0 ? "text-emerald-700" : "text-rose-700"}
                      >
                        <div className="text-[10px] font-semibold">
                          {v > 0 ? "you are owed" : "you owe"}
                        </div>
                        <div className="font-bold text-sm">
                          {formatCurrency(Math.abs(v), cur)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </button>
          );
        })}
      </div>
      {groups.length > 0 && (
        <div className="mt-4 text-xs text-slate-500 bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3">
          <b className="text-slate-700">Invite people:</b> they install FinWise
          and sign up with their email, then you add that email in the group.
        </div>
      )}
      {creating && <CreateGroupSheet onClose={() => setCreating(false)} />}
    </div>
  );
};

const Sheet: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center"
    onClick={onClose}
  >
    <div
      className="bg-slate-50 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-bold text-base">{title}</h2>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

const CreateGroupSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { createGroup } = useGroups();
  const { profile } = useSync();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<GroupKind>("family");
  const [currency, setCurrency] = useState(profile?.currency || "INR");
  const [emails, setEmails] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[] | null>(null);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const memberEmails = emails
        .split(/[\s,;]+/)
        .map((e) => e.trim())
        .filter(Boolean);
      const notRegistered = await createGroup({
        name: name.trim(),
        kind,
        baseCurrency: currency,
        memberEmails,
      });
      if (notRegistered.length) setMissing(notRegistered);
      else onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (missing)
    return (
      <Sheet title="Group created" onClose={onClose}>
        <p className="text-sm text-slate-700 mb-2">
          These people don't have FinWise yet. Ask them to install it, then add
          them from the group:
        </p>
        <ul className="text-sm font-semibold mb-4 list-disc pl-5">
          {missing.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <button className={btnPrimary} onClick={onClose}>
          OK
        </button>
      </Sheet>
    );

  return (
    <Sheet title="New group" onClose={onClose}>
      <div className="space-y-3">
        <div>
          <Label>Name</Label>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Goa Trip"
            maxLength={100}
          />
        </div>
        <div>
          <Label>Type</Label>
          <Seg<GroupKind>
            value={kind}
            options={KINDS.map((k) => ({ id: k.id, label: k.label }))}
            onChange={setKind}
          />
        </div>
        <div>
          <Label>Group currency</Label>
          <select
            className={inputCls}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {[...SERVER_CURRENCIES].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <Label>Members' emails (optional)</Label>
          <textarea
            className={inputCls}
            rows={2}
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            placeholder="rahul@gmail.com, priya@gmail.com"
          />
        </div>
        {err && <div className="text-xs text-rose-700">{err}</div>}
        <button
          className={btnPrimary}
          disabled={busy || !name.trim()}
          onClick={() => void submit()}
        >
          {busy ? "Creating…" : "Create group"}
        </button>
        <p className="text-[11px] text-slate-500 text-center">
          Creating a group needs internet.
        </p>
      </div>
    </Sheet>
  );
};

const useGroup = (id: string): Group | undefined =>
  useGroups().groups.find((g) => g.id === id);

const GroupDetail: React.FC<{ id: string; go: (s: Screen) => void }> = ({
  id,
  go,
}) => {
  const { details, pending, failed, myUserId, refreshGroup, addMember, stopRecurring, discardFailed } = useGroups();
  const { formatCurrency } = useExpenses();
  const group = useGroup(id);
  const detail = details[id];
  const [email, setEmail] = useState("");
  const [memberMsg, setMemberMsg] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ id: string; title: string; photo?: string } | null>(null);

  useEffect(() => {
    void refreshGroup(id);
  }, [id, refreshGroup]);

  if (!group) return <GroupList go={go} />;
  const idx = (uid: string) => group.members.findIndex((m) => m.userId === uid);
  const member = (uid: string) => group.members.find((m) => m.userId === uid);
  const isAdmin =
    group.members.find((m) => m.userId === myUserId)?.role === "admin";
  const queued = pending
    .filter((p) => p.groupId === id)
    .map((p) => ({
      ...p.body,
      createdBy: myUserId || "",
      splits: [],
      pending: true,
      hasPhoto: false,
      photo: p.photo,
    }));
  const refused = failed.filter((f) => f.groupId === id);
  const expenses = [...queued, ...(detail?.expenses || [])];

  const add = async () => {
    setMemberMsg(null);
    try {
      await addMember(id, email.trim());
      setEmail("");
      setMemberMsg("Added");
    } catch (e) {
      setMemberMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="max-w-xl mx-auto pb-24">
      <ScreenHeader
        title={group.name}
        onBack={() => go({ name: "list" })}
        right={
          <button
            onClick={() => go({ name: "settle", id })}
            className="text-xs font-bold px-3 py-1.5 rounded-full bg-indigo-100 text-indigo-800 cursor-pointer"
          >
            Settle up
          </button>
        }
      />
      <OnlineNote />

      <Card className="mb-3">
        <Label>Balances</Label>
        {(!detail?.balances ||
          detail.balances.currencies.every(
            (c) => Object.keys(c.net).length === 0,
          )) && (
          <p className="text-sm text-slate-500 py-1">Everyone is settled up.</p>
        )}
        {detail?.balances?.currencies.map((c) => (
          <div key={c.currency} className="mb-1">
            {Object.entries(c.net).map(([uid, v]) => (
              <div
                key={uid}
                className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0"
              >
                <Avatar m={member(uid)} i={idx(uid)} me={myUserId} />
                <div className="flex-1">
                  <div className="text-sm font-semibold">
                    {memberName(member(uid), myUserId)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {v > 0 ? "gets back" : "owes"}
                  </div>
                </div>
                <div
                  className={`font-bold text-sm ${v > 0 ? "text-emerald-700" : "text-rose-700"}`}
                >
                  {formatCurrency(Math.abs(v), c.currency)}
                </div>
              </div>
            ))}
            {c.transfers.map((t, i) => (
              <button
                key={i}
                onClick={() =>
                  go({
                    name: "settle",
                    id,
                    from: t.from,
                    to: t.to,
                    amount: t.amount,
                    currency: c.currency,
                  })
                }
                className="w-full flex items-center gap-2 text-xs bg-slate-50 hover:bg-indigo-50 rounded-xl px-3 py-2 mt-1.5 cursor-pointer"
              >
                <span className="font-semibold">
                  {memberName(member(t.from), myUserId)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold">
                  {memberName(member(t.to), myUserId)}
                </span>
                <span className="ml-auto font-bold text-indigo-700">
                  {formatCurrency(t.amount, c.currency)}
                </span>
              </button>
            ))}
          </div>
        ))}
      </Card>

      <button
        onClick={() => go({ name: "add", id })}
        className={`${btnPrimary} mb-3 flex items-center justify-center gap-1.5`}
      >
        <Plus className="w-4 h-4" /> Add group expense
      </button>

      <Card className="mb-3">
        <div className="flex items-center justify-between">
          <Label>Group budget{detail?.budgets ? ` · ${detail.budgets.month}` : ""}</Label>
          <button
            onClick={() => go({ name: "budgets", id })}
            className="text-xs font-semibold text-indigo-700 cursor-pointer"
          >
            {detail?.budgets?.budgets.length ? "Edit caps" : "Set caps"}
          </button>
        </div>
        {!detail?.budgets?.budgets.length && (
          <p className="text-sm text-slate-500 py-1">
            No caps yet. Every member sees the same colours when the group gets close.
          </p>
        )}
        {detail?.budgets?.budgets.map((b) => (
          <BudgetBar key={b.category} b={b} currency={detail.budgets!.currency} />
        ))}
      </Card>

      {!!detail?.recurring?.length && (
        <Card className="mb-3">
          <Label>Repeating & subscriptions</Label>
          {detail.recurring.map((r) => (
            <div
              key={r.id}
              className="flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0"
            >
              <Repeat className="w-4 h-4 text-indigo-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate">
                  {r.title}
                  {r.kind === "subscription" && (
                    <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                      Subscription
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {r.cycle} · next {r.nextDate} · paid by {memberName(member(r.paidBy), myUserId)}
                </div>
              </div>
              <div className="text-sm font-bold">{formatCurrency(r.amount, r.currency)}</div>
              <button
                onClick={() => {
                  if (window.confirm(`Stop repeating "${r.title}"? Past entries stay.`))
                    void stopRecurring(id, r.id).catch((e) => window.alert(e instanceof Error ? e.message : String(e)));
                }}
                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                aria-label={`Stop ${r.title}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </Card>
      )}

      {refused.length > 0 && (
        <Card className="mb-3 border-rose-200 bg-rose-50">
          <Label>Not saved ({refused.length})</Label>
          {refused.map((f) => (
            <div key={f.body.id} className="py-2 border-b border-rose-100 last:border-0">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">
                    {f.body.title} · {formatCurrency(f.body.amount, f.body.currency)}
                  </div>
                  <div className="text-[11px] text-rose-700">Server refused it: {f.error}</div>
                </div>
              </div>
              <div className="flex gap-2 mt-2 pl-6">
                <button
                  onClick={() => go({ name: "add", id, retryId: f.body.id })}
                  className="text-xs font-bold px-3 py-1.5 rounded-full bg-indigo-600 text-white cursor-pointer"
                >
                  Edit &amp; resend
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`Discard "${f.body.title}"?`)) discardFailed(f.body.id);
                  }}
                  className="text-xs font-bold px-3 py-1.5 rounded-full bg-white text-rose-700 border border-rose-200 cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Card className="mb-3">
        <Label>Expenses</Label>
        {expenses.length === 0 && (
          <p className="text-sm text-slate-500 py-1">No expenses yet.</p>
        )}
        {expenses.map((e) => (
          <div
            key={e.id}
            className="flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0"
          >
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate">{e.title}</div>
              <div className="text-[11px] text-slate-500">
                Paid by {memberName(member(e.paidBy), myUserId)} · {e.date} ·
                split{" "}
                {e.splitType === "percent"
                  ? "by %"
                  : e.splitType === "shares"
                    ? "by shares"
                    : e.splitType}
                {e.pending && (
                  <span className="ml-1 text-amber-700 font-semibold">
                    · waiting to sync
                  </span>
                )}
              </div>
            </div>
            {(e.hasPhoto || e.photo) && (
              <button
                onClick={() => setViewing({ id: e.id, title: e.title, photo: e.photo })}
                className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 cursor-pointer"
                aria-label={`Bill photo for ${e.title}`}
              >
                <Camera className="w-4 h-4" />
              </button>
            )}
            <div className="text-sm font-bold">
              {formatCurrency(e.amount, e.currency)}
            </div>
          </div>
        ))}
      </Card>

      <Card>
        <Label>Members ({group.members.length})</Label>
        <div className="flex flex-wrap gap-2 mb-3">
          {group.members.map((m, i) => (
            <div
              key={m.userId}
              className="flex items-center gap-1.5 bg-slate-50 rounded-full pr-3"
            >
              <Avatar m={m} i={i} me={myUserId} />
              <span className="text-xs font-semibold">
                {memberName(m, myUserId)}
              </span>
            </div>
          ))}
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <input
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Add member by email"
              type="email"
            />
            <button
              onClick={() => void add()}
              disabled={!email.trim()}
              className="px-3 rounded-xl bg-indigo-600 disabled:bg-indigo-300 text-white cursor-pointer"
              aria-label="Add member"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        )}
        {memberMsg && (
          <div className="text-xs mt-2 text-slate-600">{memberMsg}</div>
        )}
      </Card>
      {viewing && <PhotoViewer {...viewing} onClose={() => setViewing(null)} />}
    </div>
  );
};

const PhotoViewer: React.FC<{ id: string; title: string; photo?: string; onClose: () => void }> = ({
  id,
  title,
  photo,
  onClose,
}) => {
  const { getPhoto } = useGroups();
  const [src, setSrc] = useState<string | null>(photo || null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (photo) return;
    getPhoto(id)
      .then(setSrc)
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [id, photo, getPhoto]);
  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex flex-col" role="dialog" aria-label={`Bill photo: ${title}`}>
      <div className="flex items-center justify-between p-3 text-white">
        <span className="text-sm font-semibold truncate">{title}</span>
        <button onClick={onClose} className="p-2 cursor-pointer" aria-label="Close photo">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center p-3 overflow-auto">
        {src ? (
          <img src={src} alt={`Bill for ${title}`} className="max-w-full max-h-full rounded-lg" />
        ) : (
          <span className="text-sm text-white/80">{err ? `Could not load photo: ${err}` : "Loading photo…"}</span>
        )}
      </div>
    </div>
  );
};

const AddGroupExpense: React.FC<{ id: string; retryId?: string; go: (s: Screen) => void }> = ({
  id,
  retryId,
  go,
}) => {
  const { addGroupExpense, addRecurring, myUserId, failed, resendFailed } = useGroups();
  const retry = failed.find((f) => f.body.id === retryId);
  const draft = retry?.body;
  const online = useSync().status !== "offline";
  const { categoriesList, formatCurrency } = useExpenses();
  const group = useGroup(id);
  const [amount, setAmount] = useState(draft ? String(draft.amount) : "");
  const [currency, setCurrency] = useState(draft?.currency || group?.baseCurrency || "INR");
  const [title, setTitle] = useState(draft?.title || "");
  const [paidBy, setPaidBy] = useState(
    draft && group?.members.some((m) => m.userId === draft.paidBy)
      ? draft.paidBy
      : myUserId || group?.members[0]?.userId || "",
  );
  const [category, setCategory] = useState(draft?.category || categoriesList[0]?.name || "Other");
  const [date, setDate] = useState(draft?.date || today());
  const [type, setType] = useState<SplitType>(draft?.splitType || "equal");
  const [included, setIncluded] = useState<Set<string>>(() => {
    const all = group?.members.map((m) => m.userId) || [];
    return new Set(draft ? all.filter((u) => draft.splits.some((s) => s.userId === u)) : all);
  });
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (draft?.splits || []).filter((s) => s.value != null).map((s) => [s.userId, String(s.value)]),
    ),
  );
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [repeat, setRepeat] = useState<"once" | RepeatCycle>("once");
  const [isSub, setIsSub] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amt = parseFloat(amount) || 0;
  const members = group?.members || [];
  const preview = useMemo(() => {
    const v: Record<string, number | null> = {};
    members
      .filter((m) => included.has(m.userId))
      .forEach(
        (m) =>
          (v[m.userId] =
            type === "equal" ? null : parseFloat(values[m.userId] || "") || 0),
      );
    return previewShares(amt, type, v);
  }, [members, included, type, values, amt]);

  if (!group) return <GroupList go={go} />;
  const canSave = amt > 0 && title.trim() && !preview.error && !saving && (repeat === "once" || online);

  const save = async () => {
    const ids = members
      .filter((m) => included.has(m.userId))
      .map((m) => m.userId);
    if (repeat !== "once") {
      setSaving(true);
      setSaveError(null);
      try {
        await addRecurring(id, {
          kind: isSub ? "subscription" : "expense",
          title: title.trim(),
          amount: Math.round(amt * 100) / 100,
          currency,
          category,
          paidBy,
          splitType: type,
          splits: ids.map((u) => ({
            userId: u,
            value: type === "equal" ? null : parseFloat(values[u] || "") || 0,
          })),
          cycle: repeat,
          startDate: date,
        });
        go({ name: "detail", id });
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : String(e));
      } finally {
        setSaving(false);
      }
      return;
    }
    const body = {
      id: draft?.id || newId(),
      title: title.trim(),
      amount: Math.round(amt * 100) / 100,
      currency,
      date,
      category,
      paidBy,
      splitType: type,
      splits: ids.map((u) => ({
        userId: u,
        value: type === "equal" ? null : parseFloat(values[u] || "") || 0,
      })),
      notes: draft?.notes ?? null,
    };
    if (draft) resendFailed(draft.id, body);
    else addGroupExpense(id, body, photo);
    go({ name: "detail", id });
  };

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => setPhoto(await compressImage(reader.result as string));
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-xl mx-auto pb-24">
      <ScreenHeader
        title={draft ? "Fix and resend" : "Add group expense"}
        onBack={() => go({ name: "detail", id })}
      />
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label>Amount</Label>
            <input
              className={inputCls}
              inputMode="decimal"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))
              }
              placeholder="0.00"
            />
          </div>
          <div>
            <Label>Currency</Label>
            <select
              className={inputCls}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {[...SERVER_CURRENCIES].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <Label>Description</Label>
          <input
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Beach shack dinner"
            maxLength={200}
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label>Paid by</Label>
            <select
              className={inputCls}
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {memberName(m, myUserId)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Category</Label>
            <select
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categoriesList.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <Label>Date</Label>
          <input
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <Card className="!p-3">
          <Label>Repeats</Label>
          <Seg<"once" | RepeatCycle>
            value={repeat}
            options={[
              { id: "once", label: "Once" },
              { id: "weekly", label: "Weekly" },
              { id: "monthly", label: "Monthly" },
              { id: "yearly", label: "Yearly" },
            ]}
            onChange={setRepeat}
          />
          {repeat !== "once" && (
            <>
              <label className="flex items-center gap-2 mt-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSub}
                  onChange={(e) => setIsSub(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                Shared subscription (Wi-Fi, Netflix, rent…)
              </label>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Added to the group on {date} and then every {repeat.replace("ly", "")}, split the same way.
                {!online && " Needs internet to set up."}
              </p>
            </>
          )}
        </Card>
        <Card className="!p-3">
          <Label>Split</Label>
          <Seg
            value={type}
            options={SPLITS}
            onChange={(t) => {
              setType(t);
              setValues({});
            }}
          />
          <div className="mt-2">
            {members.map((m, i) => {
              const on = included.has(m.userId);
              return (
                <div
                  key={m.userId}
                  className="flex items-center gap-2.5 py-2 border-b border-slate-100 last:border-0"
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setIncluded((s) => {
                        const n = new Set(s);
                        if (n.has(m.userId)) n.delete(m.userId);
                        else n.add(m.userId);
                        return n;
                      })
                    }
                    className="w-4 h-4 accent-indigo-600"
                    aria-label={`Include ${memberName(m, myUserId)}`}
                  />
                  <Avatar m={m} i={i} me={myUserId} />
                  <span className="flex-1 text-sm font-semibold">
                    {memberName(m, myUserId)}
                  </span>
                  {on && type !== "equal" && (
                    <input
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1 text-sm text-right"
                      inputMode="decimal"
                      value={values[m.userId] || ""}
                      onChange={(e) =>
                        setValues((v) => ({
                          ...v,
                          [m.userId]: e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""),
                        }))
                      }
                      placeholder={
                        type === "percent"
                          ? "%"
                          : type === "shares"
                            ? "shares"
                            : "0.00"
                      }
                    />
                  )}
                  <span className="w-20 text-right text-sm font-bold">
                    {on && preview.shares[m.userId] !== undefined
                      ? formatCurrency(preview.shares[m.userId], currency)
                      : "–"}
                  </span>
                </div>
              );
            })}
          </div>
          {preview.error && amt > 0 && (
            <div className="text-xs text-rose-700 mt-1">{preview.error}</div>
          )}
        </Card>
        {retry && (
          <div className="text-xs text-rose-700 bg-rose-50 rounded-xl p-2.5">
            The server refused this expense: {retry.error}
          </div>
        )}
        {!draft && repeat === "once" && (
          <label className="flex items-center gap-2 text-sm font-semibold text-indigo-700 cursor-pointer">
            <Camera className="w-4 h-4" />
            {photo ? "Bill photo attached (tap to change)" : "Attach bill photo (all members can see it)"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickPhoto(e.target.files?.[0])}
            />
          </label>
        )}
        {photo && !draft && repeat === "once" && (
          <div className="flex items-center gap-2">
            <img src={photo} alt="Attached bill" className="w-16 h-16 object-cover rounded-lg" />
            <button onClick={() => setPhoto(undefined)} className="text-xs text-rose-700 cursor-pointer">
              Remove photo
            </button>
          </div>
        )}
        {saveError && <div className="text-xs text-rose-700">{saveError}</div>}
        <button className={btnPrimary} disabled={!canSave} onClick={() => void save()}>
          {repeat !== "once" ? "Save repeating expense" : "Save"}
          {type === "equal" && included.size > 0 && amt > 0
            ? ` · ${formatCurrency(amt / included.size, currency)} each`
            : ""}
        </button>
        {repeat === "once" && (
          <p className="text-[11px] text-slate-500 text-center">
            Saved on the phone; sent to the group when online.
          </p>
        )}
      </div>
    </div>
  );
};

const METHODS = [
  { id: "UPI", label: "UPI" },
  { id: "Cash", label: "Cash" },
  { id: "Bank", label: "Bank" },
];

const SettleUp: React.FC<{
  screen: Extract<Screen, { name: "settle" }>;
  go: (s: Screen) => void;
}> = ({ screen, go }) => {
  const { settleUp, myUserId, details } = useGroups();
  const { formatCurrency } = useExpenses();
  const group = useGroup(screen.id);
  const members = group?.members || [];
  // Without a picked payment, suggest the first one that involves you.
  const suggested = useMemo(() => {
    if (screen.from)
      return {
        from: screen.from,
        to: screen.to,
        amount: screen.amount,
        currency: screen.currency,
      };
    for (const c of details[screen.id]?.balances?.currencies || []) {
      const t =
        c.transfers.find((x) => x.from === myUserId || x.to === myUserId) ||
        c.transfers[0];
      if (t)
        return {
          from: t.from,
          to: t.to,
          amount: t.amount,
          currency: c.currency,
        };
    }
    return null;
  }, [screen, details, myUserId]);
  const [from, setFrom] = useState(
    suggested?.from || myUserId || members[0]?.userId || "",
  );
  const [to, setTo] = useState(
    suggested?.to ||
      members.find((m) => m.userId !== (suggested?.from || myUserId))?.userId ||
      "",
  );
  const [amount, setAmount] = useState(
    suggested?.amount ? String(suggested.amount) : "",
  );
  const [currency, setCurrency] = useState(
    suggested?.currency || group?.baseCurrency || "INR",
  );
  const [method, setMethod] = useState("UPI");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!group) return <GroupList go={go} />;
  const amt = parseFloat(amount) || 0;
  const fromM = members.find((m) => m.userId === from);
  const toM = members.find((m) => m.userId === to);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await settleUp(screen.id, {
        fromUser: from,
        toUser: to,
        amount: Math.round(amt * 100) / 100,
        currency,
        note: [method, note.trim()].filter(Boolean).join(" · "),
      });
      go({ name: "detail", id: screen.id });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto pb-24">
      <ScreenHeader
        title="Settle up"
        onBack={() => go({ name: "detail", id: screen.id })}
      />
      <Card className="mb-3 text-center">
        <div className="flex items-center justify-center gap-4 mb-2">
          <Avatar m={fromM} i={members.indexOf(fromM!)} me={myUserId} />
          <ArrowRight className="w-5 h-5 text-slate-400" />
          <Avatar m={toM} i={members.indexOf(toM!)} me={myUserId} />
        </div>
        <div className="text-sm text-slate-600">
          {memberName(fromM, myUserId)} {from === myUserId ? "pay" : "pays"}{" "}
          {memberName(toM, myUserId)}
        </div>
        <div className="text-3xl font-bold text-indigo-700 mt-1">
          {formatCurrency(amt, currency)}
        </div>
        <div className="text-xs text-slate-500">{group.name}</div>
      </Card>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label>From</Label>
            <select
              className={inputCls}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {memberName(m, myUserId)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>To</Label>
            <select
              className={inputCls}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {memberName(m, myUserId)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label>Amount</Label>
            <input
              className={inputCls}
              inputMode="decimal"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))
              }
            />
          </div>
          <div>
            <Label>Currency</Label>
            <select
              className={inputCls}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {[...SERVER_CURRENCIES].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <Label>Paid by</Label>
          <Seg value={method} options={METHODS} onChange={setMethod} />
        </div>
        <div>
          <Label>Note</Label>
          <input
            className={inputCls}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. UPI ref 4512"
            maxLength={400}
          />
        </div>
        {err && <div className="text-xs text-rose-700">{err}</div>}
        <button
          className={btnPrimary}
          disabled={busy || amt <= 0 || !from || !to || from === to}
          onClick={() => void submit()}
        >
          {busy ? "Saving…" : "Record payment"}
        </button>
        <p className="text-[11px] text-slate-500 text-center">
          Recording a payment needs internet.
        </p>
      </div>
    </div>
  );
};

const STATE_STYLE: Record<GroupBudgetLine["state"], { bar: string; text: string; label: string }> = {
  ok: { bar: "bg-emerald-500", text: "text-emerald-700 bg-emerald-50", label: "On track" },
  near: { bar: "bg-amber-500", text: "text-amber-800 bg-amber-50", label: "Near limit" },
  over: { bar: "bg-rose-500", text: "text-rose-700 bg-rose-50", label: "Exceeded" },
};

const BudgetBar: React.FC<{ b: GroupBudgetLine; currency: string }> = ({ b, currency }) => {
  const { formatCurrency } = useExpenses();
  const st = STATE_STYLE[b.state];
  return (
    <div className="py-2 border-b border-slate-100 last:border-0">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{b.category === "TOTAL" ? "Overall" : b.category}</span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.text}`}>{st.label}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
        <div className={`h-full ${st.bar}`} style={{ width: `${Math.min(100, b.percent)}%` }} />
      </div>
      <div className="text-[11px] text-slate-500 mt-1">
        {formatCurrency(b.spent, currency)} of {formatCurrency(b.limitAmount, currency)} · {b.percent}%
      </div>
    </div>
  );
};

const GroupBudgetEditor: React.FC<{ id: string; go: (s: Screen) => void }> = ({ id, go }) => {
  const { details, saveBudgets } = useGroups();
  const { categoriesList, formatCurrency } = useExpenses();
  const online = useSync().status !== "offline";
  const group = useGroup(id);
  const current = details[id]?.budgets;
  const [caps, setCaps] = useState<Record<string, string>>(() =>
    Object.fromEntries((current?.budgets || []).map((b) => [b.category, String(b.limitAmount)])),
  );
  const [threshold, setThreshold] = useState(String(current?.budgets[0]?.alertThresholdPercentage ?? 80));
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!group) return <GroupList go={go} />;
  const rows = ["TOTAL", ...categoriesList.map((c) => c.name)];
  const cur = current?.currency || group.baseCurrency;

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      const t = Math.min(100, Math.max(1, parseInt(threshold, 10) || 80));
      await saveBudgets(
        id,
        Object.entries(caps)
          .map(([category, v]) => ({ category, limitAmount: parseFloat(v), alertThresholdPercentage: t }))
          .filter((c) => c.limitAmount > 0),
      );
      go({ name: "detail", id });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto pb-24">
      <ScreenHeader title={`${group.name} budget`} onBack={() => go({ name: "detail", id })} />
      <OnlineNote />
      <Card className="mb-3">
        <div className="flex items-center gap-2 mb-1">
          <PieChart className="w-4 h-4 text-indigo-600" />
          <Label>Monthly caps in {cur}</Label>
        </div>
        <p className="text-[11px] text-slate-500 mb-2">Leave empty for no cap. Only {cur} expenses count.</p>
        {rows.map((c) => (
          <div key={c} className="flex items-center gap-3 py-1.5">
            <span className="flex-1 text-sm font-semibold">{c === "TOTAL" ? "Overall" : c}</span>
            <input
              className="w-28 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right"
              inputMode="decimal"
              value={caps[c] || ""}
              placeholder="–"
              aria-label={`Cap for ${c === "TOTAL" ? "Overall" : c}`}
              onChange={(e) => setCaps((v) => ({ ...v, [c]: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") }))}
            />
          </div>
        ))}
        <div className="flex items-center gap-3 pt-3 mt-2 border-t border-slate-100">
          <span className="flex-1 text-sm">Warn me (amber) at</span>
          <input
            className="w-16 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right"
            inputMode="numeric"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value.replace(/[^0-9]/g, ""))}
          />
          <span className="text-sm">%</span>
        </div>
      </Card>
      {err && <div className="text-xs text-rose-700 mb-2">{err}</div>}
      <button className={btnPrimary} disabled={!online || saving} onClick={() => void save()}>
        Save caps
      </button>
      {current && current.budgets.length > 0 && (
        <p className="text-[11px] text-slate-500 text-center mt-2">
          This month so far: {formatCurrency(current.budgets.find((b) => b.category === "TOTAL")?.spent ?? 0, cur)} overall
        </p>
      )}
    </div>
  );
};
