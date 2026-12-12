"""Project reviewed synthetic evaluator receipts into the distributable Lab archive."""
import argparse
import asyncio
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from backend.app import app
from backend.voice_guideline import rank_guidelines
from evaluation.__main__ import comparison
from evaluation.service import sanitize

HERE = Path(__file__).resolve().parent
ARCHIVES = {
    "baseline": "046ab7ea1ff74a58b9d25d2aff12f1a8",
    "parser": "ea6e711dc3f74c8caacede757a9d80dd",
    "holdout": "80cd32e9e5e348f3aae383a3a4abf719",
    "audio": "c37a9491844440a4bd6cf81d0d4da29c",
}
# Only the reviewed fictional releases can be published by this exporter.
SOURCE_DIGESTS = {
    "baseline": "ae3d3e9e45e71ce0932653c3b3b34e2e14f73898c784cb69e2f94d440210d71e",
    "parser": "581207ad601b91dbb1be4ccd863d6093ce9fbf5830db5170ae200c21fee73035",
    "holdout": "c0be1cd95c8d8ecfc6aa9d256ba47a228b17f24bc6e9d5e36663f4f825e63a30",
    "audio": "c7b2ef61033185c8536618b593d09a83a41655fe45d46a7ac97ed61f851365bb",
}


def pick(obj, *keys):
    return {k: obj[k] for k in keys if k in obj}


def project_pair(run):
    """Same denominator rules as the evaluator. Retain independent scenario outcomes for inspection."""
    if run["config"]["provider_sdk_retries"] != 0 or run["config"]["fallback"] != "disabled for comparisons":
        raise ValueError("Comparison requires retries and router fallback disabled")
    from evaluation.__main__ import ROUTERS
    if run["requested_models"] != list(ROUTERS.values()):
        raise ValueError("Expected paired Command A+ and North model identities")
    scenarios = set(run["scenario_ids"])
    if (not scenarios or len(scenarios) != len(run["scenario_ids"])
            or scenarios != {row["scenario_id"] for row in run["results"]}):
        raise ValueError("Scenario list and comparison results disagree")
    pairs = []
    for scenario in run["scenario_ids"]:
        rows = [r for r in run["results"] if r["scenario_id"] == scenario]
        if len(rows) != 2 or {r["requested_model"] for r in rows} != set(run["requested_models"]):
            raise ValueError("Incomplete model pair")
        left, right = rows
        case_fields = ("id", "revision", "can_update", "facts", "observations", "selected_observation_id")
        if (left["input_sha256"] != right["input_sha256"] or left["scenario"] != right["scenario"]
                or left["input_sha256"] != hashlib.sha256(left["scenario"]["text"].encode()).hexdigest()
                or pick(left["initial"], *case_fields) != pick(right["initial"], *case_fields)):
            raise ValueError("Inputs or confirmed case facts differ")
        outcomes = {}
        for r in rows:
            turn = r.get("turn") or {}
            if turn.get("fallback") or turn.get("model") not in (None, r["requested_model"]):
                raise ValueError("Unexpected router identity or fallback")
            calls = [a for s in r["services"] for a in s.get("provider_attempts", [])]
            routing_calls = [a for s in r["services"] if s["stage"] == "interpret" for a in s.get("provider_attempts", [])]
            if any(a["model"] != r["requested_model"] for a in routing_calls):
                raise ValueError("Unexpected provider model in router attempts")
            outcomes[r["requested_model"]] = {
                "actual": turn.get("model"), "status": turn.get("status"), "intent": (turn.get("plan") or {}).get("action"),
                "proposal": (turn.get("proposal") or {}).get("status"), "checks": r["scores"]["checks"],
                "proposal_checks": r["proposal_checks"],
                "passed": r["scores"]["passed"], "fallback": turn.get("fallback"), "attempts": len(calls),
                "services": len(r["services"]), "service_errors": sum(bool(s.get("error")) for s in r["services"]),
                "attempt_errors": [a["status"] for a in calls if a["status"] != "ok"],
                "router_attempts": [pick(a,"model","duration_ms","status") for a in routing_calls],
            }
        pairs.append({"id": scenario, "input": left["scenario"]["text"], "hash": left["input_sha256"], "outcomes": outcomes})
    return {**pick(run,"run_id","split","provider_budget","provider_calls","suite_sha256","started_utc","requested_models"),
            "commit":run["code"]["commit"],"dirty":run["code"]["relevant_dirty"],
            "pairs":pairs, "metrics":comparison(run["results"])["models"]}


def trace(run, scenario):
    r = next(r for r in run["results"] if r["scenario_id"] == scenario and r["requested_model"] == run["requested_models"][0])
    events = [pick(e, "stage","at_ms","status","decision","error","retryable","target") for e in r["events"]]
    return {**pick(r,"scenario_id","requested_model","input_kind","input_sha256","initial","committed","final",
                   "receipt","replay","stale_rejected","proposal_checks","scores","services"),
            "events":events,"turn":pick(r["turn"],"transcript","raw_transcript","status","plan","model","fallback","proposal"),
            "fault":r["scenario"].get("fault"), "run_id":run["run_id"], "audio":run.get("audio_provenance")}


def simulations(withdrawal):
    from backend.tests.test_assessment import proposal
    # Real proposal validator and rank fallback, isolated from the judged app.
    client = TestClient(app)
    reply = proposal(client, "Withdraw the troponin because it belongs to the wrong encounter.")
    reply.raise_for_status()
    ranker = AsyncMock(side_effect=RuntimeError("Synthetic reranker outage"))
    passages, mode, model = asyncio.run(rank_guidelines(SimpleNamespace(rerank=ranker), "Synthetic troponin review"))
    from backend.voice_prediction import predict_snapshot
    from backend.voice_schemas import CasePredictionRequest
    state = withdrawal["committed"]
    req = CasePredictionRequest(case_id=state["id"], case_revision=state["revision"], analysis_run_id="lab-missing",
                                facts=state["facts"], observations=state["observations"], model_overrides={"age":67})
    prediction = predict_snapshot(req,None,None).model_dump()
    return {"ambiguous":pick(reply.json(),"source_text","status","operations","message","unresolved_fields"),
            "reranker":{"retrieval_mode":mode,"model":model,"attempts":ranker.await_count,
                        "sources":[pick(p.model_dump(),"id","title","url") for p in passages]},
            "missing":pick(prediction,"status","prediction","model_version")}


def build(folder):
    runs = {}
    sources = {}
    for key, rid in ARCHIVES.items():
        raw = (folder/rid/"run.json").read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if digest != SOURCE_DIGESTS[key]:
            raise ValueError("Source differs from the reviewed synthetic receipt: " + key)
        run = json.loads(raw)
        if run["run_id"] != rid or not all(r["initial"]["id"].startswith("eval-") for r in run["results"]):
            raise ValueError("Unexpected source identity")
        runs[key] = run
        sources[key] = {"run_id":rid,"sha256":digest,"suite":run["suite_sha256"]}
    traces = {key:trace(runs[split],case) for key,split,case in [
        ("withdraw","holdout","holdout-withdraw"), ("audio","audio",runs["audio"]["scenario_ids"][-1]),
        ("question","baseline","question"), ("timeout","baseline","refresh-failure"),
        ("switch","baseline","late-patient-switch"), ("before","baseline","timed-add"), ("after","parser","timed-add")]}
    bundle = {"sources":sources,"traces":traces,"comparisons":{s:project_pair(runs[s]) for s in ("baseline","parser","holdout")},
              "simulations":simulations(traces["withdraw"])}
    return sanitize(bundle)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("receipts",type=Path)
    args = parser.parse_args()
    (HERE/"recordings.json").write_text(json.dumps(build(args.receipts),separators=(",",":"),ensure_ascii=False)+"\n", encoding="utf-8")
