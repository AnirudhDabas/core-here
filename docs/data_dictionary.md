# Data dictionary

## Overview

This synthetic dataset describes hospital encounters in general internal medicine. Patients present to hospital with a range of concerns. 

The task is to identify encounters in which an acute myocardial infarction (MI), or heart attack, was present at presentation, using information available during the first six hours. MI involves injury to the heart muscle due to reduced blood flow. The `label` column indicates the outcome to predict; it is not defined by a single test result.

Clinicians consider symptoms and medical history alongside tests. For example, troponin is a blood marker of heart muscle injury, but it can be elevated for reasons other than MI. An electrocardiogram (ECG) records the heart's electrical activity; its findings can add context but are not always definitive. Some patients have repeated measurements, which can help show how results change over time.

Not every patient has every test or finding recorded. An absent record does not necessarily mean a normal result or an absent symptom. These data are simulated and are not intended for real-world clinical use.

Each partition contains eight clinical tables. Training and validation also include outcome labels; test labels are held by the organizers.

| Partition | Encounters | Labels available to participants |
|---|---:|---|
| Train | 9,000 | Yes |
| Validation | 3,000 | Yes |
| Test | 3,000 | No |

Keep `encounter_num`, `lab_id` and `order_id` as text. Join clinical tables using `encounter_num` within the same partition. The literal `NA` marks a missing income quintile.

## Schema

### `encounters.csv`

Primary key is `encounter_num`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `hospital_num` | Hospital identifier, 1 through 5 (Integer category) |
| `presentation_time` | Time of hospital presentation and start of the six-hour observation window (UTC timestamp) |
| `age` | Age at presentation in years (Integer) |
| `sex` | Recorded biological sex for the encounter, `F` or `M` (Category) |
| `income_quintile` | Relative neighbourhood income quintile, 1 lowest through 5 highest (Ordinal integer) |

### `comorbidities.csv`

Primary key is `(encounter_num, comorbidity)`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `comorbidity` | Pre-existing medical condition recorded for the encounter (Category) |

### `labs.csv`

Primary key is `lab_id`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `lab_id` | Unique lab result identifier (Text) |
| `test_name` | Name of the laboratory test or analyte (Category) |
| `value` | Reported result in the corresponding `unit` (Numeric) |
| `unit` | Unit in which the result is reported (Category) |
| `collection_time` | Specimen collection time (UTC timestamp) |
| `result_available_time` | Time the result became available for clinical use. |

### `vitals.csv`

Primary key is `(encounter_num, measurement_time, vital_type)`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `measurement_time` | Time the vital sign was measured (UTC timestamp) |
| `vital_type` | Name of the physiological measurement (Category) |
| `value` | Measured value in the corresponding `unit` (Numeric) |
| `unit` | Unit in which the measurement is recorded (Category) |

### `imaging.csv`

Primary key is `order_id`. Each row describes an order, not an imaging result.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `order_id` | Unique imaging order identifier (Text) |
| `modality` | Type of imaging requested in the order (Category) |
| `order_time` | Time the imaging order was recorded (UTC timestamp) |

### `ecg.csv`

Primary key is `encounter_num`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `performed_date_time` | Time the ECG was performed (UTC timestamp) |
| `rhythm` | Recorded rhythm, reflecting the pattern and regularity of the heart's electrical activity (Category) |
| `st_segment` | Recorded ST-segment finding, reflecting the period between ventricular activation and recovery (Category) |
| `t_wave` | Recorded T-wave finding, reflecting ventricular recovery (repolarization) (Category) |
| `q_wave` | Recorded Q-wave finding, reflecting the initial electrical activation of the ventricles (Category) |
| `affected_region` | Anatomical region associated with the recorded ECG finding (Category) |
| `conduction_abnormality` | Recorded abnormality of electrical conduction through the ventricles (Category) |

### `admission_reasons.csv`

Primary key is `(encounter_num, admission_reason)`. Row order does not indicate priority.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `admission_reason` | Clinical concern recorded as a reason for hospital presentation (Category) |

### `presenting_complaint.csv`

Primary key is `encounter_num`.

| Column name | Description |
|---|---|
| `encounter_num` | Encounter identifier (Text) |
| `complaint_text` | Free-text admission note summarizing documented symptoms and relevant history at presentation (Text) |

### `labels.csv` (training and validation)

Primary key is `encounter_num`.

| Column name | Description |
|---|---|
| `encounter_num` | Labeled encounter identifier (Text) |
| `label` | `1` for acute myocardial infarction present at presentation, `0` otherwise (Binary integer) |
