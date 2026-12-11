function dependenciesView() {
  const t = archive.traces.withdraw;
  const view = t[state.phase],
    items = view.assessment.items,
    fact = t.initial.facts.find((f) => f.id === state.fact);
  const refs = view.assessment.result?.passages || view.assessment.passages || [];
  const withdrawn = view.source_events
    ?.flatMap((e) => e.withdrawn_observations || [])
    .find((o) => o.fact_id === state.fact);
  const linked = items.filter((i) => i.supporting_fact_ids.includes(state.fact));
  const previous = t.initial.assessment.items.filter((i) => i.supporting_fact_ids.includes(state.fact));
  const removed = previous.filter((i) => !items.some((x) => x.id === i.id));
  const trend = items.find(i=>i.id==='troponin-trend');
  const nodes = linked
    .map(
      (i) =>
        '<article class="row" id="record-' +
        esc(i.id) +
        '" tabindex="-1"><div class="overline">' +
        esc(human(i.kind)) +
        ' · ' +
        esc(i.id) +
        '</div><h3>' +
        esc(i.title) +
        '</h3>' +
        mark(human(i.review_status), i.review_status === 'awaiting_review' ? 'sim' : '') +
        (i.review_status === 'awaiting_review' ? '<div class="label">Prior revision wording · held for review</div>' : '') +
        '<p>' +
        esc(i.text) +
        '</p><div class="label">Supporting facts · ' +
        esc(i.supporting_fact_ids.join(', ')) +
        '</div>' +
        (i.kind === 'interpretation' ? '<div class="label">Serial calculation input · ' +
          (trend ? '<button class="ref-button" data-record="'+esc(trend.id)+'">'+esc(trend.id)+' ↗</button>' : 'none') + '</div>' : '') +
        (i.supporting_passage_ids || [])
          .map((id) => {
            const ref = refs.find((x) => x.id === id);
            return (
              '<details><summary>Passage · ' +
              esc(id) +
              '</summary><strong>' +
              esc(ref?.title || 'Recorded identifier') +
              '</strong><blockquote>' +
              esc(ref?.relevant_span?.text || ref?.text || 'Excerpt unavailable') +
              '</blockquote></details>'
            );
          })
          .join('') +
        '</article>',
    )
    .join('');
  return (
    '<div class="bar">' +
    select(
      'phase',
      'Case state',
      {
        initial: 'Before confirmation',
        committed: 'Immediately after Apply',
        final: 'After assessment refresh',
      },
      state.phase,
    ) +
    mark('Recorded dependencies') +
    '</div>' +
    '<div class="layout"><section class="panel"><div class="overline">Evidence dependencies · revision ' +
    view.revision +
    '</div><h2>What depended on the repeat?</h2><p class="description">Select a confirmed fact to inspect the assessment records that cite its identifier.</p><div class="choice">' +
    t.initial.facts
      .map(
        (f) =>
          '<button data-fact="' +
          esc(f.id) +
          '" aria-pressed="' +
          (f.id === state.fact) +
          '">' +
          esc(f.value + (f.unit ? ' ' + f.unit : '')) +
          '</button>',
      )
      .join('') +
    '</div>' +
    '<div class="dark"><div class="overline">' +
    (withdrawn ? 'Withdrawn · retained in revision history' : 'Confirmed chart fact') +
    '</div><h2>' +
    esc(fact.value + ' ' + fact.unit) +
    '</h2><p>' +
    esc(fact.source_text) +
    '</p><small>Fact ID · ' +
    esc(fact.id) +
    '</small></div>' +
    '<div class="flow section"><div><small>Active troponin</small><strong>' +
    esc(view.observations.map((o) => o.value).join(' → ')) +
    ' ng/L</strong></div><div><small>Linked assessment items</small><strong>' +
    linked.length +
    '</strong></div></div>' +
    (linked.length
      ? '<div class="branches" aria-label="Dependencies of the selected fact">' +
        linked
          .map(
            (i) =>
              '<button data-record="' +
              esc(i.id) +
              '"><span>' +
              esc(i.title) +
              '</span><small>' +
              esc(
                (i.supporting_passage_ids || []).length
                  ? i.supporting_passage_ids.length + ' cited passages'
                  : human(i.authored_by),
              ) +
              ' ↗</small></button>',
          )
          .join('') +
        '</div>'
      : '') +
    (withdrawn
      ? json(
          'Withdrawal receipt',
          view.source_events.find((e) => e.withdrawn_observations?.some((o) => o.fact_id === state.fact)),
        )
      : '') +
    '<details><summary>Other assessment items</summary>' +
    items
      .filter((i) => !linked.includes(i))
      .map((i) => '<p id="record-'+esc(i.id)+'" tabindex="-1">' + esc(i.title) + ' · ' + esc(human(i.review_status)) + '</p>')
      .join('') +
    '</details></section>' +
    '<aside class="panel"><div class="overline">Fact → assessment item → cited passage</div>' +
    nodes +
    (removed.length
      ? '<div class="row"><strong>Removed on refresh</strong>' +
        removed.map((i) => '<p>' + esc(i.title) + ' · ' + esc(i.id) + '</p>').join('') +
        '</div>'
      : '') +
    (!nodes ? '<p>No current assessment item cites this fact.</p>' : '') +
    '<small>Links show recorded evidence dependencies. Domain-level invalidation also considers ' +
    esc((t.committed.assessment.change.impact.domains || []).join(', ')) +
    '.</small></aside></div>'
  );
}
const faultDescriptions = {
  timeout: ['Provider timeout', 'Block the assessment call after a confirmed withdrawal.'],
  switch: ['Patient switch', 'Hold the assessment response until another patient is selected.'],
  ambiguous: ['Ambiguous withdrawal', 'Request a withdrawal without identifying a unique sample.'],
  duplicate: ['Duplicate Apply', 'Submit the same confirmed proposal twice to the shared reducer.'],
  missing: [
    'Missing scoring artifact',
    'Pass the confirmed revision to the scorer without an approved artifact.',
  ],
  reranker: [
    'Reranker failure',
    'Raise an exception inside the guideline reranker and inspect its fallback.',
  ],
};
function faultResult(id) {
  const t = archive.traces[id],
    s = archive.simulations;
  if (id === 'duplicate') {
    const w = archive.traces.withdraw,
      first = reproduce(w),
      again = applyVoiceProposal(first.replay.state, w.replay.proposal, w.replay.turn);
    return [
      human(again.status),
      'The second Apply left the committed case at revision ' + again.state.revision + '.',
      {
        first: first.replay.status,
        first_matches_receipt: first.match,
        second: again.status,
        same_snapshot: again.state === first.replay.state,
        revision: again.state.revision,
      },
    ];
  }
  if (id === 'missing')
    return [
      s.missing.prediction.probability == null ? 'Prediction unavailable' : 'Inspect scoring response',
      'No artifact was supplied to the isolated scorer. The returned probability is ' +
        JSON.stringify(s.missing.prediction.probability) +
        '.',
      s.missing,
    ];
  if (id === 'ambiguous') return [human(s.ambiguous.status), s.ambiguous.message, s.ambiguous];
  if (id === 'reranker')
    return [
      human(s.reranker.retrieval_mode),
      'The production fallback returned ' +
        s.reranker.sources.length +
        ' registered passage records. No rerank model is credited.',
      s.reranker,
    ];
  if (id === 'switch')
    return [
      t.stale_rejected ? 'Stale response rejected' : 'Inspect response',
      'The refresh controller recorded ' + t.final.assessment.status + ' after the patient switch.',
      {
        stale_rejected: t.stale_rejected,
        controller_events: t.events.filter((e) => e.stage.includes('switch') || e.status === 'cancelled'),
        final_status: t.final.assessment.status,
      },
    ];
  const refresh = t.services.filter((s) => !s.baseline && s.stage === 'assessment').at(-1);
  return [
    human(t.final.assessment.status),
    'The correction remains at revision ' +
      t.final.revision +
      '. The affected interpretation stays queued for clinician review.',
    {
      error: t.final.assessment.error,
      provider_attempts: refresh.provider_attempts,
      retryable: t.final.assessment.retryable,
      affected: t.final.assessment.items
        .filter((i) => i.review_status === 'awaiting_review')
        .map((i) => i.id),
    },
  ];
}
function failuresView() {
  const [title, desc] = faultDescriptions[state.fault],
    result = state.attempt ? faultResult(state.fault) : null;
  return (
    '<div class="bar"><h2>Failure recovery</h2>' +
    mark('SIMULATED · isolated synthetic case', 'sim') +
    '</div><div class="layout"><div class="panel"><div class="overline">Fault library</div><ol class="trace-list">' +
    Object.entries(faults)
      .map(
        ([id, name], i) =>
          '<li><button data-fault="' +
          id +
          '" aria-pressed="' +
          (id === state.fault) +
          '"><span class="index">0' +
          (i + 1) +
          '</span><strong>' +
          name +
          '</strong><span>→</span></button></li>',
      )
      .join('') +
    '</ol></div><section class="panel"><div class="overline">' +
    (state.fault === 'duplicate' ? 'Local reducer simulation' : 'Recorded fault injection') +
    '</div><h2>' +
    esc(title) +
    '</h2><p>' +
    esc(desc) +
    '</p><button class="primary" id="inject">' +
    (state.fault === 'duplicate' ? 'Run isolated replay' : 'Replay simulated failure') +
    '</button>' +
    (result
      ? '<div class="notice section" role="status">' +
        mark('Simulated', 'sim') +
        '<h3>' +
        esc(result[0]) +
        '</h3><p>' +
        esc(result[1]) +
        '</p></div>' +
        json('Inspect recovery evidence', result[2])
      : '') +
    '</section></div>'
  );
}
function render(focusId) {
  const page = activePage();
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === '#' + page) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  root.innerHTML = {
    trace: traceView,
    compare: comparisonView,
    dependencies: dependenciesView,
    failures: failuresView,
  }[page]();
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
}
root.addEventListener('click', async (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  if (b.dataset.record) {
    const record = document.getElementById('record-' + b.dataset.record);
    const disclosure=record.closest('details');
    if(disclosure) disclosure.open=true;
    record.focus();
    record.scrollIntoView({ block: 'center' });
    return;
  }
  if (b.id === 'runLive') {
    if (state.busy) return;
    state.busy = true;
    state.error = '';
    state.live = null;
    render();
    try {
      const r = await fetch('/lab/compare', { method: 'POST', headers: { 'X-Lab-Action': 'compare' } });
      const body = await r.json();
      if (!r.ok) throw Error(body.detail || 'Comparison unavailable.');
      state.live = body;
      state.pair = 0;
    } catch (e) {
      state.error = e.message;
    } finally {
      state.busy = false;
      render('runLive');
    }
    return;
  }
  if (b.id === 'parserTrace') {
    state.trace = 'before';
    state.step = 0;
    location.hash = 'trace';
    return;
  }
  if (b.dataset.step != null) state.step = Number(b.dataset.step);
  else if (b.id === 'prev') state.step--;
  else if (b.id === 'next') state.step++;
  else if (b.dataset.fact) state.fact = b.dataset.fact;
  else if (b.dataset.fault) {
    state.fault = b.dataset.fault;
    state.attempt = false;
  } else if (b.id === 'inject') state.attempt = true;
  else return;
  const selector =
    b.dataset.step != null
      ? '[data-step="' + state.step + '"]'
      : b.dataset.fact
        ? '[data-fact="' + state.fact + '"]'
        : b.dataset.fault
          ? '[data-fault="' + state.fault + '"]'
          : null;
  render(b.id);
  if (selector) root.querySelector(selector)?.focus({ preventScroll: true });
  if (b.dataset.step != null && matchMedia('(max-width:750px)').matches)
    document.querySelector('#stage').scrollIntoView({ block: 'start' });
});
root.addEventListener('change', (e) => {
  const { id, value } = e.target;
  if (id === 'trace') {
    state.trace = value;
    state.step = 0;
  } else if (id === 'split') {
    state.split = value;
    state.pair = 0;
  } else if (id === 'phase') state.phase = value;
  else if (id === 'pair') state.pair = Number(value);
  else if (id === 'stageSelect') state.step = Number(value);
  else return;
  render(id);
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});
state.step = stages(archive.traces.withdraw).findIndex((s) => s.name === 'Commit case revision');
render();
