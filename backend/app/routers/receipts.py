from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..security import CurrentUser, current_user

router = APIRouter(tags=["receipts"])

ALLOWED_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def _can_access(db: Session, expense_id: str, user: CurrentUser) -> bool:
    return db.execute(
        text("""SELECT 1 FROM expenses e
                 WHERE e.id = :id AND NOT e.deleted
                   AND (e.user_id = :u OR EXISTS (SELECT 1 FROM group_members m
                                                   WHERE m.group_id = e.group_id AND m.user_id = :u))"""),
        {"id": expense_id, "u": user.id},
    ).first() is not None


def _receipt_path(expense_id: str) -> Path | None:
    folder = get_settings().receipts_dir
    for ext in ALLOWED_TYPES.values():
        p = folder / f"{expense_id}{ext}"
        if p.exists():
            return p
    return None


def _safe_id(expense_id: str) -> str:
    if not expense_id.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid expense id")
    return expense_id


@router.put("/expenses/{expense_id}/receipt", status_code=status.HTTP_204_NO_CONTENT)
async def upload_receipt(expense_id: str, file: UploadFile, user: CurrentUser = Depends(current_user),
                         db: Session = Depends(get_db)) -> None:
    """Receipts are stored on the server disk (EBS on AWS), not S3, for the pilot."""
    expense_id = _safe_id(expense_id)
    if not _can_access(db, expense_id, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found; sync it first")
    ext = ALLOWED_TYPES.get(file.content_type or "")
    if ext is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Use a JPEG, PNG or WebP image")
    limit = get_settings().max_receipt_bytes
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Receipt must be under {limit} bytes")
    folder = get_settings().receipts_dir
    folder.mkdir(parents=True, exist_ok=True)
    old = _receipt_path(expense_id)
    if old:
        old.unlink()
    (folder / f"{expense_id}{ext}").write_bytes(content)


@router.get("/expenses/{expense_id}/receipt")
def get_receipt(expense_id: str, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)):
    expense_id = _safe_id(expense_id)
    path = _receipt_path(expense_id)
    if path is None or not _can_access(db, expense_id, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Receipt not found")
    return FileResponse(path)
