import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {createContext, runInContext} from 'node:vm';
import {applyVoiceProposal} from '../voice-case-store.mjs';

const workspaceSource = await readFile(new URL('../workspace-voice.js', import.meta.url), 'utf8');
const chartSource = await readFile(new URL('../chart.js', import.meta.url), 'utf8');
const timelineSource = await readFile(new URL('../timeline.js', import.meta.url), 'utf8');

function fixture() {
  const original = {id: 'ecg1', field: 'ecg_change_chronicity', value: 'unknown if new',
    status: 'unknown', unit: '', observed_time: null, source_text: 'No previous ECG available.'};
  const lab = {id: 'lab1', field: 'troponin', value: '185', status: 'present', unit: 'ng/L',
    observed_time: 'initial', source_text: 'Initial troponin was 185 ng/L.'};
  return {
    id: 'shah-demo', name: 'Mr. Shah', revision: 1, confirmed: true, reviewedRevision: 1,
    extraction: {facts: [original, lab]}, proposedInput: {age: 64}, input: {age: 65}, notes: [],
    temporal: {observations: [{id: 'o1', factId: 'lab1', kind: 'Lab', test: 'hs-troponin',
      unit: 'ng/L', value: 185, takenAt: 0, availableAt: 0, fromNote: true, timeStated: true}],
    assessments: [{origin: 'model', probability: 0.7, at: 6}]},
  };
}

function harness(patient) {
  const button = {attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }};
  const persistent = {attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }};
  const slot = {append(node) { this.node = node; }};
  const lifecycle = {mounts: 0, destroy: 0, persists: 0};
  const fakePanel = {mountVoicePanel: (_host, options) => {
    lifecycle.mounts++;
    lifecycle.options = options;
    return {destroy: () => { lifecycle.destroy++; }, caseChanged() {}, focusRecord() {}};
  }};
  const fakeRefresh = {createVoiceRefresh: () => ({refresh() {}})};
  const ctx = createContext({
    document: {createElement: () => ({scrollIntoView() {}})}, crypto, structuredClone, Map, WeakMap,
    $: id => ({'#openPhysicianVoice': button, '#workspaceVoiceToggle': persistent, '#physicianVoiceSlot': slot}[id]),
    busy: new Map(), chartSelection: new Map(), activeTab: 'scribe', workspaceModelStatus: 'pending', patient,
    current: () => ctx.patient,
    patients: [patient], factsOf: p => p.extraction.facts,
    persist: () => { lifecycle.persists++; }, fakePanel, fakeRefresh,
  });
  runInContext(workspaceSource.replace("import('./voice-panel.mjs')", 'Promise.resolve(fakePanel)')
    .replace("import('./voice-refresh.mjs')", 'Promise.resolve(fakeRefresh)'), ctx);
  return {ctx, button, persistent, slot, lifecycle};
}

test('Visit Scribe mounts physician voice, closes it on leaving the tab unless pinned, and discards it when leaving the patient', async () => {
  const h = harness(fixture());
  runInContext('syncWorkspaceVoice(patient)', h.ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.button.attrs['aria-expanded'], 'true');
  assert.equal(h.slot.node.id, 'physicianVoice');
  assert.equal(h.lifecycle.mounts, 1);
  assert.equal(h.lifecycle.options.readCase().id, 'shah-demo');
  runInContext("activeTab = 'overtime'; syncWorkspaceVoice(patient);", h.ctx);
  assert.equal(h.lifecycle.destroy, 1);
  assert.equal(h.button.attrs['aria-expanded'], 'false');
  h.button.onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.lifecycle.mounts, 2);
  runInContext("activeTab = 'assessment'; syncWorkspaceVoice(patient);", h.ctx);
  assert.equal(h.lifecycle.mounts, 2);
  assert.equal(h.lifecycle.destroy, 1);
  runInContext('syncWorkspaceVoice(null)', h.ctx);
  assert.equal(h.lifecycle.destroy, 2);
});

test('the pinned voice control mounts a fresh turn for the new patient', async () => {
  const first = fixture(), h = harness(first);
  const second = {...fixture(), id: 'okafor-variant', name: 'Ms. Okafor'};
  runInContext('syncWorkspaceVoice(patient)', h.ctx);
  await new Promise(resolve => setImmediate(resolve));
  h.ctx.patient = second;
  runInContext("activeTab = 'assessment'; syncWorkspaceVoice(patient);", h.ctx);
  assert.equal(h.lifecycle.destroy, 1);
  assert.equal(h.persistent.hidden, false);
  assert.equal(h.persistent.attrs['aria-expanded'], 'false');
  h.persistent.onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.lifecycle.mounts, 2);
  assert.equal(h.lifecycle.options.readCase().name, 'Ms. Okafor');
  assert.equal(h.persistent.attrs['aria-expanded'], 'true');
  runInContext('syncWorkspaceVoice(null)', h.ctx);
  assert.equal(h.persistent.hidden, true);
});

test('applying a reviewed ECG comparison updates the existing chart and keeps unrelated measurements', () => {
  const patient = fixture();
  const h = harness(patient);
  const previous = runInContext('confirmedVoiceSnapshot(patient)', h.ctx);
  const transcript = 'The same findings were already present on the prior ECG.';
  const plan = {case_id: patient.id, base_revision: 1, transcript_version: 1, turn_id: 't1',
    proposal_id: 'p1', status: 'review', source_kind: 'clinician_dictation', source_text: transcript,
    unresolved_fields: [], operations: [{kind: 'replace_fact', fact_id: 'ecg1',
      before: patient.extraction.facts[0], after: {...patient.extraction.facts[0], status: 'present',
        value: 'pre-existing', source_text: transcript}}]};
  const turn = {session_id: previous.session_id, base_revision: 1, transcript_version: 1,
    turn_id: 't1', raw_transcript: transcript, transcript};
  const {state, receipt} = applyVoiceProposal(previous, plan, turn);
  Object.assign(h.ctx, {state, receipt, previous});
  const observation = patient.temporal.observations[0];
  assert.equal(runInContext('commitWorkspaceVoice(state, previous, receipt)', h.ctx), true);
  assert.equal(runInContext('commitWorkspaceVoice(state, previous, receipt)', h.ctx), false);
  assert.equal(patient.revision, 2);
  assert.equal(patient.reviewedRevision, null);
  assert.strictEqual(patient.temporal.observations[0], observation);
  assert.equal(patient.extraction.facts[0].value, 'pre-existing');
  assert.equal(patient.notes[0].text, transcript);
  assert.equal(patient.modelOverrides.age, 65);
  assert.equal(patient.prediction, null);
  assert.equal(patient.voiceAssessment.status, 'stale');
});

test('missing approved model hides a previously cached model estimate', () => {
  const patient = fixture();
  const ctx = createContext({patient, workspaceModelStatus: 'pending'});
  runInContext(chartSource, ctx);
  runInContext(timelineSource, ctx);
  assert.equal(runInContext('latestModelAssessment(patient)', ctx), null);
  assert.equal(runInContext('latestTemporalAssessment(patient)', ctx), null);
  assert.equal(runInContext('riskStateText(patient)[0]', ctx), 'Prediction unavailable');
});

test('unknown or late lab availability is not inferred for scoring', () => {
  const patient = fixture();
  patient.id = 'other-case';
  patient.extraction.facts = [
    {id: 'late', field: 'troponin', status: 'present', value: '100', unit: 'ng/L',
      observed_time: '2 hours', source_text: 'Troponin 100 ng/L collected at 2 hours and reported at 8 hours.'},
    {id: 'unknown', field: 'troponin', status: 'present', value: '200', unit: 'ng/L',
      observed_time: '3 hours', source_text: 'Troponin 200 ng/L collected at 3 hours.'},
    {id: 'inside', field: 'troponin', status: 'present', value: '300', unit: 'ng/L',
      observed_time: '4 hours', source_text: 'Troponin 300 ng/L collected at 4 hours and reported at 6 hours.'},
  ];
  const ctx = createContext({patient, workspaceModelStatus: 'pending'});
  runInContext(chartSource, ctx);
  runInContext('buildTemporal(patient)', ctx);
  assert.equal(patient.temporal.observations.find(o => o.factId === 'late').availableAt, 8);
  assert.equal(patient.temporal.observations.find(o => o.factId === 'unknown').availableAt, null);
  assert.equal(runInContext('troponinObservations(patient).map(o => o.value).join(",")', ctx), '300');
});
