import React from "react";
import { Repeat, Users } from "lucide-react";
import { useGroups } from "../groups/GroupsContext";
import { useExpenses } from "../context/ExpenseContext";

const STATE = {
  ok: { bar: "bg-emerald-500", chip: "text-emerald-700 bg-emerald-50", label: "On track" },
  near: { bar: "bg-amber-500", chip: "text-amber-800 bg-amber-50", label: "Near limit" },
  over: { bar: "bg-rose-500", chip: "text-rose-700 bg-rose-50", label: "Exceeded" },
} as const;

const Shell: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({ id, title, children }) => (
  <section id={id} className="bg-white rounded-xl border border-slate-200 p-4">
    <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
      <Users className="w-3.5 h-3.5" /> {title}
    </h2>
    {children}
  </section>
);

/** Shared subscriptions from all groups (set up in Groups → Add group expense → Repeats). */
export const GroupSubscriptionsCard: React.FC = () => {
  const { groups, details } = useGroups();
  const { formatCurrency } = useExpenses();
  const rows = groups.flatMap((g) =>
    (details[g.id]?.recurring || []).map((r) => ({ ...r, group: g.name, people: g.members.length })),
  );
  if (!rows.length) return null;
  return (
    <Shell id="group-subscriptions" title="Group subscriptions & repeating">
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
          <Repeat className="w-4 h-4 text-indigo-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">{r.title}</div>
            <div className="text-[11px] text-slate-500">
              {r.group} · {r.cycle} · next {r.nextDate}
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold">{formatCurrency(r.amount, r.currency)}</div>
            {r.splitType === "equal" && r.people > 1 && (
              <div className="text-[10px] text-slate-500">{formatCurrency(r.amount / r.people, r.currency)} each</div>
            )}
          </div>
        </div>
      ))}
    </Shell>
  );
};

/** This month's caps for every group, with the same green / amber / red labels as personal budgets. */
export const GroupBudgetsCard: React.FC = () => {
  const { groups, details } = useGroups();
  const { formatCurrency } = useExpenses();
  const rows = groups.flatMap((g) => {
    const b = details[g.id]?.budgets;
    return (b?.budgets || []).map((line) => ({ ...line, group: g.name, currency: b!.currency }));
  });
  if (!rows.length) return null;
  return (
    <Shell id="group-budgets" title="Group budgets">
      {rows.map((b) => {
        const st = STATE[b.state];
        return (
          <div key={`${b.group}-${b.category}`} className="py-2 border-b border-slate-100 last:border-0">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">
                {b.group} · {b.category === "TOTAL" ? "Overall" : b.category}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.chip}`}>{st.label}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
              <div className={`h-full ${st.bar}`} style={{ width: `${Math.min(100, b.percent)}%` }} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {formatCurrency(b.spent, b.currency)} of {formatCurrency(b.limitAmount, b.currency)} · {b.percent}%
            </div>
          </div>
        );
      })}
    </Shell>
  );
};

/** Number of group caps that are amber or red, for the Budgets tab badge and Home banner. */
export const useGroupBudgetWarnings = () => {
  const { details } = useGroups();
  return Object.values(details).reduce(
    (n, d) => n + (d.budgets?.budgets.filter((b) => b.state !== "ok").length || 0),
    0,
  );
};
