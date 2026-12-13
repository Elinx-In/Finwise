import base64
import binascii
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..schemas import CamelModel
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
    if not expense_id.replace("-", "").replace("_", "").isalnum():
        return None  # never build a path from ids like "../x"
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
    _store(expense_id, content, ext)


def _store(expense_id: str, content: bytes, ext: str) -> None:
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


class PhotoBody(CamelModel):
    image: str  # data URL, e.g. "data:image/jpeg;base64,..."


@router.put("/expenses/{expense_id}/photo", status_code=status.HTTP_204_NO_CONTENT)
def upload_photo(expense_id: str, body: PhotoBody, user: CurrentUser = Depends(current_user),
                 db: Session = Depends(get_db)) -> None:
    """Same storage as /receipt, as a JSON data URL so the app can send it without multipart."""
    expense_id = _safe_id(expense_id)
    if not _can_access(db, expense_id, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found; sync it first")
    head, _, data = body.image.partition(",")
    ext = ALLOWED_TYPES.get(head.removeprefix("data:").removesuffix(";base64"))
    if ext is None or not head.endswith(";base64"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Use a JPEG, PNG or WebP data URL")
    limit = get_settings().max_receipt_bytes
    if len(data) > limit * 4 // 3 + 4:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Photo must be under {limit} bytes")
    try:
        content = base64.b64decode(data, validate=True)
    except binascii.Error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Photo is not valid base64") from None
    _store(expense_id, content, ext)


@router.get("/expenses/{expense_id}/photo")
def get_photo(expense_id: str, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    expense_id = _safe_id(expense_id)
    path = _receipt_path(expense_id)
    if path is None or not _can_access(db, expense_id, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    mime = next(m for m, e in ALLOWED_TYPES.items() if e == path.suffix)
    return {"image": f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"}
