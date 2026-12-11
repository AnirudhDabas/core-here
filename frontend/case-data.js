'use strict';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function clinicalStorageKey(selection) {
  return selection === 'mock' ? 'six-hour-development-mock-v1' : 'six-hour-clinical-v1';
}

function troponinObservations(p, at = 6) {
  return (p.temporal?.observations || []).filter(o => !o.retraction && /troponin/i.test(o.test) && Number.isFinite(o.value) &&
    o.value >= 0 && (o.unit ?? '').replace(/\s/g, '').toLowerCase() === 'ng/l' &&
    Number.isFinite(o.takenAt) && Number.isFinite(o.availableAt) &&
    o.takenAt >= 0 && o.availableAt >= o.takenAt && o.availableAt <= Math.min(at, 6))
    .sort((a, b) => a.takenAt - b.takenAt);
}

const FEATURE_LABELS = {age: 'Age', male: 'Male sex', cm_count: 'Number of comorbidities', cm_ckd: 'Chronic kidney disease', cm_heart_failure: 'Heart failure',
  hx_ischemic_heart_disease: 'Prior ischemic heart disease', trop_measured: 'Troponin measured', trop_repeated: 'Troponin repeated', trop_log_max: 'Peak troponin',
  trop_abs_log_change: 'Troponin change', ecg_done: 'ECG done', ecg_st_elevation: 'ST elevation', ecg_st_depression: 'ST depression', ecg_t_inverted: 'T-wave inversion',
  ecg_q_pathological: 'Pathological Q waves', sx_chest_discomfort: 'Chest discomfort', sx_radiation: 'Radiating pain', sx_sweating: 'Sweating',
  sx_cough_fever: 'Cough or fever', resp_rate_first: 'First respiratory rate'};
