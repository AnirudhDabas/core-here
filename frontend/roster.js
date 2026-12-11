'use strict';
/* Roster prioritisation: time since arrival (0 → 6 h window), repeat troponin timer,
   "new result, not yet seen" flags, and sorting by the current estimate.

   Everything here is read "as of now": a result or model score is visible on the roster
   only once its time (hours after arrival) has passed. A flag stays on a patient until
   someone opens their record. Loaded before app.js; uses helpers from chart.js and timeline.js. */

const WINDOW_HOURS = 6, REPEAT_AFTER_HOURS = 3;

/* Demo clock: real time plus an offset the "+30 min" button adds to. Reset demo sets it to 0. */
const clockKey = 'better-clock-offset-v1';
let clockOffsetMs = 0;
try { clockOffsetMs = Number(localStorage.getItem(clockKey)) || 0; } catch {}
const nowMs = () => Date.now() + clockOffsetMs;
function setClockOffset(ms) { clockOffsetMs = ms; try { localStorage.setItem(clockKey, String(ms)); } catch {} }

function elapsedHours(p) {
  const t = Date.parse(p.arrivedAt || '');
  return Number.isFinite(t) ? Math.max(0, (nowMs() - t) / 3.6e6) : null;
}
function minutesLabel(hours) {
  const m = Math.max(0, Math.round(Math.abs(hours) * 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/* What the care team could see at h hours after arrival. */
const visibleTroponins = (p, h) => troponinObservations(p, h ?? WINDOW_HOURS);
const allTroponins = p => troponinObservations(p, Infinity);
const visibleAssessment = (p, h) => modelAssessments(p).filter(a => a.at <= (h ?? WINDOW_HOURS)).at(-1) || null;
function rosterState(p, h) {
  const a = visibleAssessment(p, h);
  return {tropIds: visibleTroponins(p, h).map(o => o.id), assessmentId: a?.id || null, probability: a?.probability ?? null, revision: p.revision};
}
const stateKey = s => JSON.stringify([s.tropIds, s.assessmentId, s.revision]);

/* Called whenever a record is on screen: whatever is visible now counts as seen. */
function markSeen(p) {
  if (!p) return;
  const s = rosterState(p, elapsedHours(p));
  if (p.seen && stateKey(p.seen) === stateKey(s)) return;
  p.seen = {...s, at: new Date(nowMs()).toISOString()};
  persist();
}

/* null, or {kind, text} for the roster flag. */
function rosterFlag(p, h) {
  if (!p.seen) return {kind: 'unseen', text: 'Not yet opened'};
  const s = rosterState(p, h);
  if (stateKey(s) === stateKey(p.seen)) return null;
  const parts = [];
  const fresh = visibleTroponins(p, h).filter(o => !p.seen.tropIds.includes(o.id));
  if (fresh.length) parts.push('New troponin ' + fresh.map(o => numberLabel(o.value)).join(', ') + ' ng/L');
  if (s.probability !== null && p.seen.probability !== null && Math.abs(s.probability - p.seen.probability) >= 0.005)
    parts.push(`score ${pct(p.seen.probability)} → ${pct(s.probability)}`);
  else if (s.probability !== null && p.seen.probability === null) parts.push(`scored ${pct(s.probability)}`);
  if (!parts.length) parts.push('Chart updated');
  return {kind: 'new', text: parts.join(' · ') + ' · not yet seen'};
}

/* Repeat troponin: 3 h after the first result (0/3 h pathway). Before the chart is pulled,
   the first sample is assumed to be at arrival and the time is marked as an estimate. */
function repeatStatus(p, h) {
  if (h === null) return {state: 'unknown'};
  const vis = visibleTroponins(p, h), all = allTroponins(p);
  if (vis.length >= 2) return {state: 'done', values: vis.map(o => o.value)};
  if (p.extraction && !all.length) return {state: 'none'};
  const first = vis[0] || all[0];
  const dueAt = (first ? (first.takenAt ?? first.availableAt ?? 0) : 0) + REPEAT_AFTER_HOURS;
  if (h >= WINDOW_HOURS) return {state: 'missed'};
  return {state: h < dueAt ? 'due' : 'overdue', dueIn: dueAt - h, estimate: !p.extraction};
}

function windowCell(p, h) {
  if (h === null) return '<span class="muted">Arrival time unknown</span>';
  const left = WINDOW_HOURS - h, cls = h >= WINDOW_HOURS ? 'closed' : left <= 1 ? 'late' : '';
  return `<div class="win ${cls}"><div class="win-top"><strong>${minutesLabel(h)}</strong><small>${h >= WINDOW_HOURS ? '6 h window closed' : minutesLabel(left) + ' left'}</small></div>
    <div class="win-bar" role="progressbar" aria-label="Time since arrival" aria-valuemin="0" aria-valuemax="6" aria-valuenow="${Math.min(h, 6).toFixed(1)}" aria-valuetext="${minutesLabel(h)} of 6 hours"><i style="width:${Math.min(100, h / WINDOW_HOURS * 100)}%"></i><span class="win-mark" title="3 h: repeat troponin"></span></div></div>`;
}
function repeatCell(p, h) {
  const r = repeatStatus(p, h);
  if (r.state === 'done') return `<span class="trop done">✓ Resulted</span><small class="cell-sub">${r.values.map(numberLabel).join(' → ')} ng/L</small>`;
  if (r.state === 'due') return `<span class="trop due">◷ Due in ${minutesLabel(r.dueIn)}</span><small class="cell-sub">3 h after first troponin${r.estimate ? ' · estimated' : ''}</small>`;
  if (r.state === 'overdue') return `<span class="trop overdue">! Overdue ${minutesLabel(r.dueIn)}</span><small class="cell-sub">${r.estimate ? 'Estimated from arrival · chart not pulled' : 'No repeat result yet'}</small>`;
  if (r.state === 'missed') return `<span class="trop overdue">Not repeated</span><small class="cell-sub">Within the 6 h window</small>`;
  if (r.state === 'none') return `<span class="trop none">Not measured</span><small class="cell-sub">No troponin on the chart</small>`;
  return '<span class="muted">—</span>';
}
function rosterBadge(p, h) {
  const a = visibleAssessment(p, h);
  if (!a) return badge(p);
  const c = assessmentCategory(a);
  return `<span class="badge ${c === 'unassessed' ? 'neutral' : c}">${pct(a.probability)}${c === 'unassessed' ? '' : ' · ' + categoryText[c]}</span><small class="history-date">${timesAverage(a.probability, a.prevalence) || ''} average · as of ${hourLabel(a.at)}${scoreIsCurrent(p) ? '' : ' · out of date'}</small>`;
}
function flagMarkup(f) {
  return f ? `<span class="roster-flag ${f.kind}"><span class="flag-dot" aria-hidden="true"></span>${escapeHtml(f.text)}</span>` : '';
}

/* Sorting */
const ROSTER_SORTS = [['estimate', 'Highest estimate'], ['new', 'New results first'], ['troponin', 'Repeat troponin due'], ['window', 'Longest since arrival']];
let rosterSort = 'estimate';
function sortRoster(rows) {
  const h = new Map(rows.map(p => [p.id, elapsedHours(p)]));
  const est = p => visibleAssessment(p, h.get(p.id))?.probability ?? -1;
  const fresh = p => ({new: 2, unseen: 1}[rosterFlag(p, h.get(p.id))?.kind] || 0);
  const due = p => { const r = repeatStatus(p, h.get(p.id)); return r.state === 'overdue' ? -1000 + r.dueIn : r.state === 'due' ? r.dueIn : 1000; };
  const since = p => h.get(p.id) ?? -1;
  const cmp = {
    estimate: (a, b) => est(b) - est(a) || fresh(b) - fresh(a) || since(b) - since(a),
    new: (a, b) => fresh(b) - fresh(a) || est(b) - est(a),
    troponin: (a, b) => due(a) - due(b) || est(b) - est(a),
    window: (a, b) => since(b) - since(a),
  }[rosterSort];
  return rows.slice().sort(cmp);
}

/* Live updates: re-draw the roster rows every 30 s and announce new flags once. */
const announced = new Set();
function announceNewResults() {
  let count = 0;
  patients.forEach(p => {
    if (p.id === selectedId) return;
    const f = rosterFlag(p, elapsedHours(p));
    if (f?.kind !== 'new') return;
    const key = p.id + '|' + f.text;
    if (announced.has(key)) return;
    announced.add(key);
    toast(`${p.name}: ${f.text}`);
    count++;
  });
  return count;
}
function tickRoster() {
  if (view === 'patients' && !selectedId && document.getElementById('directoryRows')) renderRows();
  announceNewResults();
}
setInterval(tickRoster, 30000);

/* Collapsible sidebar (wide screens only; on narrow screens the sidebar is already a top bar). */
const sidebarKey = 'better-sidebar-collapsed';
function setSidebarCollapsed(collapsed) {
  document.body.classList.toggle('sb-collapsed', collapsed);
  const b = document.getElementById('toggleSidebar');
  if (b) { b.setAttribute('aria-expanded', String(!collapsed)); b.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar'); b.title = (collapsed ? 'Expand sidebar' : 'Collapse sidebar') + ' ( [ )'; }
  try { localStorage.setItem(sidebarKey, collapsed ? '1' : '0'); } catch {}
}
document.addEventListener('DOMContentLoaded', () => {
  let collapsed = false;
  try { collapsed = localStorage.getItem(sidebarKey) === '1'; } catch {}
  setSidebarCollapsed(collapsed);
  document.getElementById('toggleSidebar')?.addEventListener('click', () => setSidebarCollapsed(!document.body.classList.contains('sb-collapsed')));
  document.addEventListener('keydown', e => {
    if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable]')) return;
    setSidebarCollapsed(!document.body.classList.contains('sb-collapsed'));
  });
});

/* ---- ED board: what to do next for each patient ---- */
/* urgency: now (act now) · soon (within ~30 min) · wait (scheduled) · info (working) · done */
function nextAction(p, h) {
  if (busy.has(p.id)) return {label: busy.get(p.id).replace(/…$/, ''), tab: 'chart', urgency: 'info'};
  if (p.completed) return {label: 'Encounter saved', tab: 'encounter', urgency: 'done'};
  const f = rosterFlag(p, h), r = repeatStatus(p, h), left = h === null ? null : WINDOW_HOURS - h;
  if (!p.extraction) return {label: 'Pull chart', tab: 'chart', urgency: h > 0.5 ? 'now' : 'soon'};
  if (!p.confirmed) return {label: 'Confirm chart facts', tab: 'chart', urgency: 'now'};
  if (f?.kind === 'new') return {label: 'Review new result', tab: 'summary', urgency: 'now'};
  if (r.state === 'overdue') return {label: 'Repeat troponin overdue', tab: 'overtime', urgency: 'now'};
  if (r.state === 'missed') return {label: 'No repeat troponin in 6 h', tab: 'overtime', urgency: 'now'};
  if (left !== null && left > 0 && left <= 1) return {label: 'Decide disposition', tab: 'assessment', urgency: 'now'};
  if (r.state === 'due' && r.dueIn <= 0.5) return {label: `Draw repeat troponin · ${minutesLabel(r.dueIn)}`, tab: 'overtime', urgency: 'soon'};
  if (p.reviewedRevision !== p.revision) return {label: 'Review assessment', tab: 'assessment', urgency: 'soon'};
  if (r.state === 'due') return {label: `Repeat troponin in ${minutesLabel(r.dueIn)}`, tab: 'overtime', urgency: 'wait'};
  return {label: 'Save encounter', tab: 'assessment', urgency: 'wait'};
}
function actionMarkup(p, h) {
  const a = nextAction(p, h), icon = {now: '!', soon: '◷', wait: '·', info: '', done: '✓'}[a.urgency];
  return `<button class="next-action ${a.urgency}" data-open="${escapeHtml(p.id)}" data-tab="${a.tab}">${a.urgency === 'info' ? '<span class="spinner" aria-hidden="true"></span>' : `<span class="na-icon" aria-hidden="true">${icon}</span>`}<span>${escapeHtml(a.label)}</span><span class="na-go" aria-hidden="true">→</span></button>`;
}

/* Board filters double as the summary counts at the top of the page. */
const ROSTER_FILTERS = [
  ['all', 'All patients', ''], ['action', 'Action now', 'alert'], ['new', 'New results', 'alert'],
  ['trop', 'Troponin due soon', 'warn'], ['closing', 'Under 1 h left', 'warn'], ['high', 'High likelihood', 'alert'], ['review', 'Needs review', ''],
];
function rosterFilter(p, h, id) {
  if (id === 'all') return true;
  if (id === 'action') return nextAction(p, h).urgency === 'now';
  if (id === 'new') return !!rosterFlag(p, h);
  if (id === 'trop') { const r = repeatStatus(p, h); return r.state === 'overdue' || (r.state === 'due' && r.dueIn <= 0.5); }
  if (id === 'closing') return h !== null && h < WINDOW_HOURS && WINDOW_HOURS - h <= 1;
  if (id === 'high') return patientCategory(p) === 'high';
  if (id === 'review') return p.reviewedRevision !== p.revision;
  return true;
}
const clockLabel = () => new Date(nowMs()).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});

/* 0 → 6 h lane: hour grid, troponin results as dots, the repeat due time as a marker. */
function laneCell(p, h) {
  if (h === null) return '<span class="muted">Arrival time unknown</span>';
  const left = WINDOW_HOURS - h, cls = h >= WINDOW_HOURS ? 'closed' : left <= 1 ? 'late' : '';
  const pos = t => Math.max(0, Math.min(100, t / WINDOW_HOURS * 100)).toFixed(1) + '%';
  const dots = visibleTroponins(p, h).map(o => `<span class="lane-dot" style="left:${pos(o.takenAt ?? o.availableAt ?? 0)}" title="hs-troponin ${numberLabel(o.value)} ng/L at ${hourLabel(o.takenAt ?? o.availableAt)}"></span>`).join('');
  const r = repeatStatus(p, h);
  const due = (r.state === 'due' || r.state === 'overdue') ? `<span class="lane-due ${r.state}" style="left:${pos(h + r.dueIn)}" title="Repeat troponin due"></span>` : '';
  return `<div class="win ${cls}"><div class="win-top"><strong>${minutesLabel(h)}</strong><small>${h >= WINDOW_HOURS ? 'window closed' : minutesLabel(left) + ' left'}</small></div>
    <div class="win-bar" role="progressbar" aria-label="Time since arrival" aria-valuemin="0" aria-valuemax="6" aria-valuenow="${Math.min(h, 6).toFixed(1)}" aria-valuetext="${minutesLabel(h)} of 6 hours"><i style="width:${pos(h)}"></i>${dots}${due}</div></div>`;
}

/* Pull every chart that has not been pulled yet, one at a time. Each still needs the
   clinician to confirm its facts before it is scored. */
async function pullAllCharts() {
  const todo = patients.filter(p => !p.extraction && !busy.has(p.id));
  if (!todo.length) { toast('Every chart has been pulled.'); return; }
  const refresh = () => { if (view === 'patients' && !selectedId && document.getElementById('directoryRows')) renderRows(); };
  toast(`Pulling ${todo.length} chart${todo.length > 1 ? 's' : ''}. Confirm each one to score it.`);
  for (const p of todo) {
    const run = pullChart(p);
    refresh();
    await run;
    refresh();
  }
  const failed = todo.filter(p => flowErrors.has(p.id)).length;
  toast(failed ? `${failed} chart${failed > 1 ? 's' : ''} could not be pulled. Open them to see why.` : 'Charts pulled. Confirm each one to score it.');
}
