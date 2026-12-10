
Code



 Execute


Python 3 (ipykernel) (Local) (Local) (Local)

import os, re, glob, json, warnings
import numpy as np, pandas as pd
import matplotlib.pyplot as plt
from sklearn.base import clone
from sklearn.calibration import calibration_curve
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
warnings.filterwarnings("ignore")
pd.set_option("display.max_columns", 200, "display.max_rows", 300, "display.width", 250)
​
ROOT = os.environ.get("HDN_ROOT") or next(p for p in ["/gcs", "/GCS", os.path.expanduser("~/gcs"), "gcs"] if os.path.isdir(p))
DATA = os.path.dirname(os.path.dirname(glob.glob(os.path.join(ROOT, "**", "train", "encounters.csv"), recursive=True)[0]))
IDS = {"encounter_num": str, "lab_id": str, "order_id": str}
MAX_HOURS = 6.0
​
def read(split, name, dates=()):
    df = pd.read_csv(os.path.join(DATA, split, name + ".csv"), dtype=IDS)
    for c in dates:
        df[c] = pd.to_datetime(df[c], utc=True, errors="coerce")
    return df
​
def load_split(split):
    D = {"enc": read(split, "encounters", ["presentation_time"]), "comorb": read(split, "comorbidities"),
         "labs": read(split, "labs", ["collection_time", "result_available_time"]), "vitals": read(split, "vitals", ["measurement_time"]),
         "ecg": read(split, "ecg", ["performed_date_time"]), "reasons": read(split, "admission_reasons"), "text": read(split, "presenting_complaint")}
    t0 = D["enc"].set_index("encounter_num")["presentation_time"]
    hours = lambda df, col: (df[col] - df["encounter_num"].map(t0)).dt.total_seconds() / 3600
    D["labs"]["h_collect"], D["labs"]["h_result"] = hours(D["labs"], "collection_time"), hours(D["labs"], "result_available_time")
    D["vitals"]["h"], D["ecg"]["h"] = hours(D["vitals"], "measurement_time"), hours(D["ecg"], "performed_date_time")
    lab_path = os.path.join(DATA, split, "labels.csv")
    if os.path.exists(lab_path):
        D["y"] = pd.read_csv(lab_path, dtype=IDS).set_index("encounter_num")["label"]
    return D
​
TR, VA = load_split("train"), load_split("validation")
print("train:", len(TR["enc"]), "| validation:", len(VA["enc"]))
train: 9000 | validation: 3000
columns
# Same definitions as section 16 of the exploratory notebook. The regexes are also what the Stage 2 extractor has to reproduce.
KEYWORDS = {
    "chest_pain": r"chest (pain|pressure|tight|discomfort|heaviness)|angina",
    "radiation": r"radiat|\b(left )?arm\b|\bjaw\b|shoulder",
    "exertional": r"exert|walking|climbing|activity",
    "dyspnea": r"short(ness)? of breath|dyspn|\bsob\b|breathless",
    "diaphoresis": r"diaphor|sweat",
    "fever_cough": r"fever|cough|chill",
    "prior_cardiac": r"prior (mi|myocardial|heart attack)|stent|bypass|cabg|pci|coronary|ischemi|\bihd\b|\bcad\b",
    "dyslipidemia": r"dyslipid|hyperlipid|cholesterol",
}
​
def build(D):
    enc = D["enc"].set_index("encounter_num"); idx = enc.index
    def has(df, col, pat):
        # 1 if the encounter has any row in df whose col matches pat
        ids = df.loc[df[col].astype(str).str.contains(pat, case=False, regex=True), "encounter_num"]
        return pd.Series(idx.isin(set(ids)), index=idx).astype(int)
    txt = D["text"].drop_duplicates("encounter_num").set_index("encounter_num").complaint_text.reindex(idx).fillna("")
    kw = {k: txt.str.contains(v, case=False, regex=True).astype(int) for k, v in KEYWORDS.items()}
    either = lambda a, b: np.maximum(a, b)
​
    S = pd.DataFrame(index=idx)
    S["age"], S["male"] = enc.age, (enc.sex == "M").astype(int)
    S["cm_count"] = D["comorb"].groupby("encounter_num").size().reindex(idx).fillna(0)
    S["cm_ckd"] = has(D["comorb"], "comorbidity", r"chronic kidney")
    S["cm_diabetes"] = has(D["comorb"], "comorbidity", r"^diabetes")
    S["cm_heart_failure"] = has(D["comorb"], "comorbidity", r"congestive heart failure")
    S["hx_ischemic_heart_disease"], S["hx_dyslipidemia"] = kw["prior_cardiac"], kw["dyslipidemia"]
​
    labs = D["labs"]
    trop = labs[labs.test_name.str.contains("trop", case=False) & (labs.h_result <= MAX_HOURS)].sort_values("h_collect")
    g = trop.groupby("encounter_num")["value"]
    lg = lambda s: np.log10(s.clip(lower=0.1)).reindex(idx)
    n = g.size().reindex(idx).fillna(0)
    S["trop_measured"], S["trop_repeated"] = (n > 0).astype(int), (n > 1).astype(int)
    S["trop_log_max"], S["trop_log_first"] = lg(g.max()).fillna(0), lg(g.first()).fillna(0)     # 0 when not measured; the flag carries that case
    S["trop_abs_log_change"] = (lg(g.last()) - lg(g.first())).abs().fillna(0)
​
    ecg = D["ecg"][D["ecg"].h <= MAX_HOURS]
    S["ecg_done"] = pd.Series(idx.isin(set(ecg.encounter_num)), index=idx).astype(int)
    S["ecg_st_elevation"], S["ecg_st_depression"] = has(ecg, "st_segment", r"^elevation$"), has(ecg, "st_segment", r"^depression$")
    S["ecg_t_inverted"], S["ecg_q_pathological"] = has(ecg, "t_wave", r"^inverted$"), has(ecg, "q_wave", r"^pathological$")
    S["ecg_region_any"] = pd.Series(idx.isin(set(ecg.dropna(subset=["affected_region"]).encounter_num)), index=idx).astype(int)
​
    R = D["reasons"]
    S["sx_chest_discomfort"] = either(has(R, "admission_reason", r"^chest discomfort$"), kw["chest_pain"])
    S["sx_radiation"], S["sx_exertional"] = kw["radiation"], kw["exertional"]
    S["sx_dyspnea"] = either(has(R, "admission_reason", r"^shortness of breath$"), kw["dyspnea"])
    S["sx_sweating"] = either(has(R, "admission_reason", r"^sweating$"), kw["diaphoresis"])
    S["sx_cough_fever"] = either(has(R, "admission_reason", r"^cough$|^feeling feverish$"), kw["fever_cough"])
​
    v = D["vitals"]
    rr = v[v.vital_type.str.contains("resp", case=False) & (v.h <= MAX_HOURS)].sort_values("h")
    S["resp_rate_first"] = rr.groupby("encounter_num")["value"].first().reindex(idx)
    return S
​
# Extra troponin terms tested in section 2. Cutoffs are the commonly quoted sex-specific 99th percentiles for
# high-sensitivity troponin I (16 ng/L women, 34 ng/L men); the assay here is not named, so the data decide if they help.
TROP_CUTOFF = {"female": 16.0, "male": 34.0}
TROP_KNOTS = [10.0, 100.0, 1000.0]        # ng/L; the slope of log troponin is allowed to change at each
​
def add_terms(S):
    S = S.copy()
    cut = np.where(S.male == 1, np.log10(TROP_CUTOFF["male"]), np.log10(TROP_CUTOFF["female"]))
    S["trop_above_sex_cutoff"] = ((S.trop_measured == 1) & (S.trop_log_max > cut)).astype(int)
    S["trop_x_ckd"] = S.trop_log_max * S.cm_ckd
    for k in TROP_KNOTS:
        S[f"trop_hinge_{int(k)}"] = (S.trop_log_max - np.log10(k)).clip(lower=0) * S.trop_measured
    return S
​
Xtr, Xva = add_terms(build(TR)), add_terms(build(VA))
ytr, yva = TR["y"].reindex(Xtr.index), VA["y"].reindex(Xva.index)
BASE26 = [c for c in Xtr.columns if not c.startswith(("trop_above", "trop_x", "trop_hinge"))]
print("features:", len(BASE26), "+", Xtr.shape[1] - len(BASE26), "candidate terms | unlabeled rows:", ytr.isna().sum(), yva.isna().sum())
# Compare the means with the section 16 table of the exploratory notebook; any column that is all zero is a naming mismatch.
display(Xtr.describe().T[["mean", "min", "max"]].assign(missing=Xtr.isna().mean()).round(3))
print("all-zero columns:", [c for c in Xtr.columns if Xtr[c].fillna(0).abs().sum() == 0] or "none")
features: 26 + 5 candidate terms | unlabeled rows: 0 0
mean	min	max	missing
age	69.721	18.0	109.000	0.00
male	0.496	0.0	1.000	0.00
cm_count	1.396	0.0	7.000	0.00
cm_ckd	0.099	0.0	1.000	0.00
cm_diabetes	0.289	0.0	1.000	0.00
cm_heart_failure	0.148	0.0	1.000	0.00
hx_ischemic_heart_disease	0.281	0.0	1.000	0.00
hx_dyslipidemia	0.142	0.0	1.000	0.00
trop_measured	0.361	0.0	1.000	0.00
trop_repeated	0.196	0.0	1.000	0.00
trop_log_max	0.474	0.0	4.693	0.00
trop_log_first	0.450	0.0	4.668	0.00
trop_abs_log_change	0.038	0.0	2.066	0.00
ecg_done	0.898	0.0	1.000	0.00
ecg_st_elevation	0.023	0.0	1.000	0.00
ecg_st_depression	0.092	0.0	1.000	0.00
ecg_t_inverted	0.123	0.0	1.000	0.00
ecg_q_pathological	0.068	0.0	1.000	0.00
ecg_region_any	0.173	0.0	1.000	0.00
sx_chest_discomfort	0.109	0.0	1.000	0.00
sx_radiation	0.020	0.0	1.000	0.00
sx_exertional	0.023	0.0	1.000	0.00
sx_dyspnea	0.164	0.0	1.000	0.00
sx_sweating	0.049	0.0	1.000	0.00
sx_cough_fever	0.209	0.0	1.000	0.00
resp_rate_first	18.640	8.0	31.000	0.03
trop_above_sex_cutoff	0.147	0.0	1.000	0.00
trop_x_ckd	0.068	0.0	4.693	0.00
trop_hinge_10	0.180	0.0	3.693	0.00
trop_hinge_100	0.050	0.0	2.693	0.00
trop_hinge_1000	0.011	0.0	1.693	0.00
all-zero columns: none

METRICS = ["AUROC", "AUPRC", "Brier", "Brier_skill"]
def _metrics(t, p):
    b = brier_score_loss(t, p)
    return roc_auc_score(t, p), average_precision_score(t, p), b, 1 - b / (t.mean() * (1 - t.mean()))
​
def boot_ci(t, preds, n_boot=1000, seed=0):
    # same resampled rows for every model, so differences between models are paired
    t = np.asarray(t); preds = {k: np.asarray(v) for k, v in preds.items()}
    rng = np.random.default_rng(seed); draws = {k: [] for k in preds}
    for _ in range(n_boot):
        i = rng.integers(0, len(t), len(t))
        if t[i].min() == t[i].max():
            continue
        for k, p in preds.items():
            draws[k].append(_metrics(t[i], p[i]))
    draws = {k: np.array(v) for k, v in draws.items()}
    fmt = lambda est, d: "%.4f (%.4f to %.4f)" % (est, np.percentile(d, 2.5), np.percentile(d, 97.5))
    table = pd.DataFrame({k: [fmt(e, draws[k][:, j]) for j, e in enumerate(_metrics(t, preds[k]))] for k in preds}, index=METRICS).T
    return table, draws
​
def paired_diff(draws, a, b):
    d = draws[a] - draws[b]
    return pd.DataFrame({"mean_diff": d.mean(0), "lo": np.percentile(d, 2.5, axis=0), "hi": np.percentile(d, 97.5, axis=0)}, index=METRICS).round(4)
​
def calibration_fit(t, p):
    # slope 1 and intercept 0 = well calibrated; slope < 1 = predictions too extreme
    p = np.clip(p, 1e-6, 1 - 1e-6); z = np.log(p / (1 - p)).reshape(-1, 1)
    m = LogisticRegression(C=1e6, max_iter=1000).fit(z, t)
    return round(float(m.coef_[0, 0]), 3), round(float(m.intercept_[0]), 3)
​
def make_model():
    return make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), LogisticRegression(max_iter=3000, C=1.0))
​
CUT = ["trop_log_first", "sx_exertional", "ecg_region_any", "sx_dyspnea", "cm_diabetes", "hx_dyslipidemia"]
CUT20 = [c for c in BASE26 if c not in CUT]
HINGES = [c for c in Xtr.columns if c.startswith("trop_hinge")]
VARIANTS = {
    "base26": BASE26,
    "cut20": CUT20,
    "cut20 + sex cutoff": CUT20 + ["trop_above_sex_cutoff"],
    "cut20 + troponin x CKD": CUT20 + ["trop_x_ckd"],
    "cut20 + hinges": CUT20 + HINGES,
    "cut20 + all three": CUT20 + ["trop_above_sex_cutoff", "trop_x_ckd"] + HINGES,
}
cv = StratifiedKFold(5, shuffle=True, random_state=0)
PV, PO = {}, {}
for name, cols in VARIANTS.items():
    PO[name] = cross_val_predict(make_model(), Xtr[cols], ytr, cv=cv, method="predict_proba")[:, 1]
    PV[name] = make_model().fit(Xtr[cols], ytr).predict_proba(Xva[cols])[:, 1]
​
DRAWS = {}
for title, t, preds in [("validation (n=%d, MI=%d)" % (len(yva), yva.sum()), yva, PV),
                        ("train, 5-fold out-of-fold (n=%d, MI=%d)" % (len(ytr), ytr.sum()), ytr, PO)]:
    table, DRAWS[title[:5]] = boot_ci(t, preds)
    table["n_features"] = [len(VARIANTS[k]) for k in table.index]
    table["calib_slope, intercept"] = [str(calibration_fit(np.asarray(t), preds[k])) for k in table.index]
    print("====", title); display(table)
==== validation (n=3000, MI=159)
AUROC	AUPRC	Brier	Brier_skill	n_features	calib_slope, intercept
base26	0.8622 (0.8330 to 0.8909)	0.4077 (0.3291 to 0.4862)	0.0394 (0.0335 to 0.0451)	0.2156 (0.1514 to 0.2762)	26	(1.003, 0.027)
cut20	0.8603 (0.8308 to 0.8889)	0.4031 (0.3250 to 0.4800)	0.0396 (0.0336 to 0.0453)	0.2112 (0.1468 to 0.2707)	20	(0.995, 0.014)
cut20 + sex cutoff	0.8620 (0.8328 to 0.8903)	0.4022 (0.3256 to 0.4803)	0.0397 (0.0337 to 0.0454)	0.2085 (0.1453 to 0.2668)	21	(0.993, 0.005)
cut20 + troponin x CKD	0.8597 (0.8303 to 0.8885)	0.4016 (0.3223 to 0.4793)	0.0396 (0.0337 to 0.0453)	0.2109 (0.1468 to 0.2700)	21	(0.993, 0.01)
cut20 + hinges	0.8608 (0.8316 to 0.8898)	0.4035 (0.3255 to 0.4829)	0.0396 (0.0337 to 0.0453)	0.2111 (0.1476 to 0.2682)	23	(0.997, 0.021)
cut20 + all three	0.8625 (0.8331 to 0.8912)	0.4049 (0.3309 to 0.4837)	0.0396 (0.0336 to 0.0453)	0.2109 (0.1493 to 0.2687)	25	(1.001, 0.034)
==== train, 5-fold out-of-fold (n=9000, MI=478)
AUROC	AUPRC	Brier	Brier_skill	n_features	calib_slope, intercept
base26	0.8675 (0.8516 to 0.8831)	0.3919 (0.3457 to 0.4390)	0.0401 (0.0366 to 0.0436)	0.2034 (0.1637 to 0.2408)	26	(0.959, -0.091)
cut20	0.8703 (0.8542 to 0.8854)	0.3953 (0.3486 to 0.4439)	0.0399 (0.0365 to 0.0434)	0.2066 (0.1674 to 0.2430)	20	(0.971, -0.064)
cut20 + sex cutoff	0.8689 (0.8529 to 0.8840)	0.3924 (0.3459 to 0.4413)	0.0399 (0.0365 to 0.0434)	0.2065 (0.1668 to 0.2428)	21	(0.968, -0.072)
cut20 + troponin x CKD	0.8699 (0.8539 to 0.8851)	0.3936 (0.3473 to 0.4419)	0.0399 (0.0365 to 0.0434)	0.2061 (0.1669 to 0.2426)	21	(0.97, -0.067)
cut20 + hinges	0.8698 (0.8541 to 0.8848)	0.3904 (0.3442 to 0.4390)	0.0400 (0.0367 to 0.0435)	0.2038 (0.1648 to 0.2402)	23	(0.967, -0.076)
cut20 + all three	0.8684 (0.8521 to 0.8836)	0.3897 (0.3431 to 0.4388)	0.0400 (0.0366 to 0.0435)	0.2041 (0.1651 to 0.2404)	25	(0.962, -0.083)

# Paired differences on train out-of-fold. AUROC: positive favours the first. Brier: negative favours the first.
# A term is worth keeping only if its AUROC interval is above 0 or its Brier interval is below 0.
d_oof, d_val = DRAWS["train"], DRAWS["valid"]
rows = []
for a, b in [("cut20", "base26")] + [(k, "cut20") for k in VARIANTS if k.startswith("cut20 +")]:
    o, v = paired_diff(d_oof, a, b), paired_diff(d_val, a, b)
    rows.append((f"{a}  minus  {b}",
                 "%.4f (%.4f to %.4f)" % tuple(o.loc["AUROC"]), "%.4f (%.4f to %.4f)" % tuple(o.loc["Brier"]),
                 "%.4f (%.4f to %.4f)" % tuple(v.loc["AUROC"]), "%.4f (%.4f to %.4f)" % tuple(v.loc["Brier"])))
display(pd.DataFrame(rows, columns=["comparison", "OOF AUROC diff", "OOF Brier diff", "validation AUROC diff", "validation Brier diff"]).set_index("comparison"))
​
def helps(a, b):
    o = paired_diff(d_oof, a, b)
    return o.loc["AUROC", "lo"] > 0 or o.loc["Brier", "hi"] < 0
def hurts(a, b):
    o = paired_diff(d_oof, a, b)
    return o.loc["AUROC", "hi"] < 0 or o.loc["Brier", "lo"] > 0
​
start = BASE26 if hurts("cut20", "base26") else CUT20
extra = []
if start is CUT20:
    for name, cols in [("cut20 + sex cutoff", ["trop_above_sex_cutoff"]), ("cut20 + troponin x CKD", ["trop_x_ckd"]), ("cut20 + hinges", HINGES)]:
        if helps(name, "cut20"):
            extra += cols
SUGGESTED = start + extra
print("cut to 20 loses performance:", hurts("cut20", "base26"), "| terms that clear the bar:", extra or "none")
print("suggested feature set (%d):" % len(SUGGESTED), SUGGESTED)
OOF AUROC diff	OOF Brier diff	validation AUROC diff	validation Brier diff
comparison				
cut20 minus base26	0.0028 (0.0012 to 0.0044)	-0.0002 (-0.0003 to -0.0000)	-0.0019 (-0.0044 to 0.0005)	0.0002 (0.0000 to 0.0004)
cut20 + sex cutoff minus cut20	-0.0014 (-0.0032 to 0.0004)	0.0000 (-0.0001 to 0.0001)	0.0017 (-0.0013 to 0.0050)	0.0001 (-0.0001 to 0.0003)
cut20 + troponin x CKD minus cut20	-0.0004 (-0.0007 to -0.0000)	0.0000 (-0.0000 to 0.0001)	-0.0006 (-0.0011 to -0.0002)	0.0000 (-0.0000 to 0.0001)
cut20 + hinges minus cut20	-0.0005 (-0.0020 to 0.0008)	0.0001 (0.0000 to 0.0003)	0.0005 (-0.0028 to 0.0029)	0.0000 (-0.0002 to 0.0002)
cut20 + all three minus cut20	-0.0018 (-0.0038 to 0.0000)	0.0001 (-0.0000 to 0.0003)	0.0023 (-0.0021 to 0.0069)	0.0000 (-0.0002 to 0.0003)
cut to 20 loses performance: False | terms that clear the bar: none
suggested feature set (20): ['age', 'male', 'cm_count', 'cm_ckd', 'cm_heart_failure', 'hx_ischemic_heart_disease', 'trop_measured', 'trop_repeated', 'trop_log_max', 'trop_abs_log_change', 'ecg_done', 'ecg_st_elevation', 'ecg_st_depression', 'ecg_t_inverted', 'ecg_q_pathological', 'sx_chest_discomfort', 'sx_radiation', 'sx_sweating', 'sx_cough_fever', 'resp_rate_first']

FINAL_FEATURES = None            # None = use SUGGESTED; or paste a list of column names
FINAL = list(FINAL_FEATURES or SUGGESTED)
​
Xall, yall = pd.concat([Xtr, Xva])[FINAL], pd.concat([ytr, yva])
assert Xall.index.is_unique
oof_all = cross_val_predict(make_model(), Xall, yall, cv=cv, method="predict_proba")[:, 1]
p_val_ref = make_model().fit(Xtr[FINAL], ytr).predict_proba(Xva[FINAL])[:, 1]
​
for title, t, p in [("fit on train only, scored on validation (n=%d, MI=%d)" % (len(yva), yva.sum()), yva, p_val_ref),
                    ("train + validation, 5-fold out-of-fold (n=%d, MI=%d)" % (len(yall), yall.sum()), yall, oof_all)]:
    table, _ = boot_ci(t, {"final": p})
    table["mean_predicted"], table["observed_rate"] = round(float(p.mean()), 4), round(float(t.mean()), 4)
    table["calib_slope, intercept"] = str(calibration_fit(np.asarray(t), p))
    print("====", title); display(table)
​
fig, ax = plt.subplots(figsize=(5, 5)); ax.plot([0, 1], [0, 1], "k--", lw=1)
frac, mean = calibration_curve(yall, oof_all, n_bins=10, strategy="quantile")
ax.plot(mean, frac, marker="o", label="final, out-of-fold on train + validation")
ax.set_xlabel("predicted probability"); ax.set_ylabel("observed MI rate"); ax.legend(); plt.show()
​
final_model = make_model().fit(Xall, yall)
imp, sc, lr = final_model[0], final_model[1], final_model[2]
w = pd.DataFrame({"weight_per_sd": lr.coef_[0], "odds_ratio_per_sd": np.exp(lr.coef_[0]),
                  "odds_ratio_per_unit": np.exp(lr.coef_[0] / sc.scale_), "train_mean": sc.mean_, "train_sd": sc.scale_}, index=FINAL)
print("fit on %d encounters, %d MI | intercept: %.3f" % (len(yall), yall.sum(), lr.intercept_[0]))
# odds_ratio_per_unit is the one to quote for 0/1 flags (present against absent)
display(w.reindex(w.weight_per_sd.abs().sort_values(ascending=False).index).round(3))
==== fit on train only, scored on validation (n=3000, MI=159)
AUROC	AUPRC	Brier	Brier_skill	mean_predicted	observed_rate	calib_slope, intercept
final	0.8603 (0.8308 to 0.8889)	0.4031 (0.3250 to 0.4800)	0.0396 (0.0336 to 0.0453)	0.2112 (0.1468 to 0.2707)	0.052	0.053	(0.995, 0.014)
==== train + validation, 5-fold out-of-fold (n=12000, MI=637)
AUROC	AUPRC	Brier	Brier_skill	mean_predicted	observed_rate	calib_slope, intercept
final	0.8712 (0.8567 to 0.8838)	0.3922 (0.3502 to 0.4325)	0.0400 (0.0373 to 0.0431)	0.2050 (0.1690 to 0.2364)	0.0532	0.0531	(0.969, -0.072)

fit on 12000 encounters, 637 MI | intercept: -3.658
weight_per_sd	odds_ratio_per_sd	odds_ratio_per_unit	train_mean	train_sd
trop_log_max	0.786	2.194	2.608	0.476	0.820
trop_measured	-0.432	0.649	0.408	0.364	0.481
ecg_st_elevation	0.376	1.457	12.427	0.023	0.149
trop_abs_log_change	0.321	1.378	14.713	0.038	0.119
cm_count	0.228	1.256	1.218	1.404	1.154
age	0.221	1.247	1.012	69.586	19.079
sx_chest_discomfort	0.217	1.242	2.004	0.109	0.312
ecg_st_depression	0.216	1.241	2.137	0.089	0.285
hx_ischemic_heart_disease	0.213	1.238	1.607	0.281	0.450
ecg_done	0.207	1.230	1.995	0.900	0.300
male	0.203	1.225	1.500	0.497	0.500
ecg_q_pathological	0.165	1.179	1.920	0.068	0.252
ecg_t_inverted	0.163	1.178	1.643	0.124	0.329
trop_repeated	-0.158	0.854	0.673	0.199	0.399
cm_ckd	0.138	1.148	1.583	0.100	0.301
sx_sweating	0.125	1.133	1.809	0.047	0.211
sx_radiation	0.106	1.112	2.166	0.019	0.137
resp_rate_first	0.094	1.099	1.031	18.648	3.114
sx_cough_fever	-0.088	0.916	0.806	0.213	0.409
cm_heart_failure	-0.060	0.942	0.845	0.148	0.356

artifact = {
    "model": "logistic_regression", "target": "myocardial_infarction", "window_hours": MAX_HOURS,
    "features": FINAL,
    "impute_median": dict(zip(FINAL, map(float, imp.statistics_))),
    "scale_mean": dict(zip(FINAL, map(float, sc.mean_))),
    "scale_sd": dict(zip(FINAL, map(float, sc.scale_))),
    "weight": dict(zip(FINAL, map(float, lr.coef_[0]))),
    "intercept": float(lr.intercept_[0]),
    "definitions": {
        "troponin_unit": "ng/L", "trop_log": "log10(max(value, 0.1)); 0 when troponin not measured",
        "trop_abs_log_change": "abs(log10(last) - log10(first)); 0 when fewer than two results",
        "trop_cutoff_ng_per_l": TROP_CUTOFF, "trop_hinge_knots_ng_per_l": TROP_KNOTS,
        "trop_hinge": "max(trop_log_max - log10(knot), 0) when measured",
        "trop_x_ckd": "trop_log_max * cm_ckd", "keyword_regex": KEYWORDS,
    },
    "training": {"n": int(len(yall)), "mi": int(yall.sum()), "oof_auroc": round(float(roc_auc_score(yall, oof_all)), 4),
                 "oof_brier": round(float(brier_score_loss(yall, oof_all)), 4)},
}
with open("mi_model.json", "w") as f:
    json.dump(artifact, f, indent=1)
​
def score(features, m):
    # features: dict of feature name -> value (None or missing = unknown). This is the whole model; the app uses the same function.
    z = m["intercept"]
    for k in m["features"]:
        v = features.get(k)
        if v is None or v != v:
            v = m["impute_median"][k]
        z += m["weight"][k] * (v - m["scale_mean"][k]) / m["scale_sd"][k]
    return 1 / (1 + np.exp(-z))
​
m = json.load(open("mi_model.json"))
p_json = np.array([score(r, m) for r in Xall.to_dict("records")])
print("wrote mi_model.json (%d bytes) | max difference from scikit-learn: %.2e" % (os.path.getsize("mi_model.json"), np.abs(p_json - final_model.predict_proba(Xall)[:, 1]).max()))
​
# Model file for the HDN file release (.json is not an accepted type there; .joblib is). Same dict, no patient rows.
# Copy mi_model.joblib into the shared bucket folder (/home/jupyter/<bucket name>/) and request the download in the portal.
import joblib
joblib.dump(artifact, "mi_model.joblib")
assert joblib.load("mi_model.joblib") == m
print("wrote mi_model.joblib (%d bytes)" % os.path.getsize("mi_model.joblib"))
​
# Demo case from the challenge brief (not a patient in the data): Mr. Shah, 64M.
# cm_count is the number of rows a patient has in the comorbidity table, so only his conditions that exist as
# categories in that table count. Each condition is matched against the table's category names; check the printout.
SHAH_CONDITIONS = {
    "type 2 diabetes": r"^diabetes", "chronic kidney disease": r"chronic kidney", "hypertension": r"^hypertension",
    "dyslipidemia": r"dyslipid|hyperlipid|cholesterol", "peripheral arterial disease": r"peripheral (arter|vascul)",
    "obesity": r"obes", "obstructive sleep apnea": r"sleep apn", "reflux disease": r"reflux|gerd",
}
cats = sorted(pd.concat([TR["comorb"], VA["comorb"]]).comorbidity.dropna().unique())
shah_match = {k: [c for c in cats if re.search(p, c, re.I)] for k, p in SHAH_CONDITIONS.items()}
shah_cm_count = sum(bool(v) for v in shah_match.values())
print("comorbidity categories in the table:", cats)
print("Mr. Shah's conditions found in the table (%d of %d):" % (shah_cm_count, len(SHAH_CONDITIONS)), {k: v for k, v in shah_match.items() if v})
print("not in the table, so not counted:", [k for k, v in shah_match.items() if not v])
​
shah = pd.DataFrame([dict(age=64, male=1, cm_count=shah_cm_count, cm_ckd=1, cm_diabetes=1, cm_heart_failure=0,
    hx_ischemic_heart_disease=0,          # no known MI or revascularization (the note only mentions "coronary" to deny it)
    hx_dyslipidemia=1,                    # listed in past medical history
    trop_measured=1, trop_repeated=1, trop_log_max=np.log10(342), trop_log_first=np.log10(185), trop_abs_log_change=abs(np.log10(342 / 185)),
    ecg_done=1, ecg_st_elevation=0, ecg_st_depression=0, ecg_t_inverted=1, ecg_q_pathological=1, ecg_region_any=0,
    sx_chest_discomfort=0, sx_radiation=0,
    sx_exertional=1,                      # onset while walking to his car, exertional dyspnea over the preceding week
    sx_dyspnea=1, sx_sweating=1,
    sx_cough_fever=0,                     # he denies both
    resp_rate_first=24)])                 # initial vital signs
shah_features = add_terms(shah).iloc[0].to_dict()
print("demo case predicted probability: %.3f (prevalence %.3f)" % (score(shah_features, m), yall.mean()))
print("demo case inputs used by the model:", {k: round(float(shah_features[k]), 3) for k in m["features"]})
wrote mi_model.json (4444 bytes) | max difference from scikit-learn: 4.44e-16
wrote mi_model.joblib (2342 bytes)
comorbidity categories in the table: ['AIDS/HIV', 'Cerebrovascular disease', 'Chronic kidney disease', 'Chronic pulmonary disease, including COPD', 'Congestive heart failure', 'Dementia', 'Diabetes', 'Hemiplegia or paraplegia', 'Malignancy', 'Mild liver disease', 'Moderate or severe liver disease', 'Peptic ulcer disease', 'Peripheral vascular disease', 'Rheumatic/connective-tissue disease']
Mr. Shah's conditions found in the table (3 of 8): {'type 2 diabetes': ['Diabetes'], 'chronic kidney disease': ['Chronic kidney disease'], 'peripheral arterial disease': ['Peripheral vascular disease']}
not in the table, so not counted: ['hypertension', 'dyslipidemia', 'obesity', 'obstructive sleep apnea', 'reflux disease']
demo case predicted probability: 0.616 (prevalence 0.053)
demo case inputs used by the model: {'age': 64.0, 'male': 1.0, 'cm_count': 3.0, 'cm_ckd': 1.0, 'cm_heart_failure': 0.0, 'hx_ischemic_heart_disease': 0.0, 'trop_measured': 1.0, 'trop_repeated': 1.0, 'trop_log_max': 2.534, 'trop_abs_log_change': 0.267, 'ecg_done': 1.0, 'ecg_st_elevation': 0.0, 'ecg_st_depression': 0.0, 'ecg_t_inverted': 1.0, 'ecg_q_pathological': 1.0, 'sx_chest_discomfort': 0.0, 'sx_radiation': 0.0, 'sx_sweating': 1.0, 'sx_cough_fever': 0.0, 'resp_rate_first': 24.0}









RUN_TEST, LAST_NAMES = False, "LastNames"
if RUN_TEST:
    Xte = add_terms(build(load_split("test")))[FINAL]
    sub = pd.DataFrame({"encounter_num": Xte.index, "predicted_probability": final_model.predict_proba(Xte)[:, 1]})
    sub.to_csv(f"{LAST_NAMES}_mi.csv", index=False)
    print("rows:", len(sub), "| mean predicted: %.4f | missing: %d" % (sub.predicted_probability.mean(), sub.predicted_probability.isna().sum()))
else:
    print("test set not read")
test set not read