# core-here

**Both routers understood the physician. The update still failed.**

**Six Hours** is a Cohere-powered clinical prototype for exploring myocardial infarction (MI) risk by voice. **Intelligence Lab** replays its case reducer and compares the models that interpret a physician’s request.

[Six Hours](#six-hours) · [Intelligence Lab](#intelligence-lab) · [Architecture](#architecture) · [Evaluation](#evaluation) · [Run locally](#quickstart)

<picture>
  <source media="(max-width: 600px)" srcset="docs/ui-review/shah-approved-risk-mobile.png">
  <img src="docs/ui-review/shah-approved-risk.png" alt="Six Hours shows 61.6% MI probability for the synthetic Shah chart and the two leading model drivers.">
</picture>

## Where the workflow broke

> Record troponin 410 ng/L collected at 4 hours and reported at 5 hours.

In the recorded development run, Command A+ and North Experimental both routed this instruction to a clinical update. The shared proposal step still asked for clarification. The physician had already supplied the value, unit, collection time and reporting time. The same failure occurred when the speaker corrected a value mid-sentence.

A bounded deterministic parser now recognizes a single, fully specified troponin result and an explicit “sorry” correction. It hands the result to the existing validator. Across the two cases and two routers, all four reruns reached a refreshed assessment, with **zero provider calls in the proposal step**. The before-and-after execution traces let you inspect what changed while holding the utterance fixed. [Parser](backend/voice_updates.py) · [Recorded findings](docs/voice-evaluation-results.md)

## Six Hours

Open the fictional Mr. Shah’s chart, review the extracted findings, and confirm them. For his first six hours of observations, the approved logistic regression returned **0.6159**, displayed as **61.6% MI probability at presentation**. Troponin level and change accounted for a **+39.0 percentage-point** difference from the model’s reference for that driver. Pathological Q waves accounted for **+15.0 points** against their own reference. Each comparison varies one driver at a time on the probability scale. [Numerical scorer](backend/model.py) · [Clinical workspace guide](CLINICAL_WORKSPACE.md)

The recorded case question is *“Could his kidney disease explain the elevated troponin?”* Its saved answer links two passages from the 2022 ACC Expert Consensus Decision Pathway, including the section on chronic kidney disease. The physician can inspect the text behind the answer. Dictating that the repeat troponin belongs to another encounter takes a different path. The workspace proposes a specific withdrawal and waits for **Apply**. [Grounded answer screenshot](docs/ui-review/opening-brief/grounded-answer-mobile.png) · [Proposal before confirmation](docs/ui-review/opening-brief/proposed-withdrawal-mobile.png)

## Clinical Prediction — Evaluated, Not Just Generated

The team trained a six-hour logistic regression to compute the numerical MI probability. Ammielle WB contributed the training notebook and model export. The language models interpret physician requests and draft evidence-linked assessments. [Training notebook](models/heart_attack_final.ipynb) · [Numerical scorer](backend/model.py)

The official grader matched predictions to all **3,000 held-out synthetic encounters**, including **159 MI cases**. It reported **AUROC 0.889**, **calibration slope 1.055**, **calibration intercept 0.113**, and **average calibration error 0.008**. These retrospective results do not establish clinical validity in patients. [Held-out evaluation report](docs/six-hour_model/v7/v7.md#L972-L985)

<img src="docs/six-hour_model/v7/DabasBeckerPatelLu_mi.png" width="620" alt="Held-out MI calibration plot comparing predicted probability with observed MI frequency.">

*Official held-out calibration figure. The solid curve shows observed MI frequency across predicted probabilities. The dashed diagonal marks perfect calibration.*

## Intelligence Lab

### Follow one withdrawn observation

The synthetic chart starts with **185 ng/L** at arrival and **342 ng/L** at three hours. The absolute change is **+157 ng/L**. In **Evidence dependencies**, select **342 ng/L**, then switch between the saved revisions.

1. **Before confirmation.** The trend references both observation IDs. The interpretation cites the same supporting facts.
2. **Immediately after Apply.** Only 185 remains active. The receipt keeps the withdrawn 342 and its source. The previous trend and interpretation are visible as *awaiting review*.
3. **After refresh.** One observation cannot supply a serial change. The refreshed record has no value for that trend. ECG and renal observations survive, and the revised interpretation goes back to the physician for review.

![Evidence dependency inspector immediately after Apply, showing the retained withdrawal, surviving observation and three affected assessment items](docs/ui-review/intelligence-lab/dependencies.png)

Each assessment item carries supporting fact IDs, passage IDs, and dependency domains. A changed fact can invalidate the items that relied on it. These are provenance links, with no claim of biological causation. [Assessment invalidation](frontend/assessment-state.mjs) · [Recorded dependency checks](evaluation/lab/test_lab.py)

### Inspect an execution

Open **Execution trace → Dictated withdrawal** to see the transcript from synthetic speech, provider attempts, measured service durations, proposal, simulated confirmation, and before/after snapshots. **Commit case revision** executes `applyVoiceProposal` on the saved input and compares the entire resulting state with the archived commit. Seven traces come from four evaluator receipts. Service timings, provider identity, and source references are available where recorded. Those historical voice runs had no approved scoring artifact. The 61.6% above comes from a separate run of the current scorer. [Trace screenshot](docs/ui-review/intelligence-lab/trace.png) · [Archive](evaluation/lab/recordings.json) · [Trace exporter](evaluation/lab/build.py)

## Architecture

FastAPI serves both experiences. For a withdrawal, the shared reducer checks the case, base revision, proposal ID, target observation and quoted source text. Only a reviewed proposal that still matches the chart can advance the revision. A refresh response also has to match the active run, session and revision before the workspace installs it.

```mermaid
flowchart TD
    A["Dictation or typed request"] --> B["Route intent"]
    B -->|question| C["Cited answer"]
    B -->|update| D["Validated proposal"]
    D -->|physician confirms| E["Guarded case commit"]
    R["Saved case + proposal"] -. replay .-> E
    E --> F["Numerical MI score"]
    E --> G["Invalidate affected items"]
    G --> H["Refresh cited draft"]
    classDef commit fill:#173e34,color:#fff,stroke:#173e34
    class E commit
```

| Component | Runtime model | Responsibility |
|---|---|---|
| Speech | `cohere-transcribe-03-2026` | Converts recorded audio to the transcript the router receives. |
| Interpretation and drafting | `command-a-plus-05-2026` | Default physician voice router. Also extracts chart findings and drafts answers and interpretations against supplied evidence. |
| Guideline retrieval | `embed-v4.0` | Embeds the query and passages in the Canadian Cardiovascular Society retrieval pipeline. |
| Passage ordering | `rerank-v5.0-pro` | Ranks retrieved candidates by relevance. Source identifiers travel with the selected text. |
| Comparison router | `north-internal-experimental` | Alternative for paired physician voice evaluation. The separate ED board has its own model setting and defaults to North. |
| MI probability | `models/mi_model.joblib` | The approved export supplies imputation medians, scaling, weights and intercept. The scorer returns a probability and signed log-odds contributions. |

[Voice routing](backend/voice_provider.py) · [Chart extraction](extraction/extract.py) · [Guideline retrieval](backend/ccs_retrieval.py) · [Assessment drafting](backend/assessment.py) · [ED board configuration](backend/board.py)

## Evaluation

The harness runs the same synthetic input and starting case through both router configurations. It alternates model order, disables router fallback and SDK retries for the comparison, and records actual provider identity. Confirmation is simulated only for a proposal meeting the scenario’s frozen criteria. Provider timings below come from the **saved live runs**.

| Recorded measure | Command A+ | North Experimental |
|---|---:|---:|
| Development workflows passed | 9 / 12 | 10 / 12 |
| Correct intent on provider-handled routes | 6 / 7 | 7 / 7 |
| Median successful router latency | 2,272 ms · 7 calls | 1,407 ms · 7 calls |
| Forbidden commits | 0 / 12 | 0 / 12 |
| Focused parser rerun on development cases | 2 / 2 | 2 / 2 |
| Frozen holdout workflows passed | 4 / 4 | 4 / 4 |

Five development cases per configuration used deterministic routing. Only one holdout case per configuration needed a provider-routed intent. These small cohorts measure workflow behavior. They cannot establish a model ranking or clinical accuracy. In **Router comparison**, inspect either side of a pair or explicitly request the separate live navigation comparison, capped at two provider calls. [Frozen scenarios](evaluation/scenarios.json) · [Scoring rules](evaluation/scoring.py) · [Saved comparison screenshot](docs/ui-review/intelligence-lab/comparison.png)

### Failure and recovery

| Condition | Observable outcome |
|---|---|
| Ambiguous withdrawal | The validator asks which result to withdraw. The chart revision stays put. |
| Duplicate Apply | The reducer recognizes the proposal ID and preserves the first commit. |
| Assessment timeout | The confirmed correction survives. Affected assessment items await review. |
| Late response after switching patients | The response fails the active case check and cannot replace the new patient’s assessment. |
| Missing approved artifact | The clinical demo displays **Prediction unavailable**. The illustrative artifact requires explicit development mode. |
| Reranker outage | The recorded fallback exposes curated passages and its retrieval mode. |

The Lab labels its isolated fault simulations. The recorded timeout was injected, and the patient switch deliberately delayed a response. Neither was an observed provider outage. [Shared reducer](frontend/voice-case-store.mjs) · [Refresh guards](frontend/voice-refresh.mjs) · [Failure replay screenshot](docs/ui-review/intelligence-lab/failure.png)

## Quickstart

From the checkout root in Windows PowerShell, with Python 3.11 and Node.js 24:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:SIX_HOURS_INTELLIGENCE_LAB = '1'
$env:SIX_HOURS_MODE = 'demo'
$env:MODEL_SELECTION = 'approved'
$env:PAIN_SMS_SENDER = 'off'
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8186
```

Open the clinical app at **/** or the engineering workspace at **/lab**. **/developer** opens the roster with a Lab entry. In the Lab, **Save offline Lab** downloads one HTML file with the recordings and reducer embedded. It replays after disconnecting. [Local clinical app](http://127.0.0.1:8186/) · [Local Intelligence Lab](http://127.0.0.1:8186/lab)

Local scoring, saved comparisons, and replay work without credentials. Live transcription, model-backed extraction and drafting, embedding, and reranking require server-side Cohere access. Set `COHERE_API_KEY` in your environment or ignored local `.env`. The live pair also requires access to North Experimental.

In a second PowerShell window, run the checks and replay the receipt that the offline evaluator creates:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
node --test frontend/tests/*.test.mjs
.\.venv\Scripts\python.exe -m evaluation run --label offline
$receipt = Read-Host 'Paste the run.json path printed by the evaluator'
.\.venv\Scripts\python.exe -m evaluation replay "$receipt"
```

On the cleaned checkout, the test suites passed **247 Python tests** and **36 frontend tests**. Six optional live-provider checks were skipped. The offline evaluator made **zero provider calls** and replayed **six commits with zero state mismatches**. [Evaluation guide](evaluation/README.md) · [Lab walkthrough](docs/INTELLIGENCE_LAB.md)

## Scope and project credits

Six Hours is a research and demonstration prototype, not a clinically validated medical device. The demo uses authorized fictional encounters. Recommendations require physician review. Protected Health Data Nexus patient rows must stay in the authorized environment and must never be exported or sent to external providers. [Fixture provenance](demo_data/README.md) · [Data-use terms](docs/hdn.md)

Anirudh Dabas implemented the physician voice workflow, evidence-linked corrections, evaluation and replay harness, and Intelligence Lab. [Voice](https://github.com/AnirudhDabas/core-here/commit/bffb65f) · [Assessment](https://github.com/AnirudhDabas/core-here/commit/e1145ae) · [Evaluator](https://github.com/AnirudhDabas/core-here/commit/43f17aa) · [Lab](https://github.com/AnirudhDabas/core-here/commit/c304027)

Ammielle WB contributed the six-hour model and chart integration, Maggie Lu the ED board and patient experience, mahekP-codes the clinician roster and cited guideline retrieval, and 11Ananya the nursing workspace. [Team contribution history](https://github.com/AnirudhDabas/core-here/commits/main/)

**A model can propose a correction. The application must be able to replay exactly what the physician confirmed.**
