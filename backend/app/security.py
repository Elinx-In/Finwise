import hashlib
import secrets
from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from .db import get_db


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    email: str
    country_code: str
    home_currency: str


def new_token() -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing bearer token")
    row = db.execute(
        text(
            """
            UPDATE user_devices d SET last_seen_at = now()
              FROM users u
             WHERE d.token_hash = :h AND u.id = d.user_id
            RETURNING u.id, u.email, u.country_code, u.home_currency
            """
        ),
        {"h": hash_token(authorization[7:].strip())},
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or revoked token")
    return CurrentUser(row.id, row.email, row.country_code.strip(), row.home_currency.strip())
