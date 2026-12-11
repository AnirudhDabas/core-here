import {voiceClient} from './voice-client.mjs';
import {VoiceController} from './voice-controller.mjs';

const LABELS = {
  requesting_microphone: 'Requesting microphone permission…', recording: 'Recording…', encoding: 'Encoding audio…',
  transcribing: 'Transcribing…', transcribed: 'Transcript ready', interpreting: 'Interpreting…',
  proposing: 'Checking proposed facts…', answering: 'Looking for supporting evidence…',
  awaiting_review: 'Review the proposed changes', applied: 'Reviewed update saved.',
  applying: 'Applying reviewed changes…', complete: 'Opened the requested view.', answered: 'Draft for clinician review.',
  editing: 'Edit the full transcript, then interpret it again.',
};
const PROCESSING_AUDIO = new Set(['requesting_microphone', 'recording', 'encoding', 'transcribing']);

function element(name, text) {
  const item = document.createElement(name);
  if (text !== undefined) item.textContent = text;
  return item;
}

function showAnswer(container, answer) {
  container.append(element('p', 'Guideline evidence · for physician review'));
  const sources = new Map(answer.passages.map(passage => [passage.id, passage]));
  const facts = new Map(answer.facts.map(fact => [fact.id, fact]));
  for (const item of answer.items) {
    const section = element('section');
    const label = {answer: 'Answer', uncertainty: 'Uncertainty', clinician_review: 'For clinician review'}[item.kind];
    section.append(element('h4', label), element('p', item.text));
    for (const id of item.fact_ids) {
      const fact = facts.get(id);
      if (!fact) continue;
      const detail = element('details');
      detail.append(element('summary', fact.field.replaceAll('_', ' ')), element('blockquote', fact.source_text));
      section.append(detail);
    }
    for (const id of item.passage_ids) {
      const passage = sources.get(id);
      if (!passage) continue;
      const detail = element('details');
      detail.append(element('summary', passage.title), element('blockquote', passage.text));
      try {
        const url = new URL(passage.url);
        if (['https:', 'http:'].includes(url.protocol)) {
          const link = element('a', 'Open source');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          detail.append(link);
        }
      } catch {
        // The source text remains inspectable if the publisher URL is malformed.
      }
      section.append(detail);
    }
    container.append(section);
  }
}

// Mount inside the physician workspace with its existing case owner and action handlers.
export function mountVoicePanel(host, workspace) {
  host.innerHTML = `
    <section class="panel" aria-label="Physician voice">
      <div class="panel-head"><h2>Physician copilot</h2><span data-voice="case"></span><button class="detail-link" id="closeVoice" type="button">Close</button></div>
      <div class="card-body"><div class="voice-studio">
        <div class="record-deck"><span data-voice="mic-state">Microphone off</span><copilot-ribbon class="voice-ribbon"></copilot-ribbon><div class="voice-toolbar">
          <button type="button" class="button primary" data-voice="record">Start recording</button>
          <button type="button" class="button" data-voice="stop" hidden>Stop</button>
          <button type="button" class="button" data-voice="cancel" hidden>Discard turn</button>
          <meter aria-label="Microphone input level" min="0" max="1" data-voice="meter" hidden></meter>
          <span data-voice="duration" hidden></span>
        </div></div>
        <div class="voice-composer"><p class="tool-hint" data-voice="selection" hidden></p>
        <p role="status" aria-live="polite" data-voice="status"></p>
        <audio controls data-voice="replay" hidden></audio>
        <div class="voice-prompts" data-voice="prompts"><button type="button" data-question="Show me the troponin trend.">Show troponin trend ↗</button><button type="button" data-question="What evidence supports the assessment?">Explain the evidence ↗</button><button type="button" data-question="Does the STEMI reperfusion passage apply to this patient?">Check STEMI passage applicability ↗</button></div>
        <label>Your request<textarea placeholder="Ask about the case or describe a chart update…" data-voice="text" rows="3" maxlength="4000"></textarea></label>
        <button type="button" class="button" data-voice="submit">Submit</button>
        <button type="button" class="button" data-voice="retry" hidden>Retry</button>
        </div></div><div data-voice="output"></div>
        <div class="voice-toolbar">
          <button type="button" class="button primary" data-voice="apply" hidden>Apply update</button>
          <button type="button" class="button" data-voice="edit" hidden>Edit transcript</button>
        </div>
      </div>
    </section>`;
  const get = name => host.querySelector('[data-voice="' + name + '"]');
  host.querySelector('#closeVoice').onclick = () => document.querySelector('#openPhysicianVoice')?.click();
  const input = get('text');
  let lastStatus = null;
  let retryTimer;

  function paint(turn) {
    const phase = turn?.status;
    const ribbon = host.querySelector('copilot-ribbon');
    ribbon.dataset.state = phase || 'idle';
    get('mic-state').textContent = phase === 'recording' ? 'Microphone on' :
      phase === 'requesting_microphone' ? 'Requesting microphone' : 'Microphone off';
    if (phase === 'recording') {
      ribbon.dataset.level = Math.min(1,(turn.meter?.level ?? 0)*4);
      get('meter').value = Math.min(1, (turn.meter?.level ?? 0) * 4);
      get('duration').textContent = Math.floor(turn.meter?.seconds ?? 0) + ' s';
      if (lastStatus === phase) return;
    }
    const current = workspace.readCase();
    get('prompts').hidden = Boolean(phase) || !current;
    get('case').textContent = current?.name ?? current?.id ?? 'Select a case';
    const selected = current?.observations.find(item => item.fact_id === current.selected_observation_id);
    const selection = get('selection');
    selection.hidden = !selected;
    selection.textContent = selected ? `Selected troponin · ${selected.value} ${selected.unit}${
      selected.taken_at == null ? '' : ` · collected at ${selected.taken_at} h`}` : '';
    get('record').disabled = !current || PROCESSING_AUDIO.has(phase) || phase === 'applying' ||
      phase === 'awaiting_review';
    const recording = phase === 'recording';
    get('record').hidden = recording;
    get('stop').hidden = !recording;
    if (recording && lastStatus !== phase) {
      host.scrollIntoView({block:'start',behavior:'instant'});
      get('stop').focus({preventScroll:true});
    }
    get('meter').hidden = !recording;
    get('duration').hidden = !recording;
    get('cancel').hidden = !turn;
    get('cancel').textContent = ['awaiting_review', 'editing', 'clarifying'].includes(phase) ? 'Discard' : 'Cancel';
    const status = get('status');
    const appliedStatus = {refreshing: 'Facts updated. Refreshing the assessment…',
      draft: 'Facts updated. The assessment draft is ready for clinician review.',
      awaiting_review: 'Facts updated. Affected assessment items are awaiting review.',
      cancelled: 'Facts updated. Resume assessment refresh from MI assessment.',
      error: 'Facts updated. Retry the assessment refresh from MI assessment.'}[current?.assessment?.status];
    const message = turn?.error ?? turn?.message ?? (phase === 'applied' ? appliedStatus : null) ?? LABELS[phase] ?? '';
    if (status.textContent !== message) status.textContent = message;
    const replay = get('replay');
    if (turn?.replay_url && replay.getAttribute('src') !== turn.replay_url) replay.src = turn.replay_url;
    if (!turn?.replay_url && replay.hasAttribute('src')) {
      replay.removeAttribute('src');
      replay.load();
    }
    replay.hidden = !turn?.replay_url || turn.transcript !== turn.raw_transcript;
    if (input.value !== (turn?.transcript ?? '')) input.value = turn?.transcript ?? '';
    input.disabled = !current || PROCESSING_AUDIO.has(phase) || phase === 'applying';
    get('submit').disabled = input.disabled || phase === 'awaiting_review';
    const retry = get('retry');
    retry.hidden = phase !== 'error' || !turn.retry;
    clearTimeout(retryTimer);
    retry.disabled = !retry.hidden && Date.now() < turn.retry_at;
    if (retry.disabled) retryTimer = setTimeout(() => { retry.disabled = false; }, turn.retry_at - Date.now());
    const apply = get('apply');
    apply.hidden = phase !== 'awaiting_review';
    get('edit').hidden = !['awaiting_review', 'clarifying', 'answered', 'error'].includes(phase) || !turn.transcript;
    const output = get('output');
    output.replaceChildren();
    if (phase === 'awaiting_review') {
      if (current?.model_available === false) {
        output.append(element('p', 'Applying updates this chart and its assessment. Prediction is currently unavailable.'));
      }
      for (const operation of turn.proposal.operations) {
        const after = operation.after;
        const describe = fact => fact ? [fact.value || fact.status, fact.unit, fact.observed_time].filter(Boolean).join(' · ') : 'No existing fact';
        const card = element('section');
        const retracting = operation.kind === 'retract_observation';
        card.append(element('h4', (after ?? operation.before).field.replaceAll('_', ' ')),
          element('p', describe(operation.before) + ' → ' + (retracting ? 'Withdraw from the active chart' : describe(after))),
          element('p', operation.reason), element('blockquote', retracting ? operation.source_quote : after.source_text));
        if (after?.field === 'troponin' && operation.kind === 'add_fact') {
          const time = value => Number.isFinite(value) ? value + ' h after presentation' : 'Not stated';
          card.append(element('p', 'Collected · ' + time(operation.taken_at) + ' | Available · ' + time(operation.available_at)));
        }
        output.append(card);
      }
      if (lastStatus !== phase) apply.focus();
    } else if (phase === 'answered') {
      showAnswer(output, turn.result);
    } else if (phase === 'applied') {
      if (workspace.comparison) output.insertAdjacentHTML('beforeend',workspace.comparison(turn.result.revision));
      output.append(element('p', `Revision ${turn.result.revision} · ${turn.result.operations.length} reviewed change(s)`));
    }
    lastStatus = phase;
  }

  const controller = new VoiceController({...workspace, onState: paint});
  const discard = () => {
    const wasApplied = controller.turn?.status === 'applied';
    controller.cancel();
    get('status').textContent = wasApplied ? 'Reviewed update saved.' : 'Voice turn discarded.';
    get('record').focus();
  };
  const keys = event => {
    if (event.key === 'Escape' && controller.turn && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      discard();
    }
  };
  document.addEventListener('keydown', keys);
  for (const button of get('prompts').querySelectorAll('[data-question]')) {
    button.onclick = () => { if (!controller.turn) void controller.type(button.dataset.question); };
  }
  input.onkeydown = event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      get('submit').click();
    }
  };
  get('record').onclick = () => { void controller.record(); };
  get('stop').onclick = () => { void controller.stop(); };
  get('cancel').onclick = discard;
  get('retry').onclick = () => { void controller.retry(); };
  get('apply').onclick = () => controller.apply();
  get('edit').onclick = () => {
    controller.edit(input.value);
    input.focus();
  };
  input.oninput = () => {
    if (controller.turn) controller.edit(input.value);
  };
  get('submit').onclick = () => {
    if (controller.turn?.status === 'editing') void controller.submit();
    else if (input.value.trim()) void controller.type(input.value);
  };
  void voiceClient.config().then(config => { controller.recorder.maxSeconds = config.max_seconds; }).catch(() => {});
  paint(null);
  return {
    askQuestion(text) {
      if (controller.turn || input.value.trim()) {
        get('status').textContent = 'Finish the current request or discard it before starting another.';
        return;
      }
      void controller.type(text);
    },
    focusRecord() {
      host.scrollIntoView({block:'start',behavior:'instant'});
      get('record').focus({preventScroll:true});
    },
    caseChanged() {
      controller.caseChanged();
      paint(controller.turn);
    },
    destroy() {
      document.removeEventListener('keydown', keys);
      controller.cancel();
      clearTimeout(retryTimer);
      host.replaceChildren();
    },
  };
}
