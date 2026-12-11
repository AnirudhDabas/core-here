from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi.testclient import TestClient

from backend import watch
from backend.app import app

client = TestClient(app)
base = "/watch-api/sessions"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_sharing_snapshot_and_revocation():
    response = client.post(base)
    assert response.status_code == 201 and response.headers["Cache-Control"] == "no-store"
    pair = response.json()
    path = f"{base}/{pair['id']}"
    reader, writer = bearer(pair["reader"]), bearer(pair["writer"])
    assert reader != writer
    assert client.get(path, headers=writer).status_code == 404
    assert client.get(path, headers={"Authorization": pair["reader"]}).status_code == 404
    assert client.get(path, headers=reader).json()["received_at"] is None
    row = dict(id=str(uuid4()), kind="heart_rate", value=71, taken_at=datetime.now(timezone.utc).isoformat())
    snapshot = {"readings": [row]}
    assert client.post(path + "/samples", headers=reader, json=snapshot).status_code == 404
    assert client.post(path + "/samples", headers=writer, json=snapshot).json() == {"accepted": 1}
    for bad in ([row, row], [dict(row, value=-1)], [dict(row, taken_at="2020-01-01T00:00:00Z")]):
        assert client.post(path + "/samples", headers=writer, json={"readings": bad}).status_code == 422
    latest = client.get(path, headers=reader)
    assert latest.headers["Cache-Control"] == "no-store"
    assert latest.json()["readings"][0]["value"] == 71 and latest.json()["received_at"]
    assert client.post(path + "/samples", headers=writer, json={"readings": []}).json() == {"accepted": 0}
    assert client.get(path, headers=reader).json()["readings"] == []
    assert client.delete(path, headers=writer).status_code == 204
    assert client.get(path, headers=reader).status_code == 404


def test_expired_or_cross_origin(monkeypatch):
    assert client.post(base, headers={"origin": "https://elsewhere.example"}).status_code == 403
    pair = client.post(base).json()
    later = datetime.now(timezone.utc) + timedelta(hours=1)
    monkeypatch.setattr(watch, "_now", lambda: later)
    assert client.get(f"{base}/{pair['id']}", headers=bearer(pair["reader"])).status_code == 404
