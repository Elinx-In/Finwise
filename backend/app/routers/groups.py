import json
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..db import get_db
from .receipts import _receipt_path
from ..schemas import CamelModel
from ..security import CurrentUser, current_user
from ..services.splits import SplitError, compute_shares, net_balances, simplify_debts

router = APIRouter(prefix="/groups", tags=["groups"])


class GroupCreate(CamelModel):
    name: str = Field(min_length=1, max_length=100)
    kind: str = Field(default="friends", pattern="^(family|friends|trip|flat|other)$")
    base_currency: str | None = Field(default=None, min_length=3, max_length=3)
    member_emails: list[str] = Field(default_factory=list, max_length=50)


class MemberAdd(CamelModel):
    email: str = Field(max_length=254)


class SplitEntry(CamelModel):
    user_id: UUID
    value: Decimal | None = None


class GroupExpenseCreate(CamelModel):
    id: str | None = Field(default=None, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    date: date
    category: str = Field(default="Other", max_length=60)
    paid_by: UUID | None = None
    split_type: str = Field(default="equal", pattern="^(equal|exact|percent|shares)$")
    splits: list[SplitEntry] = Field(default_factory=list)
    notes: str | None = Field(default=None, max_length=2000)


class SettlementCreate(CamelModel):
    from_user: UUID
    to_user: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    settled_on: date | None = None
    note: str | None = Field(default=None, max_length=500)


def _members(db: Session, group_id: UUID) -> list[dict]:
    rows = db.execute(
        text("""SELECT u.id, u.email, u.display_name, m.role FROM group_members m
                  JOIN users u ON u.id = m.user_id WHERE m.group_id = :g ORDER BY m.joined_at"""),
        {"g": group_id},
    ).all()
    return [{"userId": str(r.id), "email": r.email, "displayName": r.display_name, "role": r.role} for r in rows]


def _require_member(db: Session, group_id: UUID, user: CurrentUser, admin: bool = False) -> dict:
    row = db.execute(
        text("""SELECT g.id, g.name, g.kind, g.base_currency, m.role FROM groups g
                  JOIN group_members m ON m.group_id = g.id AND m.user_id = :u
                 WHERE g.id = :g AND NOT g.deleted"""),
        {"g": group_id, "u": user.id},
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group not found")
    if admin and row.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a group admin can do this")
    return {"id": str(row.id), "name": row.name, "kind": row.kind, "baseCurrency": row.base_currency}


def _add_members(db: Session, group_id: UUID, emails: list[str]) -> list[str]:
    """Adds registered users; returns the emails that have no FinWise account yet."""
    missing = []
    for email in {e.strip().lower() for e in emails if e.strip()}:
        uid = db.execute(text("SELECT id FROM users WHERE lower(email) = :e"), {"e": email}).scalar()
        if uid is None:
            missing.append(email)
            continue
        db.execute(
            text("INSERT INTO group_members (group_id, user_id) VALUES (:g, :u) ON CONFLICT DO NOTHING"),
            {"g": group_id, "u": uid},
        )
    return sorted(missing)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_group(body: GroupCreate, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    gid = db.execute(
        text("""INSERT INTO groups (name, kind, base_currency, created_by)
                VALUES (:n, :k, :c, :u) RETURNING id"""),
        {"n": body.name, "k": body.kind, "c": (body.base_currency or user.home_currency).upper(), "u": user.id},
    ).scalar_one()
    db.execute(
        text("INSERT INTO group_members (group_id, user_id, role) VALUES (:g, :u, 'admin')"), {"g": gid, "u": user.id}
    )
    not_registered = _add_members(db, gid, body.member_emails)
    return {**_require_member(db, gid, user), "members": _members(db, gid), "notRegistered": not_registered}


@router.get("")
def list_groups(user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    ids = db.execute(
        text("""SELECT g.id FROM groups g JOIN group_members m ON m.group_id = g.id
                 WHERE m.user_id = :u AND NOT g.deleted ORDER BY g.created_at"""),
        {"u": user.id},
    ).scalars().all()
    return [{**_require_member(db, gid, user), "members": _members(db, gid)} for gid in ids]


@router.post("/{group_id}/members")
def add_member(group_id: UUID, body: MemberAdd, user: CurrentUser = Depends(current_user),
               db: Session = Depends(get_db)) -> dict:
    _require_member(db, group_id, user, admin=True)
    missing = _add_members(db, group_id, [body.email])
    if missing:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{body.email} has not installed FinWise yet")
    return {"members": _members(db, group_id)}


def _shares(db: Session, group_id: UUID, paid_by: UUID, split_type: str, amount: Decimal,
            splits: dict[UUID, Decimal | None]) -> tuple[dict[UUID, Decimal | None], dict[UUID, Decimal]]:
    member_ids = {UUID(m["userId"]) for m in _members(db, group_id)}
    if paid_by not in member_ids:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "paidBy must be a group member")
    entries = splits or {m: None for m in member_ids}
    if not set(entries) <= member_ids:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "every split member must be in the group")
    try:
        return entries, compute_shares(amount, split_type, entries)
    except SplitError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc


def _insert_expense(db: Session, *, expense_id: str, creator: UUID, group_id: UUID, paid_by: UUID, title: str,
                    amount: Decimal, currency: str, on: date, category: str, notes: str | None, split_type: str,
                    entries: dict[UUID, Decimal | None], shares: dict[UUID, Decimal]) -> None:
    db.execute(
        text("""INSERT INTO expenses (id, user_id, group_id, paid_by, title, amount, currency, expense_date,
                                      category, notes, split_type)
                VALUES (:id, :u, :g, :p, :t, :a, :c, :d, :cat, :n, :st)"""),
        {"id": expense_id, "u": creator, "g": group_id, "p": paid_by, "t": title, "a": amount,
         "c": currency.upper(), "d": on, "cat": category, "n": notes, "st": split_type},
    )
    for member, share in shares.items():
        db.execute(
            text("""INSERT INTO expense_splits (expense_id, user_id, share_amount, share_value)
                    VALUES (:e, :u, :s, :v)"""),
            {"e": expense_id, "u": member, "s": share, "v": entries.get(member)},
        )


@router.post("/{group_id}/expenses", status_code=status.HTTP_201_CREATED)
def add_group_expense(group_id: UUID, body: GroupExpenseCreate, user: CurrentUser = Depends(current_user),
                      db: Session = Depends(get_db)) -> dict:
    group = _require_member(db, group_id, user)
    paid_by = body.paid_by or user.id
    entries, shares = _shares(db, group_id, paid_by, body.split_type, body.amount,
                              {s.user_id: s.value for s in body.splits})
    expense_id = body.id or f"gexp-{uuid4()}"
    if expense_id.startswith("rec-"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "id prefix rec- is reserved for repeating expenses")
    existing = db.execute(text("SELECT group_id FROM expenses WHERE id = :id"), {"id": expense_id}).first()
    if existing:
        if existing.group_id != group_id:
            raise HTTPException(status.HTTP_409_CONFLICT, "expense id already used")
        return _group_expense(db, expense_id)  # retried request from an offline phone
    _insert_expense(db, expense_id=expense_id, creator=user.id, group_id=group_id, paid_by=paid_by, title=body.title,
                    amount=body.amount, currency=body.currency or group["baseCurrency"], on=body.date,
                    category=body.category, notes=body.notes, split_type=body.split_type, entries=entries,
                    shares=shares)
    return _group_expense(db, expense_id)


def _group_expense(db: Session, expense_id: str) -> dict:
    e = db.execute(
        text("""SELECT id, title, amount, currency, expense_date, category, paid_by, split_type, notes, user_id
                  FROM expenses WHERE id = :id"""), {"id": expense_id}
    ).one()
    splits = db.execute(
        text("SELECT user_id, share_amount FROM expense_splits WHERE expense_id = :id ORDER BY user_id"),
        {"id": expense_id},
    ).all()
    return {
        "id": e.id, "title": e.title, "amount": float(e.amount), "currency": e.currency,
        "date": e.expense_date.isoformat(), "category": e.category, "paidBy": str(e.paid_by),
        "createdBy": str(e.user_id), "splitType": e.split_type, "notes": e.notes,
        "splits": [{"userId": str(s.user_id), "amount": float(s.share_amount)} for s in splits],
        "hasPhoto": _receipt_path(e.id) is not None,
    }


@router.get("/{group_id}/expenses")
def list_group_expenses(group_id: UUID, user: CurrentUser = Depends(current_user),
                        db: Session = Depends(get_db)) -> list[dict]:
    _require_member(db, group_id, user)
    _run_recurring(db, group_id)
    ids = db.execute(
        text("""SELECT id FROM expenses WHERE group_id = :g AND NOT deleted
                 ORDER BY expense_date DESC, created_at DESC"""), {"g": group_id}
    ).scalars().all()
    return [_group_expense(db, i) for i in ids]


@router.post("/{group_id}/settlements", status_code=status.HTTP_201_CREATED)
def settle_up(group_id: UUID, body: SettlementCreate, user: CurrentUser = Depends(current_user),
              db: Session = Depends(get_db)) -> dict:
    group = _require_member(db, group_id, user)
    member_ids = {UUID(m["userId"]) for m in _members(db, group_id)}
    if body.from_user not in member_ids or body.to_user not in member_ids or body.from_user == body.to_user:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "settlement needs two different group members")
    sid = db.execute(
        text("""INSERT INTO settlements (group_id, from_user, to_user, amount, currency, settled_on, note, created_by)
                VALUES (:g, :f, :t, :a, :c, COALESCE(:d, current_date), :n, :u) RETURNING id"""),
        {"g": group_id, "f": body.from_user, "t": body.to_user, "a": body.amount,
         "c": (body.currency or group["baseCurrency"]).upper(), "d": body.settled_on, "n": body.note, "u": user.id},
    ).scalar_one()
    return {"id": str(sid)}


@router.get("/{group_id}/balances")
def balances(group_id: UUID, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Balances are kept per currency (no conversion), as in the tech spec."""
    _require_member(db, group_id, user)
    _run_recurring(db, group_id)
    expenses = db.execute(
        text("SELECT id, paid_by, amount, currency FROM expenses WHERE group_id = :g AND NOT deleted"),
        {"g": group_id},
    ).all()
    splits = db.execute(
        text("""SELECT s.expense_id, s.user_id, s.share_amount FROM expense_splits s
                  JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = :g AND NOT e.deleted"""),
        {"g": group_id},
    ).all()
    settlements = db.execute(
        text("SELECT from_user, to_user, amount, currency FROM settlements WHERE group_id = :g AND NOT deleted"),
        {"g": group_id},
    ).all()
    net = net_balances([tuple(r) for r in expenses], [tuple(r) for r in splits], [tuple(r) for r in settlements])
    return {
        "members": _members(db, group_id),
        "currencies": [
            {
                "currency": cur,
                "net": {str(u): float(v) for u, v in per_user.items() if v != 0},
                "transfers": [{"from": str(f), "to": str(t), "amount": float(a)}
                              for f, t, a in simplify_debts(dict(per_user))],
            }
            for cur, per_user in sorted(net.items())
        ],
    }


# ───────────── Repeating expenses and shared subscriptions ─────────────

class RecurringCreate(CamelModel):
    kind: str = Field(default="expense", pattern="^(expense|subscription)$")
    title: str = Field(min_length=1, max_length=200)
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    category: str = Field(default="Other", max_length=60)
    paid_by: UUID | None = None
    split_type: str = Field(default="equal", pattern="^(equal|exact|percent|shares)$")
    splits: list[SplitEntry] = Field(default_factory=list)
    cycle: str = Field(default="monthly", pattern="^(weekly|monthly|quarterly|yearly)$")
    start_date: date


def _next(d: date, cycle: str, anchor_day: int) -> date:
    if cycle == "weekly":
        return d + timedelta(days=7)
    months = {"monthly": 1, "quarterly": 3, "yearly": 12}[cycle]
    y, m = divmod(d.month - 1 + months, 12)
    y, m = d.year + y, m + 1
    last = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)).day
    return date(y, m, min(anchor_day, last))  # rent on the 31st falls on the 30th/28th in short months


MAX_CATCH_UP = 24


def _run_recurring(db: Session, group_id: UUID) -> None:
    """Creates the group expenses that have come due. Ids are fixed per due date, so this is safe to repeat."""
    today = date.today()
    due = db.execute(
        text("""SELECT * FROM group_recurring WHERE group_id = :g AND active AND next_date <= :t FOR UPDATE"""),
        {"g": group_id, "t": today},
    ).mappings().all()
    for r in due:
        on, made = r["next_date"], 0
        while on <= today and made < MAX_CATCH_UP:
            expense_id = f"rec-{r['id']}-{on.isoformat()}"
            if not db.execute(text("SELECT 1 FROM expenses WHERE id = :id AND group_id = :g"),
                              {"id": expense_id, "g": group_id}).first():
                values = {UUID(v["userId"]): (Decimal(str(v["value"])) if v.get("value") is not None else None)
                          for v in r["split_values"]}
                try:
                    entries, shares = _shares(db, group_id, r["paid_by"], r["split_type"], r["amount"], values)
                except HTTPException:  # a member left: fall back to an equal split among current members
                    entries, shares = _shares(db, group_id, r["paid_by"], "equal", r["amount"], {})
                _insert_expense(db, expense_id=expense_id, creator=r["created_by"], group_id=group_id,
                                paid_by=r["paid_by"], title=r["title"], amount=r["amount"], currency=r["currency"],
                                on=on, category=r["category"],
                                notes="Subscription" if r["kind"] == "subscription" else "Repeats " + r["cycle"],
                                split_type=r["split_type"], entries=entries, shares=shares)
            on, made = _next(on, r["cycle"], r["anchor_day"]), made + 1
        db.execute(text("UPDATE group_recurring SET next_date = :d WHERE id = :id"), {"d": on, "id": r["id"]})


def _recurring_out(r) -> dict:
    return {
        "id": str(r["id"]), "kind": r["kind"], "title": r["title"], "amount": float(r["amount"]),
        "currency": r["currency"], "category": r["category"], "paidBy": str(r["paid_by"]),
        "splitType": r["split_type"], "cycle": r["cycle"], "nextDate": r["next_date"].isoformat(),
    }


@router.post("/{group_id}/recurring", status_code=status.HTTP_201_CREATED)
def add_recurring(group_id: UUID, body: RecurringCreate, user: CurrentUser = Depends(current_user),
                  db: Session = Depends(get_db)) -> dict:
    group = _require_member(db, group_id, user)
    paid_by = body.paid_by or user.id
    _shares(db, group_id, paid_by, body.split_type, body.amount, {s.user_id: s.value for s in body.splits})
    rid = db.execute(
        text("""INSERT INTO group_recurring (group_id, kind, title, amount, currency, category, paid_by, split_type,
                                             split_values, cycle, next_date, anchor_day, created_by)
                VALUES (:g, :k, :t, :a, :c, :cat, :p, :st, CAST(:sv AS jsonb), :cy, :d, :ad, :u) RETURNING id"""),
        {"g": group_id, "k": body.kind, "t": body.title, "a": body.amount,
         "c": (body.currency or group["baseCurrency"]).upper(), "cat": body.category, "p": paid_by,
         "st": body.split_type, "cy": body.cycle, "d": body.start_date, "ad": body.start_date.day, "u": user.id,
         "sv": json.dumps([{"userId": str(s.user_id), "value": None if s.value is None else str(s.value)}
                           for s in body.splits])},
    ).scalar_one()
    _run_recurring(db, group_id)
    r = db.execute(text("SELECT * FROM group_recurring WHERE id = :id"), {"id": rid}).mappings().one()
    return _recurring_out(r)


@router.get("/{group_id}/recurring")
def list_recurring(group_id: UUID, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    _require_member(db, group_id, user)
    _run_recurring(db, group_id)
    rows = db.execute(
        text("SELECT * FROM group_recurring WHERE group_id = :g AND active ORDER BY next_date, title"),
        {"g": group_id},
    ).mappings().all()
    return [_recurring_out(r) for r in rows]


@router.delete("/{group_id}/recurring/{recurring_id}", status_code=status.HTTP_204_NO_CONTENT)
def stop_recurring(group_id: UUID, recurring_id: UUID, user: CurrentUser = Depends(current_user),
                   db: Session = Depends(get_db)) -> None:
    _require_member(db, group_id, user)
    n = db.execute(text("UPDATE group_recurring SET active = false WHERE id = :id AND group_id = :g"),
                   {"id": recurring_id, "g": group_id}).rowcount
    if not n:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not found")


# ───────────── Group budgets ─────────────

class GroupBudgetIn(CamelModel):
    category: str = Field(min_length=1, max_length=60)
    limit_amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    alert_threshold_percentage: int = Field(default=80, ge=1, le=100)


def _state(percent: float, threshold: int) -> str:
    return "over" if percent > 100 else "near" if percent >= threshold else "ok"


@router.get("/{group_id}/budgets")
def group_budgets(group_id: UUID, month: str | None = None, user: CurrentUser = Depends(current_user),
                  db: Session = Depends(get_db)) -> dict:
    """This month's group spending against each cap. Only expenses in the group's base currency count."""
    group = _require_member(db, group_id, user)
    _run_recurring(db, group_id)
    start = date.fromisoformat(f"{month}-01") if month else date.today().replace(day=1)
    end = _next(start, "monthly", 1)
    spent = dict(db.execute(
        text("""SELECT category, SUM(amount) FROM expenses WHERE group_id = :g AND NOT deleted AND currency = :c
                  AND expense_date >= :s AND expense_date < :e GROUP BY category"""),
        {"g": group_id, "c": group["baseCurrency"], "s": start, "e": end},
    ).all())
    total = sum(spent.values(), Decimal(0))
    rows = db.execute(
        text("SELECT category, limit_amount, alert_threshold_pct FROM group_budgets WHERE group_id = :g ORDER BY category = 'TOTAL' DESC, category"),
        {"g": group_id},
    ).all()
    out = []
    for r in rows:
        s = total if r.category == "TOTAL" else spent.get(r.category, Decimal(0))
        pct = float(s / r.limit_amount * 100)
        out.append({"category": r.category, "limitAmount": float(r.limit_amount),
                    "alertThresholdPercentage": r.alert_threshold_pct, "spent": float(s),
                    "percent": round(pct), "state": _state(pct, r.alert_threshold_pct)})
    return {"currency": group["baseCurrency"], "month": start.isoformat()[:7], "budgets": out}


@router.put("/{group_id}/budgets")
def set_group_budgets(group_id: UUID, body: list[GroupBudgetIn], user: CurrentUser = Depends(current_user),
                      db: Session = Depends(get_db)) -> dict:
    """Replaces the group's caps. Any member can edit them, like the rest of the group's data."""
    _require_member(db, group_id, user)
    if len({b.category for b in body}) != len(body):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "one cap per category")
    db.execute(text("DELETE FROM group_budgets WHERE group_id = :g"), {"g": group_id})
    for b in body:
        db.execute(
            text("""INSERT INTO group_budgets (group_id, category, limit_amount, alert_threshold_pct, updated_by)
                    VALUES (:g, :c, :l, :t, :u)"""),
            {"g": group_id, "c": b.category, "l": b.limit_amount, "t": b.alert_threshold_percentage, "u": user.id},
        )
    return group_budgets(group_id, None, user, db)
