import React, { useState } from "react";
import { AlertTriangle, Check, Link2, MessageSquare, RefreshCw, ShieldAlert, Undo2, Pencil, X } from "lucide-react";
import { useSms, type DetectedSms } from "../sms/SmsContext";
import { useExpenses } from "../context/ExpenseContext";
import { useSync } from "../sync/SyncContext";
import { isNative } from "../lib/platform";
import type { Expense } from "../types";

const REASON: Record<DetectedSms["reason"], string> = {
  "already-imported": "Already imported",
  "subscription-paid": "You already logged this subscription payment",
  "subscription-due": "Matches a subscription",
  "possible-duplicate": "Possible duplicate",
  new: "No bank template matched; check the details",
};

const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean; id: string }> = ({ on, onChange, label, hint, disabled, id }) => (
  <label htmlFor={id} className={`flex items-center justify-between gap-3 py-2.5 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
    <span>
      <span className="block text-sm font-semibold text-slate-900">{label}</span>
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </span>
    <input id={id} type="checkbox" className="sr-only peer" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className="w-10 h-6 shrink-0 rounded-full bg-slate-300 peer-checked:bg-indigo-600 relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-4" />
  </label>
);

export const SmsInboxView: React.FC<{ onEditExpense: (e: Expense) => void }> = ({ onEditExpense }) => {
  const sms = useSms();
  const { expenses, formatCurrency } = useExpenses();
  const { profile } = useSync();
  const [pasteSender, setPasteSender] = useState("");
  const [pasteBody, setPasteBody] = useState("");
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const native = isNative();

  const review = sms.items.filter((i) => i.status === "review");
  const added = sms.items.filter((i) => i.status === "added" || i.status === "merged");
  const ignored = sms.items.filter((i) => i.status === "ignored");
  const expenseById = (id?: string) => expenses.find((e) => e.id === id);

  const Txn: React.FC<{ i: DetectedSms }> = ({ i }) => (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold truncate">{i.txn.merchant || i.txn.bank || i.sender}</div>
        <div className="text-[11px] text-slate-500">
          {i.txn.bank || i.sender} {i.txn.account ? `· a/c ••${i.txn.account}` : ""} · {i.txn.date}
          {i.txn.category ? ` · ${i.txn.category}` : ""}
        </div>
      </div>
      <div className="text-sm font-bold whitespace-nowrap">{formatCurrency(i.txn.amount, i.txn.currency)}</div>
    </div>
  );

  return (
    <div className="max-w-xl mx-auto pb-24 space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Bank SMS</h1>
        {native && sms.settings.enabled && (
          <button onClick={() => void sms.scanNow()} className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full bg-indigo-100 text-indigo-800 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${sms.scanning ? "animate-spin" : ""}`} /> Check now
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-1.5 divide-y divide-slate-100">
        <Toggle
          id="sms-enabled"
          on={sms.settings.enabled}
          onChange={(v) => void sms.setEnabled(v)}
          disabled={!native}
          label="Read bank SMS"
          hint={native ? "Debit alerts become expenses. SMS text stays on this phone." : "Works in the Android app."}
        />
        <Toggle
          id="sms-auto"
          on={sms.settings.autoAdd}
          onChange={sms.setAutoAdd}
          label={sms.settings.autoAdd ? "Auto-add matched SMS" : "Always ask me"}
          hint={sms.settings.autoAdd ? "Known bank formats are added at once; duplicates still ask you." : "Every SMS waits here for you to add it."}
        />
      </div>

      {profile?.countryCode && profile.countryCode !== "IN" && (
        <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-600">
          Bank templates are set up for India. In other countries, add expenses by hand or by scanning; email import comes in v2.
        </div>
      )}

      {native && sms.permission === "denied" && (
        <div className="flex gap-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            SMS permission is off. For an APK installed from a file on Android 13+: open <b>App info → ⋮ → Allow restricted settings</b>, then <b>Permissions → SMS → Allow</b>, and turn this on again.
          </span>
        </div>
      )}

      <section>
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 flex items-center gap-1">
          Needs your check {review.length > 0 && <span className="px-1.5 rounded-full bg-amber-100 text-amber-800">{review.length}</span>}
        </h2>
        {review.length === 0 && <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-2xl p-4">Nothing to check.</div>}
        <div className="space-y-2">
          {review.map((i) => {
            const match = expenseById(i.matchExpenseId);
            const dup = i.reason === "possible-duplicate" || i.reason === "subscription-paid";
            return (
              <div key={i.id} className={`bg-white border rounded-2xl p-3.5 ${dup ? "border-amber-300" : "border-slate-200"}`}>
                <div className={`flex items-center gap-1.5 text-[11px] font-bold mb-2 ${dup ? "text-amber-700" : "text-indigo-700"}`}>
                  {dup ? <AlertTriangle className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />} {REASON[i.reason]}
                </div>
                <Txn i={i} />
                {match && (
                  <div className="mt-2 text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5 text-slate-600">
                    Already in your expenses: <b>{match.title}</b> · {formatCurrency(match.amount, match.currency)} · {match.date}
                  </div>
                )}
                <div className="text-[11px] text-slate-400 mt-2 line-clamp-2">{i.body}</div>
                <div className="flex gap-2 mt-3">
                  {match && (
                    <button onClick={() => sms.merge(i.id)} className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                      <Link2 className="w-3.5 h-3.5" /> {i.reason === "subscription-paid" ? "Link to payment" : "Merge"}
                    </button>
                  )}
                  <button
                    onClick={() => sms.addAnyway(i.id)}
                    className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold cursor-pointer ${match ? "bg-slate-100 text-slate-800" : "bg-indigo-600 text-white"}`}
                  >
                    <Check className="w-3.5 h-3.5" /> {match ? "Add as new" : "Add"}
                  </button>
                  <button onClick={() => sms.ignore(i.id)} className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer">
                    <X className="w-3.5 h-3.5" /> Ignore
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">Added from SMS</h2>
        {added.length === 0 && <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-2xl p-4">No SMS expenses yet.</div>}
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {added.map((i) => {
            const e = expenseById(i.expenseId);
            return (
              <div key={i.id} className="p-3.5">
                <Txn i={i} />
                <div className="flex items-center gap-2 mt-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${i.status === "merged" ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-700"}`}>
                    {i.status === "merged" ? "Linked to existing" : i.subscriptionId ? "Subscription paid" : "Auto-added"}
                  </span>
                  <span className="flex-1" />
                  {e && (
                    <button onClick={() => onEditExpense(e)} className="flex items-center gap-1 text-xs font-semibold text-indigo-700 cursor-pointer">
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  {i.status === "added" && (
                    <button onClick={() => sms.undo(i.id)} className="flex items-center gap-1 text-xs font-semibold text-rose-700 cursor-pointer ml-3">
                      <Undo2 className="w-3.5 h-3.5" /> Undo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {ignored.length > 0 && (
        <button onClick={() => setShowIgnored((v) => !v)} className="text-xs font-semibold text-slate-500 underline cursor-pointer">
          {showIgnored ? "Hide" : "Show"} ignored ({ignored.length})
        </button>
      )}
      {showIgnored && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {ignored.map((i) => (
            <div key={i.id} className="p-3.5 opacity-70">
              <Txn i={i} />
              <button onClick={() => sms.addAnyway(i.id)} className="text-xs font-semibold text-indigo-700 mt-1.5 cursor-pointer">
                Add it after all
              </button>
            </div>
          ))}
        </div>
      )}

      <details className="bg-white border border-slate-200 rounded-2xl p-3.5">
        <summary className="text-sm font-semibold cursor-pointer">Paste an SMS</summary>
        <p className="text-[11px] text-slate-500 mt-1">Paste a bank message to add it, or to check that your bank's format is read correctly.</p>
        <input
          value={pasteSender}
          onChange={(e) => setPasteSender(e.target.value)}
          placeholder="Sender, e.g. AD-HDFCBK"
          className="w-full mt-2 border border-slate-300 rounded-xl px-3 py-2 text-sm"
        />
        <textarea
          value={pasteBody}
          onChange={(e) => setPasteBody(e.target.value)}
          rows={3}
          placeholder="Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On 13/12/26 Ref 434512345678"
          className="w-full mt-2 border border-slate-300 rounded-xl px-3 py-2 text-sm"
        />
        <button
          disabled={!pasteBody.trim()}
          onClick={() => {
            const r = sms.processPasted(pasteSender, pasteBody);
            setPasteMsg(r ? (r.status === "added" ? "Added." : "Saved for your check above.") : "Not a bank debit message, or already imported.");
            if (r) setPasteBody("");
          }}
          className="mt-2 w-full py-2.5 rounded-xl bg-indigo-600 disabled:bg-indigo-300 text-white text-sm font-bold cursor-pointer"
        >
          Read message
        </button>
        {pasteMsg && <div className="text-xs mt-2 text-slate-600">{pasteMsg}</div>}
      </details>
    </div>
  );
};
