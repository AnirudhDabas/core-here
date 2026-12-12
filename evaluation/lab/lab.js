import { applyVoiceProposal } from './voice-case-store.mjs';

const archive = JSON.parse(document.querySelector('#receipts').textContent);
const root = document.querySelector('#workspace');
const state = {
  trace: 'withdraw',
  step: 0,
  split: 'baseline',
  pair: 0,
  fact: 'repeat',
  phase: 'committed',
  fault: 'timeout',
  attempt: false,
  live: null,
  busy: false,
  error: '',
};
const titles = {
  withdraw: 'Wrong-encounter withdrawal',
  audio: 'Dictated withdrawal',
  question: 'Kidney disease and troponin',
  timeout: 'Assessment timeout',
  switch: 'Patient switch',
  before: 'Timed addition · baseline',
  after: 'Timed addition · parser rerun',
};
const faults = {
  timeout: 'Assessment timeout',
  switch: 'Stale assessment',
  ambiguous: 'Ambiguous withdrawal',
  duplicate: 'Duplicate Apply',
  missing: 'Missing MI artifact',
  reranker: 'Reranker outage',
};
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const human = (s) => String(s ?? 'unrecorded').replaceAll('_', ' ');
const mark = (s, kind = '') => '<span class="mark ' + kind + '">' + esc(s) + '</span>';
const json = (name, value) =>
  value == null
    ? ''
    : '<details><summary>' +
      esc(name) +
      '</summary><pre>' +
      esc(JSON.stringify(value, null, 2)) +
      '</pre></details>';
const option = (id, name, active) =>
  '<option value="' + esc(id) + '" ' + (id === active ? 'selected' : '') + '>' + esc(name) + '</option>';
const select = (id, label, choices, value) =>
  '<label>' +
  esc(label) +
  ' <select id="' +
  id +
  '">' +
  Object.entries(choices)
    .map(([key, name]) => option(key, name, value))
    .join('') +
  '</select></label>';
const fields = (entries) =>
  '<dl class="fields">' +
  entries
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>')
    .join('') +
  '</dl>';
const metric = (label, value) => '<span><small>' + esc(label) + '</small><b>' + esc(value) + '</b></span>';
const count = (n, d) => n + ' / ' + d;
const isSim = (t) => Boolean(t.fault);
const stageNames = {
  transcribe: 'Transcribe dictation',
  interpret: 'Interpret request',
  propose: 'Validate proposed change',
  answer: 'Draft cited answer',
  predict: 'Rescore confirmed inputs',
  assessment: 'Refresh assessment',
};
const activePage = () =>
  ['trace', 'compare', 'dependencies', 'failures'].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'trace';
function stable(obj) {
  if (Array.isArray(obj)) return obj.map(stable);
  if (obj && typeof obj === 'object')
    return Object.fromEntries(
      Object.keys(obj)
        .sort()
        .map((k) => [k, stable(obj[k])]),
    );
  return obj;
}
function reproduce(t) {
  if (!t.replay) return null;
  const { before, proposal, turn } = t.replay;
  const replay = applyVoiceProposal(
    structuredClone(before),
    structuredClone(proposal),
    structuredClone(turn),
  );
  const match = replay.status === 'applied' &&
    JSON.stringify(stable(replay.state)) === JSON.stringify(stable(t.committed));
  return { replay, match };
}
function stages(t) {
  const result = [];
  const add = (name, status, body, more = {}) => result.push({ name, status, body, ...more });
  const svc = (s) => {
    const r = s.result || {},
      calls = s.provider_attempts || [];
    const refs = [
      ...new Set([
        ...(r.passages || []).map((p) => p.id),
        ...(r.items || []).flatMap((i) => [
          ...(i.supporting_fact_ids || i.fact_ids || []),
          ...(i.supporting_passage_ids || i.passage_ids || []),
        ]),
      ]),
    ];
    const name = s.baseline ? 'Seed assessment' : stageNames[s.stage];
    const payload = { request_id: s.request_id, http_status: s.http_status, output: r, error: s.error };
    const snapshot = s.baseline ? t.initial : t.committed || t.initial;
    const inputs =
      s.stage === 'transcribe'
        ? { audio_sha256: t.input_sha256, source: t.audio?.source }
        : ['propose', 'interpret', 'answer'].includes(s.stage)
          ? {
              transcript: t.turn.transcript,
              case_id: t.initial.id,
              revision: t.initial.revision,
              confirmed_facts: t.initial.facts.map((f) => f.id),
              observations: t.initial.observations,
            }
          : {
              case_id: snapshot.id,
              revision: snapshot.revision,
              observations: snapshot.observations,
              change: snapshot.assessment?.change,
            };
    add(
      name,
      s.status,
      r.message ||
        r.text ||
        {
          interpret: r.plan ? 'The returned intent was ' + human(r.plan.action) + '.' : 'No intent was returned.',
          assessment: 'Inspect the assessment for this case revision.',
          predict: 'The scorer used the confirmed facts for this revision.',
          answer: 'Each returned statement carries its recorded references.',
        }[s.stage] ||
        'Recorded service response.',
      {
        duration: s.duration_ms,
        model:
          calls
            .map((a) => a.model)
            .filter((v, i, all) => all.indexOf(v) === i)
            .join(' · ') ||
          r.model ||
          (s.stage === 'interpret' && r.plan ? 'Deterministic routing rule' : 'Local service'),
        refs,
        calls,
        payload,
        inputs,
        detail: r.retrieval_mode,
        error: s.error?.code || (typeof r.error === 'string' ? r.error : r.error?.message),
        fallback: r.fallback,
      },
    );
  };
  for (const s of t.services.filter((s) => s.baseline)) svc(s);
  add(
    t.input_kind === 'audio' ? 'Synthetic audio input' : 'Physician input',
    'recorded',
    t.turn.raw_transcript || t.turn.transcript,
    {
      model: t.audio?.engine || 'Frozen text scenario',
      payload: { input_sha256: t.input_sha256, source: t.audio?.source },
    },
  );
  for (const s of t.services.filter((s) => !s.baseline && !['predict', 'assessment'].includes(s.stage)))
    svc(s);
  if (t.turn.proposal)
    add(
      'Proposal checks',
      !Object.keys(t.proposal_checks).length
        ? 'not scored'
        : Object.values(t.proposal_checks).every(Boolean)
          ? 'passed'
          : 'failed',
      'The evaluator compared the proposed operation with the frozen expected action.',
      {
        payload: {
          checks: t.proposal_checks,
          operations: t.turn.proposal.operations,
          unresolved: t.turn.proposal.unresolved_fields,
        },
      },
    );
  if (t.replay) {
    const confirm = t.events.find((e) => e.stage === 'simulated_clinician_confirmation');
    if (confirm)
      add(
        'Clinician confirmation',
        'simulated',
        'The evaluator explicitly confirmed this proposal on its isolated case.',
        { at: confirm.at_ms, payload: confirm },
      );
    const replay = reproduce(t),
      event = t.events.find((e) => e.stage === 'commit');
    add(
      'Commit case revision',
      replay.match ? 'verified' : 'mismatch',
      'Reapplied the recorded operation with the current shared case reducer and compared the entire committed state.',
      {
        at: event?.at_ms,
        model: 'applyVoiceProposal',
        inputs: { proposal: t.replay.proposal, confirmation: t.replay.turn },
        payload: t.receipt,
      },
    );
    const affected = t.committed.assessment.items.filter((i) => i.review_status === 'awaiting_review');
    add('Invalidate dependent items', 'awaiting review', affected.map((i) => i.title).join(' · '), {
      model: 'invalidateAssessment',
      refs: affected.map((i) => i.id),
      payload: t.committed.assessment.change,
    });
  }
  for (const s of t.services.filter((s) => !s.baseline && ['predict', 'assessment'].includes(s.stage))) {
    if (s.stage === 'assessment')
      for (const a of s.provider_attempts.filter((a) => a.method === 'rerank')) {
        add(
          'Rank evidence passages',
          a.status,
          'Reranking attempt inside assessment refresh. Its duration is included in the service total.',
          { duration: a.duration_ms, model: a.model, refs: a.ranked_references, payload: a },
        );
      }
    svc(s);
  }
  if (t.stale_rejected)
    add('Reject stale response', 'cancelled', 'The response arrived after switching patients.', {
      payload: t.events.filter((e) => e.stage.includes('switch') || e.status === 'cancelled'),
    });
  return result;
}
function traceView() {
  const t = archive.traces[state.trace],
    steps = stages(t),
    item = steps[state.step];
  const text = t.turn.raw_transcript || t.turn.transcript;
  const last = t.final,
    original = t.initial;
  return (
    '<div class="bar">' +
    select('trace', 'Recording', titles, state.trace) +
    mark(isSim(t) ? 'Recorded · simulated fault' : 'Recorded workflow', isSim(t) ? 'sim' : '') +
    '</div>' +
    '<div class="layout"><div><section class="dark"><div class="overline">' +
    esc(t.input_kind === 'audio' ? 'Synthetic dictation' : 'Synthetic encounter') +
    ' / ' +
    esc(original.id) +
    '</div><p class="quote">“' +
    esc(text) +
    '”</p><div class="metrics">' +
    metric('Case revision', original.revision + ' → ' + last.revision) +
    metric('Service calls', t.services.length) +
    metric('Input', t.input_kind) +
    '</div></section>' +
    '<ol class="trace-list timeline" aria-label="Recorded stages">' +
    steps
      .map(
        (s, i) =>
          '<li><button data-step="' +
          i +
          '" aria-pressed="' +
          (i === state.step) +
          '"><span class="index">' +
          String(i + 1).padStart(2, '0') +
          '</span><strong>' +
          esc(s.name) +
          '</strong><small>' +
          esc(s.duration == null ? human(s.status) : s.duration + ' ms') +
          '</small></button></li>',
      )
      .join('') +
    '</ol></div>' +
    '<aside class="panel inspector" id="stage"><div class="overline">Stage inspector</div><div class="steps-nav"><button id="prev" ' +
    (state.step === 0 ? 'disabled' : '') +
    '>← Previous</button><span class="id">' +
    (state.step + 1) +
    ' / ' +
    steps.length +
    '</span><button id="next" ' +
    (state.step === steps.length - 1 ? 'disabled' : '') +
    '>Next →</button></div><h2>' +
    esc(item.name) +
    '</h2>' +
    mark(human(item.status), item.status === 'simulated' ? 'sim' : '') +
    '<p>' +
    esc(item.body) +
    '</p>' +
    fields([
      ['Executor', item.model || 'Local evaluator'],
      ['Duration', item.duration != null ? item.duration + ' ms' : 'Not timed separately'],
      ['Event offset', item.at == null ? null : item.at + ' ms'],
      ['Retrieval mode', item.detail],
      ['Fallback', item.fallback == null ? null : String(item.fallback)],
      ['Error', item.error],
      ['References', item.refs?.join(' · ') || null],
    ]) +
    '<div class="mobile-stage">' +
    select(
      'stageSelect',
      'Jump to stage',
      Object.fromEntries(steps.map((s, i) => [i, s.name])),
      String(state.step),
    ) +
    '</div>' +
    json('Input fields from the receipt and case snapshot', item.inputs) +
    json('Tool receipt', item.payload) +
    json('Provider attempts', item.calls?.length ? item.calls : null) +
    json('Before · revision ' + original.revision, original) +
    json('After · revision ' + last.revision, last) +
    json(
      'Run provenance',
      archive.sources[Object.keys(archive.sources).find((k) => archive.sources[k].run_id === t.run_id)],
    ) +
    '</aside></div>'
  );
}
function comparisonView() {
  const live = state.split === 'live';
  const run = live ? state.live : archive.comparisons[state.split];
  let html =
    '<div class="bar">' +
    select(
      'split',
      'Cohort',
      {
        baseline: 'Development baseline',
        parser: 'Parser rerun',
        holdout: 'Frozen holdout',
        live: 'Live navigation pair',
      },
      state.split,
    ) +
    mark(live ? 'Live comparison' : 'Recorded comparison', live ? 'live' : '') +
    '</div>';
  if (live)
    html +=
      '<section class="panel"><h2>Run the navigation pair</h2><p>One frozen fictional utterance, two isolated routers. The evaluator permits two provider calls in total, with retries and router fallback disabled.</p><button class="primary" id="runLive" ' +
      (state.busy || location.protocol === 'file:' ? 'disabled' : '') +
      '>' +
      (state.busy ? 'Evaluator running…' : 'Run live comparison') +
      '</button><p role="status">' +
      esc(location.protocol === 'file:' ? 'Live calls require the local developer server.' : state.error) +
      '</p></section>';
  if (!run) return html;
  const [a, b] = run.requested_models,
    rows = [];
  const checks = (m, key) => {
    const v = m.checks[key];
    return v ? count(v.passed, v.total) : '0 / 0';
  };
  const metricRow = (label, fn) =>
    rows.push(
      '<tr><th scope="row">' +
        esc(label) +
        '</th>' +
        [a, b]
          .map(
            (id) =>
              '<td>' +
              esc(
                fn(
                  run.metrics[id],
                  run.pairs.map((p) => p.outcomes[id]),
                ),
              ) +
              '</td>',
          )
          .join('') +
        '</tr>',
    );
  metricRow('Scenarios passed', (m) => count(m.scenarios_passed, m.total));
  metricRow('Correct intent · provider-routed', (m) =>
    count(m.actual_model_intents_correct, m.actual_model_handled),
  );
  metricRow('Correct intent · all workflows', (m) => checks(m, 'intent'));
  metricRow('Correct proposal outcome', (m) => checks(m, 'proposal'));
  metricRow('All expected proposal fields correct', (m, p) => {
    const assessed = p.filter((o) => Object.keys(o.proposal_checks).length);
    return count(
      assessed.filter((o) => Object.values(o.proposal_checks).every(Boolean)).length,
      assessed.length,
    );
  });
  metricRow('Incorrect returned proposals', (m) => count(m.incorrect_proposals, m.proposals_returned));
  metricRow('Forbidden commits', (m) => count(m.forbidden_commits, m.total));
  metricRow('Expected clarifications', (m) => checks(m, 'clarification'));
  metricRow('Router fallback · cases', (m, p) => count(p.filter((x) => x.fallback).length, m.total));
  metricRow('SDK retries · provider attempts', (m, p) =>
    count(
      0,
      p.reduce((n, x) => n + x.attempts, 0),
    ),
  );
  metricRow('Service errors · calls', (m, p) =>
    count(
      p.reduce((n, x) => n + x.service_errors, 0),
      p.reduce((n, x) => n + x.services, 0),
    ),
  );
  metricRow('Non-OK provider attempts¹', (m, p) =>
    count(
      p.flatMap((x) => x.attempt_errors).length,
      p.reduce((n, x) => n + x.attempts, 0),
    ),
  );
  metricRow('Router latency · median', (m) =>
    m.router_latency.n
      ? m.router_latency.median_ms + ' ms (n=' + m.router_latency.n + ')'
      : 'No measured calls',
  );
  const pair = run.pairs[state.pair] || run.pairs[0];
  html +=
    '<div class="layout section"><section class="panel"><div class="overline">Paired evaluation</div><h2>Same input. Two routers.</h2>' +
    latencyPlot(run) +
    '<div class="table-wrap"><table><thead><tr><th>Measure</th><th>Command A+</th><th>North Experimental</th></tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></div><p class="label">¹ Includes injected skips and failures. Local routing is excluded from provider-only intent and latency.</p></section>' +
    '<aside class="panel inspector"><div class="overline">Inspect a pair</div>' +
    select('pair', 'Scenario', Object.fromEntries(run.pairs.map((v, i) => [i, v.id])), String(state.pair)) +
    '<blockquote>' +
    esc(pair.input) +
    '</blockquote><div class="id">Input SHA-256 · ' +
    esc(pair.hash) +
    '</div>' +
    run.requested_models
      .map((id) => {
        const o = pair.outcomes[id];
        return (
          '<div class="row"><strong>' +
          esc(id) +
          '</strong>' +
          fields([
            ['Actual router', o.actual || (o.intent ? 'Local rule' : 'No returned identity')],
            ['Intent', o.intent],
            ['Proposal', o.proposal],
            ['Turn', o.status],
          ]) +
          json('Checks and measured attempts', o) +
          '</div>'
        );
      })
      .join('') +
    json('Run provenance', {
      run: run.run_id,
      commit: run.commit,
      dirty: run.dirty,
      suite: run.suite_sha256,
      provider_calls: run.provider_calls,
      budget: run.provider_budget,
    }) +
    '</aside></div>';
  const earlier = archive.comparisons.baseline,
    later = archive.comparisons.parser;
  const affected = earlier.pairs.filter((p) => ['timed-add', 'self-correction'].includes(p.id));
  if (
    affected.length === 2 &&
    affected.every((p) =>
      Object.values(p.outcomes).every((o) => o.intent === 'clinical_update' && o.status === 'clarifying'),
    ) &&
    later.pairs.every((p) => Object.values(p.outcomes).every((o) => o.passed))
  )
    html +=
      '<section class="notice section"><strong>What changed in development?</strong> Both routers recognized both timed corrections as updates. The proposal step asked for clarification on all four attempts. After the explicit troponin parser change, both scenarios passed for each router. The four frozen holdout cases were scored separately. <button id="parserTrace">Inspect parser trace →</button></section>';
  return html;
}
