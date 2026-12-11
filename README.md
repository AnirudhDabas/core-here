# Dil

[Interactive judge walkthrough and 90-second demo](docs/JUDGES_WALKTHROUGH.md)


A physician workspace for the Canada–India AI Hackathon's synthetic Mr. Shah case. Risk opens with the MI estimate, its leading model contributions, timed troponin measurements, ECG findings and renal history. Tap a finding to inspect its source. Tap the clinical question to ask the copilot about the confirmed chart.

The opening brief reads the same revisioned facts and active six-hour observations used by Evidence and the copilot. The score and signed contributions come from the selected scoring service. Confirming a correction updates the chart, clinical question, estimate and assessment. The STEMI passage check pairs a retrieved CCS excerpt with the current ECG finding.

[Desktop and mobile screenshots](docs/ui-review/opening-brief/) · [90-second demo](docs/DEMO.md) · [Approved model handoff](docs/MODEL_HANDOFF.md)

**Production and demo use the approved model.** When its export is missing, the app displays “Prediction unavailable.” Development can explicitly select the team's mock artifact. Its percentage is labeled “Illustrative prediction.”

## Patient and nurse workspaces

Open a case and use the workspace menu in its top bar. **Patient view** explains confirmed heart tests in everyday language and lets patients prepare questions. **Nurse view** shows charted vitals, result timing, ECG sources and a copyable SBAR handoff. Both follow the same encounter in separate tabs. [Design research and walkthrough](docs/CARE_VIEWS.md)

## Open the physician copilot preview

**To present the five-minute tour**, pull the latest `main` and start Dil on your computer using the setup below. Open the address printed by the server and choose **▶ Start tour** at the top of **My patients** or any physician chart. On a fresh session, review and confirm Shah’s chart, then choose **Begin tour**. Use the arrow keys or the on-screen controls to advance. Escape returns you to the workspace you opened it from.

On Windows, after installing the environment below, run `./start-preview.ps1` from PowerShell and open http://127.0.0.1:8128. This starts the team's illustrative model in development mode. Open Mr. Shah’s chart, review the extracted inputs, confirm them and return to Risk for the model percentage and signed contributions.

The rail on desktop becomes a bottom dock on mobile. Open the motion-responsive ribbon or press Ctrl+K (⌘K on Mac) to speak or type. The microphone starts only after pressing Start recording. Under Evidence, tap a plotted measurement or use the selector to see its exact source. On supported touch devices, Demo tools includes an opt-in tilt response. Reduced-motion preferences freeze the ribbon and disable transitions.

## Intelligence Lab

The optional **Intelligence Lab** lets developers replay a synthetic voice correction, inspect evidence dependencies, compare Command A+ with North Experimental, and exercise six isolated failures. Enable it locally with `SIX_HOURS_INTELLIGENCE_LAB=1` and open `/developer`. [Setup, receipts and 60-second demo](docs/INTELLIGENCE_LAB.md)

## Review a change in evidence

Chart places conflicting values, missing inputs and excluded extractions first, with the editable value and source together. After scoring, it also flags the active model’s strongest contributions. Evidence opens on the six-hour record. Move **Evidence available by** to arrival or a later point to see the measurements reported by then. A collected sample can still be pending.

Apply a reviewed update to see the previous and current revisions side by side. History preserves the confirmed series, score and revised interpretation, including the source of a withdrawn result. Estimates appear only when the selected model returns one. Prior sessions without saved comparison snapshots start their comparison history at the next observed confirmed state.

- [Verified comparison and time-window screenshots](docs/ui-review/decision-review/)
- [Clinician exercise and outcome rubric](evaluation/CLINICIAN_EXERCISE.md)

## Select a model

Set the following values in the server environment or the local ignored `.env`, then restart the server and reload the browser. The local development and clinical case stores are separate to keep recorded estimates and handovers in their original context.

| Runtime | SIX_HOURS_MODE | MODEL_SELECTION | Artifact |
|---|---|---|---|
| Production or judging demo | `production` or `demo` | `approved` | Set `MODEL_PATH` to the trusted HDN export or install it under the existing default model path. |
| Development with the approved export | `development` | `approved` | Same approved model path. |
| Illustrative development | `development` | `mock` | Bundled `models/development/team_mock.json`. |

An unset selection defaults to approved. Selecting mock outside development or using an unknown configuration leaves prediction unavailable. Approved selection never searches the bundled development path. The exported HDN model and held-out evaluation results have not been supplied.

### Mock contract

The bundled JSON is copied from team main `7c6d924`, file `models/mi_model.json`. Source SHA-256 is `0d7e36b2845f7350eb94617e21a7fd0893854f62bc6d04bcef63f945ab4d1ad9`. Its ordered list of 20 features matches the six-hour v6 report and the API's feature mapping. Age is in years, respiratory rate in breaths/minute and serial troponin in ng/L and collection order. The scorer derives peak log10 troponin and absolute first-to-last log change, applies the artifact medians to unknowns, standardizes each feature, and applies the logistic function to the intercept plus signed coefficient contributions. An unmeasured troponin and a missing age have different encodings.

Both configurations return the same prediction response shape with model kind, file source, version, probability, features, imputed fields and signed contributions. The mock uses rounded coefficients. The API omits its simulated interval, reference prevalence and training metrics. Workflow evaluation excludes the mock from official scoring. The UI sums related troponin contributions and ranks all drivers by absolute signed contribution.

## Run on Windows

Use Python 3.12 or 3.13. Run from the repository root in PowerShell.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
./start-preview.ps1
```

Open http://127.0.0.1:8128 for the illustrative prototype. For the approved-model configuration, run `./start-preview.ps1 -Approved` and open http://127.0.0.1:8130. Set `CO_API_KEY` in the server environment or use the ignored local `.env` described by `.env.example` for live Cohere services. An existing private credential file can be selected for Cohere using `CLINICAL_ENV_FILE`. Set `MODEL_PATH` to the trusted, approved export in the existing model schema when available. The web client has no build step. Node is needed for the evaluator and frontend regression suite.

## Use the clinical workflow

1. Open Review chart. The initial admission note has a recorded, quote-checked Cohere extraction. Inspect the fields and confirm them to score the case and start the assessment. The chart can also be reread live.
2. Select Evidence for the actual timed series. Tap a value for its source. The full timeline includes result entry and historical assessments.
3. Open Copilot, press Start recording and stop when finished. Typed input uses the same intent, evidence and proposal services. Inspect a proposal and press Apply to change the case. History shows the reason and revised assessment.
4. Open Review for the evidence-linked assessment. Find passages retrieves CCS evidence. Draft review questions links next-step considerations to patient facts and guideline text.
5. Open Demo tools for recorded service steps from a frozen synthetic scenario suite. The full encounter workspace, settings and roster tools are also available there.

## Release materials

- [Source baseline and architecture](SOURCE_BASELINE.md)
- [90-second judging script](docs/DEMO.md)
- [Screenshots, refinement passes and test results](docs/ui-review/README.md)
- [Evaluation harness and replay commands](evaluation/README.md)
- [Historical live workflow comparison](docs/voice-evaluation-results.md)
- [Original project overview](docs/TEAM_README.md)

## Verify

```powershell
.\.venv\Scripts\python.exe -m pytest -q
node --test frontend/tests/*.test.mjs
.\.venv\Scripts\python.exe -m evaluation run --label offline
```

For a live mock-mode browser regression, start the configured development server, set `APP_URL` to its URL, `VERIFY_MOCK=1` and `VOICE_LIVE_WAV` to an absolute path to a synthetic navigation utterance. Run `python docs/ui-review/clinical_flow.py` with Python Playwright installed. This requests a fresh Shah extraction, confirms the chart, checks the illustrative probability and explanation, and exercises the voice and revision workflow in a disposable browser. Its screenshots are written under the ignored `.evaluation/mock-ui/` directory.

The offline evaluator reports unavailable provider-dependent stages. Use its explicit live option to measure a configured provider. Synthetic audio, raw run receipts, credentials and HDN records are excluded from the release.

