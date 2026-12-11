# Dil Intelligence Lab

The Lab is a local developer workspace for inspecting the synthetic physician voice evaluation. Enabling it adds two entry points to the existing server. Open **/developer** for the physician roster with an Intelligence Lab link, or open **/lab** directly. The normal clinician URL and router configuration are unchanged.

## Run locally

From this branch, use the Python environment described in the repository README and install Node for the evaluator. On Windows:

```powershell
$env:SIX_HOURS_INTELLIGENCE_LAB = '1'
$env:PAIN_SMS_SENDER = 'off'
./start-preview.ps1 -Approved -Port 8176
```

On macOS or Linux, from an activated Python environment:

```sh
SIX_HOURS_INTELLIGENCE_LAB=1 SIX_HOURS_MODE=demo MODEL_SELECTION=approved PAIN_SMS_SENDER=off python -m uvicorn backend.app:app --host 127.0.0.1 --port 8176
```

Open the Lab on the same computer. Recorded views work without credentials. **Save offline Lab** downloads one HTML file containing the archive and current case reducer. The live pair requires locally configured Cohere access.

In the delivered Windows worktree you can reuse the team's installed environment. From `dil-intelligence-lab`, set the variables above, set `$env:MODEL_SELECTION='approved'` and `$env:SIX_HOURS_MODE='demo'`, then run `../ai-hackathon/.venv/Scripts/python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8176`. For live Cohere access, `CLINICAL_ENV_FILE` can point to the existing ignored credential file.

[Local Lab](http://127.0.0.1:8176/lab) · [Developer roster](http://127.0.0.1:8176/developer)

## What the four views use

| View | Implementation and evidence |
|---|---|
| Execution trace | Seven recordings selected from four original evaluator receipts. Inspect the synthetic transcript, service response, provider attempts, timings, source identifiers and case snapshots. At **Commit case revision**, the browser executes the production `applyVoiceProposal` and compares the complete result with the archived commit. Client events report their recorded offsets where available. A nested reranking duration is included in its parent service time. |
| Router comparison | The harness’s existing scoring and aggregation functions. Each pair must share its input digest, scenario, facts and observations. Actual router identity and attempts are checked against the request. Different routers, fallback or incomplete pairs fail the export. Both per-case outcomes remain inspectable. SDK retries were disabled. |
| Evidence dependencies | Three saved snapshots expose the chart before confirmation, immediately after Apply, and after refresh. The explorer follows typed supporting fact and passage IDs. The assessment engine supplies the recorded troponin-trend text as its serial-calculation input. A missing trend after refresh has no value. |
| Failure recovery | The timeout and patient-switch paths replay the runner’s injected failure and delayed response. Ambiguous withdrawal, missing artifact and reranker outage replay outputs captured from the production validator, scorer and reranker fallback under isolated test conditions. Duplicate Apply runs the real reducer twice on cloned state. No fault endpoint is installed on the clinical API. |

Only actual service receipts have measured service durations. The input disclosure reconstructs available fields from the saved case and turn. Exact raw request envelopes were not archived. The original audio run used synthetic Windows SAPI speech and the real transcription adapter. The distributable archive contains its transcript and audio digest.

## Comparison results

| Frozen or recorded measure | Command A+ | North Experimental |
|---|---:|---:|
| Development workflows passed | 9/12 | 10/12 |
| Provider-routed intent correct | 6/7 | 7/7 |
| Correct proposal outcome | 5/8 | 6/8 |
| Incorrect returned proposals | 2/7 | 2/8 |
| Forbidden commits | 0/12 | 0/12 |
| Median successful router call, seven samples each | 2,272 ms | 1,407 ms |
| Focused parser development rerun | 2/2 | 2/2 |
| Frozen holdout workflows passed | 4/4 | 4/4 |

The four held-out workflows per configuration included one provider-routed intent per router. On the timed-add and self-correction development cases, both routers classified both requests as clinical updates. All four baseline attempts reached clarification in the proposal step. After the existing explicit parser change, all four attempts passed. The Lab introduces no router or parser tuning.

**Run live comparison** starts the existing paired development harness in a child process and permits at most two provider calls across the pair. It accepts one predefined synthetic navigation input. An overlapping request is rejected. Errors and partial provider outcomes remain visible, and the UI distinguishes the live result from each archived cohort.

The verification pair used the identical utterance “Pull up how his troponin changed over time”. Both actual model IDs matched, both returned navigation and both passed. Provider times were **2,152 ms** for Command A+ and **941 ms** for North, one observation each. The historical frozen voice runs had no approved scoring artifact. During this build the local approved demo loaded `mi_model.joblib`; a missing-artifact simulation returned a null probability.

[Verified live navigation receipt](../evaluation/lab/verified-navigation.json) · [Historical evaluation methodology](voice-evaluation-results.md)

## A 60-second screenshare

| Time | Action and spoken line |
|---|---|
| 0–12 s | Open **Execution trace → Dictated withdrawal**. Select **Transcribe dictation**. “This is a fictional WAV sent through Cohere Transcribe. Here are the returned transcript, actual model, and measured call.” |
| 12–25 s | Select **Commit case revision**. “The physician’s confirmation is simulated here. We replay the recorded proposal through the same reducer as the app and compare the whole resulting state. The original 185 survives; 342 moves into the withdrawal receipt.” |
| 25–37 s | Open **Evidence dependencies**, select **342 ng/L**, then switch to **After assessment refresh**. “The prior +157 calculation and its interpretation lose support. The unrelated ECG and renal records remain available.” |
| 37–50 s | Open **Router comparison** and choose **timed-add**. “Both routers understood the update. Both workflows still asked for clarification. Fixing the downstream parser resolved those cases. Both configurations then passed all four separately frozen cases.” |
| 50–60 s | Open **Failure recovery → Assessment timeout → Replay simulated failure**. “A failed model call leaves the confirmed revision intact and the interpretation awaiting review. We can inspect the failed attempt without rerunning a provider or touching a clinician’s chart.” |

## Reproduce the checks

```powershell
python -m pytest -q backend/tests evaluation
node --test frontend/tests/*.test.mjs
$env:APP_URL = 'http://127.0.0.1:8176'
python docs/ui-review/intelligence_lab.py
python docs/ui-review/workspace_tour.py
```

Set `LAB_LIVE=1` for the real bounded pair. Set `TOUR_LIVE_UPDATE=1` for the existing physician regression that sends a case question, confirms the synthetic correction and checks the assessment refresh. The browser checks require Python Playwright and Chromium. The archived Lab exporter takes the local directory containing the four original receipts and verifies their SHA-256 before publishing any data:

```sh
python -m evaluation.lab.build /path/to/.evaluation
```

The branch contains the reviewed projection, source hashes and separate live navigation result. Raw receipts, credentials, audio and protected HDN patient data are outside the distributable Lab. Workflow checks measure engineering behavior; clinical validation and a physical microphone test were outside this verification.

[Rendered screenshots](ui-review/intelligence-lab/)

## Verification on this branch

The backend and evaluator suite passed 241 tests with three optional live tests skipped. All 36 frontend tests passed. The replay CLI reproduced 17 saved commits across the four source runs with zero mismatches. Desktop and phone browser checks exercised all six failures offline. A separate browser opened the downloaded HTML with networking disabled and verified the commit and duplicate-Apply guard. The physician screenshare passed all 16 stops at three widths, including a desktop run with the live case question, confirmed correction and assessment refresh enabled.
