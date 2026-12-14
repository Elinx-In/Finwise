# FinWise

Personal, family and group expense tracker: Android app, Python API and database scripts.

| Folder | What it is |
|---|---|
| `mobile/` | React + Capacitor Android app (offline-first; syncs when online) |
| `backend/` | Python FastAPI service (sign-up, two-way sync, groups, splits, balances, receipts) |
| `db/migrations/` | PostgreSQL schema and reference data (run in order) |
| `scripts/` | Local run, ngrok and APK build helpers |
| `docker-compose.yml` | PostgreSQL + API for local use |

Bill scanning and SMS reading need no paid AI service. The optional Gemini handlers in `mobile/shared/ai` are not used by the app.

## Local setup on Windows (API on your PC, app on your phone through ngrok)

Needs Docker Desktop, ngrok (signed in with `ngrok config add-authtoken ...`) and Git.

1. Start the database and API:
   `powershell -ExecutionPolicy Bypass -File scripts\windows\start-local.ps1`
   Check <http://localhost:8000/health> and the API docs at <http://localhost:8000/docs>.
2. Publish it with ngrok:
   `powershell -ExecutionPolicy Bypass -File scripts\windows\start-ngrok.ps1 -Domain <your-static-domain>.ngrok-free.app`
   Use your free static domain (ngrok dashboard → Domains) so the address never changes. Without `-Domain` ngrok gives a new address each time.
3. Build the APK with that address (needs Node 22, JDK 21 and the Android SDK):
   `powershell -ExecutionPolicy Bypass -File scripts\windows\build-apk.ps1`
   Or run the **Build Android APK** GitHub Action with the `api_base_url` input and download the artifact.
4. Copy `mobile/android/app/build/outputs/apk/debug/FinWise-v<versionCode>.apk` to the phone, allow "Install unknown apps", and install.
   For each new APK, raise `versionCode` (by 1) and `versionName` in `mobile/android/app/build.gradle`; the file name follows `versionCode` (FinWise-v2.apk, FinWise-v3.apk, ...).
5. On first launch the app asks for email (pre-filled from the phone's Google account), country and currency.
   If the ngrok address changes later, enter the new one in **Settings → Account & Sync → Server address** (no rebuild needed).

Stop everything with `docker compose down` (add `-v` to delete the database). New database scripts in `db/migrations` are applied automatically on the next start. The phone can reach the API only while your PC, Docker and ngrok are running.

### Bank statements
Home → **Bank statements** (or the document icon in the top bar) reads PDF, XLS/XLSX and CSV statements from any bank, several at a time, entirely on the phone (`mobile/src/statements`). Columns are found from the header row, password-protected PDFs ask for the password, and transactions already imported from an overlapping statement are skipped. The monthly report compares with earlier months stored on the phone; statements are never sent to the API. Only debits the user chooses to "Add to expenses" become normal (synced) expenses. Scanned image-only PDFs aren't supported.

### Offline test
Turn on airplane mode, add or edit expenses (the cloud icon shows the number waiting), turn it off: the changes upload within a few seconds.

## Backend development

```bash
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
docker compose -f ../docker-compose.yml -f ../docker-compose.dev.yml up -d db
.venv/bin/pytest -q              # uses a throwaway finwise_test database
.venv/bin/uvicorn app.main:app --reload
```

## API overview (`/api/v1`)

| Method and path | Purpose |
|---|---|
| `GET /config` | Countries (SMS on/off), currencies, default categories |
| `POST /auth/register` | First launch: email, country, currency, device → device token |
| `GET/PATCH /me` | Profile |
| `POST /sync` | Push outbox changes (expenses, subscriptions, budgets) and pull changes since a cursor |
| `POST /groups`, `GET /groups` | Family/friends groups with members by email |
| `POST /groups/{id}/expenses` | Group expense split equal / exact / percent / shares |
| `GET /groups/{id}/balances` | Per-currency balances and simplified "who pays whom" |
| `POST /groups/{id}/settlements` | Record a settle-up payment |
| `PUT/GET /expenses/{id}/receipt` | Receipt photo on server disk |
| `GET /sms-templates` | Bank SMS templates for the user's country |

**Pilot limitation:** sign-up does not verify the email yet, so anyone who knows an email can sign in as that user. Add Google sign-in or OTP before real users' data goes on a public server.
