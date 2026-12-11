'use strict';
const params = new URLSearchParams(location.search);
const role = params.get('view');
const caseId = params.get('case');
const root = document.querySelector('#care');
const esc = escapeHtml;
const references = {
  blood: 'https://medlineplus.gov/lab-tests/troponin-test/',
  ecg: 'https://medlineplus.gov/lab-tests/electrocardiogram/',
};
const questions = [
  'What do my test results mean when you look at them together?',
  'What changes should I tell you about right away?',
  'What is the next step, and when will we talk again?',
];
let health, storeKey, record, lastSnapshot;
let nurseTab = 'observations';
const selected = new Set();
let personalQuestion = '';
let requestText = '';
let bedsideText = '';
let handoffRevision = null;
let handoffNotice = '';
const announce = text => { document.querySelector('#notice').textContent = text; };
const timing = hour => hour === 0 ? 'Arrival' : Number.isFinite(hour) ? '+'+Number(hour.toFixed(2))+' h' : 'Time unrecorded';
function getScore(p) {
  const score = p.prediction;
  return p.confirmed && p.predictedRevision === p.revision && health?.model_status === 'ready' &&
    score?.model_status === 'ready' && score.model?.kind === health.model_selection &&
    health.model_version && score.model.version === health.model_version &&
    Number.isFinite(score.probability) && score.probability>=0 && score.probability<=1 ? score : null;
}
function direction(rows) {
  if (rows.length < 2 || rows[0].takenAt === rows.at(-1).takenAt) return '';
  const first = rows[0], last = rows.at(-1);
  if (rows.some(o=>(o.takenAt===first.takenAt && o.value!==first.value) ||
                   (o.takenAt===last.takenAt && o.value!==last.value))) return '';
  const change = last.value - first.value;
  return change > 0 ? 'higher' : change < 0 ? 'lower' : 'the same';
}
function currentFacts(p) { return p.extraction?.facts || []; }
function present(p, field) { return currentFacts(p).filter(f=>f.field===field && f.status==='present'); }
function factValue(f) {
  const value = String(f.value || '').trim(), unit = (f.unit || '').trim();
  return [value,unit && !value.endsWith(unit) ? unit : ''].filter(Boolean).join(' ');
}
function patient(p) {
  const rows = p.confirmed ? troponinObservations(p) : [];
  const trend = direction(rows);
  const message = !p.confirmed ? 'Your results are awaiting confirmation.' : trend ? (trend==='the same'?'Your first and latest levels were the same.':'Your latest troponin level was '+trend+' than your first.') :
    rows.length === 1 ? 'One heart blood test is available.' : rows.length ? 'Your blood test results are available.' : 'No timed heart blood test is available here yet.';
  const explanation = !p.confirmed ? 'You can read about the tests and choose questions for your next conversation with the care team.' :
    rows.length ? 'This test measures troponin, a protein that can enter the blood when heart muscle is injured. Your team uses your symptoms, heart tracing and blood tests together to understand the cause.' :
    'Your care team can tell you which tests have been done and what they mean for you.';
  const score = getScore(p);
  const approved = score?.model.kind === 'approved';
  const kidneyContext = p.confirmed && present(p,'ckd').length > 0;
  const ecgDocumented = p.confirmed && currentFacts(p).some(f=>f.field.startsWith('ecg_'));
  return `<div class="patient-page"><header class="visit-head"><span class="eyebrow">First six hours of your visit</span><h1>Your heart tests</h1><p>Prepared for <strong>${esc(p.name)}</strong></p></header>
    <div class="patient-grid"><section class="result-letter"><h2>${esc(message)}</h2><p>${explanation}</p>
    ${rows.length ? `<details class="numbers"><summary>See my blood test numbers</summary><ol>${rows.map(o=>`<li><span>${o.takenAt===0?'On arrival':esc(o.takenAt)+(o.takenAt===1?' hour':' hours')+' after arrival'}</span><strong>${esc(o.value)} <small>ng/L</small></strong></li>`).join('')}</ol><p>ng/L means nanograms per litre of blood.</p></details>` : ''}
    ${approved?`<details class="numbers"><summary>See my computer estimate</summary><p>Using your chart, the model estimated a ${Math.round(score.probability*100)}% chance of a heart attack at presentation. Ask your clinician how this estimate fits your tests.</p></details>`:''}
    </section><aside class="bedside"><span class="eyebrow">While you’re here</span><h2>Feeling different?</h2><p>If you have new chest discomfort, feel more short of breath or feel faint, tell your nurse now. Use the call bell if you need help.</p></aside></div>
    <div class="patient-lower"><section class="guide"><h2>Understand the tests</h2>
    <details><summary>Does this blood test mean I had a heart attack?</summary><p>A heart attack is one possible cause of a high troponin result. Other conditions can also affect it. ${kidneyContext?'Your chart mentions kidney disease, which can affect troponin levels. Ask how it fits with the rest of your tests.':'Ask your clinician what the results mean alongside your symptoms and heart tracing.'}</p><a href="${references.blood}" target="_blank" rel="noopener">MedlinePlus troponin guide ↗</a></details>
    <details><summary>Why measure troponin more than once?</summary><p>Troponin levels can change over time. Comparing samples helps your team interpret what a single test cannot show.</p><a href="${references.blood}" target="_blank" rel="noopener">Read about troponin at MedlinePlus ↗</a></details>
    <details><summary>What is a heart tracing?</summary><p>An ECG records the electrical activity of your heart. ${ecgDocumented?'Your chart includes ECG findings. Ask your team to go through them with you.':'Your team can tell you whether a tracing is needed.'}</p><a href="${references.ecg}" target="_blank" rel="noopener">Read about ECGs at MedlinePlus ↗</a></details></section>
    <section class="questions"><h2>My questions</h2><p>Choose what you want to ask at your bedside.</p>
    ${questions.map((q,i)=>`<label><input type="checkbox" value="${i}" data-question ${selected.has(i)?'checked':''}><span>${esc(q)}</span></label>`).join('')}
    <label class="personal-label" for="personalQuestion">My own question</label><textarea id="personalQuestion" rows="2" maxlength="300" placeholder="What else would you like to ask?">${esc(personalQuestion)}</textarea>
    <button id="showQuestions" disabled>Show my questions</button> <small id="questionCount"></small></section></div></div>`;
}
const vitalFields = [['blood_pressure','Blood pressure'],['heart_rate','Heart rate'],['respiratory_rate','Respiratory rate'],['oxygen_saturation','Oxygen saturation']];
function vitalStrip(p) {
  return `<section class="vitals" aria-label="Vital signs">${vitalFields.map(([field,label])=>{
    const facts = present(p,field);
    return `<div><h3>${label}</h3>${facts.length?facts.map(f=>`<details><summary><strong>${esc(factValue(f))}</strong><small>${esc(f.observed_time || 'Time unrecorded')}</small></summary><p>${esc(f.source_text || 'No source quote available.')}</p></details>`).join(''):'<span class="empty-value">Unrecorded</span>'}</div>`;
  }).join('')}</section>`;
}
const ecgLabels = {
  ecg_st_elevation:'ST elevation', ecg_st_depression:'ST depression', ecg_t_wave_inversion:'T-wave inversion',
  ecg_q_waves:'Q waves', ecg_change_chronicity:'Prior comparison', ecg_rhythm:'Rhythm', ecg_rate:'Rate',
};
function chartECG(f) {
  const label = ecgLabels[f.field] || f.field.slice(4).replaceAll('_',' ');
  const value = f.status==='present' ? factValue(f) || 'Present' : f.status==='absent' ? 'Absent' : f.value || 'Unknown';
  return [label,value];
}
function withdrawalNote(p) {
  const edits = (p.voiceSourceEvents || []).filter(e=>e.revision===p.revision);
  const withdrawn = edits.flatMap(e=>e.withdrawn_observations || []);
  if (!withdrawn.length) return '';
  return withdrawn.length===1 ? 'One troponin result was withdrawn in this revision.' : withdrawn.length+' troponin results were withdrawn in this revision.';
}
function observationSheet(p, rows) {
  const order = Object.keys(ecgLabels);
  const ecg = currentFacts(p).filter(f=>f.field.startsWith('ecg_')).sort((a,b)=>order.indexOf(a.field)-order.indexOf(b.field));
  const change = direction(rows);
  const delta = change ? Number((rows.at(-1).value-rows[0].value).toFixed(3)) : null;
  return `<section class="ledger"><div class="section-heading"><h2>Troponin results</h2><small>First 6 hours</small></div>
    ${delta!==null?`<p class="sample-change"><b>${delta>0?'+':''}${delta} ng/L</b> from first to latest sample</p>`:rows.length===1?'<p class="sample-change">One result available. Serial change unavailable.</p>':''}
    ${withdrawalNote(p)?'<p class="correction">'+esc(withdrawalNote(p))+'</p>':''}
    ${rows.length?`<table><thead><tr><th scope="col">Collected</th><th scope="col">Available</th><th scope="col">Result</th></tr></thead><tbody>${rows.map(o=>`<tr><td>${timing(o.takenAt)}</td><td>${timing(o.availableAt)}</td><td><strong>${esc(o.value)}</strong> ng/L</td></tr>`).join('')}</tbody></table>`:'<p>No eligible timed results in this record.</p>'}
    ${rows.length?`<details><summary>Measurement sources</summary>${rows.map(o=>`<p><b>${esc(o.value)} ng/L</b> · ${esc(currentFacts(p).find(f=>f.id===o.factId)?.source_text || o.source || 'Source quote unavailable.')}</p>`).join('')}</details>`:''}</section>
    <section class="ledger ecg-record"><h2>ECG record</h2>${ecg.length?ecg.map(f=>`<details><summary>${esc(chartECG(f)[0])} <b>${esc(chartECG(f)[1])}</b></summary><p>${esc(f.source_text || 'No source quote available.')}</p></details>`).join(''):'<p>No ECG findings in this chart.</p>'}</section>`;
}
function handoffParts(p,rows) {
  const conditions = ['ckd','diabetes','hypertension'].flatMap(field=>present(p,field)).map(f=>f.value || f.source_text).filter(Boolean);
  const ecg = currentFacts(p).filter(f=>f.field==='ecg_st_elevation');
  const states = [...new Set(ecg.map(f=>f.status))];
  const st = states.length===1 && ['present','absent'].includes(states[0]) ? 'ST elevation documented '+states[0]+'.' : 'ST elevation status unresolved.';
  const result = rows.length ? 'Troponin '+rows.map(o=>o.value+' ng/L ('+timing(o.takenAt)+')').join(', ')+'.' : 'No eligible timed troponin results.';
  return [
    ['Situation', [p.name,p.bed,p.reason].filter(Boolean).join(' · ')],
    ['Background', conditions.length?conditions.join(' · '):'No positive history of kidney disease, diabetes or hypertension appears in the extracted findings.'],
    ['Assessment', [result,st,withdrawalNote(p)].filter(Boolean).join(' ')],
  ];
}
function handoff(p,rows) {
  if (!p.confirmed) return '<section class="ledger"><h2>Chart confirmation pending</h2><p>The physician can confirm the extracted chart before it is used to prepare a handoff.</p></section>';
  return `<section class="ledger handoff"><div class="section-heading"><h2>SBAR handoff</h2><small>Draft · revision ${esc(p.revision)}</small></div>
    ${handoffParts(p,rows).map(([label,value])=>`<div class="sbar-line"><h3>${label}</h3><p>${esc(value)}</p></div>`).join('')}
    <label for="bedside">Bedside assessment <small>(optional)</small></label><textarea id="bedside" rows="2" maxlength="1000" placeholder="Add what you observed at the bedside.">${esc(bedsideText)}</textarea>
    <label for="request">Recommendation / request</label><textarea id="request" rows="3" maxlength="1000" placeholder="What do you need the receiving clinician to review?">${esc(requestText)}</textarea>
    <div class="copy-row"><button id="copyHandoff" ${requestText.trim()?'':'disabled'}>Copy handoff</button><small id="copyStatus" role="status">${esc(handoffNotice || 'Local draft for verbal handoff.')}</small></div></section>`;
}
function nurse(p) {
  const rows = troponinObservations(p);
  const loaded = p.extraction || rows.length;
  const state = p.confirmed ? 'Confirmed chart' : loaded ? 'Unconfirmed extraction' : 'Chart not loaded';
  return `<div class="nurse-page"><header class="nurse-head"><div class="eyebrow">Bedside record</div><h1>${esc(p.name)}</h1><p>${esc(p.bed)} · ${esc(p.reason || 'Presenting concern unrecorded')}</p><div class="chart-tag">${state} · Revision ${esc(p.revision)}</div></header>
    ${loaded || p.confirmed ? vitalStrip(p) : '<section class="ledger"><h2>Admission findings unavailable</h2><p>Open this encounter in the physician workspace to load its chart in this browser.</p></section>'}<nav class="nurse-tabs" aria-label="Nursing view">${[['observations','Observations'],['handoff','Prepare handoff']].map(([key,name])=>`<button data-tab="${key}" aria-pressed="${key===nurseTab}">${name}</button>`).join('')}</nav>
    <div class="nurse-content">${nurseTab==='handoff'?handoff(p,rows):loaded || p.confirmed ? observationSheet(p,rows) : ''}</div></div>`;
}

function paintQuestions() {
  const count = selected.size + Number(Boolean(personalQuestion.trim()));
  document.querySelector('#questionCount').textContent = count ? count+(count===1?' question':' questions') : '';
  document.querySelector('#showQuestions').disabled = !count;
}
function draw() {
  document.querySelector('#watchLink').hidden = false;
  const openDetails = [...root.querySelectorAll('details')].filter(d=>d.open).map(d=>d.querySelector('summary')?.textContent);
  const focused = document.activeElement;
  const editing = focused.id==='personalQuestion' || (['request','bedside'].includes(focused.id) && record.revision===handoffRevision);
  const position = editing ? [focused.selectionStart,focused.selectionEnd] : null;
  root.innerHTML = role==='patient' ? patient(record) : nurse(record);
  for (const detail of root.querySelectorAll('details')) {
    detail.open = openDetails.includes(detail.querySelector('summary')?.textContent);
  }
  if (editing && document.getElementById(focused.id)) {
    const input = document.getElementById(focused.id);
    input.focus({preventScroll:true});
    input.setSelectionRange(...position);
  }
  if (role==='patient') paintQuestions();
}
function resetDraft() {
  handoffRevision = null;
  requestText = '';
  bedsideText = '';
}
function unavailable(message) {
  document.querySelector('#watchLink').hidden = true;
  record = null;
  lastSnapshot = null;
  resetDraft();
  handoffNotice = '';
  document.querySelector('#questionSheet').close();
  root.innerHTML = `<section class="unavailable"><h1>Encounter unavailable</h1><p>${esc(message)}</p><button id="retry">Try again</button></section>`;
}
function readChart() {
  if (!storeKey) return;
  try {
    const raw = localStorage.getItem(storeKey);
    const saved = raw === null ? null : JSON.parse(raw);
    if (saved && (saved.version!==2 || !Array.isArray(saved.patients))) throw Error();
    const stored = saved?.patients.find(item=>item.id===caseId);
    const seed = CASES.find(item=>item.id===caseId);
    const next = stored || (seed && {...seed,revision:1,confirmed:false});
    if (!next) return unavailable('Open this encounter from its physician workspace in the same browser.');
    const signature = JSON.stringify([storeKey,next,health.model_version,health.model_status]);
    if (lastSnapshot===signature) return;
    if (record && (record.revision!==next.revision || (record.confirmed && !next.confirmed))) {
      handoffNotice = requestText || bedsideText ? 'The chart changed. The previous draft was cleared. Review this revision before copying.' : '';
      resetDraft();
      announce(role==='patient' ? 'Your test summary has been updated.' : handoffNotice || 'The chart revision has changed.');
    }
    record = next;
    lastSnapshot = signature;
    draw();
  } catch { unavailable('The saved encounter could not be read in this browser.'); }
}
let refreshId = 0;
async function connect() {
  const id = ++refreshId;
  try {
    const response = await fetch('/health',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw Error();
    const next = await response.json();
    if (id!==refreshId) return;
    if (!['mock','approved','unavailable'].includes(next.model_selection)) throw Error();
    const key = clinicalStorageKey(next.model_selection);
    if (key!==storeKey) {
      resetDraft();
      handoffNotice = '';
      selected.clear();
      personalQuestion = '';
      document.querySelector('#questionSheet').close();
    }
    health = next;
    storeKey = key;
    readChart();
  } catch {
    if (id!==refreshId) return;
    storeKey = null;
    unavailable('The clinical service could not be reached.');
  }
}
root.addEventListener('input',event=>{
  if (event.target.id==='personalQuestion') {
    personalQuestion = event.target.value;
    paintQuestions();
  }
  if (['request','bedside'].includes(event.target.id)) {
    if (event.target.id==='request') requestText = event.target.value;
    else bedsideText = event.target.value;
    handoffRevision = record.revision;
    handoffNotice = '';
    document.querySelector('#copyHandoff').disabled = !requestText.trim();
    document.querySelector('#copyStatus').textContent = 'Local draft for verbal handoff.';
  }
});
root.addEventListener('change',event=>{
  if (!event.target.matches('[data-question]')) return;
  const i = Number(event.target.value);
  if (event.target.checked) selected.add(i); else selected.delete(i);
  paintQuestions();
});
root.addEventListener('click',async event=>{
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id==='retry') { void connect(); return; }
  if (button.dataset.tab) {
    nurseTab = button.dataset.tab;
    draw();
    root.querySelector(`[data-tab="${nurseTab}"]`).focus();
  }
  if (button.id==='showQuestions') {
    const dialog = document.querySelector('#questionSheet');
    const list = questions.filter((_,i)=>selected.has(i));
    if (personalQuestion.trim()) list.push(personalQuestion.trim());
    dialog.querySelector('ol').innerHTML = list.map(q=>'<li>'+esc(q)+'</li>').join('');
    dialog.showModal();
  }
  if (button.id==='copyHandoff') {
    readChart();
    if (!record?.confirmed || handoffRevision!==record.revision || !requestText.trim() || !button.isConnected) return;
    const lines = handoffParts(record,troponinObservations(record)).map(([label,text])=>label+' — '+text);
    if (bedsideText.trim()) lines.push('Nurse bedside assessment — '+bedsideText.trim());
    const revision = record.revision;
    const text = ['SBAR draft · chart revision '+revision,...lines,'Recommendation / request — '+requestText.trim()].join('\n');
    const status = document.querySelector('#copyStatus');
    try {
      await navigator.clipboard.writeText(text);
      if (status.isConnected) status.textContent = 'Copied to clipboard · revision '+revision;
    } catch { if (status.isConnected) status.textContent = 'Clipboard unavailable. Select the draft text to copy manually.'; }
  }
});
if (['nurse','patient'].includes(role) && caseId) {
  document.body.classList.add(role);
  const name = role==='patient'?'Patient view':'Nursing workspace';
  document.title = 'Dil · '+name;
  document.querySelector('#roleName').textContent = name;
  window.addEventListener('storage',e=>{ if (!e.key || e.key===storeKey) readChart(); });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) void connect(); });
  void connect();
} else {
  root.innerHTML = '<section class="unavailable"><h1>Choose a care view</h1><p>Open a patient chart and choose Patient view or Nurse view from the workspace menu.</p><a href="./">Open physician workspace</a></section>';
}
