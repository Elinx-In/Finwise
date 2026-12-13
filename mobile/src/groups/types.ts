export type GroupKind = "family" | "friends" | "trip" | "flat" | "other";
export type SplitType = "equal" | "exact" | "percent" | "shares";

export interface GroupMember {
  userId: string;
  email: string;
  displayName: string | null;
  role: string;
}

export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  baseCurrency: string;
  members: GroupMember[];
}

export interface GroupExpense {
  id: string;
  title: string;
  amount: number;
  currency: string;
  date: string;
  category: string;
  paidBy: string;
  createdBy: string;
  splitType: SplitType;
  notes: string | null;
  splits: { userId: string; amount: number }[];
  /** A bill photo is stored on the server; any group member can open it. */
  hasPhoto?: boolean;
  /** Saved on this phone, not yet accepted by the server. */
  pending?: boolean;
  /** Local photo of a queued expense. */
  photo?: string;
}

export interface CurrencyBalance {
  currency: string;
  net: Record<string, number>;
  transfers: { from: string; to: string; amount: number }[];
}

export interface GroupBalances {
  members: GroupMember[];
  currencies: CurrencyBalance[];
}

export interface GroupExpenseInput {
  id: string;
  title: string;
  amount: number;
  currency: string;
  date: string;
  category: string;
  paidBy: string;
  splitType: SplitType;
  splits: { userId: string; value: number | null }[];
  notes?: string | null;
}

/** A group expense saved on this phone and waiting to be sent. */
export interface PendingGroupExpense {
  groupId: string;
  body: GroupExpenseInput;
  photo?: string;
}

/** A queued group expense the server refused; the user can edit and resend it, or discard it. */
export interface FailedGroupExpense extends PendingGroupExpense {
  error: string;
}

export interface SettlementInput {
  fromUser: string;
  toUser: string;
  amount: number;
  currency: string;
  note?: string | null;
}

export type RepeatCycle = "weekly" | "monthly" | "quarterly" | "yearly";

/** A repeating group expense (rent) or shared subscription (Wi-Fi); the server adds it on each due date. */
export interface GroupRecurring {
  id: string;
  kind: "expense" | "subscription";
  title: string;
  amount: number;
  currency: string;
  category: string;
  paidBy: string;
  splitType: SplitType;
  cycle: RepeatCycle;
  nextDate: string;
}

export interface GroupRecurringInput {
  kind: "expense" | "subscription";
  title: string;
  amount: number;
  currency: string;
  category: string;
  paidBy: string;
  splitType: SplitType;
  splits: { userId: string; value: number | null }[];
  cycle: RepeatCycle;
  startDate: string;
}

export type BudgetState = "ok" | "near" | "over";

export interface GroupBudgetLine {
  category: string; // "TOTAL" = overall cap
  limitAmount: number;
  alertThresholdPercentage: number;
  spent: number;
  percent: number;
  state: BudgetState;
}

export interface GroupBudgets {
  currency: string;
  month: string;
  budgets: GroupBudgetLine[];
}
