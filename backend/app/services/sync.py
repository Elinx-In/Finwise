"""Two-way sync of personal records (expenses, subscriptions, budgets).

Push: the phone sends its outbox. Each change is applied with last-write-wins on the client
`updatedAt`; ids are generated on the phone, so retrying a push never creates duplicates.
Pull: the server returns every row of this user whose `version` is above the client's cursor.
`version` comes from one database sequence, bumped by a trigger on every insert/update.
"""

import json
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import Field, ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..schemas import CamelModel

Money = Decimal


class ExpenseData(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    amount: Money = Field(ge=0, max_digits=14, decimal_places=2)
    currency: str = Field(min_length=3, max_length=3)
    original_amount: Money | None = Field(default=None, ge=0)
    original_currency: str | None = Field(default=None, min_length=3, max_length=3)
    exchange_rate: Decimal | None = Field(default=None, gt=0)
    date: date
    category: str = Field(default="Other", max_length=60)
    payment_method: str | None = Field(default=None, max_length=60)
    merchant: str | None = Field(default=None, max_length=200)
    tags: list[str] = Field(default_factory=list, max_length=30)
    notes: str | None = Field(default=None, max_length=2000)
    is_recurring: bool = False
    subscription_id: str | None = Field(default=None, max_length=100)
    invoice_number: str | None = Field(default=None, max_length=100)
    tax_amount: Money | None = Field(default=None, ge=0)
    tip_amount: Money | None = Field(default=None, ge=0)
    items: list[dict[str, Any]] | None = None
    source: str = Field(default="manual", pattern="^(manual|scan|sms|subscription|import)$")
    sms_reference: str | None = Field(default=None, max_length=100)
    created_at: datetime | None = None


class SubscriptionData(CamelModel):
    name: str = Field(min_length=1, max_length=200)
    amount: Money = Field(ge=0)
    currency: str = Field(min_length=3, max_length=3)
    billing_cycle: str = Field(pattern="^(weekly|monthly|quarterly|yearly)$")
    category: str = Field(default="Subscriptions", max_length=60)
    tags: list[str] = Field(default_factory=list, max_length=30)
    next_renewal_date: date | None = None
    start_date: date | None = None
    payment_method: str | None = Field(default=None, max_length=60)
    status: str = Field(default="active", pattern="^(active|paused|cancelled)$")
    reminder_days_before: int = Field(default=3, ge=0, le=60)
    auto_log_expense: bool = False
    website_url: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)


class BudgetData(CamelModel):
    category: str = Field(min_length=1, max_length=60)
    limit_amount: Money = Field(ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    alert_threshold_percentage: int = Field(default=80, ge=1, le=100)
    notify_on_exceed: bool = True


@dataclass(frozen=True)
class Entity:
    name: str
    table: str
    model: type[CamelModel]
    # api field name -> db column, where they differ from the snake_case field name
    renames: dict[str, str]


ENTITIES: dict[str, Entity] = {
    "expense": Entity("expense", "expenses", ExpenseData, {"date": "expense_date"}),
    "subscription": Entity("subscription", "subscriptions", SubscriptionData, {}),
    "budget": Entity("budget", "budgets", BudgetData, {"alert_threshold_percentage": "alert_threshold_pct"}),
}


def _columns(entity: Entity, data: CamelModel) -> dict[str, Any]:
    cols: dict[str, Any] = {}
    for field, value in data.model_dump().items():
        if field == "created_at" and value is None:
            continue
        if field == "items" and value is not None:
            value = json.dumps(value)
        if isinstance(value, str) and field.endswith("currency"):
            value = value.upper()
        cols[entity.renames.get(field, field)] = value
    return cols


# Ids the groups API creates; a personal record must not take one first (it would block that group expense).
GROUP_ID_PREFIXES = ("rec-", "gexp-")


def apply_change(db: Session, user_id: UUID, entity_name: str, record_id: str, updated_at: datetime,
                 deleted: bool, data: dict[str, Any] | None) -> tuple[str, str | None]:
    """Returns (status, error). status: applied | stale | rejected."""
    entity = ENTITIES.get(entity_name)
    if entity is None:
        return "rejected", f"unknown entity {entity_name}"
    if not record_id or len(record_id) > 100:
        return "rejected", "invalid id"
    if record_id.startswith(GROUP_ID_PREFIXES):
        return "rejected", "id prefix is reserved for group expenses"
    params = {"id": record_id, "uid": user_id, "ts": updated_at}

    if deleted:
        row = db.execute(text(f"SELECT user_id, group_id FROM {entity.table} WHERE id = :id"), params).first()
        if row is None:
            return "applied", None  # never reached the server, nothing to delete
        if row.user_id != user_id:
            return "rejected", "not owner"
        if row.group_id is not None:
            return "rejected", "group records are changed through the groups API"
        done = db.execute(
            text(f"UPDATE {entity.table} SET deleted = true, updated_at = :ts "
                 f"WHERE id = :id AND user_id = :uid AND group_id IS NULL AND updated_at <= :ts RETURNING id"),
            params,
        ).first()
        return ("applied", None) if done else ("stale", None)

    try:
        model = entity.model.model_validate(data or {})
    except ValidationError as exc:
        return "rejected", "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())
    cols = _columns(entity, model)
    names = list(cols)
    placeholders = ", ".join(f"CAST(:{n} AS jsonb)" if n == "items" else f":{n}" for n in names)
    updates = ", ".join(f"{n} = EXCLUDED.{n}" for n in names if n != "created_at")
    sql = f"""
        INSERT INTO {entity.table} (id, user_id, updated_at, deleted, {", ".join(names)})
        VALUES (:id, :uid, :ts, false, {placeholders})
        ON CONFLICT (id) DO UPDATE SET {updates}, updated_at = EXCLUDED.updated_at, deleted = false
         WHERE {entity.table}.user_id = EXCLUDED.user_id AND {entity.table}.group_id IS NULL
           AND {entity.table}.updated_at <= EXCLUDED.updated_at
        RETURNING id
    """
    try:
        with db.begin_nested():
            done = db.execute(text(sql), {**params, **cols}).first()
    except Exception as exc:  # FK / unique violations, e.g. unknown currency or duplicate SMS reference
        reason = getattr(getattr(exc, "orig", None), "diag", None)
        return "rejected", getattr(reason, "message_primary", None) or "database rejected the record"
    if done:
        return "applied", None
    row = db.execute(text(f"SELECT user_id, group_id FROM {entity.table} WHERE id = :id"), params).first()
    if row.user_id != user_id:
        return "rejected", "not owner"
    if row.group_id is not None:
        return "rejected", "group records are changed through the groups API"
    return "stale", None


def _to_api(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return value


def _row_to_api(entity: Entity, row: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"id": row["id"]}
    for field in entity.model.model_fields:
        col = entity.renames.get(field, field)
        if col in row:
            key = entity.model.model_fields[field].alias or field
            out[key] = _to_api(row[col])
    out["updatedAt"] = _to_api(row["updated_at"])
    out["createdAt"] = _to_api(row["created_at"])
    return out


def pull_changes(db: Session, user_id: UUID, cursor: int, page_size: int) -> tuple[list[dict], int, bool]:
    changes: list[dict] = []
    max_seen = cursor
    truncated_at: list[int] = []
    for entity in ENTITIES.values():
        rows = db.execute(
            text(f"SELECT * FROM {entity.table} WHERE user_id = :uid AND group_id IS NULL AND version > :cur "
                 f"ORDER BY version LIMIT :lim"),
            {"uid": user_id, "cur": cursor, "lim": page_size},
        ).mappings().all()
        for r in rows:
            changes.append({
                "entity": entity.name,
                "id": r["id"],
                "deleted": r["deleted"],
                "version": r["version"],
                "data": None if r["deleted"] else _row_to_api(entity, dict(r)),
            })
            max_seen = max(max_seen, r["version"])
        if len(rows) == page_size:
            truncated_at.append(rows[-1]["version"])
    has_more = bool(truncated_at)
    # When a table was cut off, resume from its last row; rows already sent from other tables
    # may be sent again, which is harmless because applying them is idempotent.
    next_cursor = min(truncated_at) if has_more else max_seen
    changes.sort(key=lambda c: c["version"])
    return changes, next_cursor, has_more


def current_records(db: Session, user_id: UUID, refs: list[tuple[str, str]]) -> list[dict]:
    """Server copies of records whose pushed change lost to a newer edit, so the phone converges."""
    out: list[dict] = []
    for name, record_id in refs:
        entity = ENTITIES[name]
        r = db.execute(
            text(f"SELECT * FROM {entity.table} WHERE id = :id AND user_id = :uid AND group_id IS NULL"),
            {"id": record_id, "uid": user_id},
        ).mappings().first()
        if r:
            out.append({
                "entity": name,
                "id": r["id"],
                "deleted": r["deleted"],
                "version": r["version"],
                "data": None if r["deleted"] else _row_to_api(entity, dict(r)),
            })
    return out
