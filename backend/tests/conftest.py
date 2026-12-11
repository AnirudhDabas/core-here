"""Numerical parity tests exercise production loading using temporary test weights."""
import json
from pathlib import Path

import pytest
from backend import model


@pytest.fixture(autouse=True)
def standalone_numerical_weights(monkeypatch, tmp_path):
    fixture = Path(__file__).parent / "fixtures" / "mi_model_rounded.json"
    configured_path = model.model_path

    def test_path():
        path = configured_path()
        if path != fixture:
            return path
        # The clinical loader rejects the labeled fixture. Exercise the loader and
        # scoring algorithm with the same numerical inputs in the pytest temp tree.
        dest = tmp_path / "numerical-parity.json"
        if not dest.exists():
            data = json.loads(fixture.read_text(encoding="utf-8"))
            data.pop("_note")
            dest.write_text(json.dumps(data), encoding="utf-8")
        return dest

    monkeypatch.setattr(model, "model_path", test_path)

