# FinWise Expense Tracker

Personal, family and group expense tracking (splits & settle-ups can be switched off per group), budgets, subscriptions, receipt scanning and AI insights. Offline-first; **Google Sheets is the database, Google Drive stores receipts/exports**; Google sign-in.

* `src/` – React 19 + Vite + Tailwind app (state in `context/ExpenseContext.tsx`, pure ledger math in `domain/`, Google/Sheets in `services/`)
* `android/` – Capacitor Android project (generated; `npm run android:open`)
* `backend/` – optional Gemini proxy (Docker / Cloud Run)

**Start here → [SETUP.md](SETUP.md)** · Scripts: `npm run dev` (web), `npm test`, `npm run typecheck`, `npm run android:debug`.
