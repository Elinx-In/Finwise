import uuid


def expense(id_=None, updated="2026-12-13T10:00:00Z", **over):
    data = {"title": "Dosa", "amount": 120.5, "currency": "INR", "date": "2026-12-13", "category": "Food & Dining",
            "tags": ["breakfast"], "paymentMethod": "UPI", "receiptImage": "data:image/png;base64,AAAA"}
    data.update(over)
    return {"entity": "expense", "id": id_ or f"exp-{uuid.uuid4().hex}", "updatedAt": updated, "data": data}


def test_push_then_pull_on_second_device(client, register):
    headers, user = register(email="sync1@example.com", device="phone-aaaa")
    ch = expense()
    r = client.post("/api/v1/sync", headers=headers, json={"cursor": 0, "changes": [ch]}).json()
    assert r["results"] == [{"entity": "expense", "id": ch["id"], "status": "applied", "error": None}]

    other, _ = register(email="sync1@example.com", device="tablet-bbbb")
    pulled = client.post("/api/v1/sync", headers=other, json={"cursor": 0}).json()
    assert [c["id"] for c in pulled["changes"]] == [ch["id"]]
    data = pulled["changes"][0]["data"]
    assert data["amount"] == 120.5 and data["date"] == "2026-12-13" and data["tags"] == ["breakfast"]
    assert "receiptImage" not in data
    assert client.post("/api/v1/sync", headers=other, json={"cursor": pulled["cursor"]}).json()["changes"] == []


def test_retry_is_idempotent_and_older_edit_loses(client, register):
    headers, _ = register()
    ch = expense(updated="2026-12-13T10:00:00Z")
    client.post("/api/v1/sync", headers=headers, json={"changes": [ch]})
    again = client.post("/api/v1/sync", headers=headers, json={"changes": [ch]}).json()
    assert again["results"][0]["status"] == "applied"
    assert len(again["changes"]) == 1

    newer = expense(ch["id"], updated="2026-12-13T12:00:00Z", amount=200)
    older = expense(ch["id"], updated="2026-12-13T11:00:00Z", amount=150)
    client.post("/api/v1/sync", headers=headers, json={"changes": [newer]})
    r = client.post("/api/v1/sync", headers=headers, json={"changes": [older]}).json()
    assert r["results"][0]["status"] == "stale"
    assert r["changes"][0]["data"]["amount"] == 200


def test_delete_is_synced_as_tombstone(client, register):
    headers, _ = register()
    ch = expense()
    first = client.post("/api/v1/sync", headers=headers, json={"changes": [ch]}).json()
    delete = {"entity": "expense", "id": ch["id"], "updatedAt": "2026-12-14T00:00:00Z", "deleted": True}
    r = client.post("/api/v1/sync", headers=headers, json={"cursor": first["cursor"], "changes": [delete]}).json()
    assert r["results"][0]["status"] == "applied"
    assert r["changes"] == [{"entity": "expense", "id": ch["id"], "deleted": True,
                             "version": r["changes"][0]["version"], "data": None}]


def test_cannot_overwrite_another_users_record(client, register):
    alice, _ = register()
    bob, _ = register()
    ch = expense()
    client.post("/api/v1/sync", headers=alice, json={"changes": [ch]})
    hijack = expense(ch["id"], updated="2027-01-01T00:00:00Z", amount=1)
    r = client.post("/api/v1/sync", headers=bob, json={"changes": [hijack]}).json()
    assert r["results"][0]["status"] == "rejected"
    assert r["changes"] == []


def test_invalid_records_are_rejected_without_failing_the_batch(client, register):
    headers, _ = register()
    good = expense()
    bad_currency = expense(currency="XYZ")
    missing_title = expense(title="")
    r = client.post("/api/v1/sync", headers=headers, json={"changes": [good, bad_currency, missing_title]}).json()
    assert [x["status"] for x in r["results"]] == ["applied", "rejected", "rejected"]
    assert [c["id"] for c in r["changes"]] == [good["id"]]


def test_subscriptions_and_budgets_sync(client, register):
    headers, _ = register()
    sub = {"entity": "subscription", "id": "sub-1-" + uuid.uuid4().hex, "updatedAt": "2026-12-13T10:00:00Z",
           "data": {"name": "JioFiber", "amount": 999, "currency": "INR", "billingCycle": "monthly",
                    "nextRenewalDate": "2027-01-05", "status": "active", "reminderDaysBefore": 3,
                    "autoLogExpense": False, "tags": []}}
    budget = {"entity": "budget", "id": "bud-" + uuid.uuid4().hex, "updatedAt": "2026-12-13T10:00:00Z",
              "data": {"category": "Food & Dining", "limitAmount": 8000, "alertThresholdPercentage": 80,
                       "notifyOnExceed": True}}
    r = client.post("/api/v1/sync", headers=headers, json={"changes": [sub, budget]}).json()
    assert [x["status"] for x in r["results"]] == ["applied", "applied"]
    by_entity = {c["entity"]: c["data"] for c in r["changes"]}
    assert by_entity["subscription"]["billingCycle"] == "monthly"
    assert by_entity["budget"]["alertThresholdPercentage"] == 80


def test_pull_pages(client, register, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "sync_page_size", 2)
    headers, _ = register()
    changes = [expense() for _ in range(5)]
    client.post("/api/v1/sync", headers=headers, json={"changes": changes})
    seen, cursor, more = set(), 0, True
    while more:
        r = client.post("/api/v1/sync", headers=headers, json={"cursor": cursor}).json()
        seen |= {c["id"] for c in r["changes"]}
        cursor, more = r["cursor"], r["hasMore"]
    assert seen == {c["id"] for c in changes}


def test_stale_push_returns_server_copy_even_below_cursor(client, register):
    headers, _ = register()
    newer = expense(updated="2026-12-13T12:00:00Z", amount=300)
    first = client.post("/api/v1/sync", headers=headers, json={"changes": [newer]}).json()
    older = expense(newer["id"], updated="2026-12-01T00:00:00Z", amount=99)
    r = client.post("/api/v1/sync", headers=headers, json={"cursor": first["cursor"], "changes": [older]}).json()
    assert r["results"][0]["status"] == "stale"
    assert [c["data"]["amount"] for c in r["changes"]] == [300]


def test_personal_sync_cannot_touch_group_expense(client, register):
    headers, _ = register(email="grp.owner@example.com")
    gid = client.post("/api/v1/groups", headers=headers, json={"name": "Trip", "kind": "friends"}).json()["id"]
    client.post(f"/api/v1/groups/{gid}/expenses", headers=headers, json={
        "id": "gexp-trip-1", "title": "Taxi", "amount": 900, "date": "2026-12-05"})
    edit = expense("gexp-trip-1", updated="2027-01-01T00:00:00Z", amount=1)
    delete = {"entity": "expense", "id": "gexp-trip-1", "updatedAt": "2027-01-01T00:00:00Z", "deleted": True}
    r = client.post("/api/v1/sync", headers=headers, json={"changes": [edit, delete]}).json()
    assert [x["status"] for x in r["results"]] == ["rejected", "rejected"]
    g = client.get(f"/api/v1/groups/{gid}/expenses", headers=headers).json()
    assert [e["amount"] for e in (g["expenses"] if isinstance(g, dict) else g)] == [900]


def test_group_expense_ids_are_reserved(client, register):
    headers, _ = register()
    r = client.post("/api/v1/sync", headers=headers, json={"changes": [
        expense("rec-00000000-0000-0000-0000-000000000000-2026-12-01"), expense("gexp-abc")]}).json()
    assert [x["status"] for x in r["results"]] == ["rejected", "rejected"]
