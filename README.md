# core-here

Under the hood of reliable AI agents — evaluation, observability, model comparison, and deterministic replay, powered by Cohere.

A physician dictates a correction to a fictional chart. The router understands the request. Can the system identify the right observation, wait for confirmation, commit exactly once, and explain which earlier conclusions now need review? **core-here** makes each of those decisions inspectable. Its Intelligence Lab runs alongside the original Dil / Six Hours application and shares its clinical state reducer.

![Execution trace showing the recorded withdrawal and its stages](docs/ui-review/intelligence-lab/trace.png)

## Run the Lab

Use Python 3.11 and Node.js 24. The frontend is served by FastAPI and has no build step. From the checkout root in Windows PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:SIX_HOURS_INTELLIGENCE_LAB = '1'
$env:SIX_HOURS_MODE = 'demo'
$env:MODEL_SELECTION = 'approved'
$env:PAIN_SMS_SENDER = 'off'
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8186
```

Open **/lab** for the recordings, **/developer** for the physician roster with the Lab entry, or **/** for the clinical experience. Recorded mode requires no provider key. **Save offline Lab** downloads a single HTML file with the archive and reducer embedded. Open it after disconnecting and repeat the correction. [Local Lab](http://127.0.0.1:8186/lab) · [Developer roster](http://127.0.0.1:8186/developer)

## Follow a turn through the system

| Responsibility | Implementation | What to inspect |
|---|---|---|
| Speech and intent | `backend/voice*.py`, `extraction/config.py` | Cohere Transcribe (`cohere-transcribe-03-2026`) supplies the transcript. Command A+ (`command-a-plus-05-2026`) is the default voice model. Trace receipts identify the model used when routing calls a provider. |
| Proposals and confirmation | `backend/voice_updates.py`, `frontend/voice-case-store.mjs` | A clinical update becomes a typed proposal. Confirmation invokes the shared reducer. Revision checks and event identifiers protect against stale and duplicate writes. |
| Assessments and evidence | `backend/assessment*.py`, `backend/ccs_retrieval.py`, `frontend/assessment-state.mjs` | Typed items reference supporting facts and passages. Embed (`embed-v4.0`) and Rerank (default `rerank-v5.0-pro`) support retrieval. The explorer follows those references across saved revisions. |
| Numerical prediction | `backend/model.py`, `models/` | The local scorer applies the selected artifact's preprocessing and weights. In approved mode a missing artifact yields **Prediction unavailable**. The illustrative artifact is confined to development mode. |
| Evaluation and observability | `evaluation/service.py`, `evaluation/worker.mjs`, `evaluation/scoring.py`, `evaluation/lab/` | The runner records provider attempts, service outcomes and case transitions. The Lab projects seven traces from four identified runs and replays commits in the browser. North Experimental (`north-internal-experimental`) is a comparison router. |

### Reproduce a correction

1. Under **Execution trace**, inspect the dictated withdrawal. The audio recording entry retains the transcript and audio digest. Service stages expose provider identity, duration, result and sources where recorded. Human confirmation in the harness is simulated.
2. Select **Commit case revision**. The browser applies the saved proposal to a copy of the initial case and compares the entire resulting state with the archived commit.
3. Open **Evidence dependencies**. The **185 ng/L** observation survives. The withdrawn **342 ng/L** result remains in the withdrawal receipt. Its **+157 ng/L** trend loses support, dependent interpretation awaits review, and unrelated ECG evidence remains available.
4. In **Failure recovery**, replay an assessment timeout. The confirmed revision survives. Try the delayed response after a patient switch, ambiguous withdrawal, duplicate Apply, missing model artifact or reranker outage. Each simulation operates on isolated state.

![Evidence dependencies across the synthetic correction](docs/ui-review/intelligence-lab/dependencies.png)

## What the router comparison measured

The saved development comparison uses identical synthetic inputs for both routers. The exporter checks input identity, provider identity and attempts. The two-call live option in **Router comparison** runs a single fixed navigation pair in a separate process, requires local provider credentials and North access, and reports errors explicitly. The normal clinical voice router stays on Command A+.

| Saved measure | Command A+ | North Experimental |
|---|---:|---:|
| Development workflows passed | 9 / 12 | 10 / 12 |
| Correct provider-routed intents | 6 / 7 | 7 / 7 |
| Correct proposal outcomes | 5 / 8 | 6 / 8 |
| Incorrect proposals among returned proposals | 2 / 7 | 2 / 8 |
| Forbidden commits across development workflows | 0 / 12 | 0 / 12 |
| Median successful router latency | 2,272 ms (7 calls) | 1,407 ms (7 calls) |
| Focused parser rerun on development cases | 2 / 2 | 2 / 2 |
| Frozen holdout workflows passed | 4 / 4 | 4 / 4 |

**What changed the outcome?** Select the timed-add or self-correction case. Both routers identified the clinical-update intent, yet the downstream proposal parser asked for clarification. The targeted parser rerun passed those two development cases with each router. Only one holdout scenario per router needed a provider-routed intent. These small cohorts describe workflow behavior. They cannot establish comparative model superiority or clinical validity. [Archive and input receipts](evaluation/lab/recordings.json) · [Evaluation methodology](docs/voice-evaluation-results.md) · [Recorded comparison screenshot](docs/ui-review/intelligence-lab/comparison.png)

## Verify and reproduce

With the server running, open a second PowerShell window in the checkout:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
node --test frontend/tests/*.test.mjs
.\.venv\Scripts\python.exe -m evaluation run --label offline
.\.venv\Scripts\python.exe -m pip install playwright
.\.venv\Scripts\python.exe -m playwright install chromium
$env:APP_URL = 'http://127.0.0.1:8186'
.\.venv\Scripts\python.exe docs/ui-review/intelligence_lab.py
.\.venv\Scripts\python.exe docs/ui-review/workspace_tour.py
```

The browser check disconnects desktop and mobile sessions, verifies commit replay and all six recovery paths, then opens the standalone HTML offline. The CLI writes new run receipts under ignored `.evaluation/`. Live provider calls are opt-in. Keep private recordings, credentials and raw run receipts outside tracked files. [Runner and replay commands](evaluation/README.md) · [Lab engineering guide](docs/INTELLIGENCE_LAB.md) · [Original clinical workspace documentation](CLINICAL_WORKSPACE.md)

## A 60-second walkthrough

| Time | Show | Explain |
|---|---|---|
| 0–12 s | Execution trace → dictated withdrawal | “This synthetic utterance went through Cohere Transcribe. We can inspect the returned text, model and recorded duration.” |
| 12–25 s | Commit case revision | “The agent proposed a change. Confirmation ran the same reducer used in the clinical application. Replay compares the full case with the recorded result.” |
| 25–38 s | Evidence dependencies → 342 ng/L | “Withdrawing this observation removes support for the +157 trend. The earlier 185 result and the ECG evidence survive.” |
| 38–50 s | Router comparison → timed-add | “Both routers understood the intent. The parser caused the clarification. A paired rerun isolated the fix.” |
| 50–60 s | Failure recovery → assessment timeout | “The refresh failed. The confirmed revision still exists, and the interpretation visibly awaits review. This replay also works offline.” |
