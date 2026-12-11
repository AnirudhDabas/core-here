"""Contract checks for developer isolation, archived metrics and fail-closed model attribution."""
import json
import hashlib
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from evaluation.lab import server
from evaluation.lab.build import project_pair

HERE = Path(__file__).parent
DATA = json.loads((HERE / "recordings.json").read_text(encoding="utf-8"))


def test_archived_sources_and_dependency_invalidation():
    w = DATA["traces"]["withdraw"]
    assert w["initial"]["id"] == "eval-shah"
    assert [o["value"] for o in w["committed"]["observations"]] == [185]
    assert [o["value"] for o in w["receipt"]["withdrawn_observations"]] == [342]
    items = {i["id"]: i for i in w["committed"]["assessment"]["items"]}
    assert "+157" in items["troponin-trend"]["text"]
    assert items["troponin-trend"]["review_status"] == "awaiting_review"
    assert items["ecg-observations"]["review_status"] != "awaiting_review"
    assert len(DATA["comparisons"]["holdout"]["pairs"]) == 4
    for run in DATA["comparisons"].values():
        for p in run["pairs"]:
            assert len(p["hash"]) == 64
            for router, outcome in p["outcomes"].items():
                assert outcome["actual"] in (None, router) and not outcome["fallback"]
                assert all(a["model"] == router for a in outcome["router_attempts"])


def test_default_app_has_no_developer_routes(monkeypatch):
    from backend.app import app
    import os
    if os.environ.get("SIX_HOURS_INTELLIGENCE_LAB") != "1":
        assert TestClient(app).get("/lab").status_code == 404


def test_local_live_guard_and_offline_page(monkeypatch):
    app = FastAPI()
    app.include_router(server.router)
    c = TestClient(app)
    assert c.post("/lab/compare").status_code == 403
    offline = c.get("/lab/recording.html")
    assert offline.status_code == 200 and "attachment" in offline.headers["content-disposition"]
    assert "applyVoiceProposal" in offline.text and "<script src=" not in offline.text
    c = TestClient(app, base_url="http://127.0.0.1", client=("127.0.0.1", 5555))
    headers = {"Origin":"http://127.0.0.1","X-Lab-Action":"compare"}
    monkeypatch.setattr(server,"has_live_access",lambda: False)
    assert c.post("/lab/compare",headers=headers).status_code == 503
    monkeypatch.setattr(server,"has_live_access",lambda: True)
    with server.live_lock:
        assert c.post("/lab/compare",headers=headers).status_code == 409


@pytest.mark.parametrize("fault", ["input", "model", "fallback", "attempt"])
def test_comparison_rejects_mismatches(fault):
    routers = ["command-a-plus-05-2026","north-internal-experimental"]
    def record(router):
        return {"requested_model":router,"scenario_id":"navigate","input_sha256":hashlib.sha256(b"Synthetic request").hexdigest(),
                "scenario":{"text":"Synthetic request"},"initial":{"facts":[],"observations":[]},
                "turn":{"model":router},"services":[]}
    first, second = [record(r) for r in routers]
    if fault == "input": second["input_sha256"] = "b"*64
    if fault == "model": first["turn"]["model"] = routers[1]
    if fault == "fallback": first["turn"]["fallback"] = True
    if fault == "attempt": first["services"] = [{"stage":"interpret","provider_attempts":[{"model":routers[1]}]}]
    run = {"config":{"provider_sdk_retries":0,"fallback":"disabled for comparisons"},
           "requested_models":routers,"scenario_ids":["navigate"],"results":[first,second]}
    with pytest.raises(ValueError):
        project_pair(run)
