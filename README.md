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

- [`heart_attack_eda_v2.ipynb`](heart_attack_eda_v2.ipynb) — schema-specific exploratory analysis and model comparisons.
- [`heart_attack_eda.ipynb`](heart_attack_eda.ipynb) — earlier exploratory notebook.
- [`docs/data_dictionary.md`](docs/data_dictionary.md) — challenge dataset tables, fields, and usage notes.
- [`docs/v2/v2.md`](docs/v2/v2.md) — rendered analysis results and model evaluation.
- [`heart-attack-challenge.pdf`](heart-attack-challenge.pdf) — challenge brief.

## Exploring the analysis

The notebooks expect the authorized Health Data Nexus dataset to be mounted in the approved research environment. The v2 notebook looks for the data under `/gcs`, `~/gcs`, or `gcs`; alternatively, set `HDN_ROOT` to the mounted data root before opening the notebook. The data root should contain the train and validation partitions, including `train/encounters.csv` and `validation/encounters.csv`.

No challenge dataset is included in this repository. Access it through [Health Data Nexus](https://healthdatanexus.ai/content/gemmi/1.0.0/) and follow the event's data-access terms.

## Responsible use

This project is for hackathon research and demonstration only. It is not intended to diagnose, rule out, or treat a heart attack, and must not be used to make real patient-care decisions. Any future clinical use would require appropriate clinical validation, safety review, and oversight.

The dataset is synthetic and subject to the Health Data Nexus hackathon terms. Do not attempt to identify individuals, link the data with other datasets, or share or retain the dataset outside the permitted terms.
