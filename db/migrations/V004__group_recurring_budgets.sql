-- Repeating group expenses (rent, maid, groceries) and shared subscriptions (Wi-Fi, Netflix).
-- The API turns each due date into a normal group expense with id 'rec-<id>-<date>', so it is created once.
CREATE TABLE IF NOT EXISTS group_recurring (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id      uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  kind          text NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'subscription')),
  title         text NOT NULL,
  amount        numeric(14, 2) NOT NULL CHECK (amount > 0),
  currency      char(3) NOT NULL REFERENCES currencies(code),
  category      text NOT NULL DEFAULT 'Other',
  paid_by       uuid NOT NULL REFERENCES users(id),
  split_type    text NOT NULL DEFAULT 'equal' CHECK (split_type IN ('equal', 'exact', 'percent', 'shares')),
  split_values  jsonb NOT NULL DEFAULT '[]',
  cycle         text NOT NULL DEFAULT 'monthly' CHECK (cycle IN ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_date     date NOT NULL,
  anchor_day    int  NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),  -- day of month from the start date
  active        boolean NOT NULL DEFAULT true,
  created_by    uuid NOT NULL REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_recurring_due_idx ON group_recurring (group_id, next_date) WHERE active;

-- Monthly caps for a group, in the group's base currency. category 'TOTAL' = overall cap.
CREATE TABLE IF NOT EXISTS group_budgets (
  group_id             uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  category             text NOT NULL,
  limit_amount         numeric(14, 2) NOT NULL CHECK (limit_amount > 0),
  alert_threshold_pct  int NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  updated_by           uuid REFERENCES users(id),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, category)
);
