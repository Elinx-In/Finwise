def test_group_expense_balances_and_settlement(client, register):
    asha_h, asha = register(email="asha.g@example.com")
    ravi_h, ravi = register(email="ravi.g@example.com")
    _, meena = register(email="meena.g@example.com")

    g = client.post("/api/v1/groups", headers=asha_h, json={
        "name": "Flat 4B", "kind": "flat",
        "memberEmails": ["ravi.g@example.com", "MEENA.G@example.com", "nobody@example.com"]}).json()
    assert g["baseCurrency"] == "INR"
    assert g["notRegistered"] == ["nobody@example.com"]
    assert len(g["members"]) == 3
    gid = g["id"]

    rent = client.post(f"/api/v1/groups/{gid}/expenses", headers=asha_h, json={
        "id": "gexp-rent-dec", "title": "Rent", "amount": 30000, "date": "2026-12-01"})
    assert rent.status_code == 201, rent.text
    assert sorted(s["amount"] for s in rent.json()["splits"]) == [10000, 10000, 10000]
    # retry from an offline phone does not double count
    client.post(f"/api/v1/groups/{gid}/expenses", headers=asha_h, json={
        "id": "gexp-rent-dec", "title": "Rent", "amount": 30000, "date": "2026-12-01"})

    usd = client.post(f"/api/v1/groups/{gid}/expenses", headers=ravi_h, json={
        "title": "Netflix", "amount": 15, "currency": "USD", "date": "2026-12-02", "splitType": "exact",
        "splits": [{"userId": ravi["id"], "value": 5}, {"userId": asha["id"], "value": 10}]})
    assert usd.status_code == 201, usd.text

    bal = client.get(f"/api/v1/groups/{gid}/balances", headers=ravi_h).json()
    inr = next(c for c in bal["currencies"] if c["currency"] == "INR")
    assert inr["net"] == {asha["id"]: 20000.0, ravi["id"]: -10000.0, meena["id"]: -10000.0}
    assert {(t["from"], t["to"], t["amount"]) for t in inr["transfers"]} == {
        (ravi["id"], asha["id"], 10000.0), (meena["id"], asha["id"], 10000.0)}
    usd_bal = next(c for c in bal["currencies"] if c["currency"] == "USD")
    assert usd_bal["transfers"] == [{"from": asha["id"], "to": ravi["id"], "amount": 10.0}]

    s = client.post(f"/api/v1/groups/{gid}/settlements", headers=ravi_h, json={
        "fromUser": ravi["id"], "toUser": asha["id"], "amount": 10000})
    assert s.status_code == 201
    inr = next(c for c in client.get(f"/api/v1/groups/{gid}/balances", headers=asha_h).json()["currencies"]
               if c["currency"] == "INR")
    assert inr["transfers"] == [{"from": meena["id"], "to": asha["id"], "amount": 10000.0}]


def test_non_member_cannot_see_group(client, register):
    owner_h, _ = register()
    outsider_h, _ = register()
    gid = client.post("/api/v1/groups", headers=owner_h, json={"name": "Trip"}).json()["id"]
    assert client.get(f"/api/v1/groups/{gid}/balances", headers=outsider_h).status_code == 404
    assert client.get("/api/v1/groups", headers=outsider_h).json() == []


def test_bad_split_is_rejected(client, register):
    h, me = register()
    gid = client.post("/api/v1/groups", headers=h, json={"name": "Solo"}).json()["id"]
    r = client.post(f"/api/v1/groups/{gid}/expenses", headers=h, json={
        "title": "x", "amount": 10, "date": "2026-12-01", "splitType": "percent",
        "splits": [{"userId": me["id"], "value": 90}]})
    assert r.status_code == 422


def test_receipt_upload_and_access(client, register):
    h, _ = register()
    other, _ = register()
    client.post("/api/v1/sync", headers=h, json={"changes": [{
        "entity": "expense", "id": "exp-receipt-1", "updatedAt": "2026-12-13T10:00:00Z",
        "data": {"title": "Bill", "amount": 10, "currency": "INR", "date": "2026-12-13"}}]})
    files = {"file": ("bill.jpg", b"\xff\xd8\xff fake jpeg", "image/jpeg")}
    assert client.put("/api/v1/expenses/exp-receipt-1/receipt", headers=h, files=files).status_code == 204
    assert client.get("/api/v1/expenses/exp-receipt-1/receipt", headers=h).content.startswith(b"\xff\xd8")
    assert client.get("/api/v1/expenses/exp-receipt-1/receipt", headers=other).status_code == 404


def test_group_expense_id_from_elsewhere_is_rejected(client, register):
    headers, _ = register(email="id.reuse@example.com")
    client.post("/api/v1/sync", headers=headers, json={"changes": [{
        "entity": "expense", "id": "exp-private-1", "updatedAt": "2026-12-13T10:00:00Z", "deleted": False,
        "data": {"title": "Private", "amount": 10, "currency": "INR", "date": "2026-12-13", "category": "Other"}}]})
    gid = client.post("/api/v1/groups", headers=headers, json={"name": "G", "kind": "friends"}).json()["id"]
    r = client.post(f"/api/v1/groups/{gid}/expenses", headers=headers, json={
        "id": "exp-private-1", "title": "x", "amount": 1, "date": "2026-12-13"})
    assert r.status_code == 409
    r = client.post(f"/api/v1/groups/{gid}/expenses", headers=headers, json={
        "id": "rec-00000000-0000-0000-0000-000000000000-2026-12-01", "title": "x", "amount": 1, "date": "2026-12-13"})
    assert r.status_code == 422


def test_monthly_rent_and_group_subscription(client, register):
    from datetime import date, timedelta
    from app.routers.groups import _next

    assert _next(date(2026, 1, 31), "monthly", 31) == date(2026, 2, 28)
    assert _next(date(2026, 2, 28), "monthly", 31) == date(2026, 3, 31)
    assert _next(date(2026, 12, 15), "monthly", 15) == date(2027, 1, 15)

    a_h, a = register(email="rec.a@example.com")
    _, b = register(email="rec.b@example.com")
    gid = client.post("/api/v1/groups", headers=a_h, json={"name": "Home", "kind": "family",
                                                          "memberEmails": ["rec.b@example.com"]}).json()["id"]
    start = date.today().replace(day=1) - timedelta(days=40)  # two due dates already passed
    r = client.post(f"/api/v1/groups/{gid}/recurring", headers=a_h, json={
        "title": "Rent", "amount": 20000, "category": "Housing", "startDate": start.isoformat()})
    assert r.status_code == 201, r.text
    assert date.fromisoformat(r.json()["nextDate"]) > date.today()
    wifi = client.post(f"/api/v1/groups/{gid}/recurring", headers=a_h, json={
        "kind": "subscription", "title": "Wi-Fi", "amount": 999, "category": "Utilities & Bills",
        "startDate": (date.today() + timedelta(days=3)).isoformat()}).json()
    listed = client.get(f"/api/v1/groups/{gid}/recurring", headers=a_h).json()
    assert {x["title"] for x in listed} == {"Rent", "Wi-Fi"}

    rent = [e for e in client.get(f"/api/v1/groups/{gid}/expenses", headers=a_h).json() if e["title"] == "Rent"]
    assert len(rent) >= 2 and all(e["id"].startswith("rec-") for e in rent)
    assert len(client.get(f"/api/v1/groups/{gid}/expenses", headers=a_h).json()) == len(rent)  # no repeats
    inr = client.get(f"/api/v1/groups/{gid}/balances", headers=a_h).json()["currencies"][0]
    assert inr["net"][b["id"]] == -10000 * len(rent)

    assert client.delete(f"/api/v1/groups/{gid}/recurring/{wifi['id']}", headers=a_h).status_code == 204
    assert [x["title"] for x in client.get(f"/api/v1/groups/{gid}/recurring", headers=a_h).json()] == ["Rent"]


def test_group_budget_states(client, register):
    a_h, _ = register(email="bud.a@example.com")
    gid = client.post("/api/v1/groups", headers=a_h, json={"name": "Trip", "kind": "trip"}).json()["id"]
    from datetime import date
    today = date.today().isoformat()
    for title, amt, cat in [("Dinner", 4500, "Food & Dining"), ("Cab", 900, "Transportation")]:
        client.post(f"/api/v1/groups/{gid}/expenses", headers=a_h,
                    json={"title": title, "amount": amt, "category": cat, "date": today})
    client.post(f"/api/v1/groups/{gid}/expenses", headers=a_h,
                json={"title": "Hotel", "amount": 100, "currency": "USD", "category": "Travel", "date": today})
    r = client.put(f"/api/v1/groups/{gid}/budgets", headers=a_h, json=[
        {"category": "TOTAL", "limitAmount": 10000},
        {"category": "Food & Dining", "limitAmount": 4000},
        {"category": "Transportation", "limitAmount": 1000, "alertThresholdPercentage": 90}])
    assert r.status_code == 200, r.text
    got = {b["category"]: (b["spent"], b["state"]) for b in r.json()["budgets"]}
    assert got == {"TOTAL": (5400, "ok"), "Food & Dining": (4500, "over"), "Transportation": (900, "near")}
    assert r.json()["budgets"][0]["category"] == "TOTAL"
    dup = client.put(f"/api/v1/groups/{gid}/budgets", headers=a_h, json=[
        {"category": "TOTAL", "limitAmount": 1}, {"category": "TOTAL", "limitAmount": 2}])
    assert dup.status_code == 422


def test_group_bill_photo_is_visible_to_members(client, register):
    owner, _ = register(email="photo.owner@example.com")
    mate, _ = register(email="photo.mate@example.com")
    outsider, _ = register(email="photo.out@example.com")
    gid = client.post("/api/v1/groups", headers=owner, json={
        "name": "Flat", "kind": "flat", "memberEmails": ["photo.mate@example.com"]}).json()["id"]
    members = client.get(f"/api/v1/groups/{gid}/balances", headers=owner).json()["members"]
    me = members[0]["userId"]
    client.post(f"/api/v1/groups/{gid}/expenses", headers=owner, json={
        "id": "gexp-photo-1", "title": "Groceries", "amount": 300, "date": "2026-12-13", "paidBy": me,
        "splitType": "equal", "splits": [{"userId": m["userId"]} for m in members]})
    image = "data:image/jpeg;base64,/9j/AAAA"
    assert client.put("/api/v1/expenses/gexp-photo-1/photo", headers=owner, json={"image": image}).status_code == 204
    assert client.get(f"/api/v1/groups/{gid}/expenses", headers=mate).json()[0]["hasPhoto"] is True
    assert client.get("/api/v1/expenses/gexp-photo-1/photo", headers=mate).json()["image"] == image
    assert client.get("/api/v1/expenses/gexp-photo-1/photo", headers=outsider).status_code == 404
    bad = client.put("/api/v1/expenses/gexp-photo-1/photo", headers=owner, json={"image": "data:text/html;base64,AA=="})
    assert bad.status_code == 415


def test_receipt_path_ignores_unsafe_ids():
    from app.routers.receipts import _receipt_path
    assert _receipt_path("../../etc/passwd") is None

