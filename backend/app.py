"""API server. Run from the repo root:

    .venv/bin/uvicorn backend.app:app --reload --port 8000

Interactive docs and the full JSON schema: http://localhost:8000/docs
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from extraction.config import has_live_access
from extraction.extract import extract
from extraction.update import apply_update

from backend import model
from backend.mapping import facts_to_input
from backend.schemas import (ClinicalInput, ExtractRequest, ExtractResponse, Health, PredictResponse,
                             UpdateRequest, UpdateResponse)

app = FastAPI(title="bettER API", version="0.1.0")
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
        raise HTTPException(502, f"Cohere call failed: {type(exc).__name__}: {exc}")


@app.get("/health", response_model=Health)
def health():
    artifact, source = current_model()
    return Health(model_status="ready" if artifact else "pending", model_source=source,
                  cohere_configured=has_live_access())


@app.post("/predict", response_model=PredictResponse)
def predict(body: ClinicalInput):
    artifact, source = current_model()
    return model.predict(body, artifact, source or "")


@app.post("/extract", response_model=ExtractResponse)
def extract_note(body: ExtractRequest):
    result = _cohere(lambda: extract(body.note_text))
    model_input, notes = facts_to_input(result.facts)
    return ExtractResponse(extraction=result, model_input=model_input, mapping_notes=notes)


@app.post("/update", response_model=UpdateResponse)
def update_facts(body: UpdateRequest):
    result = _cohere(lambda: apply_update(body.facts, body.new_note))
    model_input, notes = facts_to_input(result.facts)
    return UpdateResponse(update=result, model_input=model_input, mapping_notes=notes)
