-- FinWise core schema (PostgreSQL 14+).
-- Runs automatically on the first start of the docker-compose `db` service (empty volume).
-- On an existing database, run new V00x scripts in order with psql.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Every synced row gets a new value from this sequence on insert/update; clients pull "version > cursor".
CREATE SEQUENCE IF NOT EXISTS sync_version_seq;

CREATE OR REPLACE FUNCTION fw_touch_version() RETURNS trigger AS $$
BEGIN
  NEW.version := nextval('sync_version_seq');
  NEW.server_updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ───────────── Reference data ─────────────
CREATE TABLE currencies (
  code        char(3) PRIMARY KEY,
  name        text        NOT NULL,
  symbol      text        NOT NULL,
  decimals    smallint    NOT NULL DEFAULT 2
);

CREATE TABLE countries (
  code                  char(2) PRIMARY KEY,
  name                  text     NOT NULL,
  default_currency      char(3)  NOT NULL REFERENCES currencies(code),
  sms_import_enabled    boolean  NOT NULL DEFAULT false,
  email_import_enabled  boolean  NOT NULL DEFAULT false,
  decimal_separator     char(1)  NOT NULL DEFAULT '.',
  date_format           text     NOT NULL DEFAULT 'DD/MM/YYYY',
  sort_order            int      NOT NULL DEFAULT 100
);

CREATE TABLE default_categories (
  name        text PRIMARY KEY,
  color       text NOT NULL,
  icon        text NOT NULL,
  sort_order  int  NOT NULL DEFAULT 100
);

-- Bank SMS templates, downloaded by the app (v1 SMS import). Managed by the admin, not by users.
CREATE TABLE sms_templates (
  id              serial PRIMARY KEY,
  country_code    char(2) NOT NULL REFERENCES countries(code),
  bank_name       text    NOT NULL,
  sender_pattern  text    NOT NULL,          -- regex on the SMS sender id, e.g. '^[A-Z]{2}-HDFCBK$'
  body_pattern    text    NOT NULL,          -- regex with named groups: amount, merchant, account, ref, date
  txn_type        text    NOT NULL DEFAULT 'debit' CHECK (txn_type IN ('debit', 'credit')),
  enabled         boolean NOT NULL DEFAULT true,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE exchange_rates (
  base_currency   char(3) NOT NULL REFERENCES currencies(code),
  quote_currency  char(3) NOT NULL REFERENCES currencies(code),
  rate_date       date    NOT NULL,
  rate            numeric(18, 8) NOT NULL CHECK (rate > 0),
  PRIMARY KEY (base_currency, quote_currency, rate_date)
);

-- ───────────── Users and devices ─────────────
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL,
  display_name   text,
  country_code   char(2) NOT NULL REFERENCES countries(code),
  home_currency  char(3) NOT NULL REFERENCES currencies(code),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

-- One row per installed app; the API token is stored only as a SHA-256 hash.
CREATE TABLE user_devices (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id     text NOT NULL,
  platform      text NOT NULL DEFAULT 'android',
  token_hash    text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_id)
);

-- ───────────── Groups (family / friends / trip / flat) ─────────────
CREATE TABLE groups (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  kind               text NOT NULL DEFAULT 'friends' CHECK (kind IN ('family', 'friends', 'trip', 'flat', 'other')),
  base_currency      char(3) NOT NULL REFERENCES currencies(code),
  created_by         uuid NOT NULL REFERENCES users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  deleted            boolean NOT NULL DEFAULT false,
  version            bigint NOT NULL DEFAULT 0,
  server_updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER groups_version BEFORE INSERT OR UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION fw_touch_version();

CREATE TABLE group_members (
  group_id   uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id),
  role       text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user_idx ON group_members (user_id);

-- ───────────── Expenses (personal when group_id IS NULL) ─────────────
-- id is generated on the phone so expenses can be created offline.
CREATE TABLE expenses (
  id                 text PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES users(id),      -- owner / creator
  group_id           uuid REFERENCES groups(id),
  paid_by            uuid REFERENCES users(id),               -- group expenses: who paid
  title              text NOT NULL,
  amount             numeric(14, 2) NOT NULL CHECK (amount >= 0),
  currency           char(3) NOT NULL REFERENCES currencies(code),
  original_amount    numeric(14, 2),
  original_currency  char(3) REFERENCES currencies(code),
  exchange_rate      numeric(18, 8),
  expense_date       date NOT NULL,
  category           text NOT NULL DEFAULT 'Other',
  payment_method     text,
  merchant           text,
  tags               text[] NOT NULL DEFAULT '{}',
  notes              text,
  is_recurring       boolean NOT NULL DEFAULT false,
  subscription_id    text,
  invoice_number     text,
  tax_amount         numeric(14, 2),
  tip_amount         numeric(14, 2),
  items              jsonb,
  split_type         text CHECK (split_type IN ('equal', 'exact', 'percent', 'shares')),
  source             text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'scan', 'sms', 'subscription', 'import')),
  sms_reference      text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),    -- client edit time (last-write-wins)
  deleted            boolean NOT NULL DEFAULT false,
  version            bigint NOT NULL DEFAULT 0,
  server_updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER expenses_version BEFORE INSERT OR UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION fw_touch_version();
CREATE INDEX expenses_user_version_idx ON expenses (user_id, version);
CREATE INDEX expenses_group_idx ON expenses (group_id, expense_date) WHERE group_id IS NOT NULL;
CREATE UNIQUE INDEX expenses_sms_ref_uq ON expenses (user_id, sms_reference) WHERE sms_reference IS NOT NULL AND NOT deleted;

-- Who owes what for a group expense. Sum of share_amount = expense amount.
CREATE TABLE expense_splits (
  expense_id    text NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id),
  share_amount  numeric(14, 2) NOT NULL CHECK (share_amount >= 0),
  share_value   numeric(14, 4),              -- the % or number of shares the user entered
  PRIMARY KEY (expense_id, user_id)
);

CREATE TABLE settlements (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id           uuid NOT NULL REFERENCES groups(id),
  from_user          uuid NOT NULL REFERENCES users(id),
  to_user            uuid NOT NULL REFERENCES users(id),
  amount             numeric(14, 2) NOT NULL CHECK (amount > 0),
  currency           char(3) NOT NULL REFERENCES currencies(code),
  settled_on         date NOT NULL DEFAULT current_date,
  note               text,
  created_by         uuid NOT NULL REFERENCES users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  deleted            boolean NOT NULL DEFAULT false,
  version            bigint NOT NULL DEFAULT 0,
  server_updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (from_user <> to_user)
);
CREATE TRIGGER settlements_version BEFORE INSERT OR UPDATE ON settlements FOR EACH ROW EXECUTE FUNCTION fw_touch_version();

-- ───────────── Subscriptions and budgets ─────────────
CREATE TABLE subscriptions (
  id                    text PRIMARY KEY,
  user_id               uuid NOT NULL REFERENCES users(id),
  group_id              uuid REFERENCES groups(id),
  name                  text NOT NULL,
  amount                numeric(14, 2) NOT NULL CHECK (amount >= 0),
  currency              char(3) NOT NULL REFERENCES currencies(code),
  billing_cycle         text NOT NULL CHECK (billing_cycle IN ('weekly', 'monthly', 'quarterly', 'yearly')),
  category              text NOT NULL DEFAULT 'Subscriptions',
  tags                  text[] NOT NULL DEFAULT '{}',
  next_renewal_date     date,
  start_date            date,
  payment_method        text,
  status                text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  reminder_days_before  int NOT NULL DEFAULT 3,
  auto_log_expense      boolean NOT NULL DEFAULT false,
  website_url           text,
  notes                 text,
  sms_match_keywords    text[] NOT NULL DEFAULT '{}',
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted               boolean NOT NULL DEFAULT false,
  version               bigint NOT NULL DEFAULT 0,
  server_updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER subscriptions_version BEFORE INSERT OR UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION fw_touch_version();
CREATE INDEX subscriptions_user_version_idx ON subscriptions (user_id, version);

CREATE TABLE budgets (
  id                    text PRIMARY KEY,
  user_id               uuid NOT NULL REFERENCES users(id),
  group_id              uuid REFERENCES groups(id),
  category              text NOT NULL,             -- 'TOTAL' = overall cap
  limit_amount          numeric(14, 2) NOT NULL CHECK (limit_amount >= 0),
  currency              char(3) REFERENCES currencies(code),
  period                text NOT NULL DEFAULT 'monthly' CHECK (period IN ('weekly', 'monthly', 'custom')),
  alert_threshold_pct   int NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  notify_on_exceed      boolean NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted               boolean NOT NULL DEFAULT false,
  version               bigint NOT NULL DEFAULT 0,
  server_updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER budgets_version BEFORE INSERT OR UPDATE ON budgets FOR EACH ROW EXECUTE FUNCTION fw_touch_version();
CREATE INDEX budgets_user_version_idx ON budgets (user_id, version);
