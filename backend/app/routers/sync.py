from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..schemas import CamelModel
from ..security import CurrentUser, current_user
from ..services.sync import apply_change, current_records, pull_changes

router = APIRouter(tags=["sync"])


class Change(CamelModel):
    entity: str
    id: str
    updated_at: datetime
    deleted: bool = False
    data: dict[str, Any] | None = None


class SyncRequest(CamelModel):
    cursor: int = Field(default=0, ge=0)
    changes: list[Change] = Field(default_factory=list, max_length=500)


@router.post("/sync")
def sync(body: SyncRequest, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    # One sync per user at a time: otherwise a pull could return version N+1 while N is still
    # uncommitted in a parallel request, and the cursor would skip N for good.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(CAST(:uid AS text), 0))"), {"uid": user.id})
    results = []
    stale: list[tuple[str, str]] = []
    for ch in body.changes:
        status, error = apply_change(db, user.id, ch.entity, ch.id, ch.updated_at, ch.deleted, ch.data)
        results.append({"entity": ch.entity, "id": ch.id, "status": status, "error": error})
        if status == "stale":
            stale.append((ch.entity, ch.id))
    db.flush()
    changes, cursor, has_more = pull_changes(db, user.id, body.cursor, get_settings().sync_page_size)
    pulled = {(c["entity"], c["id"]) for c in changes}
    changes += current_records(db, user.id, [ref for ref in stale if ref not in pulled])
    return {"results": results, "changes": changes, "cursor": cursor, "hasMore": has_more}
