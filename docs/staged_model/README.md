# Staged model

The same logistic model refit at several times after arrival, each using only what is known by then. The last stage is the six-hour model (`../six-hour_model/`), so this extends the submission and does not replace it. Notebook: `heart_attack_final.ipynb`, section 4b. Folder `v1` is the first Health Data Nexus run (aggregate results only).

## v1 design and results

v1 used three stages: arrival (0 h), first results (1.5 h), six hours. Out-of-fold on 12,000 encounters, 637 with MI (5.3%).

| Stage | AUROC (95% interval) | Brier | Share of MI in top 10% of scores | Mr. Shah |
|---|---|---|---|---|
| Arrival | 0.726 (0.704 to 0.745) | 0.0483 | 32% | 0.222 |
| First results, 1.5 h | 0.806 (0.788 to 0.824) | 0.0436 | 46% | 0.650 |
| Six hours | 0.871 (0.857 to 0.883) | 0.0400 | 55% | 0.616 |

The six-hour model given early data:

| Used at | AUROC | Mean predicted (observed 5.3%) | Mr. Shah |
|---|---|---|---|
| Arrival | 0.731 | 1.2% | 0.038 |
| 1.5 h | 0.810 | 3.4% | 0.474 |

## How to read it

- **Each stage adds real accuracy.** AUROC rises by 0.08 from arrival to 1.5 h and by 0.06 from 1.5 h to six hours; both intervals exclude zero.
- **The six-hour model ranks patients just as well early, but its numbers are wrong.** At arrival it predicts 1.2% on average when 5.3% have an MI, because it reads "no test yet" as "no test needed". The stage models are calibrated (mean predicted 5.3% at every stage). The case for staging is calibration, not ranking.
- **Arrival alone is weak.** History and symptoms give 0.73, and half of the patients with MI score below 7% at arrival. It supports ordering tests, not ruling anyone out.
- **Mr. Shah:** 22% at arrival (four times the base rate, from age, sex, kidney disease, sweating and breathing rate) against 3.8% from the six-hour model. His score is 65% at 1.5 h and 62% at six hours. These come from different models, so the small drop is not evidence against him; at 1.5 h a troponin result this high this early is rare and weighs heavily.

## What v1 showed about the design

- **1.5 h is too early to be called "first results".** By 1.5 h only 9% of encounters have a troponin result (median 1.9 h; 35% by 3 h; 64% never have one). The ECG is done for 73% by 1.5 h and 90% by 2 h.
- **The triage allowance catches little.** Only 30% have a respiratory rate within 0.5 h (median 0.8 h).
- **A few ECGs are time-stamped at or before arrival (0.2%)**, which let ECG columns into the v1 arrival model.
- **At arrival the features cut in section 2 help:** AUROC +0.011 (0.003 to 0.018) with dyspnea, exertional onset, diabetes and dyslipidemia restored.

## v2 design and results

Four stages: arrival (0 h), ECG and vitals (1.5 h), first troponin (3 h), six hours. The arrival model has no test columns and uses the restored features. Mr. Shah is scored with no tests, then ECG only, then one troponin of 185 ng/L, then the full record. Out-of-fold on the same 12,000 encounters.

| Stage | Features | AUROC (95% interval) | Brier | Share of MI in top 10% of scores | Mr. Shah | Six-hour model given the same data: mean predicted (observed 5.3%) / Mr. Shah |
|---|---|---|---|---|---|---|
| Arrival | 15 | 0.737 (0.717 to 0.755) | 0.0481 | 31% | 0.357 | 1.2% / 0.038 |
| ECG and vitals, 1.5 h | 18 | 0.806 (0.788 to 0.824) | 0.0436 | 46% | 0.380 | 3.4% / 0.201 |
| First troponin, 3 h | 20 | 0.853 (0.838 to 0.866) | 0.0415 | 52% | 0.556 | 4.7% / 0.474 |
| Six hours | 20 | 0.871 (0.857 to 0.883) | 0.0400 | 55% | 0.616 | (same model) |

- Every step is a real gain: AUROC +0.070, +0.046 and +0.018, all intervals above zero.
- Mr. Shah now rises at every stage: 36%, 38%, 56%, 62%. With the six-hour model used early he would read 4%, 20%, 47%, 62%.
- The staged models matter most early. By 3 h the six-hour model is nearly calibrated (4.7% against 5.3%) and ranks as well; at arrival it is four times too low.
- The six-hour model was fit on these same rows, so its ranking in the right-hand comparison is slightly flattered. Its calibration gap is the finding.

## Limits

- Admission reasons and the complaint text have no time stamp and are treated as known at arrival.
- After arrival, "no troponin result yet" still partly reflects a decision not to test.
- The stage models are not exported (`STAGE_EXPORT = False`); the app scores with the six-hour model only.
