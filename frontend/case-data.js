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
