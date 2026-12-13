# FinWise Expense Tracker — Setup & Build Guide

The app is a React + Vite web app packaged as a native Android app with **Capacitor**.
Data lives on the phone (offline-first) and is synced to **Google Sheets** (the database) and **Google Drive** (folders, receipt photos, CSV exports) of the signed-in Google account.

## 1. Why the APK was a white screen (and what fixed it)
| Cause | Fix |
|---|---|
| The bundle linked its files as `/assets/index-xxxx.js` (absolute). Opened from an APK/WebView these resolve to `file:///assets/…`, 404, React never starts → blank page. | `base: './'` (relative URLs) **and** the bundle is now embedded by Capacitor and served from `https://localhost` inside the app. |
| A render-blocking Google Fonts `<link>` (fonts weren't even used) could stall first paint offline. | Removed. |
| Any single exception while rendering unmounted the whole UI. | `ErrorBoundary` + an inline boot watchdog that shows a readable error with *Reload / Reset cache* instead of a blank page. |
| AI calls went to a relative `/api/...` that doesn't exist in an APK. | `VITE_API_BASE_URL` points at the deployed `backend/`; without it the AI features are cleanly disabled. |
| Google Identity web popups don't work inside an Android WebView. | Native Google sign-in (Credential Manager + Authorization API). |

## 2. Google Cloud setup (one time, ~10 min)
1. https://console.cloud.google.com → create/select a project.
2. **APIs & Services → Library**: enable **Google Drive API** and **Google Sheets API**.
3. **OAuth consent screen**: External; add scopes `…/auth/drive.file` and `…/auth/spreadsheets`; while in *Testing*, add every Google account that will sign in under **Test users** (max 100). Publishing publicly requires Google's verification because `spreadsheets` is a *sensitive* scope.
4. **Credentials → Create OAuth client ID**
   * **Web application** → copy its Client ID → this is `VITE_GOOGLE_WEB_CLIENT_ID`.
   * **Android** → package name `com.finwise.expensetracker` (or your own `appId` from `capacitor.config.ts`) + the **SHA-1** of the keystore that signs the APK:
     * debug build: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android`
     * release build: SHA-1 of your release keystore (and, if you use Play App Signing, the Play-signing SHA-1 too).
   Create one Android client per signing key. The Android client ID is **not** put in the app; Google matches it by package + SHA-1.
5. Google changes can take a few hours to propagate.

## 3. Configure & build the APK
```bash
cp .env.example .env.native      # fill VITE_GOOGLE_WEB_CLIENT_ID (+ VITE_API_BASE_URL if you host the backend)
npm install
npm test                         # unit + sync integration tests
npm run android:open             # builds the web bundle, syncs it into android/, opens Android Studio → Run ▶
# or from the command line (needs JDK 21 + Android SDK):
npm run android:debug            # → android/app/build/outputs/apk/debug/app-debug.apk
```
No Android SDK locally? Push the repo to GitHub, add repo **Variables** `VITE_GOOGLE_WEB_CLIENT_ID` (and `VITE_API_BASE_URL`), and run the **Build Android APK** workflow; download `finwise-apk` from the run.

### Signed release (Play Store)
Create a keystore once (`keytool -genkeypair -v -keystore release.jks -alias finwise -keyalg RSA -keysize 2048 -validity 10000`), put it in `android/`, and create `android/keystore.properties`:
```
storeFile=release.jks
storePassword=…
keyAlias=finwise
keyPassword=…
```
then `npm run android:release` (APK + AAB). In CI use secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. **Back up the keystore** — losing it means you can't update the app.

## 4. AI features (receipt OCR, plain-words entry, advisor chat)
Two ways, and you can use either or both:

**A. Each user's own Gemini key (no server needed — recommended).** In the app: *Settings → Common Settings → Google Drive → AI assistant (Gemini)*, paste a free key from https://aistudio.google.com/apikey and press Save. The key stays on that phone only (never written to Sheets or shared with group members) and usage counts against that user's own Gemini quota. The user's key takes priority over a backend.

**B. A backend you host** (one shared Gemini key, kept off the phones):
```bash
cd backend && cp .env.example .env     # GEMINI_API_KEY, GOOGLE_OAUTH_CLIENT_IDS (web + android client ids)
npm install && npm run build && npm start
# container (build from the repository root): docker build -f backend/Dockerfile -t finwise-backend .
```
Put its HTTPS URL in `VITE_API_BASE_URL` and rebuild. It requires a valid Google token and rate-limits per user.

Note: "Sign in with Google" does **not** give access to anyone's Gemini subscription; the Gemini API is billed per API key/project, hence the options above.

**About `VITE_GOOGLE_WEB_CLIENT_ID`:** one value for the whole app, shared by all users (it identifies *your app*, not a person). Each user signs in with their own Google account and their data goes to their own Drive/Sheets.

## 5. How the Google Sheets "database" is laid out
* Drive folder **FinWise Expenses & Receipts** (name configurable) holds:
  * **FinWise – App Data** (sheet): tabs `Workspaces`, `Budgets`, `Tags`, `Settings` — lets a new phone rediscover everything after sign-in.
  * One sheet per workspace, **FinWise – <name>**: tabs `Meta`, `Members`, `Expenses`, `Subscriptions` (+ receipt photos / CSV exports in the workspace's folder).
* Rows are matched by `id`; conflicts resolve **last-write-wins** on `updatedAt`; deletes are kept as `deleted = TRUE` rows so they reach every phone. Columns are read by **header name** — you may reorder or add your own columns.
* **Groups:** owner → *Settings → Google Drive → Share with members* (invites by e-mail; viewers get read-only). Members → *Join a group* → paste the sheet link.
* **Splits on/off** is per workspace (*Splits & Settle-ups* vs *Tracker only*); in tracker-only mode no balances or settle-up suggestions are produced.
* Receipts: stored in Drive when "Sync receipt snapshot images" is on. Without Google sign-in everything still works locally.

## 6. Known limits (be aware)
* Two people editing the *same row* within seconds: the later `updatedAt` wins (the other edit is overwritten). Different rows never conflict.
* Group sharing needs each member to sign in with the Google account whose e-mail is on the member list.
* Deleting a workspace removes it from your devices' lists; its Google Sheet stays in Drive (delete it there if you want it gone).
* Dates/clocks: sync order relies on phone clocks being roughly correct.
