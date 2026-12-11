# CODEX BUILD MANDATE — FINAL HACKATHON PRODUCT EXPERIENCE

You are the lead product engineer, interaction designer, and QA owner for the FINAL frontend experience of our Canada–India AI Hackathon entry. Execute this end-to-end, not merely a design proposal. Read this brief fully before coding. The product should feel like a premium, coherent, living clinical instrument rather than a dashboard website.

## 0. Context and non-negotiable priorities

The challenge is **Predicting in-hospital heart attacks**. Step 1: train a real statistical/ML classifier in the protected Health Data Nexus (HDN) environment to estimate MI within the first six hours of hospital presentation. Step 2: create a useful Cohere-powered interface around the exported model. The official demo must use the supplied synthetic hospital admission note for **Mr. Shah** and show an actual model probability (if the approved artifact is available) and how a physician uses the tool for informed next steps in testing/treatment. The team has built a FastAPI application with a static JavaScript frontend, model scoring, clinical fact extraction, Cohere voice, guideline retrieval, confirmed case updates, an evidence-linked assessment engine, handover, and a replayable evaluation harness. DO NOT throw away this backend or re-implement it as a fake demo. Verify current state rather than trusting historical reports.

THE REAL CLINICIAN INSIGHT FROM MENTORS: when they open a case they want the **estimated percentage first**, then a **very short explanation of why**. Everything else should be one gesture, tap, swipe, or spoken interaction away. Show AI through behavior, not chatbot chrome. The physician stays in control.

OFFICIAL RUBRIC (four categories, 5 points each):
1. **Clinical impact** — clear value to a pressing problem. Make the next-step clinical review usable, not vague marketing language.
2. **Prediction quality** — sound ML, calibration/discrimination, no leakage. UI cannot make an invalid model sound valid or fabricate a percentage.
3. **Use of Cohere** — cohesive multi-feature, genuinely useful agent workflow. Voice, extraction, grounded review, retrieval and updates should visibly work together.
4. **Creativity, originality and ambition** — distinctive product interaction, substantive implementation and iteration. We want an experience judges remember.

Clinical requirements: confirmed patient facts vs inferred interpretations vs guideline support are distinct; case changes require review/Apply; conflicting or withdrawn observations preserve history; only the approved model calculates probabilities; a contextual update may change clinical interpretation WITHOUT changing the model score. No autonomous treatment orders. Highlight uncertainty and clinician-review status.

## 1. NEW REPOSITORY — isolate the rebuild completely

**Original repo:** https://github.com/ammiellewb/ai-hackathon

The user explicitly wants this final experience in a **NEW, separate repo**, not a branch of the original. Protect the team's ongoing work. Do NOT force-push, reset, delete, or modify the original repo. Do not assume origin/main contains every important feature.

Before copying/building:
- LOCATE AND READ the **official Heart Attack Challenge Document (problem statement 2)**, the **revised 20-point Judging Rubric**, and the updated Cohere student handbook from the source repo or supplied files. If a file is missing locally, report it and use the exact task/rubric constraints reproduced in this mandate; do not invent missing requirements. Verify the exact Mr. Shah note and official time windows from the source.
- Inspect local checkout, `git status`, remotes, branch graph, recent commits, active PRs if available, and the current merged `origin/main`.
- Specifically locate/integrate the complete voice and evidence-linked assessment work on `ani-improvements` (last reported commits include `ced6cf5`, `0cd351b`, `c6401f7`, but check actual history), and Mahek's UI work on `ui-v3` IF it has not already merged into main. Inspect other branches only for relevant completed work. Resolve changes intelligently; no blind combine-all merging.
- Confirm backend routes and exact model contract from the code rather than relying on a previous chat. Inspect running local services and production tests.
- Take a clean reproducible source snapshot. Create a new sibling folder, separate git repository, e.g. `mi-clinical-experience` (if an equivalent destination already exists, avoid overwriting). Retain useful version history if safe; remove the old `origin` and point new `origin` to a newly created **private** GitHub repository under the authenticated account. You may use `gh repo create` if installed/authenticated. If GitHub creation is unavailable, fully implement locally with a ready-to-push repository and report the exact blocker; do not block UI work.
- Keep original as a separate `upstream` remote if useful for later fixes, without automatic merges.
- Use a `.gitignore` and a checked-in `.env.example`. Do **not** copy or commit `.env`, secrets, recordings, protected patient data, generated raw traces or HDN data. Preserve locally usable credential configuration securely and verify it without printing keys.
- Add `SOURCE_BASELINE.md` documenting source commit IDs, branch inclusions and known pending integrations. Preserve author attribution where appropriate.
- New repo must run locally on Windows and remain fully independent of updates to the old repo.

## 2. PRODUCT NORTH STAR

One sentence: **"See the risk. Understand why. Explore anything. Speak naturally. Trust every change."**

This is not a conventional sidebar + KPI cards + chat pane. Design it as ONE continuous, spacious, highly intentional clinical OBJECT/instrument on a calm canvas. Inspiration: ChatGPT voice mode's animated conversational presence, the restraint/typography of OpenAI, the editorial warmth of Anthropic/Claude, and beautifully engineered native apps. Do not clone any brand UI or artwork. Own the visual language.

The patient and clinical percentage are always the anchor. On opening Mr. Shah:
- Primary hero: **actual heart-attack probability (%)** from the approved predictor, or honest **"Prediction unavailable"** if missing. Most prominent numeral on the screen, ample whitespace, controlled typography, not a gimmicky gauge.
- Immediately below: 1–2 short lines summarizing **real model drivers** (from model outputs/attributions, not hallucinated LLM narrative), plus the most important qualification/missing input. Use plain language and indicate model window/availability clearly.
- One next-step review action, clearly marked **for physician review**, with source access.
- A living, tactile spatial composition: the central risk object subtly breathes or responds to user input while preserving text legibility. Detailed data are progressively disclosed.
- Accessible patient switcher/identity and case revision/status. Never mix case data when switching patients.

PROGRESSIVE DISCLOSURE (do not overload initial view):
- Tap/click the risk explanation => model feature contributions, imputations and relevant limitations, calibrated score provenance if available.
- Swipe or tab to a temporal evidence view => actual troponin series, ECG findings, units/timestamps, source passages. No fabricated chart data.
- Tap review => clinician-review questions, guideline citations, confirmed vs proposed recommendations.
- Voice orb/control => record, transcribe, interpret, navigate, ask, propose and confirm changes, all on the same case.
- An unobtrusive history/"what changed" view => revisions and evidence-linked assessment diff. Assessment items awaiting review stay visibly marked until refreshed.
- Evaluation and performance tools => tucked behind an unobtrusive **developer/demo** affordance; NEVER interfere with clinical flow. Use actual test results, clearly labelled as offline, live, held-out or unavailable.

## 3. VISUAL SYSTEM — physical presence, not dashboard slop

Design principles:
- Large calm surfaces, precise alignment, beautiful typography, tactile depth from spacing/borders/solid color layering, ample negative space, clear reading hierarchy.
- **NO gradients** (including gradient backgrounds, gradient text, gradient blobs). No neon cyberpunk, purple AI glows, glassmorphism, stock medical imagery, random badges, excessive shadows or generic 3-column admin dashboard.
- Stable SOLID color palette: warm near-white `#F5F3EE` base, ink `#1F2724`, muted surface `#E8E9E3`, cobalt `#315FA8` interactive emphasis, clinical teal `#227C6D` confirmed/success, terracotta `#B65D4A` caution, muted `#66716D`. These are INITIAL tokens only; tune visually, document any changes. Risk should never be conveyed by color alone. Check contrast.
- High-quality type using available/licensed/system fonts only. No external paid font dependencies. Fluid type scale with large tabular numeric percentage.
- The flagship **voice presence** should be a distinctly original sculptural ORB / breathing object: subtle animated concentric geometry or procedural vector/canvas layers in SOLID colors. It morphs in response to actual input amplitude and activity states, not decorative fake speech or copied ChatGPT artwork. Microphone waveform must represent real amplitude when recording; don't pretend to listen when off. Idle motion must be low-energy and subtle, ideally no large motion surrounding risk text.
- Continuous sense of life: soft, slow breathing motion in ONE ambient element; spring-based transitions between views; elegant staggered reveal on actual new data; restrained press/tap feedback; tiny content-driven microanimations. No constant twitching cards, spinning rings, flashing warnings, moving numerals, distracting charts, or unnecessary motion. The object should feel alive **without sacrificing stability**.
- Honor `prefers-reduced-motion`: stop loops, no parallax, immediate logical transitions. Pause offscreen animation, stop on inactive tabs where possible. Target 60fps at laptop resolution; no memory leaks or runaway CPU.
- Keyboard, touch, mouse, and voice all first-class. Visible focus rings, semantic controls and no swipe-only critical action. Mobile/tablet works, primary demo target likely a laptop at 1366x768 or 1440x900.
- Never hide essential alert/review status behind animation. Handle loading, pending, unavailable, stale, failed, and success states gracefully.

PRIMARY INTERACTION: an immersive single-screen opening **Risk View** and revealable panels/surfaces. Make a recognizably distinct product, not a collection of generic React/Tailwind cards. Choose a layout solution after inspecting the app and render screenshots—not before.

## 4. BACKEND CONTRACT — ZERO REGRESSION

Backend remains intact, tested, and real. Keep FastAPI and existing production services unless a change is required for a real bug. A frontend replacement may be necessary; don't break existing APIs or replace functioning logic with client-side fixtures.

Verify and preserve end-to-end:
- Current patient, chart/fact extraction, confirmation and model scoring (`/extract`, `/predict`, actual route definitions may differ).
- Numerical prediction only through exported approved model, with correct feature/window mapping, unit checking, missingness, calibration and artifact provenance. Until approved model exists show `Unavailable`, NEVER fixture score, invented interval, or unsupported threshold. Don't turn the first-six-hour classification into a validated arrival-time forecast.
- Physican voice: real browser mic -> supported audio/WAV conversion -> Cohere Transcribe -> route via Command A+ by default; North Experimental remains an evaluated opt-in path (do not randomly switch default).
- Bounded voice intents: navigate / ask grounded question / propose update / clarify; questions/hypotheticals never alter confirmed clinical facts. Correct handling of numbers, units, negation, timestamps, duplicates and ambiguous corrections.
- One authoritative patient case state with revision guards; reviewable proposal and explicit Apply; no stale async results and no cross-patient writes.
- Existing `/update`, `/evidence/search`, `/review/draft`, `/assessment/refresh`, model, handover, and correction/retraction paths as available in actual source. Clinical recommendations remain draft/reviewable and source-linked.
- Assessment provenance: observations vs deterministic calculations vs LLM interpretations; evidence dependencies; immediate invalidation on confirmed change; revision-safe refresh; preserved correction history; graceful failure states and clear 'awaiting review'.
- Example fictional wrong-encounter 342 ng/L troponin withdrawal preserves 185 ng/L result, retracts unsupported +157 ng/L rise, and revises the assessment without inventing lower risk or MI exclusion.
- Evaluator & replay console, comparison output, and tests remain available. Keep clinical and developer experiences distinct.
- Strict data boundary: use **only provided synthetic Mr. Shah case and explicitly fictional updates** outside HDN. No patient-level HDN records leave HDN or enter Cohere, GitHub, Exa or browser logs. Do not include real personal identifiers in external search queries.

If an existing bug makes visuals and backend disagree, fix the integration and add a regression test. DO NOT fake state in the frontend to make the demo beautiful.

## 5. KEY MOMENTS — LIVE PRODUCT STORY

The full product MUST support these real interactions through one seamless experience:

**Moment A: Open the patient.** The main surface shows actual probability, 1–2 line real driver summary, and one review-focused recommendation. If scoring absent, clearly say unavailable and still allow the rest of the workflow.

**Moment B: Show what the percentage means.** Tap the primary risk object: reveal feature contributions, missingness and source references with precise language; tap back, return smoothly to minimal view.

**Moment C: Say "Show me his troponin trend."** Voice object reacts to recording and processing, real transcript appears, focus transitions to time plot; chart values and units match confirmed case. No mutation.

**Moment D: Say "Could his kidney disease explain these troponin results?"** Produce real source-linked, clinically qualified draft for clinician review; open cited guideline span. No mutation.

**Moment E: Say "We retrieved an old ECG from twelve months ago. The same T-wave inversions and Q waves were already present."** Present exact factual update, physician confirms, update affected interpretation and preserve unrelated facts; score only changes if actual model inputs change.

**Moment F: dramatic evidence correction, explicitly fictional.** "Withdraw the 342 ng/L three-hour troponin result; it was filed under the wrong encounter." Show proposed retraction, require Apply, immediately mark downstream assessment pending, then refresh. Preserve history and 185 ng/L, invalidate +157 rise. Let the audience see **WHY this changed**, not just a new paragraph.

**Moment G: technical credibility.** Developer/demo surface opens a REAL recorded execution trace and (if integrated) Command vs North evaluation. Do not claim medical validation from small scenario suites. Clearly distinguish recorded replay vs live run.

A good 90-second clinical demo should not depend on switching between 5 unrelated tabs. Main 5-minute experience can expose deeper detail on demand. No auto-start microphone; require user gesture.

## 6. IMPLEMENTATION AND SOURCE REVIEW

Start by producing a concise system map:
- Repo source history/which workstreams integrated.
- Which UI structure and dependencies currently exist.
- API/service contracts, patient state ownership, model-availability path.
- Current test commands and actual baseline results.
- Which client pieces to keep, replace or rewrite.

Then implement autonomously. You are explicitly authorized to rebuild the ENTIRE frontend from scratch if it improves coherence and quality, while preserving tested backend behavior. You may introduce an appropriate frontend framework if justified, but avoid complexity that jeopardizes the deadline. A clean lightweight single-page architecture is acceptable; no mandatory Next.js or bundler if not needed. One state model and one source of truth.

Use semantic UI state for `idle`, `listening`, `transcribing`, `interpreting`, `proposed`, `applying`, `refreshing`, `ready`, `unavailable`, `error`; pending actions must be cancelable or bounded. Prevent double submits and stale responses. Preserve editable transcripts and typed fallback.

If you make an architectural departure from the existing frontend, document rationale, migration, test updates and rollback path. Prefer readable components and tokens over monstrous single files.

## 7. VISUAL SELF-IMPROVEMENT LOOP — ACTUAL SCREENSHOTS

Don't stop after the first implementation. **Run the application and inspect screenshots of the REAL interface.** Do not report visual QA based on HTML source alone.

Set up Playwright or the repo's existing browser automation. Use standard desktop 1440x900, laptop 1366x768, mobile 390x844, and (if possible) tablet 834x1112. Capture states for:
- Fresh Mr. Shah minimal risk view (model ready or honest unavailable).
- Explanation expanded.
- Voice idle / listening / transcribing / transcript.
- Clinical question answer and open citation.
- Proposed correction before Apply.
- After Apply with revision diff/awaiting review.
- Error/pending/unavailable.
- Reduced-motion mode.

Create visual quality checklist and audit every screenshot for:
1. Does it look like ONE purpose-built product, NOT a web dashboard?
2. Is percentage the first thing the physician sees (when actual model is ready)?
3. Is the 1–2 line "why" immediately legible and defensible?
4. Can every secondary detail be found within 1–2 interactions?
5. Does the orb feel alive while idle, and react truthfully to recording?
6. Do colors stay flat, calm and consistent? Any accidental gradients/AI slop?
7. Are critical actions and status clear at all viewports?
8. Are text, citations, chart labels and overlays unclipped?
9. Does everything agree with backend case state, including after corrections?
10. Does reduced motion work and does animation stop when appropriate?

**Iterate at least 3 purposeful visual passes** if tools allow; each pass: screenshot -> inspect -> name 3 concrete visual or interaction defects -> fix -> retest -> screenshot. Continue beyond that if important defects remain and time permits. Prioritize critical UX and functional defects over ornamental polish. Do not endlessly restyle an already working product while leaving real model integration incomplete.

If headless browser automation is blocked, do not bypass approvals. Use available manual/browser screenshot methods; report limitations precisely. Never claim you inspected screenshots you couldn't see. Save before/after screenshot references to `docs/ui-review/` when safe (do not embed secrets or private content).

Optional: user-test the five key gestures with a teammate; use observed feedback rather than aesthetic guesswork. Avoid copying literal OpenAI/Anthropic UI assets.

## 8. TESTING / PERFORMANCE / RELEASE GATES

Before final delivery:
- Current backend and voice/evaluation regression suites all pass; failing tests are investigated rather than deleted.
- Integration tests covering actual chart -> model scoring -> voice -> confirmed state revision -> assessment refresh -> citation/handover; tested with authorized fictional cases only.
- Confirm no invented percentages, chart observations, clinical references, or fake provider success.
- Confirm no state bleed across patients, stale response effects, duplicate commits, or partially applied update.
- Confirm actual live transcription and reasoning on demo machine if credentials allow. Do not claim browser mic tested unless physically tested; user earlier tested a version and changes may require retest.
- Confirm time to interactive and animations are reasonable; actual measurement of stop-to-transcript and stop-to-completed-action when possible, with sample count. Distinguish measured vs target.
- Confirm dark / light? **Only implement a secondary theme if it improves product and is stable. Do not add theme complexity for its own sake.**
- Confirm keyboard navigation, focus, contrast, touch and reduced motion.
- Confirm Git clean of secrets, no protected patient records, and new repo separate from source. Use private repo by default. Don't publish publicly without explicit approval.

Given the official event presentation is Friday Dec 11 at 2 PM, submission around 1 PM, optimize for deliverable completeness and demo stability. If deadlines are near, freeze new features, preserve working end-to-end paths, and polish only critical issues. Do not sacrifice the actual prediction or official submission to visual perfection.

## 9. REQUIRED FINAL HANDOFF

Finish with:
1. **New repo path and GitHub URL**, source commits/branches integrated, new branch/commit, whether pushed and visibility.
2. **Working URL and run commands** for Windows.
3. **Before and after screenshots** at desktop and mobile, plus 3 iterations with changes made.
4. **Architecture summary** identifying case state, predictor, assessment/evidence, voice pipeline, and UI presentation.
5. **What is LIVE, what is recorded replay, what is mocked, and what is unavailable**. Do not label fixtures as actual clinical predictions.
6. **Tests and actual results**, including any model artifact and evaluation status.
7. **A crisp 90-second judging demo script** using the new experience.
8. **Remaining limitations / release blockers**, ranked, with no invented completion claims.

Implement and iterate. You can make sensible design decisions without checking with me for every choice. Keep my original team repo untouched and preserve the working clinical engine. No placeholder UI, no AI-themed visual clutter, no fabricated clinical values. Make this feel like a polished product with deep engineering underneath.
