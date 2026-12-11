"""API server. Run from the repo root:

    .venv/bin/uvicorn backend.app:app --reload --port 8000

The UI is served at http://localhost:8000/ and the interactive API docs at http://localhost:8000/docs
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from extraction.config import REPO_ROOT, has_live_access
from extraction.extract import extract
from extraction.update import apply_update

from backend import board, chart, context, evidence, model, tables
from backend import ccs_retrieval
from backend.translate import router as translation_router
from backend.mapping import facts_to_input
from backend.voice import _origin as voice_origin, router as voice_router
from backend.voice_prediction import predict_snapshot
from backend.voice_schemas import CasePredictionRequest, CasePredictionResponse
from backend.schemas import (BriefResponse, CaseContext, ChartHistory, ClinicalInput, ContextRequest, EvidenceRequest,
                             EvidenceResponse, ExtractRequest, ExtractResponse, Health, PredictResponse, ReviewRequest,
                             ReviewResponse, UpdateRequest, UpdateResponse)

app = FastAPI(title="bettER API", version="0.1.0")
app.include_router(translation_router)
# The frontend is a static file (file:// or any local port), so allow any origin. No cookies are used.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def current_model():
    """(artifact, source name), reloaded when the file changes so a new joblib needs no restart."""
    path = model.model_path()
    if path is None:
        return None, None
    stamp = (str(path), path.stat().st_mtime)
    if getattr(app.state, "model_stamp", None) != stamp:
        app.state.artifact = model.load_artifact(path)
        app.state.model_stamp = stamp
    return app.state.artifact, path.name


def _cohere(call):
    if not has_live_access():
        raise HTTPException(503, "Cohere is not configured: set COHERE_API_KEY in .env")
    try:
        return call()
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    except Exception as exc:  # API or parsing failure: report it, never invent facts
        raise HTTPException(502, f"External call failed: {type(exc).__name__}: {exc}")


def _from_records(x: ClinicalInput, notes: list[str], encounter_id, patient_id):
    """Inputs that the patient's records hold are taken from there, not from the note: the coded encounter tables
    first, then sex from the chart's Patient resource. Returns (input, notes, {field: source}) for the review screen."""
    sources: dict[str, str] = {}
    x, table_notes = tables.merge(x, encounter_id)
    if table_notes:
        sources = {k: "coded encounter tables" for k in ("age", "sex", "comorbidities", "troponin", "ecg", "respiratory_rate")}
    record_notes = []
    if patient_id and "sex" not in sources:
        try:
            chart_sex = chart.history(patient_id).sex
        except Exception:  # sex then stays as read from the note; the chart panel reports the failure
            chart_sex = None
        if chart_sex:
            if x.sex and x.sex != chart_sex:
                record_notes.append(f"sex in the note ({x.sex}) differs from the patient record ({chart_sex}); the patient record was used")
            x = x.model_copy(update={"sex": chart_sex})
            sources["sex"] = "patient record (FHIR Patient.gender)"
    found = {"age": x.age, "sex": x.sex, "respiratory rate": x.resp_rate_first}  # the mapper's "will impute" warnings no longer apply
    notes = [n for n in notes if not any(v is not None and n.startswith(f"{label} not found") for label, v in found.items())]
    return x, table_notes + record_notes + notes, sources


@app.get("/health", response_model=Health)
def health():
    artifact, source = current_model()
    return Health(model_status="ready" if artifact else "pending", model_source=source,
                  cohere_configured=has_live_access(), exa_configured=evidence.exa_configured(),
                  chart_source=chart.chart_source())


@app.post("/predict", response_model=PredictResponse)
def predict(body: ClinicalInput):
    artifact, source = current_model()
    return model.predict(body, artifact, source or "")


@app.post("/extract", response_model=ExtractResponse)
def extract_note(body: ExtractRequest):
    result = _cohere(lambda: extract(body.note_text))
    model_input, notes = facts_to_input(result.facts, body.note_text)
    model_input, notes, sources = _from_records(model_input, notes, body.encounter_id, body.patient_id)
    return ExtractResponse(extraction=result, model_input=model_input, mapping_notes=notes, input_sources=sources)


@app.post("/update", response_model=UpdateResponse)
def update_facts(body: UpdateRequest):
    result = _cohere(lambda: apply_update(body.facts, body.new_note))
    model_input, notes = facts_to_input(result.facts)
    model_input, notes, sources = _from_records(model_input, notes, body.encounter_id, body.patient_id)
    return UpdateResponse(update=result, model_input=model_input, mapping_notes=notes, input_sources=sources)


@app.post("/evidence/search", response_model=EvidenceResponse)
def evidence_search(body: EvidenceRequest):
    findings = ccs_retrieval.fact_terms(body.facts)
    probability = None
    if body.model_input is not None:
        findings = "; ".join(filter(None, [evidence.describe_findings(body.model_input), findings]))
        probability = predict(body.model_input).probability
    query = ccs_retrieval.case_query(body.question, findings, probability)
    return _cohere(lambda: ccs_retrieval.retrieve(query, body.top_n))


@app.post("/review/draft", response_model=ReviewResponse)
def review_draft(body: ReviewRequest):
    """Cohere drafts review items that cite the given facts and passages; unknown citations are dropped."""
    known = {p["id"]: p for p in ccs_retrieval.catalog()}
    passages = []
    for submitted in body.passages:
        row = known.get(submitted.id)
        if row is None or submitted.text != row["text"] or submitted.url != row["url"]:
            raise HTTPException(422, "Review drafts require passages retrieved from the CCS collection.")
        passages.append(submitted.model_copy(update=row))
    return _cohere(lambda: evidence.draft_review_items(body.facts, passages))


@app.get("/chart/history", response_model=ChartHistory)
def chart_history(patient_id: str):
    """Past records for a patient, fetched as FHIR resources through the chart MCP server. Display and context only."""
    return chart.history(patient_id)


def _build_context(body: ContextRequest) -> CaseContext:
    artifact, source = current_model()
    return context.build(body.model_input, body.facts, body.patient_id, artifact, source or "")


@app.post("/context", response_model=CaseContext)
def case_context(body: ContextRequest):
    """Today's note facts, the model's output and inputs, and chart history in one id-tagged package. No Cohere call."""
    return _build_context(body)


@app.post("/context/brief", response_model=BriefResponse)
def context_brief(body: ContextRequest):
    """Cohere drafts a cited handover brief from the context package; uncited or unsupported sentences are dropped."""
    ctx = _build_context(body)
    return _cohere(lambda: context.draft_brief(ctx))


@app.post("/board/handoff", response_model=board.HandoffResponse, tags=["board"])
def board_handoff(body: board.BoardRequest):
    """Cohere drafts a cited shift handoff for the whole ED board; uncited or ungrounded points are dropped."""
    return _cohere(lambda: board.handoff(body))


@app.post("/board/ask", response_model=board.AskResponse, tags=["board"])
def board_ask(body: board.AskRequest):
    """A fast Cohere model answers a question about the board by calling filter and lookup tools over it."""
    return _cohere(lambda: board.ask(body))


@app.post("/voice/predict", response_model=CasePredictionResponse, tags=["voice"])
def voice_prediction(body: CasePredictionRequest, request: Request) -> CasePredictionResponse:
    voice_origin(request, body.analysis_run_id)
    try:
        artifact, source = current_model()
    except (EOFError, ImportError, KeyError, OSError, TypeError, ValueError):
        return CasePredictionResponse(case_id=body.case_id, case_revision=body.case_revision,
                                      analysis_run_id=body.analysis_run_id, status="error",
                                      error="The model artifact could not be loaded.")
    return predict_snapshot(body, artifact, source)


# Last, so the API routes above win. Serves frontend/index.html at "/".
app.include_router(voice_router)
app.mount("/", StaticFiles(directory=REPO_ROOT / "frontend", html=True), name="frontend")
