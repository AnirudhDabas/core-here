"""Offline tests: no Cohere calls. The model fixture holds rounded weights from
docs/final/final.md, so the demo-case check has a tolerance."""

from pathlib import Path

import joblib
import pytest
from fastapi.testclient import TestClient

from backend import model
from backend.app import app
from backend.mapping import facts_to_input
from extraction.extract import Fact

FIXTURE = Path(__file__).parent / "fixtures" / "mi_model_rounded.json"

# Mr. Shah, the challenge brief's demo case, as the notebook encodes him (predicted 0.616 there).
SHAH = {
    "age": 64, "sex": "M",
    "comorbidities": ["Diabetes", "Chronic kidney disease", "Peripheral vascular disease"],
    "prior_ischemic_heart_disease": False,
    "troponin_ng_l": [185, 342],
    "ecg": {"st_elevation": False, "st_depression": False, "t_inverted": True, "q_pathological": True},
    "symptoms": {"chest_discomfort": False, "radiation": False, "sweating": True, "cough_or_fever": False},
    "resp_rate_first": 24,
}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("MODEL_PATH", str(FIXTURE))
    return TestClient(app)


def test_shah_matches_notebook(client):
    r = client.post("/predict", json=SHAH).json()
    assert r["model_status"] == "ready" and r["imputed"] == []
    assert r["probability"] == pytest.approx(0.616, abs=0.01)
    assert r["features"]["trop_log_max"] == pytest.approx(2.534, abs=1e-3)
    assert r["features"]["trop_abs_log_change"] == pytest.approx(0.267, abs=1e-3)
    assert r["features"]["cm_count"] == 3
    assert r["contributions"][0]["feature"] == "trop_log_max"


def test_unknowns_are_imputed_and_disclosed(client):
    r = client.post("/predict", json={}).json()
    assert set(r["imputed"]) == {"age", "male", "resp_rate_first"}
    assert r["features"]["trop_measured"] == 0 and r["features"]["ecg_done"] == 0


def test_pending_when_no_model(monkeypatch, tmp_path):
    monkeypatch.setenv("MODEL_PATH", str(tmp_path / "missing.joblib"))
    r = TestClient(app).post("/predict", json=SHAH).json()
    assert r["model_status"] == "pending" and r["probability"] is None and r["warnings"]


def test_joblib_and_json_load_the_same(tmp_path):
    artifact = model.load_artifact(FIXTURE)
    joblib.dump(artifact, tmp_path / "m.joblib")
    assert model.load_artifact(tmp_path / "m.joblib") == artifact


def test_bad_input_rejected(client):
    assert client.post("/predict", json={"comorbidities": ["Hypertension"]}).status_code == 422


def _fact(i, field, value="", unit="", time=None, status="present"):
    return Fact(id=f"f{i}", field=field, value=value, unit=unit, observed_time=time, status=status, source_text="x")


def test_facts_to_input():
    facts = [
        _fact(1, "age", "64"), _fact(2, "sex", "male"), _fact(3, "chest_pain", status="absent"),
        _fact(4, "diaphoresis"), _fact(5, "troponin", "342", "ng/L", "3 hours"),
        _fact(6, "troponin", "185", "ng/L", "initial"), _fact(7, "ckd"), _fact(8, "diabetes"),
        _fact(9, "ecg_t_wave_inversion"), _fact(10, "ecg_st_elevation", status="absent"),
        _fact(11, "ecg_st_depression", time="12 months earlier"), _fact(12, "respiratory_rate", "24", "/min"),
        _fact(13, "hypertension"),
    ]
    x, _ = facts_to_input(facts)
    assert (x.age, x.sex, x.resp_rate_first) == (64, "M", 24)
    assert x.troponin_ng_l == [185, 342]
    assert x.comorbidities == ["Chronic kidney disease", "Diabetes"]
    assert x.symptoms.sweating and not x.symptoms.chest_discomfort
    assert x.ecg.t_inverted and not x.ecg.st_elevation and not x.ecg.st_depression


def test_no_ecg_facts_means_no_ecg():
    x, _ = facts_to_input([_fact(1, "age", "50")])
    assert x.ecg is None and x.troponin_ng_l == []


def test_troponin_without_times_keeps_note_order():
    x, notes = facts_to_input([_fact(1, "troponin", "185", "ng/L"), _fact(2, "troponin", "342", "ng/L", "3 hours")])
    assert x.troponin_ng_l == [185, 342] and any("note order" in n for n in notes)


def test_family_history_is_not_prior_heart_disease():
    x, _ = facts_to_input([_fact(1, "family_history_cad"), _fact(2, "peripheral_vascular_disease")])
    assert not x.prior_ischemic_heart_disease and x.comorbidities == ["Peripheral vascular disease"]


def test_unit_written_inside_value_is_split():
    from extraction.extract import FactDraft, drafts_to_result
    note = "Troponin 52 ng/L initially, 118 ng/L at 3 hours. BP 148/92."
    mk = lambda field, value, time, quote: FactDraft(field=field, value=value, unit="", observed_time=time,
                                                    status="present", source_text=quote)
    r = drafts_to_result([mk("troponin", "52 ng/L", "initial", "52 ng/L"), mk("troponin", "118 ng/L", "3 hours", "118 ng/L"),
                          mk("blood_pressure", "148/92", "", "148/92")], note)
    assert [(f.value, f.unit) for f in r.facts] == [("52", "ng/L"), ("118", "ng/L"), ("148/92", "")]
    assert r.troponin_change.percent_change == 126.9


@pytest.mark.parametrize("value,quote,expected", [("male", "man", "M"), ("", "64-year-old man", "M"),
                                                  ("F", "woman", "F"), ("female", "61-year-old woman", "F"), ("", "patient", None)])
def test_sex_parsing(value, quote, expected):
    f = Fact(id="f1", field="sex", value=value, status="present", source_text=quote)
    assert facts_to_input([f])[0].sex == expected
