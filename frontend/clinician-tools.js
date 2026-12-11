/* Clinician tools: patient-scoped Scribe, local audio, copilot and review checklist. */
let scribeTimer = null;
let activeCapture = null;
let captureRequest = 0;
let toolUrls = [];
let audioDatabase;
const transientAudio = new Map();

function audioDb() {
  if (!audioDatabase) audioDatabase = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('Audio storage unavailable'));
    const request = indexedDB.open('heartsight-audio-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('clips');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return audioDatabase;
}
async function putAudio(id, blob) {
  transientAudio.set(id, blob);
  try {
    const db = await audioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('clips', 'readwrite');
      tx.objectStore('clips').put(blob, id);
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch { return false; }
}
async function getAudio(id) {
  if (transientAudio.has(id)) return transientAudio.get(id);
  try {
    const db = await audioDb();
    return await new Promise((resolve, reject) => {
      const request = db.transaction('clips').objectStore('clips').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch { return null; }
}
function cleanupToolUrls() { toolUrls.forEach(url => URL.revokeObjectURL(url)); toolUrls = []; }
function stopClinicianTools() {
  captureRequest++;
  if (scribeTimer) {
    clearInterval(scribeTimer.timer);
    const owner = patients.find(p => p.id === scribeTimer.patientId);
    if (owner?.scribe) owner.scribe.status = 'Stopped';
    scribeTimer = null;
    persist();
  }
  if (activeCapture && activeCapture.recorder.state !== 'inactive') activeCapture.recorder.stop();
  if (activeCapture) activeCapture.stream.getTracks().forEach(track => track.stop());
}
function scribeFor(p) {
  if (!p.scribe) p.scribe = {
    transcript: [], language: 'en', status: 'Ready',
    soap: {
      s: p.note,
      o: Object.entries(p.facts).map(([key, value]) => `${key}: ${value}`).join('\n') + '\nECG: ' + p.ecg,
      a: '', p: ''
    }
  };
  return p.scribe;
}
function renderScribe(p) {
  const s = scribeFor(p);
  if (!activeCapture && !scribeTimer && ['Recording','Demo playing'].includes(s.status)) s.status='Ready';
  $('#patientContent').innerHTML = `<div class="scribe-layout"><div class="stack">
    <section class="panel"><div class="panel-head"><div><h2>Visit Scribe</h2><p>Capture the encounter. Review and file the note.</p></div><span class="record-status" id="scribeStatus" role="status">${escapeHtml(s.status)}</span></div>
      <div class="card-body"><div class="voice-toolbar"><button class="button primary" id="recordAudio">● Record audio</button><button class="button" id="demoScribe">${s.demoComplete?'Replay demo':'Start demo scribe'}</button><button class="button" id="stopScribe" disabled>Stop</button></div>
      <p class="tool-hint">Record audio saves microphone audio locally with playback. The demo scribe replays a fictional transcript; live transcription is not connected.</p>
      <label class="language-control">Demo language preview <select id="scribeLanguage"><option value="en">English</option><option value="hi">Hindi → English</option><option value="gu">Gujarati → English</option></select></label>
      <div class="transcript-box" id="scribeTranscript" role="log" aria-label="Encounter transcript" aria-live="polite"></div>
      <div class="scribe-detection" id="scribeDetection" role="status"></div>
      <button class="text-button" id="copyTranscript" style="margin-top:12px" ${s.transcript.length?'':'disabled'}>Copy transcript to encounter draft →</button></div>
    </section>
    <section class="panel"><div class="panel-head"><div><h2>Recorded audio</h2><p>Only recordings for ${escapeHtml(p.name)}</p></div><span class="pill">Local browser storage</span></div><div class="card-body" id="audioClips"></div></section>
  </div><div class="stack"><section class="panel"><div class="panel-head"><div><h2>Draft note · SOAP</h2><p>Clinician-editable. Confirm before filing.</p></div><span class="pill">Draft</span></div><form id="soapForm"><div class="card-body soap-editor">
    ${[['s','Subjective','Symptoms and history'],['o','Objective','Observations and investigation results'],['a','Assessment','Your clinical assessment and uncertainty'],['p','Plan','Your reviewed next steps']].map(([key,title,hint])=>`<label><span><b>${key.toUpperCase()}</b> ${title}</span><textarea id="soap-${key}" rows="${key==='o'?5:3}" maxlength="12000" placeholder="${hint}">${escapeHtml(s.soap[key])}</textarea></label>`).join('')}
    <label class="consent-check"><input type="checkbox" id="soapConfirm" required> I reviewed and edited this draft for ${escapeHtml(p.name)}.</label><div class="editor-actions"><button class="button primary" type="submit">Sign & file note</button><button class="button" type="button" id="soapToDraft">Copy to encounter draft</button></div><p class="tool-hint">Filing a note updates the chart and requires renewed assessment review.</p>
    </div></form></section></div></div>`;
  $('#scribeLanguage').value = s.language;
  $('#scribeLanguage').onchange = e => { s.language = e.target.value; persist(); paintTranscript(p); };
  ['s','o','a','p'].forEach(key => $('#soap-'+key).oninput = e => { s.soap[key] = e.target.value; persist(); });
  $('#demoScribe').onclick = () => startDemoScribe(p);
  $('#recordAudio').onclick = () => startLocalRecording(p);
  $('#stopScribe').onclick = () => { stopClinicianTools(); if (activeTab==='scribe' && selectedId===p.id) paintScribeStatus('Stopped'); };
  $('#copyTranscript').onclick = () => {
    appendEncounterDraft(p, s.transcript.map(line=>`${line.speaker}: ${line.text}`).join('\n'));
    setTab('encounter'); toast('Transcript copied to this patient’s encounter draft.');
  };
  $('#soapToDraft').onclick = () => { appendEncounterDraft(p, soapText(s)); setTab('encounter'); toast('SOAP draft copied to encounter notes.'); };
  $('#soapForm').onsubmit = e => {
    e.preventDefault();
    if (!$('#soapConfirm').checked || !Object.values(s.soap).some(value=>value.trim())) return;
    stopClinicianTools();
    p.revision++;
    p.notes.push({type:'Signed SOAP note',text:soapText(s),time:new Date().toISOString(),revision:p.revision,
      transcript: structuredClone(s.transcript), recordingIds:(p.recordings||[]).map(clip=>clip.id)});
    p.confirmed=false; p.completed=false; persist(); activeTab='assessment'; render();
    toast('SOAP note filed for '+p.name+'. Review the updated assessment.');
  };
  paintTranscript(p);
  loadRecordingPlayers(p);
}
function soapText(s) { return ['s','o','a','p'].map(key=>`${key.toUpperCase()}: ${s.soap[key].trim()||'Not documented'}`).join('\n\n'); }
function appendEncounterDraft(p, text) {
  const draft = drafts[p.id] || {text:'',type:'Encounter note'};
  draft.text = [draft.text,text].filter(Boolean).join('\n\n');
  drafts[p.id] = draft;
}
function paintScribeStatus(text, running=false) {
  if (!$('#scribeStatus')) return;
  $('#scribeStatus').textContent=text;
  $('#scribeStatus').classList.toggle('recording',running);
  $('#recordAudio').disabled=running;
  $('#demoScribe').disabled=running;
  $('#stopScribe').disabled=!running;
}
function paintTranscript(p) {
  if (selectedId!==p.id || activeTab!=='scribe' || !$('#scribeTranscript')) return;
  const s=scribeFor(p);
  $('#scribeTranscript').innerHTML=s.transcript.length?s.transcript.map(line=>`<div class="transcript-line"><strong>${escapeHtml(line.speaker)}</strong>${line.original?.[s.language]?`<small lang="${s.language}">${escapeHtml(line.original[s.language])}</small>`:''}<p>${escapeHtml(line.text)}</p></div>`).join(''):'<div class="transcript-empty"><span aria-hidden="true">♩</span><p>Your encounter transcript will appear here.</p><small>Start the demo to preview transcription and note preparation.</small></div>';
  $('#scribeTranscript').scrollTop=$('#scribeTranscript').scrollHeight;
  $('#copyTranscript').disabled=!s.transcript.length;
  $('#scribeDetection').textContent=s.transcript.some(line=>line.troponin)?'Chart match: repeat hs-troponin I 342 ng/L at 3 h is already in the supplied case. No duplicate observation added.':'';
}
function startDemoScribe(p) {
  if (activeCapture) return;
  stopClinicianTools();
  const s=scribeFor(p); s.transcript=[]; s.demoComplete=false; s.status='Demo playing';
  const lines=p.id==='DEMO-0412'?[
    {speaker:'Physician',text:'How are you feeling right now, Mr. Shah?'},
    {speaker:'Patient',text:'Still a bit short of breath. The sweating has calmed down.',original:{hi:'अभी भी थोड़ी साँस फूल रही है। पसीना कम हो गया है।',gu:'હજી પણ થોડો શ્વાસ ચડે છે. પરસેવો ઓછો થયો છે.'}},
    {speaker:'Physician',text:'Any pressure or pain in your chest, arm, or jaw?'},
    {speaker:'Patient',text:'No pain. Just feel very tired.',original:{hi:'दर्द नहीं है। बस बहुत थकान है।',gu:'દુખાવો નથી. માત્ર ખૂબ થાક લાગે છે.'}},
    {speaker:'Nurse',text:'The repeat troponin is 342 ng/L at three hours; it is already recorded in the chart.',troponin:true},
    {speaker:'Physician',text:'I will review the results and document my assessment.'}
  ]:[
    {speaker:'Physician',text:`Let us review your concern today, ${p.name}.`},
    {speaker:'Clinician summary',text:`Recorded presenting concern: ${p.reason}.`},
    {speaker:'Physician',text:'I will verify the history and investigation results before completing the assessment.'}
  ];
  let index=0;
  const tick=()=>{
    if(index<lines.length){s.transcript.push(lines[index++]);paintTranscript(p);}
    if(index===lines.length){clearInterval(scribeTimer.timer);scribeTimer=null;s.demoComplete=true;s.status='Demo complete';persist();if(selectedId===p.id&&activeTab==='scribe')paintScribeStatus(s.status);}
  };
  paintTranscript(p);paintScribeStatus('Demo playing · no microphone',true);
  scribeTimer={patientId:p.id,timer:setInterval(tick,1100)};tick();
}
async function startLocalRecording(p) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {toast('Audio recording is not supported in this browser. The demo scribe is available.');return;}
  if (activeCapture) return;
  stopClinicianTools();
  const request=++captureRequest;
  paintScribeStatus('Requesting microphone access',true);
  let stream;
  try {
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(request!==captureRequest || selectedId!==p.id || activeTab!=='scribe'){stream.getTracks().forEach(track=>track.stop());return;}
    const recorder=new MediaRecorder(stream),chunks=[];
    const startedAt=Date.now();
    activeCapture={patientId:p.id,recorder,stream};
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onstop=async()=>{
      stream.getTracks().forEach(track=>track.stop());
      if(activeCapture?.recorder===recorder)activeCapture=null;
      if(!chunks.length){if(selectedId===p.id&&activeTab==='scribe')paintScribeStatus('No audio captured');return;}
      if(!patients.includes(p))return;
      const blob=new Blob(chunks,{type:recorder.mimeType||chunks[0].type});
      const id=p.id+'-'+crypto.randomUUID();
      const stored=await putAudio(id,blob);
      // A reset can remove the record while an async recording is being saved.
      if(!patients.includes(p))return;
      p.recordings=p.recordings||[];
      p.recordings.push({id,time:new Date(startedAt).toISOString(),duration:Math.max(1,Math.round((Date.now()-startedAt)/1000)),type:blob.type,stored});
      scribeFor(p).status='Audio saved';persist();
      if(selectedId===p.id&&activeTab==='scribe'){paintScribeStatus('Audio saved · transcription not connected');loadRecordingPlayers(p);}
      toast(stored?'Recording saved locally for '+p.name+'.':'Recording available this session. Browser audio storage is unavailable; download to keep it.');
    };
    recorder.onerror=()=>{stream.getTracks().forEach(track=>track.stop());if(recorder.state!=='inactive')recorder.stop();if(activeCapture?.recorder===recorder)activeCapture=null;if(selectedId===p.id&&activeTab==='scribe')paintScribeStatus('Recording failed');toast('Microphone recording failed. Try again or use the demo scribe.');};
    recorder.start();scribeFor(p).status='Recording';paintScribeStatus('Recording · microphone active',true);
  } catch(error) {
    stream?.getTracks().forEach(track=>track.stop());
    if(request!==captureRequest)return;
    paintScribeStatus('Microphone unavailable');
    toast(error.name==='NotAllowedError'?'Microphone permission was declined. You can still use demo scribe or type notes.':'Could not open the microphone. Check that it is connected and available.');
  }
}
async function loadRecordingPlayers(p) {
  const container=$('#audioClips');if(!container)return;
  const clips=p.recordings||[];
  container.innerHTML=clips.length?clips.map(clip=>`<div class="audio-clip" data-audio-id="${escapeHtml(clip.id)}"><strong>${new Date(clip.time).toLocaleString()}</strong><small>${clip.duration}s · ${clip.stored?'Saved on this browser':'Session only'}</small><div class="audio-player">Loading audio…</div></div>`).join(''):'<p class="muted" style="font-size:12px">No audio recorded for this patient yet.</p>';
  for(const clip of clips){
    const blob=await getAudio(clip.id);
    if(selectedId!==p.id||activeTab!=='scribe'||$('#audioClips')!==container)return;
    const player=Array.from(container.querySelectorAll('[data-audio-id]')).find(el=>el.dataset.audioId===clip.id)?.querySelector('.audio-player');
    if(!player)continue;
    if(!blob){player.textContent='Audio is no longer available in this browser.';continue;}
    const url=URL.createObjectURL(blob);toolUrls.push(url);
    const extension=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
    player.innerHTML=`<audio controls src="${url}" aria-label="Recording for ${escapeHtml(p.name)}"></audio><a class="text-button" href="${url}" download="${escapeHtml(p.id)}-recording.${extension}">Download audio</a>`;
  }
}

const reviewPrompts = [
  {title:'Review serial troponin and ECG',note:'Reconcile the initial and repeat results and any prior ECG comparison.',source:'CCS-AMI classification',url:'https://ccs.ca/ccs-classification-of-acute-myocardial-infarction/'},
  {title:'Review whether cardiology input is needed',note:'Document the clinician’s assessment and any consultation decision.',source:'Original prototype checklist'},
  {title:'Review antiplatelet therapy',note:'Confirm the indication, home medication history, and relevant prerequisites.',source:'CCS/CAIC 2023 antiplatelet update',url:'https://onlinecjc.ca/article/S0828-282X%2823%2901841-X/fulltext'},
  {title:'Review whether echocardiography is needed',note:'Document the clinical question and decision.',source:'Original prototype checklist'}
];
function copilotMarkup(p) {
  return `<section class="panel"><div class="panel-head"><div><h2>Ask the copilot</h2><p>Explore the chart and unresolved information.</p></div><span class="pill demo">Demo responses</span></div><div class="card-body"><div class="question-chips"><button class="question-chip" data-question="Why high without chest pain?">Why high without chest pain?</button><button class="question-chip" data-question="Could kidney disease explain these results?">Could kidney disease explain this?</button><button class="question-chip" data-question="What if repeat troponin is flat?">What if troponin is flat?</button></div><form class="copilot-form" id="copilotForm"><input id="copilotQuestion" aria-label="Question for the copilot" placeholder="Ask about this patient…" required maxlength="1000"><button class="button primary">Ask</button></form><div id="copilotAnswers" class="copilot-answers" aria-live="polite"></div><p class="tool-hint">Scripted chart explanations. Live Cohere reasoning and guideline retrieval are pending.</p></div></section>`;
}
function checklistMarkup(p) {
  return `<section class="panel"><div class="panel-head"><div><h2>Suggested next steps</h2><p>Illustrative review checklist · clinician decisions required</p></div><button class="button small" id="copyPlan">Copy to note</button></div><div class="card-body"><p class="tool-hint" style="margin-top:0">These restore the original prototype’s workflow. They are not generated or validated recommendations.</p>${p.id==='DEMO-0412'?reviewPrompts.map((item,i)=>`<label class="review-prompt"><input type="checkbox" data-plan="${i}" ${(p.selectedPlan||[]).includes(i)?'checked':''}><span><strong>${item.title}</strong><small>${item.note}</small>${item.url?`<a href="${item.url}" target="_blank" rel="noopener">${item.source} ↗</a>`:`<em>${item.source}</em>`}</span></label>`).join(''):'<p class="muted" style="font-size:12px">The original illustrative checklist is specific to Mr. Shah. Add patient-specific next steps in the encounter note.</p>'}<details style="margin-top:16px"><summary>Safety checks & source limitations</summary><div class="details-body">${p.id==='DEMO-0412'?'The supplied chart records eGFR 34 and home ASA 81 mg. Review renal considerations, medication history, and bleeding risk with the clinical reviewer. ':''}Guideline links are reference material; no applicable supporting passages have been retrieved or verified. Copying an item creates a draft, not an order.</div></details></div></section>`;
}
function findingsMarkup(p) {
  return `<section class="panel"><div class="panel-head"><div><h2>Why this estimate</h2><p>Chart context, missing inputs, and model transparency</p></div></div><div class="card-body"><p class="tool-hint" style="margin-top:0">Model attributions are unavailable. The findings below describe the chart and are not ranked model drivers.</p>${Object.entries(p.facts).slice(0,4).map(([key,value])=>`<div class="data-row"><span>${escapeHtml(key)}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}<details style="margin-top:15px"><summary>Missingness & model inputs</summary><div class="details-body">The feature schema and fitted preprocessing have not been supplied. No missing value is silently filled with a typical value. A model probability, validated category, confidence range, and attribution method remain unavailable.</div></details></div></section>`;
}
function defaultTroponin(p) {return Math.min(1000,Math.max(2,parseFloat(p.facts['Repeat hs-troponin I (3 h)'])||parseFloat(p.facts['Initial hs-troponin I'])||185));}
function whatIfMarkup(p) {
  const value=p.whatIfValue??defaultTroponin(p);
  return `<section class="panel"><div class="panel-head"><div><h2>What if…</h2><p>Explore a hypothetical input without changing the chart.</p></div><button class="text-button" id="resetWhatIf">Reset</button></div><div class="card-body"><label for="whatIfTroponin" class="slider-label">Hypothetical peak hs-troponin I <strong id="whatIfValue">${value} ng/L</strong></label><input type="range" id="whatIfTroponin" min="2" max="1000" step="1" value="${value}" aria-describedby="whatIfHelp"><p id="whatIfHelp" class="tool-hint">Prediction unavailable until the exported model is connected. Moving the slider does not change the recorded values or the patient’s likelihood category.</p></div></section>`;
}
function mountClinicianTools(p) {
  if(activeTab==='summary'||activeTab==='assessment'){
    const left=$('#patientContent .workspace-grid > .stack');
    const right=$('#patientContent .workspace-grid > .stack:last-child');
    if(left){left.insertAdjacentHTML('beforeend',checklistMarkup(p)+copilotMarkup(p));}
    if(right){right.insertAdjacentHTML('beforeend',findingsMarkup(p)+whatIfMarkup(p));}
    document.querySelectorAll('[data-plan]').forEach(input=>input.onchange=()=>{p.selectedPlan=Array.from(document.querySelectorAll('[data-plan]:checked')).map(el=>Number(el.dataset.plan));persist();});
    $('#copyPlan').onclick=()=>{
      const chosen=(p.selectedPlan||[]).map(i=>reviewPrompts[i]).filter(Boolean);
      if(!chosen.length){toast('Select a review item to copy, or add your own plan in encounter notes.');return;}
      appendEncounterDraft(p,'Draft review checklist (requires clinician review):\n'+chosen.map(item=>'• '+item.title).join('\n'));
      setTab('encounter');toast('Selected items copied to this patient’s encounter draft.');
    };
    $('#whatIfTroponin').oninput=e=>{p.whatIfValue=Number(e.target.value);$('#whatIfValue').textContent=e.target.value+' ng/L';};
    $('#resetWhatIf').onclick=()=>{p.whatIfValue=defaultTroponin(p);$('#whatIfTroponin').value=p.whatIfValue;$('#whatIfValue').textContent=p.whatIfValue+' ng/L';};
    $('#copilotForm').onsubmit=e=>{e.preventDefault();const q=$('#copilotQuestion').value.trim();if(q){askChartCopilot(p,q);$('#copilotQuestion').value='';}};
    document.querySelectorAll('[data-question]').forEach(button=>button.onclick=()=>askChartCopilot(p,button.dataset.question));
    paintCopilotAnswers(p);
  }
  if(activeTab==='encounter'){
    const head=$('#noteForm').previousElementSibling;
    head.insertAdjacentHTML('beforeend','<button class="button small" id="openScribe">♩ Open Visit Scribe</button>');
    $('#openScribe').onclick=()=>setTab('scribe');
  }
}
function askChartCopilot(p,q){
  let text;
  if(p.id!=='DEMO-0412')text='This patient’s recorded concern is '+p.reason+'. Mr. Shah’s scripted answers do not apply to this record. Live Cohere reasoning is not connected. Review this patient’s chart and document your own assessment.';
  else if(/kidney|ckd/i.test(q))text='The chart records CKD G3b, eGFR 34, and two hs-troponin I results: 185 and 342 ng/L. This demo brings those observations together for review; it cannot determine the cause or establish an MI diagnosis. Open Chart to inspect the original facts.';
  else if(/flat|what if/i.test(q))text='The actual supplied repeat troponin is 342 ng/L after an initial 185 ng/L. A flat repeat result would be hypothetical. Use the What if control to preview a different input; its effect on probability is unavailable until the model is connected. The original chart is preserved.';
  else if(/chest|why|risk/i.test(q))text='Mr. Shah’s note explicitly denies chest pain or pressure. It also records dyspnea, sweating, nausea, ECG findings, and two troponin results. Open Over time to inspect the latest category, its source, and the recorded reasons for changes. Sample categories are illustrative; clinician entries are identified separately. Actual model drivers are unavailable.';
  else text='I can show the recorded facts and the demo explanations for chest pain, kidney disease, or repeat troponin. Live Cohere answers and source-backed clinical recommendations are not connected.';
  p.copilotHistory=p.copilotHistory||[];p.copilotHistory.push({q,text});p.copilotHistory=p.copilotHistory.slice(-10);persist();paintCopilotAnswers(p);
}
function paintCopilotAnswers(p){
  const box=$('#copilotAnswers');if(!box)return;
  box.innerHTML=(p.copilotHistory||[]).map(item=>`<article class="copilot-answer"><h3>${escapeHtml(item.q)}</h3><p>${escapeHtml(item.text)}</p><details><summary>Show supporting context</summary><div class="details-body">Source: ${escapeHtml(p.source)}. ${escapeHtml(p.ecg)} No live model attribution or guideline retrieval was used.</div></details></article>`).join('');
}
async function resetAudioStorage(){
  transientAudio.clear();
  try{const db=await audioDb();await new Promise((resolve,reject)=>{const tx=db.transaction('clips','readwrite');tx.objectStore('clips').clear();tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});}catch{}
}
window.addEventListener('pagehide',stopClinicianTools);

