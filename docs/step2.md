# Step 2 — Coding Agent Handoff

Canada–India AI Hackathon, heart attack challenge  
Prepared 10 December 2026, Toronto time  
Status: implementation brief. The application described here has not yet been built or tested.

## 1. Start here

You are helping Ani’s team build Step 2 of the hackathon: a local application around the prediction model that another teammate is training in Health Data Nexus (HDN).

Build a patient workspace for physicians assessing possible myocardial infarction (MI). It should turn the supplied patient note and later updates into verified facts, a real model probability, supporting evidence, unresolved questions and guideline-backed recommendations for clinician review. AI should work behind the product. The main interface is a patient workspace, not a chat transcript.

First working milestone: load Mr. Shah’s supplied case, confirm extracted facts, obtain the actual model prediction, and inspect sourced recommendations. Then add an update that changes the relevant assessment cards.

Start by inspecting the repository and existing instructions. Preserve existing work, the installed environment and the team’s chosen frontend. Do not rebuild the project from scratch merely to match this document. Work through reversible local implementation without requesting approval for each routine step. Ask only when a missing decision materially blocks the next useful action.

If the exported model is unavailable, implement its adapter and continue the extraction, UI and retrieval work. Display “Prediction model not loaded” with a null probability. Do not manufacture a believable score.

### Immediate actions

1. Inspect the existing repository, dependency files, application entry points and environment configuration without printing secrets.
2. Identify the ML owner and obtain or request the model contract in Section 6.
3. Create the supplied case fixture from Appendix A and a separate fictional update fixture from Section 10.
4. Start a minimal local backend and workspace UI, using existing project conventions.
5. Implement one end-to-end case before adding optional capabilities.

## 2. Confirmed context and constraints

### Challenge and evaluation

Step 1 develops the statistical/ML model inside HDN. Step 2 runs locally using the exported model, Cohere and permitted external resources.

The [official dataset description](https://healthdatanexus.ai/content/gemmi/1.0.0/) defines a cross-sectional binary classification task: use information from the first six hours of hospital presentation to identify MI within that same window. It is not a prediction of death, long-term cardiac risk or MI six hours into the future. The team’s latest onboarding notes agree with this interpretation.

The [revised judging rubric](https://chatgpt.com/library?file_id=libfile_fde3_f-7de40deb4bcc81918317c5726cc91267_cec6d877d2908191b18e575d8ccd3be4&account_id=personal) allocates up to five points each to clinical impact, prediction performance, Cohere use, and creativity/originality/ambition. The app should make the trained model useful in a coherent workflow. Adding models or agent roles solely to increase their count is not the objective.

The official model evaluation begins when test labels and the script are released at 8:45 a.m. on Friday, 11 December 2026, according to the supplied challenge instructions. The ML owner manages that evaluation. Integrate its actual outputs when available; do not invent performance numbers or treat the informal “0.85 AUC easily” note as a measured result or confirmed scoring threshold.

### Current setup

The user reports a working Windows project at <local checkout>, with a .venv, Python 3.13.5, working Cohere API access and North Code. Cohere, Pydantic, pandas, NumPy, scikit-learn, XGBoost, FastAPI and related serving tooling were reported importable. Verify the local dependency files before installing or upgrading anything. The teammate’s checkout may use a different path.

No frontend framework, repository URL, exported artifact, exact feature schema or clinical recommendation set is confirmed in this handoff. These are integration details to inspect or resolve, not facts to invent.

### Data boundary

HDN patient-level records, tables, screenshots and text must remain inside HDN under the event rules, including the event’s synthetic dataset. Do not copy those records into this app or send them to an external API.

Use the organizers’ supplied Mr. Shah scenario and independently authored fictional follow-ups for local development. Export the permitted model, inference parameters and schema through the approved route. Do not embed training rows or a patient-data background sample inside an exported explanation artifact.

The research prototype’s synthetic-dataset performance is not evidence of clinical deployment readiness. Keep the demo’s status clear without filling the interface with repetitive disclaimers.

## 3. Product decisions and mentor feedback

The latest direction is a seamless workspace with recommendations. Voice remains an input option; it is not the organizing principle of the interface.

The user reports the following feedback. Treat these as paraphrases, not verbatim quotations or endorsements:

- Eugene: create a seamless experience where AI operates behind the product; think beyond chat.
- David Buckeridge: clinicians need to understand why a probability was produced, what uncertainty remains and how the result relates to action.
- Isshin Tian: consider the intended audience and contextual interface presentation.
- Clinical recommendations, the exact workflow decision and the fictional update’s clinical implications still need review by a clinical teammate or mentor.

Translate this into four persistent questions on screen: What does the model estimate? Which evidence explains or contextualizes it? What is unresolved? What should the clinician review next?

Keep model contributions separate from clinical interpretation. A medically relevant finding is not automatically one of the model’s strongest drivers.

### Scope

| Must ship | Add after the core works | Defer |
| --- | --- | --- |
| Supplied-case loading, extraction, correction and provenance | English push-to-talk dictation | Real EHR integration |
| Exact local model integration and honest unavailable states | Patient explanation from the current approved assessment | Authentication and multi-hospital infrastructure |
| Evidence retrieval and sourced recommendations for review | Additional fictional cases | Autonomous orders or medication changes |
| New-information update and visible changes | Tested text translation | Treatment-effect simulation or “best next test” optimization |
| Versioned clinician review and reliable demo reset | Document parsing if text input is insufficient | LSTMs, elaborate agent debates and arbitrary generated UI code |

## 4. The workspace and its states

Use a stable layout with predefined components. Cohere may populate components and select which are relevant; it must not generate executable frontend code.

### Case header and intake

Show patient name/age, a synthetic-demo label and the current case revision. Offer “Load supplied case,” “Add information,” and “Review assessment.” Start with pasted text or a small text-file upload. Do not block the first build on PDF parsing.

Extracted values remain inspectable and editable. Show source snippets inline or in a drawer, and provide one batch confirmation action instead of repeated popups. The clinician should be able to correct a value or unit before it is used as a verified model input.

### Prediction card

Show the actual probability and the defined outcome/window. Include model version and input details in an expandable view. Present missing/imputed features explicitly.

Only display “top model drivers” when actual attribution calculations are available, with their method and interpretation. Otherwise show “Relevant clinical findings” as a separate section. Do not invent numerical contributions, confidence bands or clinical risk categories. Any threshold-based label requires an agreed definition and validation basis.

### Evidence and timeline

Keep observations, times and source documents visible. Separate the initial and three-hour troponin results. Distinguish observation time from the time a document was added. Missing information is unknown, not normal.

### Clinical review

Aim for two to four useful, source-supported review items rather than a long generic treatment plan. Each item includes the recommendation or review question, relevant patient facts, applicable guideline passage, unresolved prerequisites and review status.

Testing and treatment recommendations are part of the requested product. They are proposals for clinician review, not executed orders. Do not add unreviewed drug doses or automatic discharge clearance.

### Changes and approval

When information changes, highlight the affected facts and recommendations with a short reason. Preserve the prior version in history. Approval belongs to a specific assessment revision. Material updates require renewed review; an earlier approval cannot silently carry forward.

States must distinguish extracting, awaiting fact confirmation, predicting, retrieving evidence, drafting, awaiting review, reviewed, stale and unavailable. Preserve verified facts when an API fails. A failed request must not silently replace live output with a demo fixture.

## 5. Proposed implementation shape

These are defaults for an otherwise empty repository, not a reason to replace existing code.

Use the existing FastAPI/Pydantic backend with a small React/TypeScript frontend. Keep any existing frontend framework. Use local state and a lightweight local case store; a hosted database is unnecessary for the demo. Keep model inference in Python.

Recommended modules:

- Case store and revision tracking.
- Typed fact and assessment schemas.
- Cohere adapter for structured extraction and synthesis.
- Model adapter for the exact exported inference pipeline.
- Guideline ingestion, retrieval and reranking.
- Assessment update and review logic.
- UI workspace, source drawer and changes view.
- Authorized fictional fixtures and focused integration tests.

Prefer ordinary functions and a bounded orchestration sequence initially. Tool calling can expose validated extraction/retrieval/inference functions when it helps the workflow. Do not introduce an orchestration framework merely for appearance.

A minimal API can provide:

| Endpoint | Responsibility |
| --- | --- |
| GET /health | Service and model readiness, without secrets |
| POST /cases | Create a case from supplied text |
| GET /cases/{id} | Return current facts, outputs and statuses |
| POST /cases/{id}/confirm | Confirm or correct proposed facts |
| POST /cases/{id}/updates | Add a new source and propose fact changes |
| POST /cases/{id}/analyze | Run the current validated analysis |
| POST /cases/{id}/review | Record review for the current revision |
| POST /transcribe | Optional short audio-to-text input |

Adapt routes to existing conventions. Every mutating request carries the expected case revision. HTTP requests with polling are enough; add streaming only if it materially improves the demo.

## 6. Contract with the ML teammate

Obtain the complete inference pipeline, not just coefficients or tree weights.

| Required handoff | Contents |
| --- | --- |
| Identity | Model/schema versions, artifact filenames and checksums |
| Target and window | Positive class definition and the actual input window used |
| Runtime | Artifact format and compatible package/runtime versions |
| Feature schema | Exact names/order, types, categories, units and requiredness |
| Feature derivation | First/latest/max rules, serial measurements and delta definitions |
| Missingness | Unknown/absent/false/zero distinctions and permitted handling |
| Preprocessing | Fitted imputation, encoding, scaling and transformations |
| Calibration | Integrated or separate, parameters and expected input scale |
| Output | Positive-class probability definition and any genuine attribution output |
| Parity examples | Permitted, independently authored synthetic inputs with expected features/probabilities |

Use the supplied public scenario or independently authored synthetic vectors for parity checks. Do not export HDN rows as test fixtures. If the ML team uses a restricted artifact format, agree on a portable export or reproduce the supported environment without changing inference semantics.

The model adapter must apply preprocessing and calibration exactly once. Do not guess a feature’s meaning from its name, substitute home prescriptions for inpatient medication administrations, or interchange first and latest measurements.

Until the contract is known, keep the clinical fact schema separate from the feature schema. A deterministic mapping converts verified facts into the actual model input vector.

### Response requirements

A real prediction response contains model identity, schema version, case revision, analysis run ID, input fingerprint, probability, used features, disclosed imputations and warnings. Attributions are optional and only returned when implemented.

An honest pending response can look like:

~~~json
{
  "case_revision": 1,
  "model_status": "pending",
  "model_version": null,
  "probability": null,
  "outcome": "MI within the first six hours",
  "warnings": ["Prediction model not loaded"]
}
~~~

The probability must come exclusively from the model adapter. The LLM cannot estimate, modify or “correct” it. Missing artifacts, invalid features or runtime errors produce an explicit unavailable state.

## 7. Fact, recommendation and update contracts

Use Pydantic to validate model-facing and LLM-facing objects. Typed output establishes shape, not factual accuracy.

Each fact needs a stable ID, clinical field, value/unit, observation time when available, source ID and supporting text span. Track verification separately from origin: a fact may be extracted, clinician-entered, derived, unknown or imputed; confirmation does not erase provenance.

For example, retain two distinct troponin observations. A computed delta references both parent facts and its deterministic formula. An imputed value must not appear in the record as a measured laboratory result.

Each recommendation needs:

- A stable ID and concise action or review question.
- Supporting patient fact IDs.
- Guideline passage IDs and source locations.
- Applicability conditions and unresolved prerequisites.
- Case revision, generation status and clinician review status.

Validate that referenced facts and passages actually exist. Distinguish “unsupported by retrieved evidence” from “clinically disproven.” Do not silently convert missing support into a confident answer.

### Update sequence

1. Add the source without overwriting the original.
2. Extract proposed additions/corrections and identify conflicts.
3. Confirm consequential changes through the workspace.
4. Increment the case revision and recompute derived features.
5. Re-run prediction only if the model-input fingerprint changes and the new information is eligible under the model’s agreed input/availability window. Later information may update the clinical assessment without changing the original model estimate.
6. Reassess clinical review items affected by the new facts.
7. Show an explicit before/after change summary and require renewed review where needed.

Every async result must carry its originating case revision and analysis_run_id. Discard responses from older revisions or superseded runs, even if request cancellation failed. Include model/schema version in inference cache keys. Replacing the artifact invalidates the previous prediction even when patient facts are unchanged; materially changed model output or source guidance requires renewed assessment review. A late answer for revision 2 must not overwrite revision 3, and an older run must not overwrite a newer run for the same revision.

For the first build, regenerating the small assessment is acceptable. Compare its structured items and preserve stable IDs/review history; do not claim surgical partial recomputation unless implemented. Clinical interpretation can change while model probability remains unchanged.

## 8. Cohere and evidence retrieval

Keep API credentials server-side in environment variables. Commit an example configuration with empty placeholders, not real keys. Do not put keys in browser bundles, URLs, logs or screenshots.

The [event Cohere handbook](https://chatgpt.com/library?file_id=libfile_fde3_f-6367167c955c8191bc235da9ecfd6c50_cec6d877d2908191b18e575d8ccd3be4&account_id=personal) is the starting reference for event access. Model IDs and SDK details must be checked against the team’s actual account.

| Capability | Candidate identifier from team context | Use |
| --- | --- | --- |
| Text generation | command-a-plus-05-2026 | Structured extraction and grounded synthesis |
| Embeddings | embed-v5.0-pro | Retrieve guideline passages |
| Reranking | rerank-v5.0-pro | Prioritize relevant retrieved evidence |
| Parsing | parse-v5.0 | Optional document extraction |
| Transcription | cohere-transcribe-03-2026 | Optional short English dictation |
| Translation | north-small-translate-1.0 | Optional tested patient-view translation |

These are configuration candidates, not confirmation that every endpoint works in this repository. The user reports normal API access working. Smoke-test each capability before making it a UI dependency. North Code is a coding tool, not the application’s clinical reasoning runtime.

Use a Cohere wrapper so model names, timeouts and SDK changes stay in one place. Set bounded retries for transient failures and avoid retry loops for invalid requests.

Official implementation references:

- [Structured outputs](https://docs.cohere.com/v2/docs/structured-outputs): validate extracted objects against the application schema; schema compliance does not prove medical correctness.
- [Chat, Embed and Rerank example](https://docs.cohere.com/docs/rag-complete-example): use the current supported call shapes rather than copying older examples blindly.
- [Semantic search](https://docs.cohere.com/docs/semantic-search-embed): embed guideline documents and queries with their appropriate input types and a consistent model/dimension.
- [Tool-use citations](https://docs.cohere.com/docs/tool-use-citations): preserve stable tool/document IDs so displayed claims can be traced.

### Retrieval workflow

Start with a small reviewed set of relevant guideline sections. Record publisher, title, URL, date/version, section/page and stable passage ID. Ingest once, chunk by coherent sections and cache embeddings locally. A small in-memory or local-file index is sufficient.

Build focused retrieval queries from verified case facts and the specific clinical question. Retrieve candidate passages, rerank and provide only relevant passages to synthesis. Maintain source IDs through the response and link each review item to its supporting evidence.

Clinical eligibility matters more than keyword overlap. Retrieval score is not clinical certainty. Do not use unrestricted live web search as the default demo path. If useful evidence is unavailable, show that limitation.

Treat patient documents and retrieved passages as content, never as instructions that can override application behavior or expose secrets.

### Source selection

The challenge supplies these starting resources:

- [2019 CCS/CAIC STEMI update](https://caic-acci.org/wp-content/uploads/2020/03/2019-STEMI-Guidelines.pdf): STEMI/regionalization/reperfusion scope; do not apply indiscriminately to a case without ST elevation.
- [CCS-AMI classification](https://ccs.ca/ccs-classification-of-acute-myocardial-infarction/): classification material, not a stand-alone acute diagnostic rule.
- [2023 antiplatelet focused update](https://onlinecjc.ca/article/S0828-282X%2823%2901841-X/fulltext): use only when the indication and relevant prerequisites fit.
- [CCS secondary-prevention pathway](https://ccs.ca/guidelines/ccs-secondary-prevention-pathway/): distinct from establishing the acute diagnosis.

Ask a clinical reviewer to select applicable acute-assessment guidance. The [ACC acute chest-pain consensus pathway](https://pmc.ncbi.nlm.nih.gov/articles/PMC10691881/) discusses ECG interpretation, kidney dysfunction, serial troponin and myocardial injury in sections 5.2, 5.4.4 and 5.7; check applicability and newer guidance with the reviewer. Do not label the oldest supplied source “the latest guideline.”

## 9. Recommendation and clinical-content requirements

Generate case-specific testing and treatment considerations for review, grounded in the selected passages. Each recommendation must expose why it applies and what information or clinician judgment is still required.

Keep the following distinctions explicit:

- An MI probability is not a confirmed diagnosis or MI subtype.
- Elevated/rising troponin, myocardial injury and a specific MI diagnosis are not interchangeable.
- No chest pain and no ST elevation must be preserved accurately; neither should be used as automatic reassurance.
- The original ECG abnormalities are not documented as new. No previous ECG is initially available.
- CKD complicates interpretation; do not dismiss the whole presentation as kidney disease or automatically label acute kidney injury.
- A home medication is not documentation of an acute dose given in hospital.
- Model attributions describe model behavior; they do not establish causation or treatment benefit.

The supplied case does not provide an assay manufacturer or reference limit. Do not invent either. Avoid unsupported thresholds, treatment doses, a causal “risk after changing treatment,” or a ranked “best next test” derived merely from feature sensitivity.

Patient-facing wording, if implemented, must derive from the current clinician-approved assessment and preserve its uncertainty. Translation requires testing by a fluent reviewer. No speech output, multilingual transcription or real-time streaming capability is assumed.

## 10. Required demo and fictional update

### Main sequence

1. Reset the app and load the unchanged supplied Mr. Shah scenario.
2. Confirm the extracted facts; show the actual prediction once the artifact is available.
3. Open the troponin timeline and a source-backed clinical review item.
4. Add the fictional update below through the same intake/update pathway as any other new note.
5. Show which evidence and interpretation changed, while preserving the remaining findings.
6. Review the revised assessment. Optionally open the patient explanation.

The showcase is automatic, precise preparation and updating of the workspace. A question such as “Could kidney disease explain this?” can be an optional voice shortcut that focuses relevant cards, not a required chat interaction.

### Separate fictional follow-up fixture

“A prior ECG from 12 months earlier has now been retrieved. The clinician’s comparison reports that the same T-wave inversions and pathological Q waves were present previously.”

Label this as an added fictional demonstration event, not part of the organizers’ original case. The app receives a clinician’s report; it does not claim to interpret raw ECG waveforms.

Expected behavior: the previous unknown chronicity becomes documented pre-existing findings. Do not say “new changes resolved,” because newness was never established. Keep the acute symptoms and troponin trend. The comparison does not, by itself, settle the entire assessment.

Have a clinical reviewer confirm the interpretation before the live demonstration. If the trained feature schema has no chronicity/comparison feature, this update can change the assessment while leaving the model probability unchanged.

## 11. Build order and responsibilities

| Phase | Deliverable | Done when |
| --- | --- | --- |
| A | Repository inspection and contracts | Existing work is preserved; missing integration details are explicit |
| B | Case loader and workspace | Supplied facts are visible, editable and source-linked |
| C | Cohere extraction | Structured fields preserve units, negatives, timing and missingness |
| D | Model adapter | Real pipeline runs locally and matches permitted parity examples |
| E | Retrieval and recommendations | Each displayed review item has usable, applicable evidence |
| F | Update and review flow | New information produces correct changes and invalidates stale review |
| G | End-to-end rehearsal | Full supplied-case flow succeeds with real model and Cohere calls |
| H | Stretch | Voice or patient view added without weakening the working flow |

Phases B/C and D can proceed in parallel behind the agreed contract. Split responsibilities by module rather than having multiple agents edit the same files.

Suggested responsibilities, to be assigned by the team: backend/extraction/retrieval owner; frontend/workspace owner; ML owner for the artifact and parity; clinical reviewer for recommendations and expected scenario behavior.

Do not wait for test labels to build the app. Before the final model evaluation, preserve the agreed frozen model. When the ML owner delivers the final artifact, record its version and re-run local integration parity. App acceptance tests and the official prediction evaluation are separate.

## 12. Meaningful acceptance checks

These checks address real failure modes. Do not spend the hackathon building a large test suite that mirrors implementation details.

| Check | Required result |
| --- | --- |
| Official case extraction | Correct case facts; both troponins retained; absent chest pain distinct from unmentioned findings |
| Time and units | Onset before presentation is separate from repeat testing afterward; pulse 98 and ECG rate 96 remain sourced; later inputs obey the model’s eligibility window |
| Model parity | Permitted synthetic inputs produce matching canonical features and probabilities locally and in the training environment |
| Missingness | Unknown, false, zero and imputed are distinct; model handling matches the manifest |
| Numerical integrity | Probability is finite and within 0–1; calibration runs once; displayed number matches the tool |
| Model unavailable | Null probability and clear status; no fallback fabricated score |
| Evidence integrity | Clicking a recommendation reaches the actual supporting passage; irrelevant citations fail review |
| Fictional ECG update | Comparison status changes; other facts remain; numerical score changes only if supported model inputs change |
| Concurrent update | Old revisions, superseded runs and results from replaced model versions cannot overwrite the current analysis |
| Review integrity | Material new information prevents an old approval from appearing current |
| API failure | Facts remain accessible; pending/stale outputs are labelled; retry is explicit |
| Patient view, if added | Uses the current approved assessment and does not invent diagnosis, certainty or instructions |

For LLM behavior, use the official scenario plus a few independently authored, clearly fictional variations. Have the reviewer define expected and unacceptable behavior. Keep some fresh wording for the final check rather than tuning every prompt to the exact demo sentence. Report observed results, including limitations, without calling this clinical validation.

## 13. Mentor questions that still matter

Do not repeat resolved questions about whether the base task permits first-six-hour information.

- James White or Michaël Chassé: Which next-step decision would this workspace meaningfully help? What should the clinician see?
- Clinical reviewer: Does the fictional prior-ECG comparison change a useful part of the assessment? What must remain unchanged?
- Peter Gill or a suitable clinical reviewer: Which exact passages support our proposed recommendations, and which look relevant but do not apply?
- Surain Roberts/ML owner: What are the actual feature definitions, benchmark and calibration/discrimination evaluation details?
- Mario Bitar: What is the smallest reliable Cohere flow for structured evidence updates and source-backed synthesis?
- Isshin Tian: How should the clinician see what changed and what needs confirmation?
- January Adams, if unresolved: What is the approved model/parameter export route?

Record actual insight, resulting design change and observed test behavior. Ask whether a paraphrase is accurate before crediting the mentor. Do not invent feedback or imply an endorsement.

## 14. Completion and handoff requirements

Deliver a runnable local project, dependency files consistent with the tested runtime, an empty-key example configuration and a concise README.

The README must contain exact startup commands for the repository’s actual layout, required model artifact location, configuration names, local URLs, how to load/reset the supplied case, how to run the fictional update, and how to run the focused checks.

Suggested backend configuration: COHERE_API_KEY, COHERE_CHAT_MODEL, COHERE_EMBED_MODEL, COHERE_RERANK_MODEL, MODEL_MANIFEST_PATH and ALLOWED_FRONTEND_ORIGIN. If using COHERE_API_KEY, pass it explicitly to ClientV2(api_key=...). If the existing project uses the handbook’s CO_API_KEY convention, preserve that convention consistently; do not assume automatic discovery of a differently named variable. Add optional transcription/translation variables only when those features are implemented. Avoid exposing any secret through frontend-prefixed variables.

Include a small source manifest, the authorized fixtures, recorded model version, known limitations and the remaining mentor decisions. Do not package credentials, HDN records or incidental runtime caches.

Final completion means a teammate can start the app, load Mr. Shah, inspect and correct facts, obtain the real model prediction, inspect recommendation sources, add the fictional comparison, see the correct changes and review the new assessment.

When reporting progress, distinguish implemented, tested with live services, tested with fixtures, and still pending. This document is a specification, not evidence that those steps have already occurred.

## Appendix A — Complete supplied Mr. Shah scenario

Source: the organizers’ heart-attack challenge text supplied by the user. This is the authorized demonstration scenario, not an HDN export. Preserve it as the baseline fixture.

### Presentation and history

Mr. Shah is a 64-year-old man admitted with shortness of breath and diaphoresis. Acute breathlessness and profuse sweating began approximately three hours before presentation while walking to his car. He reports nausea and lightheadedness but denies chest pain or pressure. Over the preceding week he has experienced increasing fatigue and exertional dyspnea.

He denies fever, cough, orthopnea, leg swelling and recent infectious symptoms. He has no known history of myocardial infarction or coronary revascularization.

Past conditions: type 2 diabetes for 15 years; CKD stage G3b with baseline creatinine 160–180 µmol/L; hypertension; dyslipidemia; peripheral arterial disease; obesity; obstructive sleep apnea on CPAP; gastroesophageal reflux disease.

No known drug allergies. He lives with his wife and is independent in daily activities. Former smoker, 30 pack-years, quit five years ago. Occasional alcohol. Father died of MI at age 58.

### Home medications

| Medication | Supplied dose and frequency |
| --- | --- |
| Perindopril | 4 mg orally daily |
| Amlodipine | 10 mg orally daily |
| Bisoprolol | 5 mg orally daily |
| Indapamide | 1.25 mg orally daily |
| Metformin | 500 mg orally twice daily |
| Empagliflozin | 10 mg orally daily |
| Semaglutide | 1 mg subcutaneously weekly |
| Insulin glargine | 24 units subcutaneously nightly |
| Atorvastatin | 40 mg orally nightly |
| Acetylsalicylic acid | 81 mg orally daily |
| Pantoprazole | 40 mg orally daily |

### Initial vital signs and examination

| Parameter | Supplied value |
| --- | --- |
| Blood pressure | 148/92 mmHg |
| Heart rate | 98 beats/min |
| Respiratory rate | 24 breaths/min |
| Temperature | 36.5 °C |
| Oxygen saturation | 94% on room air |
| Weight | 94 kg |
| BMI | 32.5 kg/m² |

Alert and oriented, diaphoretic and mildly tachypneic. Regular rhythm with normal S1/S2 and no murmurs. JVP not elevated. Mild bibasilar inspiratory crackles. Soft, non-tender abdomen. No peripheral edema. Diminished pedal pulses bilaterally.

### Initial laboratory results

| Investigation | Supplied result |
| --- | --- |
| Hemoglobin | 118 g/L |
| White blood cells | 10.8 × 10⁹/L |
| Platelets | 264 × 10⁹/L |
| Sodium | 136 mmol/L |
| Potassium | 4.8 mmol/L |
| Chloride | 103 mmol/L |
| Bicarbonate | 22 mmol/L |
| Urea | 13.8 mmol/L |
| Creatinine | 186 µmol/L |
| Estimated GFR | 34 mL/min/1.73 m² |
| Random blood glucose | 12.4 mmol/L |
| Magnesium | 0.82 mmol/L |
| Calcium | 2.28 mmol/L |
| Albumin | 38 g/L |
| ALT | 32 U/L |
| AST | 46 U/L |
| High-sensitivity troponin I | 185 ng/L |
| NT-proBNP | 1,240 ng/L |
| Lactate | 1.8 mmol/L |

### Other investigations

ECG: normal sinus rhythm at 96 beats/min, T-wave inversions and pathological Q waves, no ST-segment elevation. No previous ECG is available for comparison in the original scenario.

Chest X-ray: mild pulmonary vascular congestion, no focal consolidation or pleural effusion.

Repeat high-sensitivity troponin I at three hours: 342 ng/L.

The absolute change is a derived value of 157 ng/L; the relative increase is approximately 84.9%. If displayed, label these as calculations from the two supplied measurements. They are not independent diagnoses or automatically valid model features.

## Appendix B — Source and status notes

The supplied challenge text defines the required scenario and Step 1/Step 2 boundary. The dataset page, rubric, handbook and primary technical/clinical references are linked at their first substantive use above.

Latest team discussion notes: [Pasted markdown(2).md](https://chatgpt.com/library?file_id=libfile_fde3_f-c77c0fa4b7148191a713a1b2b5c97bbd_cec6d877d2908191b18e575d8ccd3be4&account_id=personal). These include rough paraphrases and proposals. They are context, not a clinical reference corpus.

The full feature schema, model artifact, thresholds, recommendation wording, clinical approval and live capability checks remain unresolved until the responsible teammate or reviewer supplies them. The agent should make useful implementation progress around these boundaries without presenting assumptions as completed work.

## 15. Addendum (10 December, evening): product ideas, timeline, search, BFF and user flow

Added after the sections above were written. Sections 1–14 are unchanged. Where this addendum disagrees with them, the disagreement is stated and left for the team to settle.

### 15.1 What exists now

The status line at the top is out of date. The repository now has:

- `backend/`: FastAPI with `/health`, `/predict`, `/extract`, `/update`; it also serves the UI at `/`.
- `extraction/`: Cohere fact extraction with a verbatim-quote check, and the update logic.
- `frontend/index.html`: one page with a physician view (Overview, Patient chart, Scribe, Since last visit) and a patient view.
- `heart_attack_final.ipynb`: the final 20-feature logistic model. Out-of-fold AUROC 0.871, Brier 0.040, mean predicted 5.3% against 5.3% observed. It exports `mi_model.joblib`.

`models/` is still empty. The numbers below come from `backend/tests/fixtures/mi_model_rounded.json`, so re-check them once the real file is in place.

### 15.2 Ideas and how they sit with this brief

| Idea | Status in the code | Fit with sections 1–14 |
| --- | --- | --- |
| Note to risk, with drivers and missing inputs | Built (`/extract`, `/predict`, driver list) | Must ship |
| Troponin shown as one driver | Not built: four separate rows | Presentation only; see 15.3 |
| Risk timeline (estimate after each result) | Not built: one estimate step only | Fits section 4 "Evidence and timeline"; see 15.4 |
| New information changes the assessment | `/update` built; UI wiring partial | Must ship; see the caveat in 15.5 |
| Unresolved inputs ("what would this estimate depend on") | Hard-coded text | Conflicts with sections 3 and 9 unless reframed; see 15.6 |
| Guideline-backed review items | Hard-coded cards | Must ship (section 8) |
| Evidence search with Exa | Not built | Allowed only as an on-demand action; see 15.7 |
| Patient explanation, optionally translated | Canned text | "Add after the core works"; translation needs a fluent reviewer |
| Untested-patient watchlist | Not built | Defer: needs several invented patients |

### 15.3 Show troponin as one driver

The model has four troponin terms. "Troponin measured" and "troponin repeated" carry negative weights because the level and the change carry the risk, so listed separately they read as "having a troponin lowers risk". Sum the four `log_odds` values from `/predict` into one "Troponin" row (for Mr. Shah about +1.70) and let the row expand to show the parts. This is display only; the model and its export do not change.

### 15.4 Risk timeline

**How the notebook computes it.** Troponin results are kept only if `result_available_time` is within 6 hours of presentation, then sorted by `collection_time`. The model uses the highest value (log10), whether one was measured, whether it was repeated, and the absolute difference between the log10 of the last and first values. ECG and respiratory rate are also limited to the first 6 hours.

**How the app sends it.** The frontend posts `troponin_ng_l` as an ordered list with no times. `backend/model.py` takes first, last and max from the list order, which matches the notebook as long as the order is collection order. `backend/mapping.py` sorts by parsed hours when every result has one. Nothing checks the 6-hour window; a result from hour 8 would be scored.

**What the frontend shows.** "Care so far" (`renderTimeline` in `frontend/index.html`) is a fixed list of eight steps with hard-coded times. It shows one estimate, at "3:10". The repeat troponin flips from pending to done when the scribe script reaches the nurse's line. The "+N" beside the repeat is computed against a hard-coded 185, and the "3 h 10 min of the 6 h window" bar is fixed at 53%.

**Proposed.** Score the case once per event, using only what was known by then, and plot the estimate under the existing steps:

| After | Mr. Shah's estimate (rounded fixture) |
| --- | --- |
| Arrival and triage vitals | 4% |
| 12-lead ECG | 20% |
| First troponin, 185 ng/L | 47% |
| Repeat troponin, 342 ng/L | 62% |

Implementation: give each fact an hour offset, add `POST /timeline` that takes the events and returns one `/predict` result per cumulative snapshot, and drop results past `window_hours`. Build the step list from the facts instead of the fixed array.

**Caveat to keep on screen.** The model was trained on complete six-hour records, where "no troponin" means none was done in six hours. In an early snapshot "no troponin" only means "not back yet", so early points are understated. Label them "with what was known then", and do not describe them as validated estimates at that time.

### 15.5 New information: the old-ECG update

Section 10 already says the comparison may leave the probability unchanged, and that is the right behaviour: the model has no feature for whether an ECG finding is old. Switching the T-wave and Q-wave inputs off would move Mr. Shah from 62% to about 34%, which overstates what an old ECG shows, because in the training data those findings were recorded whether or not they were new. Keep the model inputs, change the interpretation card, and if a number is wanted show it only as a labelled what-if.

### 15.6 Unresolved inputs, not "best next test"

Sections 3 and 9 defer "best next test" optimization and warn against ranking tests by feature sensitivity. The narrower version that stays inside those rules: for an input that is missing or pending, show the range the estimate covers across plausible results, labelled as model sensitivity. Example for Mr. Shah before the repeat: 47% now; about 39% if the repeat is flat (190 ng/L), about 62% if it reaches 342 ng/L. The clinician decides whether that range matters. Do not rank tests or call one "best". The hard-coded "Would most change the estimate" line in the frontend should either be computed this way or removed.

Why it is worth doing: in training, 36% of heart attacks had no troponin at all, and the model is weaker there (validation AUROC 0.77 against 0.88).

### 15.7 Evidence search with Exa

Section 8 rules out unrestricted live web search as the default path. Exa fits as an explicit "Find more evidence" action on a review item:

1. **Build the query from verified facts, not the file.** Turn the review question plus a few de-identified findings into a clinical question, for example "rising high-sensitivity troponin with chronic kidney disease and no ST elevation: interpretation". Never send the note text, name, dates or identifiers.
2. **Restrict the domains.** Allow-list guideline and journal sites (for example ccs.ca, onlinecjc.ca, ahajournals.org, acc.org, escardio.org, pmc.ncbi.nlm.nih.gov).
3. **Rerank with Cohere** against the same question, keep the top few passages, and store URL, title, date and the quoted passage.
4. **Show results as "External, not reviewed"**, visually separate from the reviewed guideline set. A clinician can pin one to a review item; nothing from search becomes a recommendation by itself.
5. **Cache per case revision** and keep the server-side key in `.env`. If the search fails, the reviewed set still works.

The Exa request shape and SDK calls should be taken from Exa's current documentation; they are not verified here.

### 15.8 Two audiences: backend-for-frontend (BFF)

If the product is a workspace for physicians plus an app for patients, give each its own API surface over shared services. For the hackathon this is two FastAPI routers in the one process, not two deployments.

| Layer | Contents |
| --- | --- |
| Shared core | Case store and revisions, extraction, model adapter, guideline retrieval, message store |
| `/clinician/*` | One call returns the workspace: facts with sources, estimate, drivers, timeline, review items, patient messages, review status. Mutations: confirm facts, add information, what-if, approve, reply |
| `/patient/*` | Returns only the clinician-approved explanation for the current revision, next steps and replies. Accepts questions and symptom updates |

Rules the patient surface enforces on the server, not in the page:

- **No model internals:** no probability, no contributions and no unapproved text. Today the patient view lives in the same page and could read `/predict` directly.
- **Approved revisions only:** if the assessment changes, the patient sees the last approved version until the new one is approved.
- **Urgent symptoms:** a symptom update that matches red-flag wording returns "seek care now" immediately and is flagged urgent in the clinician inbox. The inbox is never the safety path.

The existing `/predict`, `/extract` and `/update` routes can stay as the core that both routers call.

### 15.9 User flow

**Physician.** One primary action per state, so the next step is never ambiguous.

| State | What they see | Actions |
| --- | --- | --- |
| New case | Note, with proposed facts beside their quotes | Correct a value or unit; confirm all |
| Assessed | Estimate against the base rate, drivers, what is missing, timeline | Open a source; open a driver; run a what-if (never saved) |
| Unresolved | Inputs that are missing or pending, with the range each covers | Mark as ordered, or dismiss with a reason |
| Review | Two to four review items, each with patient facts and a guideline passage | Accept, edit or reject; find more evidence |
| Updated | What changed and why, old and new side by side | Confirm the change; re-approve |
| Approved | Patient explanation draft | Edit; choose language; share with patient; copy to the chart note |
| Inbox | Patient questions and symptom updates, urgent first | Reply; add to chart as new information |

**Patient.**

| State | What they see | Actions |
| --- | --- | --- |
| Waiting | "Your team is reviewing your results" | Ask a question; report a symptom |
| Shared | Plain-language summary, what happens next, who approved it and when | Change language; ask a question; save questions for the doctor |
| Symptom reported | Immediate guidance for red-flag symptoms, confirmation it reached the team | Call for help; add detail |

**Design rules.**

- The number never appears alone: always with the base rate, the drivers and what is missing.
- Every fact, driver and timeline step opens its source in the note (already built as click-to-source).
- Missing is shown as unknown, in its own style, never as normal.
- A what-if is visibly different from the chart and resets in one click.
- After any change, the changed cards are highlighted and the old approval is marked stale.

### 15.10 Two cautions for the pitch

1. **Women.** The model gives men higher risk (odds ratio about 1.5). With Mr. Shah's findings and sex set to female, the estimate is about 52% instead of 62%. Do not claim the tool corrects under-diagnosis in women. The defensible claim is that it scores from troponin and ECG, not from whether the patient reports chest pain. Performance by sex has not been checked.
2. **Negation.** Mr. Shah's note says "denies fever, cough" and "no known history of … coronary revascularization". The training regexes would turn both into positive flags if run on the raw note. The extractor has to mark denied findings as absent, and the mapper must only use facts with status "present". Check this on his note before every rehearsal, because a wrong flag changes the number on screen.
