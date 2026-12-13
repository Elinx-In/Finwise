def test_health(client):
    assert client.get("/health").json() == {"status": "ok", "database": "ok"}


def test_config_lists_india_with_sms(client):
    cfg = client.get("/api/v1/config").json()
    india = next(c for c in cfg["countries"] if c["code"] == "IN")
    assert india == {
        "code": "IN", "name": "India", "currency": "INR", "smsImport": True, "emailImport": False,
        "decimalSeparator": ".", "dateFormat": "DD/MM/YYYY",
    }
    assert cfg["countries"][0]["code"] == "IN"
    assert any(c["code"] == "EUR" for c in cfg["currencies"])
    assert any(c["name"] == "Groceries" for c in cfg["categories"])


def test_register_and_me(client, register):
    headers, user = register(email="Asha@Example.com", country="DE", currency="EUR")
    assert user["email"] == "asha@example.com"
    me = client.get("/api/v1/me", headers=headers).json()
    assert (me["countryCode"], me["currency"]) == ("DE", "EUR")


def test_register_same_email_again_keeps_user_and_updates_profile(client, register):
    _, first = register(email="ravi@example.com")
    headers, second = register(email="ravi@example.com", country="US", currency="USD")
    assert first["id"] == second["id"]
    assert client.get("/api/v1/me", headers=headers).json()["currency"] == "USD"


def test_register_rejects_unknown_country(client):
    r = client.post("/api/v1/auth/register", json={
        "email": "x@example.com", "countryCode": "ZZ", "currency": "INR", "deviceId": "device-123"})
    assert r.status_code == 422


def test_requires_token(client):
    assert client.get("/api/v1/me").status_code == 401
    assert client.get("/api/v1/me", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_update_profile(client, register):
    headers, _ = register()
    r = client.patch("/api/v1/me", headers=headers, json={"currency": "gbp", "countryCode": "GB"})
    assert r.status_code == 200
    assert (r.json()["countryCode"], r.json()["currency"]) == ("GB", "GBP")


def test_sms_templates_for_india(client, register):
    headers, _ = register(email="sms@example.com", country="IN", currency="INR")
    templates = client.get("/api/v1/sms-templates", headers=headers).json()
    banks = {t["bank"] for t in templates}
    assert {"HDFC Bank", "SBI", "ICICI Bank", "Axis Bank", "Kotak Bank"} <= banks
    assert all("(?<amount>" in t["bodyPattern"] and t["type"] == "debit" for t in templates)
    other, _ = register(email="sms-de@example.com", country="DE", currency="EUR")
    assert client.get("/api/v1/sms-templates", headers=other).json() == []
