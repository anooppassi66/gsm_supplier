# E-Way Bill direct (gstinapi.in — was Masters India GSP until Dec 2026) endpoints + unit tests of
# parse/payload (no live gstinapi.in key).
import asyncio, json, os, sys, time
import pytest, requests

BASE = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
A, C = "mvrlsc83-iyunfoj", "mvw3w5u6-lr6v9h2"
VALID_GSTIN = "36CBWPA2030A1ZB"


def _signin(phone, pin):
    r = requests.post(f"{BASE}/api/signin", json={"phone": phone, "pin": pin, "deviceId": "e2e-test-device-1"})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['sessionToken']}", "Content-Type": "application/json"})
    return s, r.json()


def _inv(num, qty, adminId=A, customerId=C, **kw):
    sub = qty * 1000
    d = {"number": num, "adminId": adminId, "documentType": "invoice", "billOfSupply": False, "status": "sent",
         "date": time.strftime("%Y-%m-%d"), "dueDate": time.strftime("%Y-%m-%d"), "customerId": customerId,
         "billToName": "Twins Canduer", "billToGstin": "36CBWPA2030B1Z6", "billToAddress": "Plot 5, Miyapur, Hyderabad 500049",
         "placeOfSupply": "Telangana (36)",
         "items": [{"name": "TEST_Sand", "hsn": "2505 1011", "qty": qty, "rate": 1000, "cgstPct": 2.5, "sgstPct": 2.5}],
         "subTotal": sub, "cgstAmount": sub * 0.025, "sgstAmount": sub * 0.025, "igstAmount": 0, "total": sub * 1.05}
    d.update(kw)
    return d


def _get(sess, qid):
    return next(q for q in sess.get(f"{BASE}/api/quotes").json() if q["id"] == qid)


ROUTE = {"fromPin": "500072", "fromPlace": "Kukatpally", "toPin": "500049", "toPlace": "Miyapur", "distanceKm": 25,
         "vehicleNo": "TS 09-AB-1234"}


@pytest.fixture(scope="module")
def ctx():
    task, _ = _signin("6363636363", "2288")
    ravi, ravi_me = _signin("9666505054", "2288")
    orig = task.get(f"{BASE}/api/business-settings").json()
    pr = task.patch(f"{BASE}/api/business-settings", json={"gstin": VALID_GSTIN})
    assert pr.status_code == 200 and pr.json().get("gstin") == VALID_GSTIN
    own = task.post(f"{BASE}/api/quotes", json=_inv("INV-TESTEWB191-BIG", 60)).json()
    gen = task.post(f"{BASE}/api/quotes", json=_inv("INV-TESTEWB191-GEN", 60, ewb={
        "status": "generated", "number": "123412341234", "generatedAt": "2026-01-10T10:00:00Z",
        "validUntil": "2026-01-12T18:29:59Z", "fromPin": "500072", "toPin": "500049", "distanceKm": 25, "vehicleNo": "TS09AB1234"})).json()
    ravi_id = ravi_me.get("user", ravi_me).get("id") if isinstance(ravi_me.get("user", ravi_me), dict) else None
    other = ravi.post(f"{BASE}/api/quotes", json=_inv("INV-TESTEWB191-OTHER", 60, adminId=ravi_id, customerId="")).json()
    yield {"task": task, "ravi": ravi, "own": own, "gen": gen, "other": other}
    for s_, q in ((task, own), (task, gen), (ravi, other)):
        if q.get("id"):
            s_.delete(f"{BASE}/api/quotes/{q['id']}")
    rr = task.patch(f"{BASE}/api/business-settings", json={"gstin": orig.get("gstin")})
    print("restored gstin", rr.status_code, rr.json().get("gstin"))


# --- config
def test_config_no_key():
    r = requests.get(f"{BASE}/api/ewb/config")
    assert r.status_code == 200
    j = r.json()
    assert j["direct"] is False and j["serviceReady"] is False and j["credentials"] is False
    assert j["provider"] == "gstinapi.in" and isinstance(j["sandbox"], bool)


# --- auth
@pytest.mark.parametrize("op", ["generate", "cancel", "part-b", "extend"])
def test_no_session_403(ctx, op):
    body = {"invoiceId": ctx["own"]["id"], **ROUTE} if op == "generate" else {"invoiceId": ctx["own"]["id"]}
    r = requests.post(f"{BASE}/api/ewb/{op}", json=body)
    assert r.status_code == 403, r.text


def test_generate_own_invoice_503(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": ctx["own"]["id"], **ROUTE})
    assert r.status_code == 503, r.text
    assert "not connected yet" in r.json()["detail"]
    # no ewb persisted on failure
    q = _get(ctx["task"], ctx["own"]["id"])
    assert not (q.get("ewb") or {}).get("status")


def test_generate_already_generated_idempotent(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": ctx["gen"]["id"], **ROUTE})
    assert r.status_code == 200, r.text
    assert r.json()["number"] == "123412341234"


def test_generate_other_tenant_404(ctx):
    assert ctx["other"].get("id"), ctx["other"]
    r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": ctx["other"]["id"], **ROUTE})
    assert r.status_code == 404, r.text


def test_generate_missing_invoice_404(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": "nope-xyz", **ROUTE})
    assert r.status_code == 404


def test_generate_validation_422(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": ctx["own"]["id"]})
    assert r.status_code == 422


@pytest.mark.parametrize("op", ["cancel", "part-b", "extend"])
def test_action_without_ewb_409(ctx, op):
    r = ctx["task"].post(f"{BASE}/api/ewb/{op}", json={"invoiceId": ctx["own"]["id"], "remainingKm": 10})
    assert r.status_code == 409, r.text


def test_cancel_generated_without_key_503(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/cancel", json={"invoiceId": ctx["gen"]["id"], "reason": "Duplicate"})
    assert r.status_code == 503, r.text
    q = _get(ctx["task"], ctx["gen"]["id"])
    assert q["ewb"]["status"] == "generated"


def test_extend_zero_km_400(ctx):
    r = ctx["task"].post(f"{BASE}/api/ewb/extend", json={"invoiceId": ctx["gen"]["id"], "remainingKm": 0})
    assert r.status_code == 400


def test_invalid_gstin_400(ctx):
    ctx["task"].patch(f"{BASE}/api/business-settings", json={"gstin": "36CBWPA20301ZB"})
    try:
        r = ctx["task"].post(f"{BASE}/api/ewb/generate", json={"invoiceId": ctx["own"]["id"], **ROUTE})
        assert r.status_code == 400 and "GSTIN" in r.json()["detail"]
    finally:
        ctx["task"].patch(f"{BASE}/api/business-settings", json={"gstin": VALID_GSTIN})


# --- unit: parse + payload (fake key, monkeypatched _ewb_call, in this test process only)
def _load_server():
    sys.path.insert(0, "/app/backend")
    from dotenv import load_dotenv
    load_dotenv("/app/backend/.env")
    import server  # noqa
    return server


def test_parse_dt():
    s = _load_server()
    assert s._ewb_parse_dt("17/11/2026 11:59:00 PM") == "2026-11-17T18:29:00+00:00"
    assert s._ewb_parse_dt("17/11/2026 23:59:00") == "2026-11-17T18:29:00+00:00"
    assert s._ewb_parse_dt("17/11/2026 10:05 AM") == "2026-11-17T04:35:00+00:00"
    assert s._ewb_parse_dt("17/11/2026") == "2026-11-16T18:30:00+00:00"
    assert s._ewb_parse_dt("17/11/2026", end_of_day=True) == "2026-11-17T18:29:00+00:00"
    assert s._ewb_parse_dt("") is None and s._ewb_parse_dt("garbage") is None


def test_generate_payload_with_fake_gsp(ctx):
    s = _load_server()
    captured = {}

    async def fake_call(path, gstin, owner, body, creds=None):
        captured.update(path=path, gstin=gstin, owner=owner, body=body)
        return {"success": True, "ewaybill_no": "381001234567", "ewaybill_date": "10/01/2026 10:00:00 AM",
                "valid_upto": "11/01/2026 11:59:00 PM", "billed_to": "paid"}

    s._ewb_call = fake_call
    from motor.motor_asyncio import AsyncIOMotorClient

    async def run():
        s.db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        me = {"id": A, "role": "admin"}
        return await s.ewb_generate(s.EwbGenerateIn(invoiceId=ctx["own"]["id"], **ROUTE), me)

    out = asyncio.new_event_loop().run_until_complete(run())
    p = captured["body"]["payload"]  # government (NIC) e-way bill JSON
    print(json.dumps({k: p[k] for k in ("fromGstin", "docDate", "vehicleNo", "toStateCode", "fromPincode", "totInvValue")}))
    assert captured["path"] == "/v1/ewaybill" and captured["gstin"] == VALID_GSTIN
    assert p["fromGstin"] == VALID_GSTIN and p["toGstin"] == "36CBWPA2030B1Z6"
    assert p["supplyType"] == "O" and p["subSupplyType"] == "1" and p["docType"] == "INV"
    assert p["vehicleNo"] == "TS09AB1234" and p["transMode"] == "1" and p["transDistance"] == "25"
    assert p["docDate"].count("/") == 2
    assert p["toStateCode"] == 36 and p["fromStateCode"] == 36 and p["fromPincode"] == 500072
    assert p["itemList"][0]["hsnCode"] == 25051011 and p["itemList"][0]["taxableAmount"] == 60000
    assert p["totInvValue"] == 63000
    assert out["status"] == "generated" and out["direct"] is True and out["number"] == "381001234567"
    assert out["provider"] == "gstinapi.in" and "printUrl" not in out
    assert out["validUntil"] == "2026-01-11T18:29:00+00:00"
    q = _get(ctx["task"], ctx["own"]["id"])
    assert q["ewb"]["number"] == "381001234567"
