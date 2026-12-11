import {voiceClient} from './voice-client.mjs';

// Owns in-flight derived requests. The workspace still owns and replaces the case snapshot.
export function createVoiceRefresh({readCase, installDerived, assess, client = voiceClient,
  id = () => crypto.randomUUID()}) {
  const active = new Map();

  function sameCase(snapshot) {
    const state = readCase(snapshot.id);
    return Boolean(state && state.session_id === snapshot.session_id && state.revision === snapshot.revision);
  }

  function accepts(run) {
    return active.get(run.snapshot.id) === run && sameCase(run.snapshot);
  }

  function install(run, changes) {
    if (accepts(run)) installDerived(run.snapshot, changes);
  }

  function cancel(caseId) {
    const run = active.get(caseId);
    if (!run) return;
    install(run, {
      ...(run.predictionPending ? {prediction: {...run.identity, status: 'cancelled', retryable: true}} : {}),
      ...(run.assessmentPending ? {assessment: {...run.identity, status: 'cancelled', retryable: true}} : {}),
    });
    active.delete(caseId);
    run.abort.abort();
  }

  async function refresh(snapshot) {
    if (!sameCase(snapshot)) return;
    active.get(snapshot.id)?.abort.abort();
    const identity = {case_id: snapshot.id, case_revision: snapshot.revision, analysis_run_id: id()};
    const run = {snapshot, identity, abort: new AbortController(), predictionPending: true, assessmentPending: Boolean(assess)};
    active.set(snapshot.id, run);
    install(run, {
      prediction: {status: 'refreshing', ...identity},
      assessment: {status: assess ? 'refreshing' : 'stale', ...identity},
    });

    let prediction;
    try {
      prediction = await client.predict({
        ...identity, facts: snapshot.facts, observations: snapshot.observations,
        ...(snapshot.model_overrides ? {model_overrides: snapshot.model_overrides} : {}),
      }, run.abort.signal);
      if (!Object.keys(identity).every(key => prediction[key] === identity[key])) {
        throw new Error('Prediction did not match the current analysis run.');
      }
    } catch (error) {
      prediction = {...identity, status: 'error', error: error.message, retryable: true};
    }
    run.predictionPending = false;
    install(run, {prediction});
    if (run.assessmentPending && accepts(run)) {
      try {
        const result = await assess({snapshot, prediction, identity, signal: run.abort.signal});
        run.assessmentPending = false;
        install(run, {assessment: {status: 'draft', ...identity, result}});
      } catch (error) {
        run.assessmentPending = false;
        install(run, {assessment: {status: 'error', ...identity, error: error.message, retryable: true}});
      }
    }
    if (active.get(snapshot.id) === run) active.delete(snapshot.id);
  }

  return {refresh, cancel};
}
