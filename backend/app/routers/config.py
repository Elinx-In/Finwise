from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..db import get_db
from ..security import CurrentUser, current_user

router = APIRouter(tags=["config"])


@router.get("/config")
def app_config(db: Session = Depends(get_db)) -> dict:
    """Countries, currencies and default categories shown during first-launch setup (no sign-in needed)."""
    countries = db.execute(
        text(
            """SELECT code, name, default_currency, sms_import_enabled, email_import_enabled,
                      decimal_separator, date_format
                 FROM countries ORDER BY sort_order, name"""
        )
    ).all()
    currencies = db.execute(text("SELECT code, name, symbol, decimals FROM currencies ORDER BY code")).all()
    categories = db.execute(text("SELECT name, color, icon FROM default_categories ORDER BY sort_order")).all()
    return {
        "countries": [
            {
                "code": c.code.strip(),
                "name": c.name,
                "currency": c.default_currency.strip(),
                "smsImport": c.sms_import_enabled,
                "emailImport": c.email_import_enabled,
                "decimalSeparator": c.decimal_separator,
                "dateFormat": c.date_format,
            }
            for c in countries
        ],
        "currencies": [
            {"code": c.code.strip(), "name": c.name, "symbol": c.symbol, "decimals": c.decimals} for c in currencies
        ],
        "categories": [{"name": c.name, "color": c.color, "icon": c.icon} for c in categories],
    }


@router.get("/sms-templates")
def sms_templates(user: CurrentUser = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(
        text(
            """SELECT id, bank_name, sender_pattern, body_pattern, txn_type, updated_at
                 FROM sms_templates WHERE country_code = :c AND enabled ORDER BY bank_name"""
        ),
        {"c": user.country_code},
    ).all()
    return [
        {
            "id": r.id,
            "bank": r.bank_name,
            "senderPattern": r.sender_pattern,
            "bodyPattern": r.body_pattern,
            "type": r.txn_type,
            "updatedAt": r.updated_at.isoformat(),
        }
        for r in rows
    ]
