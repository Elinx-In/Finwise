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
