# Summary of changes (AI Studio prototype → production-ready Android app)

## How the original worked
React 19 + Vite SPA. All state in one `ExpenseContext` (localStorage). `server.ts` (Express) proxied Gemini for OCR / NL parsing / advisor chat. "Google Drive" = a GIS web token + create-only JSON/CSV uploads; **no Google Sheets code existed**. Many failure paths silently returned fake success: simulated "Sathish Kumar" sign-in, `simulated_*` tokens, mocked Drive responses.

## Root cause of the white screen (reproduced)
Built `index.html` referenced `/assets/index-*.js` (absolute). Loaded outside a web root (APK/WebView) → 404 → `#root` empty. Reproduced with headless Chromium from `file://`; after the fix the same load renders.

## Changes
**Packaging / reliability**: relative asset base; Capacitor Android project (bundle embedded, served from https://localhost); ErrorBoundary + inline boot watchdog; removed render-blocking font link & AI-Studio preamble hacks; service worker only on web; manifest (CAMERA, no cloud backup, portrait, no cleartext); release signing; GitHub Actions APK build; icons/splash generated.
**Auth**: real Google sign-in (Android Credential Manager + Authorization API; GIS on web); token expiry + silent renewal; typed errors; all fake users/tokens removed; "act as member" no longer overwrites the real session.
**Database = Google Sheets, documents = Drive** (new): per-workspace sheet (Meta/Members/Expenses/Subscriptions) + app-data sheet (Workspaces/Budgets/Tags/Settings); row-level last-write-wins sync with tombstones; auto-sync (debounced, on resume/online); join-by-link & share-by-email for groups; receipts and CSV to Drive; retry/backoff, 401 renewal, readable errors; CSV formula-injection guard; Drive query escaping.
**Logic preserved**: balances/settle-up math moved verbatim to `domain/ledger.ts` (+tests). Only behavioural change: with splits OFF (`tracker_only`) no settle-up suggestions are produced (UI already hid them; AI context/sheet no longer leak them).
**Data hygiene**: fresh install = empty Personal Ledger (no developer data); sample data only via existing "reset to sample"; developer e-mail/name and fake Drive IDs removed; unused Firebase config removed.
**Backend**: moved to `backend/` (own package, Dockerfile); CORS allow-list; Google-token auth; per-user rate limit; PORT/env config; no Vite in production. AI optional via `VITE_API_BASE_URL`.
**Tests**: 44 unit/integration tests (merge, ledger, full Sheets/Drive sync against a fake Google API) + 15 browser checks.

## Added later: bring-your-own Gemini key
AI works without any server: Settings → Google Drive → AI assistant. The four Gemini handlers were moved unchanged into `shared/ai/handlers.ts` and are used by both the backend and the app. The key is stored only on the device. 50 unit/integration tests + 17 browser checks pass.

## Fix: "You cannot use scopes without modifying the main activity"
`android/.../MainActivity.java` now implements `ModifiedMainActivityForSocialLoginPlugin` and forwards the Google authorization result to the plugin (required for the Drive/Sheets scopes).
