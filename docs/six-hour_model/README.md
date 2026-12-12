# Six-hour model

The challenge submission uses one logistic model fit on information recorded in the first six hours after arrival. The retained reports cover v2 and v4 through v7. The challenge model was frozen at v6. The v1 and v3 exports contained sampled note text and were excluded from this repository.

## What it is

- 20 features: age, sex, comorbidity count, kidney disease, heart failure, prior ischemic heart disease, five troponin features, five ECG features, four symptoms, first respiratory rate.
- Median imputation, standard scaling, logistic regression (`C=1.0`), fit on train plus validation (12,000 encounters, 637 with MI, 5.3%).
- Notebook: `heart_attack_final.ipynb`, sections 1 to 4. Exports: `mi_model.joblib`, `mi_model.json`, `mi_model_core.joblib`.

## Results (v6, out-of-fold on train plus validation)

| Measure | Value |
|---|---|
| AUROC | 0.8712 (0.8567 to 0.8838) |
| Brier score | 0.0400 |
| Calibration slope, intercept | 0.969, -0.072 |
| Fit on train only, scored on validation: AUROC | 0.8603 |
| Mr. Shah | 0.616, 90% bootstrap interval 0.487 to 0.726 |

## How to read it

- The probability is calibrated for a patient whose six-hour record is complete. Scores of 0.50 and above had an observed MI rate of 63% (n=236).
- "No troponin measured" lowers the score, because in the data it means a clinician chose not to test. This is why the model reads too low at intake: see `../staged_model/`.
- Section 2b tested interactions, timing features and calendar drift. None cleared the bar, so the model was not changed.
- The test set was not read before final evaluation.
