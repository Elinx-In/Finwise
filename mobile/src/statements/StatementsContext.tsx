import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useExpenses } from "../context/ExpenseContext";
import { storage } from "../lib/storage";
import { matchExpenses, merchantKey, statementKeys, type StatementFile, type StatementTxn } from "./report";
import { PasswordNeeded, readStatement } from "./readFile";

/** Statements and their transactions live on this phone only; they are never synced. */
const FILES_KEY = "finwise_statements_v1";
const TXNS_KEY = "finwise_statement_txns_v1";
const RULES_KEY = "finwise_statement_rules_v1";

export type ImportOutcome =
  | { status: "ok"; added: number; skipped: number; file: StatementFile }
  | { status: "password"; wrong: boolean }
  | { status: "empty" }
  | { status: "duplicate"; skipped: number }
  | { status: "error"; message: string };

interface StatementsContextType {
  files: StatementFile[];
  txns: StatementTxn[];
  importFile: (file: File, password?: string) => Promise<ImportOutcome>;
  removeFile: (id: string) => void;
  /** Changes a transaction's category and remembers it for that merchant. */
  setCategory: (txnId: string, category: string) => void;
  /** Adds statement debits as FinWise expenses (they then sync like any expense). */
  addToExpenses: (txnIds: string[]) => number;
}

const StatementsContext = createContext<StatementsContextType | null>(null);

const newId = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const StatementsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, expenses, addExpense, paymentMethodsList } = useExpenses();
  const [files, setFiles] = useState<StatementFile[]>(() => storage.getJSON(FILES_KEY, []));
  const [txns, setTxns] = useState<StatementTxn[]>(() => storage.getJSON(TXNS_KEY, []));
  const [rules, setRules] = useState<Record<string, string>>(() => storage.getJSON(RULES_KEY, {}));

  // Several files are imported one after another before React re-renders; dedupe against all of them.
  const txnsRef = useRef(txns);
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => {
    txnsRef.current = txns;
  }, [txns]);

  useEffect(() => void storage.setJSON(FILES_KEY, files), [files]);
  useEffect(() => void storage.setJSON(TXNS_KEY, txns), [txns]);
  useEffect(() => void storage.setJSON(RULES_KEY, rules), [rules]);

  const importFile = useCallback(
    async (file: File, password?: string): Promise<ImportOutcome> => {
      let result;
      try {
        result = await readStatement(file, password);
      } catch (e) {
        if (e instanceof PasswordNeeded) return { status: "password", wrong: e.wrong };
        return { status: "error", message: e instanceof Error ? e.message : String(e) };
      }
      if (!result.txns.length) return { status: "empty" };
      // Most statements don't print their currency; use the same bank's earlier statements, then any statement, then the app's currency.
      const currency =
        result.currency || filesRef.current.find((f) => f.bank && f.bank === result.bank)?.currency || filesRef.current[0]?.currency || settings.defaultCurrency || "INR";
      const statementId = newId("stm");
      const known = new Set(txnsRef.current.map((t) => t.key));
      const fresh: StatementTxn[] = [];
      let skipped = 0;
      const overlap = new Set<string>();
      const keys = statementKeys(result.txns, currency);
      result.txns.forEach((t, i) => {
        const key = keys[i];
        if (known.has(key)) {
          overlap.add(key);
          skipped++;
          return;
        }
        known.add(key);
        const rule = rules[`${t.type}:${merchantKey(t.merchant)}`];
        fresh.push({ ...t, category: rule || t.category, id: newId("st"), statementId, currency, key });
      });
      if (!fresh.length) return { status: "duplicate", skipped };
      const dates = fresh.map((t) => t.date).sort();
      const stored: StatementFile = {
        id: statementId,
        fileName: file.name,
        bank: result.bank,
        currency,
        from: dates[0],
        to: dates[dates.length - 1],
        count: fresh.length,
        importedAt: new Date().toISOString(),
      };
      const tag = (t: StatementTxn) => (overlap.has(t.key) ? { ...t, alsoIn: [...(t.alsoIn || []), statementId] } : t);
      txnsRef.current = [...txnsRef.current.map(tag), ...fresh];
      setTxns((prev) => [...prev.map(tag), ...fresh]);
      filesRef.current = [stored, ...filesRef.current];
      setFiles((prev) => [stored, ...prev]);
      return { status: "ok", added: fresh.length, skipped, file: stored };
    },
    [rules, settings.defaultCurrency],
  );

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setTxns((prev) =>
      prev.flatMap((t) => {
        const holders = [t.statementId, ...(t.alsoIn || [])];
        if (!holders.includes(id)) return [t];
        const left = holders.filter((h) => h !== id);
        return left.length ? [{ ...t, statementId: left[0], alsoIn: left.slice(1) }] : [];
      }),
    );
  }, []);

  const setCategory = useCallback(
    (txnId: string, category: string) => {
      const target = txns.find((t) => t.id === txnId);
      if (!target) return;
      const rule = `${target.type}:${merchantKey(target.merchant)}`;
      setRules((prev) => ({ ...prev, [rule]: category }));
      setTxns((prev) => prev.map((t) => (t.id === txnId || `${t.type}:${merchantKey(t.merchant)}` === rule ? { ...t, category } : t)));
    },
    [txns],
  );

  const addToExpenses = useCallback(
    (txnIds: string[]) => {
      const method = paymentMethodsList.find((m) => /bank|transfer|upi|net/i.test(m)) || paymentMethodsList[0] || "Bank Transfer";
      const linked = new Map<string, string>();
      const matches = matchExpenses(txns, expenses);
      for (const t of txns) {
        if (!txnIds.includes(t.id) || t.type !== "debit" || matches.has(t.id)) continue;
        const e = addExpense({
          title: t.merchant,
          merchant: t.merchant,
          amount: t.amount,
          currency: t.currency,
          date: t.date,
          category: t.category,
          tags: ["statement"],
          paymentMethod: method,
          notes: t.description.slice(0, 500),
          source: "import",
        });
        linked.set(t.id, e.id);
      }
      if (linked.size) setTxns((prev) => prev.map((t) => (linked.has(t.id) ? { ...t, expenseId: linked.get(t.id) } : t)));
      return linked.size;
    },
    [txns, expenses, addExpense, paymentMethodsList],
  );

  return (
    <StatementsContext.Provider value={{ files, txns, importFile, removeFile, setCategory, addToExpenses }}>
      {children}
    </StatementsContext.Provider>
  );
};

export const useStatements = () => {
  const ctx = useContext(StatementsContext);
  if (!ctx) throw new Error("useStatements must be used inside StatementsProvider");
  return ctx;
};
