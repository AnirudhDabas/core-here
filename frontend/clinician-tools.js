/* Clinician note editing and encounter tools. */
let audioDatabase;

function audioDb() {
  if (!audioDatabase) audioDatabase = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('Audio storage unavailable'));
    const request = indexedDB.open('better-audio-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('clips');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return audioDatabase;
}
function scribeFor(p) {
  if (!p.scribe) p.scribe = {
    soap: {
      s: p.reason,
      o: snapshotFacts(p).map(([key, value]) => `${key}: ${value}`).join('\n'),
      a: '', p: ''
    }
  };
  return p.scribe;
}
function renderScribe(p) {
  const s = scribeFor(p);
  $('#patientContent').innerHTML = `<section class="panel"><div class="panel-head"><div><h2>Draft note · SOAP</h2><p>Clinician-editable. Confirm before filing.</p></div><span class="pill">Draft</span></div><form id="soapForm"><div class="card-body soap-editor">
    ${[['s','Subjective','Symptoms and history'],['o','Objective','Observations and investigation results'],['a','Assessment','Your clinical assessment and uncertainty'],['p','Plan','Your reviewed next steps']].map(([key,title,hint])=>`<label><span><b>${key.toUpperCase()}</b> ${title}</span><textarea id="soap-${key}" rows="${key==='o'?5:3}" maxlength="12000" placeholder="${hint}">${escapeHtml(s.soap[key])}</textarea></label>`).join('')}
    <label class="consent-check"><input type="checkbox" id="soapConfirm" required> I reviewed and edited this draft for ${escapeHtml(p.name)}.</label><div class="editor-actions"><button class="button primary" type="submit">Sign & file note</button><button class="button" type="button" id="soapToDraft">Copy to encounter draft</button></div><p class="tool-hint">Filing a note updates the chart and requires renewed assessment review.</p>
    </div></form></section>`;
  ['s','o','a','p'].forEach(key => $('#soap-'+key).oninput = e => { s.soap[key] = e.target.value; persist(); });
  $('#soapToDraft').onclick = () => { appendEncounterDraft(p, soapText(s)); setTab('encounter'); toast('SOAP draft copied to encounter notes.'); };
  $('#soapForm').onsubmit = e => {
    e.preventDefault();
    if (!$('#soapConfirm').checked || !Object.values(s.soap).some(value=>value.trim())) return;
    p.revision++;
    p.notes.push({type:'Signed SOAP note',text:soapText(s),time:new Date().toISOString(),revision:p.revision});
    p.confirmed=false; p.completed=false; persist(); activeTab='assessment'; render();
    toast('SOAP note filed for '+p.name+'. Review the updated assessment.');
  };
}
function soapText(s) { return ['s','o','a','p'].map(key=>`${key.toUpperCase()}: ${s.soap[key].trim()||'Not documented'}`).join('\n\n'); }
function appendEncounterDraft(p, text) {
  const draft = drafts[p.id] || {text:'',type:'Encounter note'};
  draft.text = [draft.text,text].filter(Boolean).join('\n\n');
  drafts[p.id] = draft;
}
const reviewPrompts = [
  {title:'Review serial troponin and ECG',note:'Reconcile the initial and repeat results and any prior ECG comparison.',source:'CCS-AMI classification',url:'https://ccs.ca/ccs-classification-of-acute-myocardial-infarction/'},
  {title:'Review whether cardiology input is needed',note:'Document the clinician’s assessment and any consultation decision.',source:'Original prototype checklist'},
  {title:'Review antiplatelet therapy',note:'Confirm the indication, home medication history, and relevant prerequisites.',source:'CCS/CAIC 2023 antiplatelet update',url:'https://onlinecjc.ca/article/S0828-282X%2823%2901841-X/fulltext'},
  {title:'Review whether echocardiography is needed',note:'Document the clinical question and decision.',source:'Original prototype checklist'}
];
function checklistMarkup(p) {
  return `<section class="panel"><div class="panel-head"><div><h2>Suggested next steps</h2><p>Illustrative review checklist · clinician decisions required</p></div><button class="button small" id="copyPlan">Copy to note</button></div><div class="card-body"><p class="tool-hint" style="margin-top:0">These restore the original prototype’s workflow. They are not generated or validated recommendations.</p>${p.id==='shah-demo'?reviewPrompts.map((item,i)=>`<label class="review-prompt"><input type="checkbox" data-plan="${i}" ${(p.selectedPlan||[]).includes(i)?'checked':''}><span><strong>${item.title}</strong><small>${item.note}</small>${item.url?`<a href="${item.url}" target="_blank" rel="noopener">${item.source} ↗</a>`:`<em>${item.source}</em>`}</span></label>`).join(''):'<p class="muted" style="font-size:12px">The original illustrative checklist is specific to Mr. Shah. Add patient-specific next steps in the encounter note.</p>'}<details style="margin-top:16px"><summary>Safety checks & source limitations</summary><div class="details-body">${p.id==='shah-demo'?'The supplied chart records eGFR 34 and home ASA 81 mg. Review renal considerations, medication history, and bleeding risk with the clinical reviewer. ':''}Guideline links are reference material; no applicable supporting passages have been retrieved or verified. Copying an item creates a draft, not an order.</div></details></div></section>`;
}
function mountClinicianTools(p) {
  if(activeTab==='assessment'){
    const left=$('#patientContent .workspace-grid > .stack');
    const right=$('#patientContent .workspace-grid > .stack:last-child');
    if(left){left.insertAdjacentHTML('beforeend',checklistMarkup(p));}
    if(right){right.insertAdjacentHTML('beforeend',driversMarkup(p));}
    document.querySelectorAll('[data-plan]').forEach(input=>input.onchange=()=>{p.selectedPlan=Array.from(document.querySelectorAll('[data-plan]:checked')).map(el=>Number(el.dataset.plan));persist();});
    $('#copyPlan').onclick=()=>{
      const chosen=(p.selectedPlan||[]).map(i=>reviewPrompts[i]).filter(Boolean);
      if(!chosen.length){toast('Select a review item to copy, or add your own plan in encounter notes.');return;}
      appendEncounterDraft(p,'Draft review checklist (requires clinician review):\n'+chosen.map(item=>'• '+item.title).join('\n'));
      setTab('encounter');toast('Selected items copied to this patient’s encounter draft.');
    };
  }
  if(activeTab==='encounter'){
    const head=$('#noteForm').previousElementSibling;
    head.insertAdjacentHTML('beforeend','<button class="button small" id="openScribe">♩ Open Visit Scribe</button>');
    $('#openScribe').onclick=()=>setTab('scribe');
  }
}
async function resetAudioStorage(){
  try{const db=await audioDb();await new Promise((resolve,reject)=>{const tx=db.transaction('clips','readwrite');tx.objectStore('clips').clear();tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});}catch{}
}

