'use strict';

/* Bridges the voice modules to the existing patient objects. No separate patient store. */
const voiceSessions = new WeakMap();
let voiceWorkspace = null;
let voiceRefresh = null;
let voiceModules;

function confirmedVoiceSnapshot(p) {
  if (!p) return null;
  if (!voiceSessions.has(p)) voiceSessions.set(p, crypto.randomUUID());
  const facts = new Map((p.confirmed ? factsOf(p) : []).map(fact => [fact.id, fact]));
  const observations = [];
  if (p.confirmed) {
    for (const item of p.temporal.observations) {
      if (!/troponin/i.test(item.test) || item.kind !== 'Lab' || !Number.isFinite(item.value) ||
          item.value < 0 || (item.unit ?? '').replace(/\s/g, '').toLowerCase() !== 'ng/l') continue;
      const factId = item.factId ?? item.id;
      const source = facts.get(factId);
      const fact = source?.field === 'troponin' && Number(source.value) === item.value ? source : {
        id: factId, field: 'troponin', value: String(item.value), unit: 'ng/L',
        observed_time: Number.isFinite(item.takenAt) ? item.takenAt + ' h' : source?.observed_time ?? null,
        status: 'present', source_text: item.source || 'Clinician-confirmed timeline result.',
      };
      facts.set(factId, fact);
      const timingKnown = !item.fromNote || item.timeStated || Boolean(item.sourceEventId);
      observations.push({id: item.id, fact_id: factId, value: item.value, unit: 'ng/L',
        taken_at: timingKnown ? item.takenAt ?? null : null,
        available_at: timingKnown ? item.availableAt ?? null : null,
        source_event_id: item.sourceEventId ?? null, verification: 'clinician_confirmed'});
    }
  }
  const difference = () => Object.fromEntries(Object.entries(p.input ?? {}).filter(([key, value]) =>
    key !== 'troponin_ng_l' && JSON.stringify(value) !== JSON.stringify(p.proposedInput?.[key])));
  return {
    id: p.id, name: p.name, session_id: voiceSessions.get(p), revision: p.revision,
    facts: [...facts.values()], observations, can_update: p.confirmed && !busy.has(p.id),
    selected_observation_id: chartSelection.get(p.id) ?? null,
    model_overrides: p.modelOverrides ?? difference(),
    model_available: workspaceModelStatus === 'ready',
    source_events: p.voiceSourceEvents, applied_proposal_ids: p.appliedVoiceProposals,
    prediction: p.prediction, assessment: p.voiceAssessment,
  };
}

function commitWorkspaceVoice(next, previous, receipt) {
  const p = current();
  if (!p || previous.id !== p.id || p.revision !== previous.revision ||
      voiceSessions.get(p) !== previous.session_id || !p.confirmed || busy.has(p.id)) return false;
  const observationById = new Map(p.temporal.observations.map(o => [o.id, o]));
  const facts = new Map(next.facts.map(f => [f.id, f]));
  const observations = next.observations.map(o => {
    const prior = observationById.get(o.id);
    if (prior && o.source_event_id !== receipt.id) return prior;
    const fact = facts.get(o.fact_id);
    return {...prior, id: o.id, factId: o.fact_id, value: o.value, unit: o.unit, kind: 'Lab',
      test: prior?.test ?? 'hs-troponin', takenAt: o.taken_at, availableAt: o.available_at,
      timeStated: o.available_at !== null || o.taken_at !== null,
      fromNote: o.source_event_id ? false : (prior?.fromNote ?? false), sourceEventId: o.source_event_id,
      source: o.source_event_id === receipt.id ? fact.source_text : prior?.source ?? fact.source_text};
  });
  const replacedRows = new Set(observations.map(o => o.id));
  p.temporal.observations = [...p.temporal.observations.filter(o => !replacedRows.has(o.id)), ...observations];
  p.temporal.assessments = p.temporal.assessments.filter(a => a.origin !== 'model');
  const chartFacts = new Map(factsOf(p).map(fact => [fact.id, fact]));
  for (const operation of receipt.operations) chartFacts.set(operation.fact_id, facts.get(operation.fact_id));
  p.extraction = {...p.extraction, facts: [...chartFacts.values()]};
  p.voiceSourceEvents = next.source_events;
  p.appliedVoiceProposals = next.applied_proposal_ids;
  p.modelOverrides = next.model_overrides;
  p.revision = next.revision;
  p.reviewedRevision = null;
  p.completed = false;
  p.prediction = null;
  p.predictedRevision = null;
  p.voiceAssessment = {status: 'stale'};
  p.notes.push({type: 'Confirmed voice update', text: receipt.text, revision: p.revision,
    time: new Date().toISOString(), id: receipt.id});
  persist();
  return true;
}

function installVoiceDerived(snapshot, patch) {
  const p = patients.find(item => item.id === snapshot.id);
  if (!p || p.revision !== snapshot.revision || voiceSessions.get(p) !== snapshot.session_id) return;
  if (patch.assessment) p.voiceAssessment = patch.assessment;
  if (patch.prediction) {
    const state = patch.prediction, score = state.prediction;
    p.temporal.assessments = p.temporal.assessments.filter(a => a.origin !== 'model');
    p.prediction = score ?? null;
    p.predictedRevision = score ? p.revision : null;
    if (state.model_input) {
      p.input = state.model_input;
      p.proposedInput = state.model_input;
    }
    if (state.status === 'pending') workspaceModelStatus = 'pending';
    if (state.status === 'ready' && score?.model_status === 'ready') {
      workspaceModelStatus = 'ready';
      const at = 6, known = troponinObservations(p, at);
      p.temporal.assessments.push({id: state.analysis_run_id, at, origin: 'model',
        probability: score.probability, interval: score.interval, prevalence: score.prevalence,
        reason: state.reused ? 'Reused the estimate after verifying model inputs and artifact version.' :
          'Scored the confirmed first-six-hour record.',
        evidenceIds: known.map(o => o.id), evidenceSnapshots: structuredClone(known),
        inputKey: temporalFingerprint(p, at), revision: p.revision});
    }
    p.voicePrediction = state.status;
    p.voicePredictionError = state.error ?? null;
  }
  persist();
  if (current() === p) render();
}

function focusVoiceTarget(target) {
  const p = current();
  if (!p) return;
  if (target === 'troponin_trend') {
    const row = p.temporal.observations.find(item => /troponin/i.test(item.test));
    if (row) {
      temporalView(p).test = testKey(row);
      temporalView(p).at = 6;
    }
    setTab('overtime');
  } else if (target === 'ecg_evidence') {
    const fact = factsOf(p).find(item => item.field.startsWith('ecg_'));
    if (fact) chartSelection.set(p.id, fact.id);
    setTab('chart');
  } else {
    setTab({risk_summary: 'assessment', guideline_sources: 'assessment', overview: 'summary'}[target]);
  }
  const selector = {troponin_trend: '#resultTrend', ecg_evidence: '#sourceBody',
    risk_summary: '.risk-panel', guideline_sources: '#voiceAssessment', overview: '#patientContent'}[target];
  const node = $(selector) ?? $('#patientContent');
  node.tabIndex = -1;
  node.focus();
}

async function voiceHandover({snapshot, prediction, signal}) {
  if (!prediction.model_input) throw new Error('Confirm the model inputs before refreshing the handover.');
  const p = patients.find(item => item.id === snapshot.id);
  const response = await fetch('/context/brief', {method: 'POST', headers: {'content-type': 'application/json'}, signal,
    body: JSON.stringify({model_input: prediction.model_input, facts: snapshot.facts, patient_id: p?.fhirId ?? null})});
  if (!response.ok) throw new Error('Handover refresh failed. You can retry from the MI assessment tab.');
  return response.json();
}

function retryVoiceAssessment(p) {
  if (!p.confirmed) return;
  void loadVoiceWorkspace().then(() => {
    if (patients.includes(p) && p.confirmed) return voiceRefresh.refresh(confirmedVoiceSnapshot(p));
  }).catch(() => toast('Voice refresh could not load. Try again.'));
}

function cancelVoiceAssessment(p) {
  voiceRefresh?.cancel(p.id);
}

function loadVoiceWorkspace() {
  voiceModules ??= Promise.all([import('./voice-panel.mjs'), import('./voice-refresh.mjs')])
    .then(([panel, refresh]) => {
      voiceRefresh ??= refresh.createVoiceRefresh({
        readCase: id => confirmedVoiceSnapshot(patients.find(item => item.id === id)),
        installDerived: installVoiceDerived, assess: voiceHandover,
      });
      return panel;
    }).catch(error => {
      voiceModules = null;
      throw error;
    });
  return voiceModules;
}

function syncWorkspaceVoice(p) {
  const persistentButton = $('#workspaceVoiceToggle');
  if (persistentButton) {
    persistentButton.hidden = !p;
    if (!p) {
      persistentButton.onclick = null;
      persistentButton.setAttribute('aria-expanded', 'false');
    }
  }
  if (voiceWorkspace?.patient !== p) {
    voiceWorkspace?.panel?.destroy();
    voiceWorkspace = p ? {patient: p, node: document.createElement('div'), open: activeTab === 'scribe'} : null;
    if (voiceWorkspace) voiceWorkspace.node.id = 'physicianVoice';
  }
  if (!voiceWorkspace) return;
  const workspace = voiceWorkspace;
  if (activeTab === 'scribe' && workspace.lastTab !== 'scribe') workspace.open = true;
  /* Opened automatically by Visit Scribe: close it on leaving the tab, unless the physician pinned it
     with the Physician voice button or audio is still being recorded or processed. */
  if (activeTab !== 'scribe' && workspace.lastTab === 'scribe' && workspace.open && !workspace.pinned && !workspace.panel?.isBusy?.()) {
    workspace.open = false;
    workspace.panel?.destroy();
    workspace.panel = null;
  }
  workspace.lastTab = activeTab;
  const buttons = [$('#openPhysicianVoice'), persistentButton].filter(Boolean);
  const toggle = () => {
    workspace.open = !workspace.open;
    workspace.pinned = workspace.open;
    workspace.focusOnMount = workspace.open && !workspace.panel;
    if (!workspace.open) {
      workspace.panel?.destroy();
      workspace.panel = null;
    }
    syncWorkspaceVoice(p);
    if (workspace.open) {
      workspace.node.scrollIntoView({block: 'start'});
      workspace.panel?.focusRecord?.();
    }
  };
  for (const button of buttons) {
    button.setAttribute('aria-expanded', String(workspace.open));
    button.onclick = toggle;
  }
  $('#physicianVoiceSlot').append(workspace.node);
  workspace.node.hidden = !workspace.open;
  if (!workspace.open) return;
  if (workspace.panel) {
    workspace.panel.caseChanged();
    return;
  }
  if (workspace.loading) return;
  workspace.loading = true;
  workspace.node.textContent = 'Loading voice controls…';
  void loadVoiceWorkspace().then(panel => {
    if (voiceWorkspace !== workspace || !workspace.open) return;
    workspace.panel = panel.mountVoicePanel(workspace.node, {
      readCase: () => confirmedVoiceSnapshot(current()), commitCase: commitWorkspaceVoice,
      actions: {
        focus: focusVoiceTarget,
        refresh: (_snapshot, receipt) => {
          const patient = current();
          if (patient?.revision === receipt.revision) {
            void voiceRefresh.refresh(confirmedVoiceSnapshot(patient));
          }
        },
      },
    });
    if (workspace.focusOnMount) {
      workspace.focusOnMount = false;
      workspace.panel.focusRecord();
    }
  }).catch(() => {
    workspace.node.textContent = 'Voice controls could not load. Close and reopen the panel to retry.';
  }).finally(() => { workspace.loading = false; });
}
