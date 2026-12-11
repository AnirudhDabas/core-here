'use strict';
const $ = s => document.querySelector(s);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey='better-clinician-v2';
/* A patient starts as an identity and a pointer to today's note. Everything clinical is filled by the chart flow (chart.js). */
function newPatient(seed){return {noteText:'',extraction:null,proposedInput:null,input:null,mappingNotes:[],history:null,prediction:null,predictedRevision:null,temporal:{observations:[],assessments:[]},revision:1,confirmed:false,reviewedRevision:null,notes:[],completed:false,...seed};}
function freshPatients(){return structuredClone(CASES).map(c=>newPatient({...c,arrivedAt:new Date(Date.now()-(c.arrivedMinutesAgo??60)*60000).toISOString()}));}
let patients=freshPatients(), storageAvailable=true;
try {const saved=JSON.parse(localStorage.getItem(storageKey)); if(saved?.version===2 && Array.isArray(saved.patients) && saved.patients.every(p=>typeof p.id==='string' && 'extraction' in p && p.temporal && Array.isArray(p.notes)))patients=saved.patients;} catch {storageAvailable=false;}
CASES.filter(c=>!patients.some(p=>p.id===c.id)).forEach(c=>patients.push(newPatient({...c,arrivedAt:new Date(Date.now()-(c.arrivedMinutesAgo??60)*60000).toISOString()})));
patients.forEach(p=>{const c=CASES.find(x=>x.id===p.id);if(c){p.name=c.name;p.initials=c.initials;}});
patients.forEach(p=>{if(!p.arrivedAt){const c=CASES.find(x=>x.id===p.id);p.arrivedAt=new Date(Date.now()-(c?.arrivedMinutesAgo??60)*60000).toISOString();}});
for (const patient of patients) {
  for (const note of patient.notes || []) {
    if (note.type === 'Encounter note') note.type = 'Session note';
    for (const edit of note.editHistory || []) {
      if (edit.type === 'Encounter note') edit.type = 'Session note';
    }
  }
}
let selectedId=null,view='patients',activeTab='summary',query='',filter='all',drafts={},toastTimer;
let workspaceModelStatus = 'checking';
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({version:2,patients}));}catch{storageAvailable=false;toast('Browser storage unavailable. Changes will last for this session only.');}}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4500);}
const current=()=>patients.find(p=>p.id===selectedId);
let recentIds=[];
const categoryText={high:'High likelihood',intermediate:'Intermediate likelihood',low:'Low likelihood',unassessed:'Not assessed'};
function badge(p){const a=latestModelAssessment(p),category=patientCategory(p);if(!a)return `<span class="badge neutral">${p.extraction?p.confirmed?'Not scored':'Chart unconfirmed':'Chart not pulled'}</span>`;return `<span class="badge ${category==='unassessed'?'neutral':category}">${pct(a.probability)}${category==='unassessed'?'':' · '+categoryText[category]}</span><small class="history-date">${timesAverage(a.probability,a.prevalence)||''} average${scoreIsCurrent(p)?'':' · out of date'}</small>`;}
const ageSex=p=>p.input?[(p.input.age??'age unknown')+(p.input.age!==null?' y':''),p.input.sex].filter(Boolean).join(' · '):'chart not pulled';
function reviewText(p){return p.completed?'Encounter saved':p.reviewedRevision===p.revision?'Reviewed':p.reviewedRevision?'Review outdated':p.confirmed?'Ready for review':'Chart unconfirmed';}
function sidebar(){
 $('#patientCount').textContent=patients.length;
 $('#recentPatients').innerHTML=[...new Set([...recentIds,...patients.map(p=>p.id)])].slice(0,4).map(id=>patients.find(p=>p.id===id)).filter(Boolean).map(p=>`<button class="recent ${p.id===selectedId?'selected':''}" data-patient="${escapeHtml(p.id)}" title="${escapeHtml(p.name)} · ${escapeHtml(p.bed)}"><span class="mini-avatar">${escapeHtml(p.initials)}</span><span>${escapeHtml(p.name)}<small>${(()=>{const [,l,t]=careStatusInfo(careStatus(p,elapsedHours(p)).id);return `<i class="recent-status ${t}" title="${escapeHtml(l)}"></i>`;})()}${escapeHtml(p.bed)} · ${escapeHtml(careStatusInfo(careStatus(p,elapsedHours(p)).id)[1])}</small></span></button>`).join('');
 $('#patientsNav').classList.toggle('active',view==='patients'&&!selectedId);$('#settingsNav').classList.toggle('active',view==='settings');
 $('#recentPatients').querySelectorAll('[data-patient]').forEach(b=>b.onclick=()=>openPatient(b.dataset.patient));
}
function openPatient(id){stopClinicianTools();markSeen(current());view='patients';recentIds=[id,...recentIds.filter(x=>x!==id)];selectedId=id;activeTab=patients.find(p=>p.id===id)?.extraction?'summary':'chart';render();window.scrollTo(0,0);}
function showPatients(){stopClinicianTools();markSeen(current());view='patients';selectedId=null;render();}
function showSettings(){stopClinicianTools();markSeen(current());view='settings';selectedId=null;render();}
function setTab(tab) {
  if (tab === activeTab) return;
  const previous = $('.tabs .tab.active');
  const scroll = previous?.parentElement.scrollLeft ?? 0;
  const before = previous?.getBoundingClientRect();
  const animate = before && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const transform = animate ? getComputedStyle(previous, '::before').transform : 'none';
  const offset = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
  stopClinicianTools();
  activeTab = tab;
  render();
  const next = $('.tabs .tab.active');
  if (!next) return;
  const tabs = next.parentElement;
  tabs.scrollLeft = scroll;
  const edge = next.getBoundingClientRect(), bounds = tabs.getBoundingClientRect();
  if (edge.right > bounds.right) tabs.scrollLeft += edge.right - bounds.right + 5;
  if (edge.left < bounds.left) tabs.scrollLeft -= bounds.left - edge.left + 5;
  if (!animate) return;
  const after = next.getBoundingClientRect();
  if (!after.width) return;
  next.style.setProperty('--tab-offset', (before.left + (offset?.e ?? 0) - after.left) + 'px');
  next.style.setProperty('--tab-scale', String(before.width * (offset?.a ?? 1) / after.width));
  next.classList.add('tab-arriving');
  $('#patientContent').classList.add('panel-arriving');
}
function render(){closeConversationInput();cleanupToolUrls();sidebar(); if(!selectedId)syncWorkspaceVoice(null); if(view==='settings'){renderSettings();return;} if(!selectedId){$('#breadcrumb').innerHTML='Workspace <span>/</span> My patients';renderRoster();}else{const p=current();if(!p){showPatients();return;}markSeen(p);$('#breadcrumb').innerHTML=`My patients <span>/</span> ${escapeHtml(p.name)}`;renderPatient(p);}}
function renderRoster(){
 $('#main').innerHTML=`<div class="board-head"><div><h1>My patients</h1><p class="board-sub" id="boardSub"></p></div><div class="board-actions"><button class="button small spark" id="handoffBtn" title="Cohere drafts a cited shift handoff from the board">✦ Handoff summary</button><button class="button small" id="pullAll" title="Extract every chart that has not been pulled yet">⇣ Pull all charts</button><button class="button small replay" id="replayBtn" aria-pressed="false" title="Demo: play the shift forward 10 minutes every 1.5 seconds">▶ Replay shift</button><button class="button small" id="advanceClock" title="Demo: move the clock forward 30 minutes">◷ +30 min</button><button class="button primary small" id="addPatient"><span class="plus" aria-hidden="true">+</span>Add patient</button></div></div>
 <div class="kpis" role="group" aria-label="Filter patients" id="kpis"></div>
 <section class="panel board"><div class="board-toolbar"><form class="ask-board" id="askForm" role="search" aria-label="Ask the board"><span class="ask-spark" aria-hidden="true">✦</span><input id="askInput" autocomplete="off" placeholder="Ask the board, or ask it to update a status or draft a note…" aria-label="Ask a question about the board"><button class="ask-mic" type="button" id="askMic" data-state="idle" aria-label="Speak a request" title="Speak to the board (e.g. “Mark bed 12 for cardiology consult”)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button><button class="button small primary" type="submit">Ask</button></form><label class="search"><span class="search-lens" aria-hidden="true"></span><input type="search" id="patientSearch" aria-label="Search patients by name, record ID, or location" placeholder="Search name, record ID, or bed…" value="${escapeHtml(query)}"></label><label class="sort-label">Sort by <select id="rosterSort">${ROSTER_SORTS.map(([id,label])=>`<option value="${id}" ${rosterSort===id?'selected':''}>${label}</option>`).join('')}</select></label></div><div id="askResult"></div><div id="directoryRows"></div><div class="table-foot"><span id="resultCount"></span><span>Likelihood is the model’s probability of MI at presentation from the first 6 h of information, scored once the chart is confirmed.${cutoffs(.05)?'':' Set Low/High cut-offs in Settings for labels.'}</span></div></section>${!storageAvailable?'<p class="notice">Browser storage unavailable. Changes are kept only for this session.</p>':''}`;
 $('#addPatient').onclick=()=>$('#newPatientDialog').showModal();
 $('#patientSearch').oninput=e=>{query=e.target.value;renderRows();};
 $('#rosterSort').onchange=e=>{rosterSort=e.target.value;renderRows();};
 $('#pullAll').onclick=pullAllCharts;
 $('#handoffBtn').onclick=generateHandoff;
 $('#askForm').onsubmit=e=>{e.preventDefault();askBoard($('#askInput').value);};
 $('#advanceClock').onclick=()=>{setClockOffset(clockOffsetMs+30*60000);renderRows();if(!announceNewResults())toast('Clock moved forward 30 minutes.');queueWatch();paintReplay();};
 $('#replayBtn').onclick=startReplay;paintReplay();
 $('#askMic').onclick=toggleMic;
 renderRows();
}
function renderRows(){
 watchBaseline();
 const hours=new Map(patients.map(p=>[p.id,elapsedHours(p)]));
 if(!ROSTER_FILTERS.some(([id])=>id===filter))filter='all';
 $('#pullAll').hidden=!patients.some(p=>!p.extraction&&!busy.has(p.id));
 $('#boardSub').textContent=`${patients.length} in the ED · ${patients.filter(p=>latestModelAssessment(p)).length} scored · ${clockLabel()}`;
 $('#kpis').innerHTML=ROSTER_FILTERS.map(([id,label,tone])=>{const n=patients.filter(p=>rosterFilter(p,hours.get(p.id),id)).length;return `<button class="kpi ${tone} ${n?'':'zero'} ${filter===id?'active':''}" data-filter="${id}" aria-pressed="${filter===id}"><strong>${n}</strong><span>${label}</span></button>`;}).join('');
 $('#kpis').querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=filter===b.dataset.filter&&filter!=='all'?'all':b.dataset.filter;renderRows();});
 const only=askIds();
 $('#askResult').innerHTML=askMarkup();
 $('#askResult').querySelectorAll('[data-ask-clear]').forEach(b=>b.onclick=()=>{askState=null;renderRows();});
 bindActions($('#askResult'));
 $('#askResult').querySelectorAll('[data-open-patient]').forEach(b=>b.onclick=()=>openPatient(b.dataset.openPatient));
 const rows=sortRoster(patients.filter(p=>[p.name,p.id,p.bed].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))&&rosterFilter(p,hours.get(p.id),filter)&&(!only||only.has(p.id))));
 if(only&&askState.patient_ids.length){const order=askState.patient_ids;rows.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));}
 $('#resultCount').textContent=`Showing ${rows.length} of ${patients.length} · ${ROSTER_SORTS.find(([id])=>id===rosterSort)[1].toLowerCase()}`;
 $('#directoryRows').innerHTML=rows.length?`<div class="table-wrap"><table class="roster"><thead><tr><th>Patient</th><th>Status</th><th>Since arrival <span class="th-sub">0 → 6 h</span></th><th>Repeat troponin</th><th>MI likelihood</th><th>Next action</th></tr></thead><tbody>${rows.map(p=>{const h=hours.get(p.id),f=rosterFlag(p,h);return `<tr class="${f?.kind==='new'?'has-new':''}" data-row="${escapeHtml(p.id)}"><td><button class="patient-name person" data-patient="${escapeHtml(p.id)}"><span class="mini-avatar">${escapeHtml(p.initials)}</span><span><strong>${escapeHtml(p.name)}</strong> <small class="inline-meta">${escapeHtml([ageSex(p)==='chart not pulled'?'':ageSex(p),p.bed].filter(Boolean).join(' · '))}</small><small class="concern">${escapeHtml(p.reason)}</small>${flagMarkup(f)}</span></button>${insightMarkup(p)}</td><td>${careStatusMarkup(p,h)}</td><td>${laneCell(p,h)}</td><td>${repeatCell(p,h)}</td><td>${rosterBadge(p,h)}</td><td>${actionMarkup(p,h)}</td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty"><h3>No matching patients</h3><p>Try another name or bed, or clear the filter.</p><button class="button" id="clearSearch">Clear search and filters</button></div>`;
 $('#directoryRows').querySelectorAll('[data-patient]').forEach(b=>b.onclick=e=>{e.stopPropagation();openPatient(b.dataset.patient);});
 $('#directoryRows').querySelectorAll('[data-open]').forEach(b=>b.onclick=e=>{e.stopPropagation();openPatient(b.dataset.open);setTab(b.dataset.tab);});
 $('#directoryRows').querySelectorAll('[data-row]').forEach(r=>r.onclick=()=>openPatient(r.dataset.row));
 bindCareStatus($('#directoryRows'),renderRows);
 bindInsights($('#directoryRows'));
 if($('#clearSearch'))$('#clearSearch').onclick=()=>{query='';filter='all';renderRoster();$('#patientSearch').focus();};
}
function renderPatient(p){
 ensureTemporal(p);
 $('#main').innerHTML=`<button class="text-button back" id="backPatients">← My patients</button><div class="patient-header"><div class="patient-identity"><span class="mini-avatar">${escapeHtml(p.initials)}</span><div><p class="eyebrow">PATIENT WORKSPACE</p><h1>${escapeHtml(p.name)}</h1><div class="identity-meta"><span>${escapeHtml(ageSex(p))}</span><span>${escapeHtml(p.id)}</span><span>${escapeHtml(p.bed)}</span></div></div></div><div class="patient-actions">${careStatusMarkup(p,elapsedHours(p),{compact:true})}<span class="badge neutral">${reviewText(p)}</span><button class="button" id="openPhysicianVoice" aria-expanded="false" aria-controls="physicianVoice">Physician voice</button><button class="button primary" id="encounterAction">${p.completed?'Add session note':'Open Notes'} <span aria-hidden="true">→</span></button></div></div>
 <nav class="tabs" aria-label="Patient workspace">${[['summary','Summary'],['chart','Chart & sources'],['overtime','Over time'],['encounter','Notes'],['assessment','MI assessment']].map(([id,label])=>`<button class="tab ${activeTab===id?'active':''}" data-tab="${id}" aria-current="${activeTab===id?'page':'false'}">${label}</button>`).join('')}</nav><div id="physicianVoiceSlot"></div><div id="patientContent"></div>`;
 $('#backPatients').onclick=showPatients;$('#encounterAction').onclick=()=>setTab('encounter');
 const tabs = [...document.querySelectorAll('[data-tab]')];
 tabs.forEach((button, index) => {
   button.onclick = () => {
     setTab(button.dataset.tab);
     $('.tabs .tab.active')?.focus({preventScroll: true});
   };
   button.onkeydown = event => {
     const target = {ArrowLeft: (index + tabs.length - 1) % tabs.length,
       ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1}[event.key];
     if (target === undefined) return;
     event.preventDefault();
     tabs[target].focus();
   };
 });
 ({summary:renderSummary,chart:renderChart,overtime:renderOverTime,encounter:renderEncounter,assessment:renderAssessment}[activeTab])(p);
 mountClinicianTools(p);
 mountTemporalSummary(p);
 mountCareStatus(p);
 syncWorkspaceVoice(p);
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>setTab(b.dataset.go));
}
function workflow(p){const reviewed=p.reviewedRevision===p.revision;return `<section class="panel"><div class="panel-head"><h2>Encounter checklist</h2><span class="muted" style="font-size:10px">${[p.confirmed,p.notes.length>0,reviewed,p.completed].filter(Boolean).length} of 4</span></div><div class="workflow">${[[p.confirmed,'Pull & confirm the chart','Extract the note, check facts against their source.','chart'],[p.notes.length>0,'Session notes','Record findings and new information.','encounter'],[reviewed,'Review the assessment','Review the current assessment and its limitations.','assessment'],[p.completed,'Save the encounter','Keep a reviewed note in the record.','assessment']].map(([done,title,sub,tab],i)=>`<div class="workflow-item"><span class="step-circle ${done?'complete':''}">${done?'✓':i+1}</span><div><strong>${title}</strong><p>${sub}</p></div><button class="text-button" data-go="${tab}" aria-label="${title}">→</button></div>`).join('')}</div></section>`;}
const noteEdits = new Map();
function savedNotesMarkup(p) {
  let assigned=false;
  p.notes.forEach(n=>{if(!n.id){n.id=crypto.randomUUID();assigned=true;}});
  if(assigned)persist();
  const edit=noteEdits.get(p.id);
  return p.notes.length?p.notes.slice().reverse().map(n=>{
    const active=edit?.id===n.id;
    return `<article class="saved-note" id="note-${escapeHtml(n.id)}"><div class="note-heading"><div><h3>${escapeHtml(n.type)}</h3><small>${new Date(n.time).toLocaleString()} · Dr. A. Rao${n.updatedAt?' · Updated '+new Date(n.updatedAt).toLocaleString():''}</small></div>${n.type!=='Chart correction'&&!active?`<button type="button" class="button small" data-edit-note="${escapeHtml(n.id)}" ${edit?'disabled':''}>Edit note</button>`:''}</div>${active?`<form id="editSavedNoteForm" class="editor saved-note-editor"><label>Note type<select id="editSavedNoteType">${[...new Set(['Session note','New information','Clinical assessment',n.type])].map(type=>`<option ${edit.type===type?'selected':''}>${escapeHtml(type)}</option>`).join('')}</select></label><label>Edit clinical note<textarea id="editSavedNoteText" rows="8" required maxlength="${Math.max(12000,n.text.length)}">${escapeHtml(edit.text)}</textarea></label><div class="editor-actions"><button class="button primary">Save changes</button><button type="button" class="button" id="cancelNoteEdit">Cancel</button></div><p class="tool-hint">Saving updates this note and requires renewed assessment review. Previous text is preserved.</p></form>`:`<p>${escapeHtml(n.text)}</p>`}${n.editHistory?.length?`<details class="note-history"><summary>Previous text (${n.editHistory.length})</summary>${n.editHistory.slice().reverse().map(h=>`<div class="previous-note"><small>${escapeHtml(h.type)} · Before edit on ${new Date(h.replacedAt).toLocaleString()}</small><p>${escapeHtml(h.text)}</p></div>`).join('')}</details>`:''}</article>`;
  }).join(''):'<p class="muted" style="font-size:12px">Your session notes will appear here.</p>';
}
function bindNoteEditing(p) {
  document.querySelectorAll('[data-edit-note]').forEach(button=>button.onclick=()=>{
    const note=p.notes.find(n=>n.id===button.dataset.editNote);
    if(!note||note.type==='Chart correction')return;
    noteEdits.set(p.id,{id:note.id,text:note.text,type:note.type});
    render();
    $('#editSavedNoteText').focus();
  });
  const edit=noteEdits.get(p.id);
  if(!edit||!$('#editSavedNoteForm'))return;
  const capture=()=>{edit.text=$('#editSavedNoteText').value;edit.type=$('#editSavedNoteType').value;$('#editSavedNoteText').setCustomValidity('');};
  $('#editSavedNoteText').oninput=capture;$('#editSavedNoteType').onchange=capture;
  $('#cancelNoteEdit').onclick=()=>{noteEdits.delete(p.id);render();toast('Edit cancelled. The saved note is unchanged.');};
  $('#editSavedNoteForm').onsubmit=e=>{
    e.preventDefault();capture();
    const note=p.notes.find(n=>n.id===edit.id),text=edit.text.trim();
    if(!note){noteEdits.delete(p.id);render();toast('This note is no longer available.');return;}
    if(!text){$('#editSavedNoteText').setCustomValidity('Enter a clinical note.');$('#editSavedNoteText').reportValidity();return;}
    if(note.text===text&&note.type===edit.type){noteEdits.delete(p.id);render();toast('No changes to save.');return;}
    const now=new Date().toISOString();
    note.editHistory=note.editHistory||[];
    note.editHistory.push({text:note.text,type:note.type,replacedAt:now});
    note.text=text;note.type=edit.type;note.updatedAt=now;
    p.revision++;note.revision=p.revision;p.confirmed=false;p.completed=false;
    noteEdits.delete(p.id);persist();render();
    toast('Note updated. Review the updated assessment before saving the encounter.');
  };
}

function renderEncounter(p){const draft=drafts[p.id]||{text:'',type:'Session note'};$('#patientContent').innerHTML=`<div class="workspace-grid"><div class="stack"><section class="panel"><div class="panel-head"><div><h2>Session notes</h2><p></p></div></div><form id="noteForm"><div class="card-body"><div class="editor"><label>Note type<select id="noteType">${['Session note','New information','Clinical assessment'].map(t=>`<option ${t===draft.type?'selected':''}>${t}</option>`).join('')}</select></label><label>Clinical note<textarea id="encounterNote" required maxlength="12000" rows="9" placeholder="Document findings, assessment, and plan. Include units and observation times where known.">${escapeHtml(draft.text)}</textarea></label></div><div class="editor-actions"><button class="button primary" type="submit">Save note & continue →</button>${p.id==='shah-demo'?'<button class="button" type="button" id="sampleUpdate">Insert demo ECG update</button>':''}<small>Draft stays with this patient</small></div><p class="muted" style="font-size:10px;margin-top:14px">New findings in a saved note are merged into the chart, which must then be confirmed again. Clinical assessment notes are kept as text only.</p></div></form></section><section class="panel"><div class="panel-head"><h2>Saved notes</h2><span class="pill">${p.notes.length}</span></div><div class="card-body">${savedNotesMarkup(p)}</div></section></div><div class="stack">${workflow(p)}<section class="panel"><div class="panel-head"><h2>Patient context</h2></div><div class="card-body"><p class="reason">${escapeHtml(p.reason)}</p><p class="note-quote">${escapeHtml((p.noteText||'Today’s note is loaded when the chart is pulled.').slice(0,600))}${(p.noteText||'').length>600?'…':''}</p></div></section></div></div>`;
 const saveDraft=()=>{drafts[p.id]={text:$('#encounterNote').value,type:$('#noteType').value};};$('#encounterNote').oninput=saveDraft;$('#noteType').onchange=saveDraft;
 if($('#sampleUpdate'))$('#sampleUpdate').onclick=()=>{$('#encounterNote').value=DEMO_ECG_UPDATE;$('#noteType').value='New information';saveDraft();$('#encounterNote').focus();};
 $('#noteForm').onsubmit=e=>{e.preventDefault();const text=$('#encounterNote').value.trim();if(!text){$('#encounterNote').setCustomValidity('Enter a clinical note.');$('#encounterNote').reportValidity();$('#encounterNote').oninput=()=>{$('#encounterNote').setCustomValidity('');saveDraft();};return;}stopClinicianTools();p.revision++;p.notes.push({text,type:$('#noteType').value,time:new Date().toISOString(),revision:p.revision});p.confirmed=false;p.completed=false;delete drafts[p.id];persist();if(p.extraction&&$('#noteType').value!=='Clinical assessment'){activeTab='chart';updateChartFromNote(p,text);}else{activeTab=p.extraction?'assessment':'chart';render();toast('Note saved.');}};
 const scribe = document.createElement('section');
 scribe.id = 'sessionScribe';
 scribe.setAttribute('aria-label', 'Recording and documentation');
 $('#patientContent').append(scribe);
 renderScribe(p, scribe);
 const page = $('#patientContent');
 const editor = $('#noteForm').closest('section');
 const saved = editor.nextElementSibling;
 const context = editor.parentElement.nextElementSibling;
 const soap = $('#soapForm').closest('section');
 const layout = document.createElement('div');
 layout.className = 'notes-layout';
 layout.innerHTML = '<div class="notes-column"></div><aside class="notes-column" aria-label="Session tools"></aside>';
 const [notes, tools] = layout.children;
 notes.append(editor, saved);
 function addTool(label, content) {
   const disclosure = document.createElement('details');
   disclosure.className = 'panel';
   const summary = document.createElement('summary');
   summary.textContent = label;
   disclosure.append(summary, content);
   tools.append(disclosure);
   return disclosure;
 }
 addTool('Audio & sample transcript', scribe);
 addTool('SOAP draft', soap);
 const conversation = document.createElement('section');
 conversation.className = 'conversation-panel';
 const translation = addTool('Conversation translation', conversation);
 translation.ontoggle = () => {
   if (translation.open && !conversation.firstElementChild) mountConversation(p, conversation);
   if (!translation.open) closeConversationInput();
 };
 addTool('Patient context & checklist', context);
 page.replaceChildren(layout);
 bindNoteEditing(p);
}
$('#patientsNav').onclick=showPatients;$('#settingsNav').onclick=showSettings;document.addEventListener('click',e=>{if(e.target.id==='toSettings')showSettings();});$('.brand').onclick=e=>{e.preventDefault();showPatients();};
$('#resetDemo').onclick=()=>{if(!window.confirm('Reset the workspace? This clears extracted charts, notes, recordings and edits in this browser. Category cut-offs are kept.'))return;syncWorkspaceVoice(null);resetAudioStorage();stopReplay();patients=freshPatients();setClockOffset(0);announced.clear();busy.clear();flowErrors.clear();chartSelection.clear();drafts={};noteEdits.clear();query='';filter='all';selectedId=null;persist();render();toast('Demo workspace reset.');};
$('#closeDialog').onclick=$('#cancelDialog').onclick=()=>$('#newPatientDialog').close();
$('#newPatientForm').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);const name=data.get('name').trim(),bed=data.get('bed').trim(),reason=data.get('reason').trim(),note=data.get('note').trim(),fhirId=data.get('fhirId').trim()||null;if(!name||!bed||!reason||!note){toast('Enter a name, location, presenting concern and today’s note.');return;}const id='PT-'+Date.now().toString(36).toUpperCase();patients.push(newPatient({id,fhirId,name,bed,reason,initials:name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase(),source:'Note entered at intake',noteText:note,arrivedAt:new Date(nowMs()).toISOString()}));persist();$('#newPatientDialog').close();e.target.reset();openPatient(id);toast('Patient added. Pull the chart to begin.');};
render();
void fetch('/health', {cache: 'no-store'}).then(response => {
  if (!response.ok) throw new Error('Health check failed');
  return response.json();
}).then(health => {
  workspaceModelStatus = health.model_status;
  render();
}).catch(() => {
  workspaceModelStatus = 'error';
  render();
});
window.addEventListener('pagehide', () => syncWorkspaceVoice(null));
window.addEventListener('pageshow', event => { if (event.persisted) render(); });
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable], dialog') || $('dialog[open]')) return;
  const search = $('#patientSearch');
  if (search) {
    event.preventDefault();
    search.focus();
  }
});

