# What a correct intent can hide

In the [saved comparisons](../evaluation/lab/recordings.json), open **baseline → timed-add** and **self-correction**. Both Command A+ and North routed both requests as clinical updates. All four stopped at clarification. The proposal parser failed to bind information the speaker had already supplied. A deterministic parser change brought the focused development rerun to 2/2 per configuration. Those two examples were used during development.

The reverse error matters too. A parser can accept a precise time while silently discarding a conflicting value. We reproduced that failure independently in the [withdrawal tests](../backend/tests/test_assessment.py).

## One correction across the system

| Boundary | Enforced behavior |
| --- | --- |
| [Routing](../backend/voice_intent.py) | Explicit withdrawals and read-only hypotheticals can be classified before initializing a provider. Model-backed routes return typed plans. |
| [Proposal](../backend/voice_updates.py) | “Withdraw troponin 999 mg/L at 3 hours because it was entered in error” previously selected the three-hour observation. Unparsed numbers, unsupported units on a numeric target and negated targets now produce clarification with no operations. |
| [Confirmation](../frontend/voice-case-store.mjs) | The physician reviews a proposal. The reducer checks the turn and revision before applying it once. The evaluator simulates this click. |
| [Refresh](../frontend/voice-refresh.mjs) | Withdrawing 342 ng/L leaves 185 active. History retains the withdrawal. The +157 calculation loses a dependency immediately. A late response cannot publish into another session or revision. |
| [Assessment](../backend/assessment.py) | A mixed-revision snapshot triggers full review. A previously reviewed calculation retains its status only if recomputation agrees. A retained interpretation needs current supporting facts, including the latest measurement, and recognized passages. |
| [Replay](../evaluation/worker.mjs) | Reapply the recorded proposal to the saved pre-state. Require an applied result and equality of the entire committed state. A commit missing its replay input is a mismatch. |

This is a graph of information dependencies. It cannot establish biological causality. A passage matching its source also cannot establish that a clinical interpretation follows from it.

## Where the time went

One archived synthetic dictation took **7,875 ms** from transcription start to the final event. The initial 7,204 ms assessment had already finished. Inspect `traces.audio.events` and `traces.audio.services` in the archive.

| Interval | Wall time | Detail |
| --- | ---: | --- |
| Transcription start to review | 2,566 ms | Transcription service 1,552 ms, intent 981 ms with zero model attempts, proposal 29 ms |
| Review to committed revision | 3 ms | Simulated confirmation, including 2 ms from confirmation to commit |
| Commit to final event | 5,306 ms | Assessment 5,278 ms, including 271 ms for Rerank and 4,210 ms for drafting |

Provider attempts are nested in service durations. Scoring overlaps assessment refresh and was unavailable in this historical run. Drafting accounted for most of the wait after commit. We kept evidence selection ahead of drafting because the draft consumes those passages.

**Why did local intent take almost a second?** The handler built a Cohere client even for a local decision. In a separate seven-request Windows TestClient check per version, moving local routing ahead of provider setup reduced the median from **648.65 ms** on `32791c8` to **7.36 ms** after the change. Credential lookups fell from seven to zero. These are local HTTP handler timings with chat disabled. They say nothing about provider speed.

<details>
<summary>Repeat the local check from the repository root in PowerShell</summary>

```powershell
$env:PAIN_SMS_SENDER = 'off'
@'
from statistics import median
from time import perf_counter
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.app import app
from backend.tests.test_voice import TURN
from backend.tests.test_assessment import CORRECTION

with TestClient(app) as client, patch("backend.voice_provider.load_api_key", return_value="offline-test-only") as key, patch("cohere.AsyncClientV2.chat", side_effect=AssertionError("unexpected chat")):
    times = []
    for _ in range(7):
        start = perf_counter()
        response = client.post("/voice/interpret", json={**TURN, "transcript": CORRECTION})
        assert response.json()["plan"]["action"] == "clinical_update"
        times.append(1000 * (perf_counter() - start))
    print("median ms", median(times), "credential lookups", key.call_count)
'@ | .\.venv\Scripts\python.exe -
```

</details>

## Evidence and reproducibility

The [runner](../evaluation/__main__.py) uses the application HTTP handlers and a Node worker running the voice controller. Expected outcomes stay in the evaluator. The [comparison exporter](../evaluation/lab/build.py) checks paired input identity, including the selected observation, scenario membership and model identity. The [archive test](../evaluation/lab/test_lab.py) checks seven traces, five with commits and two without. It compares 18 passage occurrences with canonical text and URLs and checks citation spans and references.

After [setup](../README.md#quickstart), run these from the repository root. Replay each printed receipt using the README command.

```powershell
$env:PAIN_SMS_SENDER = 'off'
.\.venv\Scripts\python.exe -m pytest -q -rs
node --test frontend/tests/*.test.mjs
.\.venv\Scripts\python.exe -m evaluation run --split development --budget 0 --label quality
.\.venv\Scripts\python.exe -m evaluation run --split holdout --budget 0 --label quality
```

The zero-budget runs verified six development transitions and two holdout transitions. Provider-dependent steps cannot complete offline. The recorded 4/4 holdout per configuration included only one provider-routed intent each. Raw provider receipts are excluded, so the checked-in archive supports inspection and reducer replay but cannot reproduce a historical service response from scratch.

## Trust boundaries

Use synthetic cases on loopback. Keep the Lab disabled outside developer sessions. The live comparison is local and bounded to two calls. Clinical routes lack production authentication and the browser reducer cannot coordinate concurrent writers across devices. Treat joblib artifacts as executable code and load only trusted exports. Keep protected data out of requests, traces and logs. Explicitly set `PAIN_SMS_SENDER=off` to disable both scheduled and manual delivery. Test results establish software behavior only.

For a 60-second demonstration, follow the [Lab screenshare](INTELLIGENCE_LAB.md#a-60-second-screenshare). Spend another 15 seconds on the invalid-unit example above and show the empty operations assertion.
