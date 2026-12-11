"""Write models/mi_model.json: a PLACEHOLDER with the same dict layout as the notebook's export (section 4).

It lets the app show scores, intervals and the settings reference group before the real file is released from
Health Data Nexus. Nothing here is patient data:
  - weights, means and sds are the 3-decimal values printed in the notebook output (the same ones as
    backend/tests/fixtures/mi_model_rounded.json), so probabilities are close to the real model's but not equal;
  - training counts, metrics and calibration bands are the aggregate numbers printed by the v6 run;
  - the bootstrap section is SIMULATED (random noise around the rounded weights), sized so Mr. Shah's 90% interval
    is about as wide as the real one. It is not the real refits.

The backend prefers models/mi_model.joblib over models/mi_model.json, so copying the real joblib in replaces this
without any other change. Run:  python models/make_placeholder_model.py
"""
import json
import math
import random
from pathlib import Path

HERE = Path(__file__).parent
base = json.loads((HERE.parent / "backend" / "tests" / "fixtures" / "mi_model_rounded.json").read_text(encoding="utf-8"))
F = base["features"]
NOTE = "PLACEHOLDER, not the exported model: rounded weights and a simulated bootstrap. Replace with mi_model.joblib."

m = {"_note": NOTE, "model": "logistic_regression", "target": "myocardial_infarction", "window_hours": 6.0,
     "features": F, **{k: base[k] for k in ("impute_median", "scale_mean", "scale_sd", "weight", "intercept")},
     "definitions": {"troponin_unit": "ng/L", "trop_log": "log10(max(value, 0.1)); 0 when troponin not measured",
                     "trop_abs_log_change": "abs(log10(last) - log10(first)); 0 when fewer than two results"},
     "training": {"status": "PLACEHOLDER (rounded weights, simulated bootstrap)", "n": 12000, "mi": 637, "fit_on": "train + validation",
                  "oof_auroc": 0.8712, "oof_brier": 0.0400}}

# calibration bands printed by the v6 run (aggregates)
m["calibration_bands"] = [dict(zip(("from", "to", "n", "mean_predicted", "observed_rate", "observed_lo", "observed_hi"), r)) for r in [
    (0.00, 0.02, 6001, 0.0116, 0.0062, 0.0045, 0.0085), (0.02, 0.05, 3590, 0.0307, 0.0359, 0.0303, 0.0425),
    (0.05, 0.10, 1159, 0.0697, 0.0958, 0.0801, 0.1141), (0.10, 0.20, 596, 0.1391, 0.1560, 0.1291, 0.1874),
    (0.20, 0.50, 418, 0.3113, 0.2847, 0.2435, 0.3298), (0.50, 1.00, 236, 0.6951, 0.6271, 0.5638, 0.6863)]]

# Simulated bootstrap, in the notebook's layout: intercept and per-feature coefficients on raw feature values.
B, NOISE = 500, 0.037            # NOISE is the sd added to each standardized weight; tuned to Mr. Shah's real interval width
rng = random.Random(0)
boot = {"intercept": [], "coef": {k: [] for k in F}}
for _ in range(B):
    w = {k: m["weight"][k] + rng.gauss(0, NOISE) for k in F}
    b0 = m["intercept"] + rng.gauss(0, NOISE)
    for k in F:
        boot["coef"][k].append(w[k] / m["scale_sd"][k])
    boot["intercept"].append(b0 - sum(w[k] * m["scale_mean"][k] / m["scale_sd"][k] for k in F))
m["bootstrap"] = boot

(HERE / "mi_model.json").write_text(json.dumps(m), encoding="utf-8")
print("wrote models/mi_model.json (%d bytes) - placeholder" % (HERE / "mi_model.json").stat().st_size)
