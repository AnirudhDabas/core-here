# Approved model judging slide

The clinical brief and source review already work in either mode. To install the approved export, set `MODEL_PATH` to its JSON or joblib file, `MODEL_SELECTION=approved` and `SIX_HOURS_MODE=demo`, then restart the scoring service. Verify `/health` reports ready. The development artifact belongs exclusively to development mode.

Ask the ML teammate for the **official held-out aggregate PNG**, the approved export, and the provenance that associates the two. Keep record-level HDN data inside HDN. Save the supplied linkage as a JSON receipt with three string fields.

| Field | Value from the ML handoff |
|---|---|
| `artifact_sha256` | Full SHA-256 of the exact approved export served by the application |
| `png_sha256` | Full SHA-256 of the official PNG |
| `official_evaluation_reference` | Official run or submission reference identifying the held-out evaluation |

With the approved demo running on port 8130, run `python -m evaluation.model_handoff receipt.json official.png judging-slide.html`. Open the resulting standalone page in a browser or print it landscape. It embeds the supplied PNG and calls the same prediction endpoint as the workspace using Shah’s original chart inputs. The generator checks both hashes and the selected model. The ML team's provenance establishes which evaluation is official.

The mock score, development workflow checks and internal candidate validation metrics are separate from official held-out performance. Team revision `75e576d` includes the grading script and export notebook. Its committed `models/mi_model.json` matches the development mock byte for byte. The approved export and official evaluation graphic are still outstanding.
