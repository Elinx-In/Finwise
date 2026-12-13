"""Tests run against a real PostgreSQL. TEST_DATABASE_URL must point at a throwaway database;
it is dropped and rebuilt from db/migrations at the start of the run."""

import os
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://finwise:finwise@localhost:5432/finwise_test"
)
MIGRATIONS = Path(__file__).resolve().parents[2] / "db" / "migrations"


def _rebuild_database() -> None:
    url = make_url(TEST_URL)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()
    engine = create_engine(url)
    raw = engine.raw_connection()
    try:
        with raw.cursor() as cur:
            for script in sorted(MIGRATIONS.glob("V*.sql")):
                cur.execute(script.read_text().encode())  # bytes: run as plain SQL, no placeholders
        raw.commit()
    finally:
        raw.close()
    engine.dispose()


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    _rebuild_database()
    os.environ["DATABASE_URL"] = TEST_URL
    os.environ["RECEIPTS_DIR"] = str(tmp_path_factory.mktemp("receipts"))
    from fastapi.testclient import TestClient

    from app.config import get_settings
    from app.db import _session_factory, get_engine

    get_settings.cache_clear()
    get_engine.cache_clear()
    _session_factory.cache_clear()
    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture
def register(client):
    def _register(email: str | None = None, country: str = "IN", currency: str = "INR", device: str | None = None):
        body = {
            "email": email or f"user-{uuid.uuid4().hex[:8]}@example.com",
            "displayName": "Test",
            "countryCode": country,
            "currency": currency,
            "deviceId": device or uuid.uuid4().hex,
        }
        r = client.post("/api/v1/auth/register", json=body)
        assert r.status_code == 200, r.text
        data = r.json()
        return {"Authorization": f"Bearer {data['token']}"}, data["user"]

    return _register
