# Heart Attack Challenge: Early MI Warning Copilot

An exploratory hackathon project for identifying possible acute myocardial infarction (MI) early in a hospital encounter and helping clinicians understand what the model noticed. The product concept is a clinician-facing AI copilot with clear, patient-friendly explanations—not an automated diagnosis.

## The challenge

Heart attacks can be missed when patients arrive for other concerns or do not have a typical presentation. The challenge is to use patient information from the first six hours after hospital presentation to identify encounters with acute MI and support timely investigation and treatment.

The challenge dataset is synthetic. Its outcome label represents MI and is not defined by one test result; symptoms, history, ECG findings, and laboratory results all provide context.

## Our idea

Build a live copilot for clinicians assessing possible heart attacks. It brings together the chart and a prediction model to make the assessment easier to review:

- Extract and validate relevant information from a clinical note and structured chart data.
- Show an estimated risk alongside the patient-specific findings that contributed to it and information that is missing.
- Let a clinician ask questions or add new information, then update only the affected parts of the assessment.
- Surface cautious, evidence-backed suggestions for what to check next, with references to applicable Canadian guidance.
- Generate a plain-language explanation that a clinician can review with the patient.

The intended “wow” moment is a clinician challenging the assessment with new information—such as an older ECG showing that a finding is not new—and seeing the copilot revise its reasoning while preserving the other evidence.

## Analysis so far

Initial model comparisons on the 3,000-encounter validation set (159 MI outcomes) found:

| Model | AUROC (95% bootstrap interval) | Brier score |
|---|---:|---:|
| Logistic regression | 0.8436 (0.8123–0.8736) | 0.0395 |
| Histogram gradient boosting | 0.8532 (0.8215–0.8837) | 0.0394 |

The AUROC intervals overlap, so these results do not establish that one model is better. They are an initial benchmark, not evidence of clinical readiness.

The exploratory analysis also highlights several design considerations:

- Missing tests are not normal results. Whether troponin or an ECG was measured can itself carry information and should be represented explicitly.
- Troponin trends can be informative, but may be unavailable; elevated values can also have causes other than MI.
- Symptoms and history add context. Atypical presentations make it especially important not to rely on chest discomfort alone.
- Testing patterns vary between hospitals. Performance and calibration need to be evaluated across sites and relevant patient groups.
- Model explanations and suggested next steps should make uncertainty visible and remain under clinician review.

## How the concept fits together

1. **Gather information:** use permitted chart fields such as demographics, history, symptoms, vitals, labs, and ECG findings.
2. **Validate and structure:** convert available information into a consistent schema, preserve missingness, and check units and timing.
3. **Estimate risk:** score the encounter with a model trained on the challenge data, using only information available at the prediction time.
4. **Explain and review:** show the estimate, supporting evidence, uncertainty, and missing information for clinician review.
5. **Update carefully:** when new information arrives, revise the relevant assessment and provide a patient-friendly explanation for clinician review.

The note extraction, conversational interface, guideline retrieval, and dynamic update experience are the product direction. This repository currently contains exploratory analysis and supporting documentation; it does not yet contain a deployable clinical app or a validated clinical decision-support system.

## Repository contents

- [`heart_attack_eda_v2.ipynb`](../models/heart_attack_eda_v2.ipynb) — schema-specific exploratory analysis and model comparisons.
- [`heart_attack_eda.ipynb`](../models/heart_attack_eda.ipynb) — earlier exploratory notebook.
- [`docs/data_dictionary.md`](docs/data_dictionary.md) — challenge dataset tables, fields, and usage notes.
- [`docs/six-hour_model/v2/v2.md`](docs/six-hour_model/v2/v2.md) — rendered analysis results and model evaluation.
- [`heart-attack-challenge.pdf`](heart-attack-challenge.pdf) — challenge brief.

## Exploring the analysis

The notebooks expect the authorized Health Data Nexus dataset to be mounted in the approved research environment. The v2 notebook looks for the data under `/gcs`, `~/gcs`, or `gcs`; alternatively, set `HDN_ROOT` to the mounted data root before opening the notebook. The data root should contain the train and validation partitions, including `train/encounters.csv` and `validation/encounters.csv`.

No challenge dataset is included in this repository. Access it through [Health Data Nexus](https://healthdatanexus.ai/content/gemmi/1.0.0/) and follow the event's data-access terms.

## Running the backend

Needs Python 3.10 or newer (the commands below use [uv](https://docs.astral.sh/uv/) to get 3.12).

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/uvicorn backend.app:app --reload --port 8000
```

- **Cohere key:** put `COHERE_API_KEY=...` in `.env` at the repo root (git-ignored). Check it with `.venv/bin/python -m extraction.smoke_test`.
- **Model:** copy the exported `mi_model.joblib` (or `mi_model.json`) into `models/`, or set `MODEL_PATH` in `.env`. Until it is there, `/predict` answers with `"model_status": "pending"` and no probability. `backend/tests/fixtures/mi_model_rounded.json` holds rounded weights for tests only.
- **CCS guideline retrieval:** In MI assessment, confirm the chart and choose **Find passages**. The backend formats a query from confirmed findings and the MI-at-presentation probability calculated for those model inputs. Missing estimates are labeled unavailable. The local collection in `backend/ccs_passages.json` contains selected passages from the four approved CCS resources. Cohere Embed v4 encodes documents once per worker and each query on demand. Cosine similarity selects candidates, then Cohere Rerank orders them. The response includes exact excerpts, stable IDs and source links. Requires the Cohere key.
- **Endpoints:** `GET /health`, `POST /predict`, `POST /extract`, `POST /update`, `POST /evidence/search` (Cohere Embed and Rerank over the closed CCS collection), `POST /review/draft` (Cohere drafts review items that cite facts and passages). Request and response schemas are at `http://localhost:8000/docs`.
- **Uncertainty interval:** `/predict` returns `interval` only when the model file has a `bootstrap` section (refit coefficients exported by the notebook). Without it, `interval` is null.
- **Tests:** `.venv/bin/python -m pytest -k "not live"` runs the offline backend checks.

Open the physician workspace at `http://localhost:8000/` after the backend starts. The workspace uses the API on the same origin.

- When the approved model artifact is loaded, the estimate and **Why this estimate** use the local model. Otherwise the workspace shows **Prediction unavailable**.
- **Pull chart & extract facts** on **Chart & sources** reads the supplied note through Cohere. Review the proposed inputs, then choose **Confirm chart & score** to confirm this case for voice questions and updates.

### Chart history and the context layer

Past chart records reach the app as FHIR resources through an MCP server, and are joined with today's note facts and the model's inputs into one package a Cohere model can read.

- **Chart server:** `chart/server.py` is a read-only MCP server with two tools, FHIR `read` and `search`. It serves `chart/data/shah_demo_bundle.json`, a record invented for the demo (patient id `shah-demo`). The backend starts it over stdio for each lookup. `CHART_SOURCE=local` in `.env` reads the same store in-process; the backend also does that by itself, with a warning, if the MCP call fails.
- **`GET /chart/history?patient_id=shah-demo`:** past conditions, the prior ECG report and earlier lab results, each with its date and FHIR source.
- **`POST /context`:** body is `model_input` (the `/predict` body), optional `facts` (from `/extract` or `/update`) and optional `patient_id`. Returns id-tagged entries in six layers (today's note, model, gaps, chart history, then-and-now, cross-check) and `prompt_text`, the same entries as one text block. No Cohere call.
- **`POST /context/brief`:** same body. Cohere drafts a handover brief from `prompt_text`; code drops any sentence that cites an id not in the context or states a percentage the context does not contain.
- **History never changes the estimate.** The cross-check reports where the chart problem list and today's input differ, for a clinician to confirm.

### Physician voice modules

Open a patient and choose **Physician voice** in the pinned toolbar or beside **Continue encounter**. **Visit Scribe** also opens the same panel. Choose **Record with microphone** and then **Stop**, or type into the same transcript field. Escape and **Discard** end the turn. The FHIR/MCP chart stays read-only. Voice proposals change the current case only after **Apply update**.

- Serve the app from localhost in Edge or Chrome for microphone permission. The recorder uses the browser's audio APIs and sends mono 16 kHz PCM WAV, with no FFmpeg dependency.
- Use the existing root `.env` key convention. `COHERE_TRANSCRIBE_MODEL` defaults to `cohere-transcribe-03-2026`. `COHERE_VOICE_ROUTER_MODEL` can select `north-internal-experimental` for evaluation. `COHERE_VOICE_ROUTER_FALLBACK_MODEL` defaults to the existing Command A+ model. Without an explicit router selection, voice uses the fallback model. `VOICE_MAX_SECONDS` optionally lowers the 45-second recording limit. The troponin and kidney-disease demo question uses excerpts from the linked 2022 ACC pathway when `EXA_API_KEY` is absent. Cohere reranks the excerpts and drafts the cited answer. Questions outside those excerpts need broader source search.
- The independent endpoints are `/voice/transcribe`, `/voice/interpret`, `/voice/propose`, `/voice/answer` and `/voice/predict`. The prediction endpoint accepts confirmed observations and their collection/availability times. It returns a null probability if the approved model is absent. The panel and controller are in `frontend/voice-*.mjs`.
- Offline checks from the repo root are `.\.venv\Scripts\python.exe -m pytest -q -k "not live"` and `node --test frontend/tests/*.test.mjs`. These substitute external calls and microphone events. The ASR transport test exercises the installed Cohere SDK's multipart request against a fake server.
- To compare live routers, configure the key, set `$env:VOICE_RUN_LIVE = "1"` and run `.\.venv\Scripts\python.exe -m pytest -q -s backend/tests/test_voice_live.py`. For the ASR check, set `VOICE_LIVE_WAV` to a WAV of an authorized fictional utterance and optionally `VOICE_LIVE_EXPECT` to pipe-separated critical terms. Review the transcript and critical facts on the actual demo microphone after the panel is mounted.

For the demo, open Mr. Shah and use **Chart & sources → Pull chart & extract facts → Confirm** before asking a case question or proposing an update. Say **Show me his troponin trend**, then **Could his kidney disease explain the elevated troponin?** Open the supporting excerpt. Say **We retrieved an ECG from twelve months ago. The same T-wave inversions and Q waves were already present**, review the comparison, and apply it once. The two original troponins stay in the chart and the handover refreshes separately. The estimate stays unavailable until an approved model artifact is loaded.

### Evidence-linked assessment correction

1. Open fictional Mr. Shah, pull and confirm his chart, then open **MI assessment** to see the confirmed lab values, calculated change, and cited draft.
2. In **Physician voice**, type or say “Withdraw the 342 ng/L troponin result because it belongs to the wrong encounter.” Review the exact result and reason, then choose **Apply update**.
3. The rise and its interpretation immediately move out of the current assessment. **Changes over time** keeps the original 342 ng/L result labeled **Withdrawn** with its reason. The assessment retains the 185 ng/L result and unrelated findings, and calls for a verified repeat measurement before assessing a trend.

`POST /assessment/refresh` takes the confirmed snapshot, and optionally the previous assessment and confirmed correction. It returns typed items, exact citations, and a revision diff. Its public guideline collection uses excerpts from the 2022 ACC pathway, with Cohere Rerank 5 spans when available and full passages as a fallback. Command A+ drafts the interpretation. If drafting fails, affected items stay awaiting review and the workspace offers a retry. Prediction remains a separate call to the approved local model.

### Voice evaluation and replay

Run the frozen fictional scenarios from the command line and open the standalone report to inspect the confirmation, assessment changes, and saved state transitions. The runner uses a separate FastAPI instance and the same JavaScript reducer as the workspace. [Windows commands and evaluation boundaries](evaluation/README.md)

## Responsible use

This project is for hackathon research and demonstration only. It is not intended to diagnose, rule out, or treat a heart attack, and must not be used to make real patient-care decisions. Any future clinical use would require appropriate clinical validation, safety review, and oversight.

The dataset is synthetic and subject to the Health Data Nexus hackathon terms. Do not attempt to identify individuals, link the data with other datasets, or share or retain the dataset outside the permitted terms.
