import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, XAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Check, FileText, FileUp, Lock, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { useStatements, type ImportOutcome } from "../statements/StatementsContext";
import { buildReport, matchExpenses, monthLabel, monthsWithData, shiftMonth } from "../statements/report";

// Colours for the statement-only categories; the rest come from the app's category list.
const EXTRA_COLORS: Record<string, string> = {
  "Cash Withdrawal": "#0ea5e9",
  "Loans & EMI": "#dc2626",
  "Card Payment": "#7c3aed",
  Insurance: "#0891b2",
  Investments: "#16a34a",
  Rent: "#d97706",
  Transfers: "#64748b",
  "Transfers In": "#64748b",
  Salary: "#059669",
  Refunds: "#22c55e",
  Interest: "#84cc16",
  Income: "#10b981",
};
const STATEMENT_CATEGORIES = Object.keys(EXTRA_COLORS);

interface Note {
  tone: "ok" | "warn" | "error";
  text: string;
}

export const StatementsView: React.FC = () => {
  const { formatCurrency, categoriesList, expenses } = useExpenses();
  const { files, txns, importFile, removeFile, setCategory, addToExpenses } = useStatements();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [locked, setLocked] = useState<{ file: File; wrong: boolean }[]>([]);
  const [password, setPassword] = useState("");
  const [filter, setFilter] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const currencies = useMemo(() => [...new Set(txns.map((t) => t.currency))], [txns]);
  const [currency, setCurrency] = useState<string>(() => files[0]?.currency || "INR");
  useEffect(() => {
    if (currencies.length && !currencies.includes(currency)) setCurrency(currencies[0]);
  }, [currencies, currency]);
  const months = useMemo(() => monthsWithData(txns, currency), [txns, currency]);
  const [month, setMonth] = useState<string>(() => months[0] || "");
  useEffect(() => {
    if (months.length && !months.includes(month)) setMonth(months[0]);
  }, [months, month]);

  const matches = useMemo(() => matchExpenses(txns, expenses), [txns, expenses]);
  const report = useMemo(() => (month ? buildReport(txns, expenses, month, currency) : null), [txns, expenses, month, currency]);
  const color = (cat: string) => categoriesList.find((c) => c.name === cat || c.id === cat)?.color || EXTRA_COLORS[cat] || "#94a3b8";
  const categoryOptions = useMemo(() => [...new Set([...categoriesList.map((c) => c.name), ...STATEMENT_CATEGORIES])], [categoriesList]);
  const fmt = (n: number) => formatCurrency(n, currency);
  const fmt0 = (n: number) => fmt(n).replace(/\.00$/, "");
  const prevLabel = month ? monthLabel(shiftMonth(month, -1), "short") : "";

  const describe = (f: File, r: ImportOutcome): Note | null => {
    switch (r.status) {
      case "ok":
        return { tone: "ok", text: `${f.name}: ${r.added} transactions added${r.skipped ? `, ${r.skipped} already imported` : ""}.` };
      case "duplicate":
        return { tone: "warn", text: `${f.name}: all ${r.skipped} transactions were already imported.` };
      case "empty":
        return { tone: "error", text: `${f.name}: no transactions found. Scanned (photo) PDFs can't be read yet; download the statement as PDF, Excel or CSV from net banking.` };
      case "error":
        return { tone: "error", text: `${f.name}: couldn't read the file (${r.message}).` };
      default:
        return null;
    }
  };

  const jumpTo = (r: ImportOutcome) => {
    if (r.status === "ok") {
      setCurrency(r.file.currency);
      setMonth(r.file.to.slice(0, 7));
    }
  };

  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const next: Note[] = [];
    const needPw: { file: File; wrong: boolean }[] = [];
    for (const f of Array.from(list)) {
      const r = await importFile(f);
      if (r.status === "password") needPw.push({ file: f, wrong: false });
      const n = describe(f, r);
      if (n) next.push(n);
      jumpTo(r);
    }
    setNotes(next);
    setLocked(needPw);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const unlock = async () => {
    const cur = locked[0];
    if (!cur || !password) return;
    setBusy(true);
    const r = await importFile(cur.file, password);
    setBusy(false);
    if (r.status === "password") {
      setLocked([{ ...cur, wrong: true }, ...locked.slice(1)]);
      return;
    }
    setPassword("");
    setLocked(locked.slice(1));
    const n = describe(cur.file, r);
    if (n) setNotes((prev) => [...prev, n]);
    jumpTo(r);
  };

  const monthTxns = useMemo(
    () =>
      txns
        .filter((t) => t.currency === currency && t.date.startsWith(month) && (!filter || t.category === filter))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [txns, currency, month, filter],
  );

  const Delta: React.FC<{ now: number; before: number | null; label: string; invert?: boolean }> = ({ now, before, label, invert }) => {
    if (before === null) return null;
    if (before === 0) return <span className="text-[11px] text-indigo-100">No spend in {label}</span>;
    const pct = Math.round(((now - before) / before) * 100);
    const up = pct > 0;
    const good = invert ? up : !up;
    return (
      <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${good ? "bg-emerald-400/25 text-emerald-100" : "bg-rose-400/30 text-rose-100"}`}>
        {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {Math.abs(pct)}% vs {label}
      </span>
    );
  };

  const pie = useMemo(() => {
    if (!report) return [];
    const top = report.categories.slice(0, 6);
    const rest = report.categories.slice(6).reduce((s, c) => s + c.amount, 0);
    return [...top.map((c) => ({ name: c.category, value: c.amount })), ...(rest ? [{ name: "More", value: rest }] : [])];
  }, [report]);

  const Upload = (
    <button
      id="btn-upload-statement"
      onClick={() => inputRef.current?.click()}
      disabled={busy}
      className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-indigo-600 text-white cursor-pointer disabled:opacity-60"
    >
      <FileUp className="w-4 h-4" /> {busy ? "Reading…" : "Upload"}
    </button>
  );

  return (
    <div className="max-w-xl mx-auto pb-24 space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.xls,.xlsx,.csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="hidden"
        onChange={(e) => void onFiles(e.target.files)}
      />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Bank statements</h1>
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-600" /> Read and kept on this phone only
          </p>
        </div>
        {Upload}
      </div>

      {notes.map((n, i) => (
        <div
          key={i}
          className={`flex items-start gap-2 text-xs rounded-xl p-3 border ${
            n.tone === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : n.tone === "warn" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <span className="flex-1">{n.text}</span>
          <button onClick={() => setNotes(notes.filter((_, k) => k !== i))} className="cursor-pointer" aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}

      {locked[0] && (
        <div className="bg-white border border-indigo-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Lock className="w-4 h-4 text-indigo-600" /> {locked[0].file.name} is password-protected
          </div>
          <p className="text-[11px] text-slate-500">Banks often use your customer ID, or part of your name and date of birth. The password isn't saved.</p>
          <input
            id="statement-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void unlock()}
            placeholder="PDF password"
            className={`w-full px-3 py-2 rounded-xl border text-sm ${locked[0].wrong ? "border-rose-400" : "border-slate-200"}`}
          />
          {locked[0].wrong && <p className="text-[11px] text-rose-600">Wrong password, try again.</p>}
          <div className="flex gap-2">
            <button onClick={() => void unlock()} disabled={busy || !password} className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60">
              Unlock
            </button>
            <button
              onClick={() => {
                setPassword("");
                setLocked(locked.slice(1));
              }}
              className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {!report && !locked.length && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-slate-900">See where your money went</div>
          <p className="text-xs text-slate-500">
            Upload statements from any bank as PDF, Excel (XLS/XLSX) or CSV. You can pick several at once, from different banks or months. FinWise sorts every payment into a category and
            compares each month with earlier ones.
          </p>
          <div className="flex justify-center">{Upload}</div>
        </div>
      )}

      {report && (
        <>
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {months.map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMonth(m);
                  setFilter(null);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${m === month ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
              >
                {monthLabel(m, "short")}
              </button>
            ))}
            {currencies.length > 1 && (
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="shrink-0 px-2 py-1.5 rounded-full text-xs font-bold bg-white border border-slate-200">
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </div>

          <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-100">Spent · {monthLabel(month)}</div>
            <div className="text-3xl font-extrabold mt-1">{fmt(report.spent)}</div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Delta now={report.spent} before={report.prevSpent} label={prevLabel} />
              {report.avgSpent !== null && (
                <span className="text-[11px] text-indigo-100">
                  {report.avgMonths}-month average {fmt0(report.avgSpent)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-4 text-center">
              <div className="bg-white/15 rounded-xl py-2">
                <div className="text-[10px] text-indigo-100">Received</div>
                <div className="text-sm font-bold">{fmt0(report.received)}</div>
              </div>
              <div className="bg-white/15 rounded-xl py-2">
                <div className="text-[10px] text-indigo-100">Net</div>
                <div className="text-sm font-bold">{fmt0(report.received - report.spent)}</div>
              </div>
              <div className="bg-white/15 rounded-xl py-2">
                <div className="text-[10px] text-indigo-100">Transactions</div>
                <div className="text-sm font-bold">{report.count}</div>
              </div>
            </div>
          </div>

          {report.categories.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Where it went</h2>
              <div className="flex items-center gap-3">
                <div className="w-32 h-32 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pie} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={2} stroke="none" isAnimationActive={false}>
                        {pie.map((p) => (
                          <Cell key={p.name} fill={color(p.name)} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  {report.categories.slice(0, 4).map((c) => (
                    <div key={c.category} className="flex items-center gap-1.5 text-xs">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color(c.category) }} />
                      <span className="truncate flex-1 text-slate-700">{c.category}</span>
                      <span className="font-bold text-slate-900">{Math.round(c.share * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {report.categories.map((c) => {
                  const diff = c.amount - c.prev;
                  return (
                    <button
                      key={c.category}
                      onClick={() => setFilter(filter === c.category ? null : c.category)}
                      className={`w-full text-left py-2 cursor-pointer ${filter === c.category ? "bg-indigo-50 -mx-2 px-2 rounded-lg" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-slate-900 truncate">{c.category}</span>
                        <span className="font-bold text-slate-900 whitespace-nowrap">{fmt0(c.amount)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(2, c.share * 100)}%`, background: color(c.category) }} />
                      </div>
                      <div className="flex justify-between text-[11px] mt-0.5 text-slate-500">
                        <span>
                          {c.count} payment{c.count > 1 ? "s" : ""} · {Math.round(c.share * 100)}%
                        </span>
                        {report.prevSpent !== null && (
                          <span className={c.prev === 0 ? "text-indigo-600" : diff > 0 ? "text-rose-600" : diff < 0 ? "text-emerald-600" : ""}>
                            {c.prev === 0 ? `New vs ${prevLabel}` : diff === 0 ? `Same as ${prevLabel}` : `${diff > 0 ? "▲" : "▼"} ${fmt0(Math.abs(diff))} vs ${prevLabel}`}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-2xl p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Last 6 months</h2>
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.trend.map((m) => ({ ...m, label: monthLabel(m.month, "short").split(" ")[0] }))} margin={{ top: 14, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "#64748b" }} />
                  <Bar dataKey="spent" radius={[6, 6, 0, 0]} isAnimationActive={false} label={{ position: "top", fontSize: 9, fill: "#475569", formatter: (v: number) => (v ? `${Math.round(v / 1000)}k` : "") }}>
                    {report.trend.map((m) => (
                      <Cell key={m.month} fill={m.month === month ? "#4f46e5" : m.hasData ? "#c7d2fe" : "#e2e8f0"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {report.merchants.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Top places</h2>
              {report.merchants.map((m, i) => (
                <div key={m.merchant} className="flex items-center gap-2 py-1.5 text-sm">
                  <span className="w-5 text-[11px] font-bold text-slate-400">{i + 1}</span>
                  <span className="flex-1 truncate font-semibold text-slate-900">{m.merchant}</span>
                  <span className="text-[11px] text-slate-500">{m.count}×</span>
                  <span className="font-bold text-slate-900 w-20 text-right">{fmt0(m.amount)}</span>
                </div>
              ))}
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-2xl p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Compared with your FinWise expenses</h2>
            <div className="flex justify-between text-sm py-1">
              <span className="text-slate-600">Logged in FinWise</span>
              <span className="font-bold">{fmt0(report.logged)}</span>
            </div>
            <div className="flex justify-between text-sm py-1">
              <span className="text-slate-600">Statement spend</span>
              <span className="font-bold">{fmt0(report.spent)}</span>
            </div>
            {report.notInExpenses.length > 0 ? (
              <>
                <p className="text-[11px] text-slate-500 mt-1">
                  {report.notInExpenses.length} statement payment{report.notInExpenses.length > 1 ? "s" : ""} ({fmt0(report.notInExpenses.reduce((s, t) => s + t.amount, 0))}) aren't in your
                  expenses yet.
                </p>
                <button
                  id="btn-add-all-statement"
                  onClick={() => {
                    const n = addToExpenses(report.notInExpenses.map((t) => t.id));
                    setNotes([{ tone: "ok", text: `${n} payment${n === 1 ? "" : "s"} added to your expenses.` }]);
                  }}
                  className="mt-2 w-full flex items-center justify-center gap-1 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add {report.notInExpenses.length} to expenses
                </button>
              </>
            ) : (
              <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                <Check className="w-3 h-3" /> Every statement payment this month is in your expenses.
              </p>
            )}
          </section>

          {report.income.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Money in</h2>
              {report.income.map((c) => (
                <div key={c.category} className="flex items-center gap-2 py-1 text-sm">
                  <span className="w-2 h-2 rounded-full" style={{ background: color(c.category) }} />
                  <span className="flex-1 text-slate-700">{c.category}</span>
                  <span className="font-bold text-emerald-700">{fmt0(c.amount)}</span>
                </div>
              ))}
            </section>
          )}

          <section>
            <div className="flex items-center justify-between mb-1.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Transactions {filter ? `· ${filter}` : ""} ({monthTxns.length})
              </h2>
              {filter && (
                <button onClick={() => setFilter(null)} className="text-[11px] font-bold text-indigo-700 cursor-pointer">
                  Show all
                </button>
              )}
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {(showAll ? monthTxns : monthTxns.slice(0, 15)).map((t) => {
                const inApp = t.type === "debit" ? matches.get(t.id) : undefined;
                return (
                  <div key={t.id} className="px-3.5 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{t.merchant}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {t.date.slice(8)} {monthLabel(t.date.slice(0, 7), "short")} · {t.description}
                        </div>
                      </div>
                      <div className={`text-sm font-bold whitespace-nowrap ${t.type === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
                        {t.type === "credit" ? "+" : "−"}
                        {fmt(t.amount)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <select
                        value={t.category}
                        onChange={(e) => setCategory(t.id, e.target.value)}
                        aria-label="Category"
                        className="text-[11px] font-semibold rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 max-w-[60%]"
                        style={{ color: color(t.category) }}
                      >
                        {[...new Set([t.category, ...categoryOptions])].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <span className="flex-1" />
                      {t.type === "debit" &&
                        (inApp ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> In expenses
                          </span>
                        ) : (
                          <button onClick={() => addToExpenses([t.id])} className="text-[11px] font-bold px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 flex items-center gap-0.5 cursor-pointer">
                            <Plus className="w-3 h-3" /> Add to expenses
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {monthTxns.length > 15 && (
              <button onClick={() => setShowAll(!showAll)} className="w-full mt-2 text-xs font-bold text-indigo-700 cursor-pointer">
                {showAll ? "Show fewer" : `Show all ${monthTxns.length}`}
              </button>
            )}
            <p className="text-[11px] text-slate-400 mt-1.5">Changing a category also changes it for that place in every statement, now and in the future.</p>
          </section>

          <section>
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">Uploaded statements</h2>
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {files.map((f) => (
                <div key={f.id} className="flex items-center gap-2 px-3.5 py-2.5">
                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{f.fileName}</div>
                    <div className="text-[11px] text-slate-500">
                      {f.bank || "Bank"} · {f.from} to {f.to} · {f.count} transactions
                    </div>
                  </div>
                  {confirmDelete === f.id ? (
                    <button
                      onClick={() => {
                        removeFile(f.id);
                        setConfirmDelete(null);
                      }}
                      className="text-[11px] font-bold px-2 py-1 rounded-lg bg-rose-600 text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  ) : (
                    <button onClick={() => setConfirmDelete(f.id)} className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer" aria-label={`Remove ${f.fileName}`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">Removing a statement doesn't delete expenses you added from it.</p>
          </section>
        </>
      )}
    </div>
  );
};
