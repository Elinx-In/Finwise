from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..db import get_db
from ..schemas import CamelModel
from ..security import CurrentUser, current_user, new_token

router = APIRouter(tags=["auth"])

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class RegisterRequest(CamelModel):
    email: str = Field(pattern=EMAIL_PATTERN, max_length=254)
    display_name: str | None = Field(default=None, max_length=100)
    country_code: str = Field(min_length=2, max_length=2)
    currency: str = Field(min_length=3, max_length=3)
    device_id: str = Field(min_length=8, max_length=100)
    platform: str = Field(default="android", max_length=20)


class ProfileUpdate(CamelModel):
    display_name: str | None = Field(default=None, max_length=100)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)
    currency: str | None = Field(default=None, min_length=3, max_length=3)


def _profile(db: Session, user_id) -> dict:
    u = db.execute(
        text("SELECT id, email, display_name, country_code, home_currency FROM users WHERE id = :id"), {"id": user_id}
    ).one()
    return {
        "id": str(u.id),
        "email": u.email,
        "displayName": u.display_name,
        "countryCode": u.country_code.strip(),
        "currency": u.home_currency.strip(),
    }


def _check_reference(db: Session, country: str | None, currency: str | None) -> None:
    if country and not db.execute(text("SELECT 1 FROM countries WHERE code = :c"), {"c": country}).first():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unknown country {country}")
    if currency and not db.execute(text("SELECT 1 FROM currencies WHERE code = :c"), {"c": currency}).first():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unknown currency {currency}")


@router.post("/auth/register")
def register(body: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    """First launch: create (or re-link) the account for this email and issue a token for this device.

    PILOT ONLY: the email is not verified, so anyone who knows an email can sign in as that user.
    Replace with Google ID-token or OTP verification before real users' data is stored.
    """
    country, currency = body.country_code.upper(), body.currency.upper()
    _check_reference(db, country, currency)
    user_id = db.execute(
        text(
            """
            INSERT INTO users (email, display_name, country_code, home_currency)
            VALUES (lower(:email), :name, :country, :currency)
            ON CONFLICT (lower(email)) DO UPDATE
               SET display_name = COALESCE(EXCLUDED.display_name, users.display_name),
                   country_code = EXCLUDED.country_code,
                   home_currency = EXCLUDED.home_currency,
                   updated_at = now()
            RETURNING id
            """
        ),
        {"email": body.email.strip(), "name": body.display_name, "country": country, "currency": currency},
    ).scalar_one()
    token, token_hash = new_token()
    db.execute(
        text(
            """
            INSERT INTO user_devices (user_id, device_id, platform, token_hash)
            VALUES (:u, :d, :p, :h)
            ON CONFLICT (user_id, device_id) DO UPDATE
               SET token_hash = EXCLUDED.token_hash, platform = EXCLUDED.platform, last_seen_at = now()
            """
        ),
        {"u": user_id, "d": body.device_id, "p": body.platform, "h": token_hash},
    )
    return {"token": token, "user": _profile(db, user_id)}


@router.get("/me")
def me(user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return _profile(db, user.id)


@router.patch("/me")
def update_me(body: ProfileUpdate, user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    country = body.country_code.upper() if body.country_code else None
    currency = body.currency.upper() if body.currency else None
    _check_reference(db, country, currency)
    db.execute(
        text(
            """UPDATE users SET display_name = COALESCE(:n, display_name),
                                country_code = COALESCE(:c, country_code),
                                home_currency = COALESCE(:cur, home_currency),
                                updated_at = now()
                WHERE id = :id"""
        ),
        {"n": body.display_name, "c": country, "cur": currency, "id": user.id},
    )
    return _profile(db, user.id)
