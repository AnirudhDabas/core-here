# Patient and nursing views

Open an encounter in Dil. Use **Physician workspace** (the Dil menu on a phone), then choose **Patient view** or **Nurse view**. Each opens a new tab for that encounter. To rehearse with Shah, confirm the admission findings in the physician tab and watch the other two tabs update.

## Design decisions

| Evidence reviewed | Decision in Dil |
|---|---|
| The organizer’s Heart Attack Challenge asks how patients or physicians can use the estimate and understand next steps. The revised rubric scores clinical impact and the quality of the actual prediction. | Each audience sees the same chart revision. The patient gets a conversation guide. The nurse gets bedside observations and a handoff draft. Physician scoring, evidence retrieval and confirmed edits remain in the clinical workspace. |
| The CDC Clear Communication Index emphasizes one main message, everyday language and a clear action. | The patient sees one sentence about the available samples, then an optional list of values. The bedside call-bell instruction is visible without opening the numbers. [CDC Clear Communication Index](https://www.cdc.gov/ccindex/index.html) |
| MedlinePlus explains that troponin indicates heart muscle injury, that other conditions can raise it and that interpretation can require repeat measurements. An ECG records the heart’s electrical activity. | The guide describes the direction between documented samples. It gives a different explanation when only one result remains. The patient can expand definitions and read the source. [Troponin](https://medlineplus.gov/lab-tests/troponin-test/) · [ECG](https://medlineplus.gov/lab-tests/electrocardiogram/) |
| MedlinePlus encourages patients to make a list of questions and concerns before talking with the clinician. | A patient can select questions, add one in their own words and show the list at the bedside. The list lasts for the open tab. [Talking With Your Doctor](https://medlineplus.gov/talkingwithyourdoctor.html) |
| The Institute for Healthcare Improvement describes SBAR as a structure for communicating a situation, its background, an assessment and the action being requested. | The handoff cites active measurements by time, identifies charted history and lets the nurse add a bedside assessment and write the request. The copy action becomes available when the nurse enters a request on the confirmed revision. [IHI SBAR tool](https://www.ihi.org/library/tools/sbar-tool-situation-background-assessment-recommendation) |

[Patient screen](ui-review/care-views/patient-desktop.png) · [Nursing observations](ui-review/care-views/nurse-desktop.png) · [Handoff draft](ui-review/care-views/nurse-handoff.png)

## Data and workflow

Both views read the same browser case store as the physician workspace and use its existing first-six-hour troponin filter. They update when a physician tab saves a revision. A chart change clears the nursing request so an earlier draft cannot be copied against a later revision. Source quotations on the nursing sheet are available by opening the relevant finding. Unconfirmed extracted findings are identified on that sheet. Patient values and handoff preparation require confirmation. A patient estimate additionally requires an approved model matching the current artifact and chart revision. The illustrative model is available in the physician workspace.

The tabs are presentation modes for the synthetic local demo. They share storage within a browser profile and origin. Clinical deployments would need authenticated patient and staff identities, server-enforced encounter access and a delivery workflow for messages. Copying a handoff uses the browser clipboard. Patient questions stay on screen for discussion.

## Verify

Run `python docs/ui-review/care_views.py` against the local development preview. The browser check opens the views from the clinical workspace, confirms Shah, prepares questions, copies a handoff and applies a synthetic storage update to check how both views handle a withdrawn measurement. It checks mobile layout, cross-tab refresh and an unknown encounter ID. Set `CARE_LIVE_UPDATE=1` to exercise a real typed copilot request and clinician-confirmed withdrawal instead of injecting the storage update. Automated checks establish prototype behavior. Patient comprehension, nurse usability and time saved require observed sessions with the intended users.
