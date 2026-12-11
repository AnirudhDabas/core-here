/* Guided screenshare. Clinical controls remain owned by their respective workspaces. */
(() => {
  'use strict';
  const shah = 'shah-demo';
  const nurse = 'care.html?view=nurse&case=shah-demo';
  const patient = 'care.html?view=patient&case=shah-demo';
  const chapters = [
    { title: 'Bed 12 · Evening shift', rubric: 'Clinical impact' },
    { title: 'Cohere · Chart correction', rubric: 'Use of Cohere' },
    { title: 'The evidence for the model', rubric: 'Prediction task' },
    { title: 'At the bedside', rubric: 'Creativity & ambition' },
  ];
  const preparation = {
    who: 'Presenter',
    title: 'Prepare Shah’s chart',
    text: 'Before sharing your screen, review the admission findings. Choose Confirm chart & score, then begin the five-minute case.',
    tab: 'chart',
    target: '.review-foot, #pullChart',
    action: 'prepare',
  };
  const steps = [
    {
      who: 'Mahek',
      title: '5:30 p.m. Why return to bed 12?',
      text: 'Mr. Shah came in short of breath. Dr. White opens his six-hour MI assessment before deciding who needs another look.',
      tab: 'summary',
      action: 'opening',
      target: '.risk-field',
      script:
        'It’s five thirty. Dr. White is deciding who needs a second look before handover. Shah is short of breath and denies chest pain. Read the live estimate here. Dil shows the ECG and blood results behind it. Let’s rewind one result.',
      seconds: 19,
    },
    {
      who: 'Mahek',
      title: 'Rewind to the first blood test',
      text: 'Read the first eligible sample alongside the model estimate. Keep the rest of the confirmed chart fixed so we can isolate what the repeat contributes.',
      tab: 'overtime',
      action: 'first',
      target: '#evidenceReplay',
      script:
        'Here’s the model with only the first eligible troponin. Read the sample and percentage together. We hold the other confirmed inputs fixed so we can see exactly what the repeat adds.',
      seconds: 14,
    },
    {
      who: 'Mahek',
      title: 'Now reveal the repeat',
      text: 'The clock advances to the last available sample. Drag it back to compare the model’s two answers against the same chart.',
      tab: 'overtime',
      action: 'latest',
      target: '#evidenceReplay',
      script:
        'Now the repeat comes back. Read both percentages and their difference. You can move the clock yourself. The later result disappears when it wasn’t available. This gives Dr. White a concrete reason to revisit the chart.',
      seconds: 17,
    },
    {
      who: 'Mahek',
      title: 'What does that change for Shah?',
      text: 'Ask the copilot how kidney disease affects interpretation of the troponin results. The answer can be questioned again in the same conversation.',
      tab: 'summary',
      action: 'voice',
      target: '#physicianVoice',
      script:
        'Shah also has kidney disease. Ask how that changes interpretation, then ask which ECG finding matters here. The answers stay with this case. Anirudh, let’s make the question harder. What happens if the chart itself contains a mistake?',
      seconds: 25,
    },
    {
      who: 'Anirudh',
      title: '“That repeat belongs to another encounter.”',
      text: 'Try the sample correction. Send it, inspect the proposed withdrawal, then choose Apply update if it matches the intended change.',
      tab: 'summary',
      action: 'correction',
      target: '#physicianVoice',
      script:
        'Imagine the lab calls. The three-hour result belongs to another encounter. Send the correction and read what the copilot proposes to withdraw. The first sample should stay. A clinician can discard the proposal or choose Apply after checking it.',
      seconds: 24,
    },
    {
      who: 'Anirudh',
      title: 'Show exactly what changed',
      text: 'Recorded synthetic test. The router proposed withdrawing the 3-hour sample. The evaluator then simulated clinician confirmation.',
      page: 'how.html#revision',
      action: 'withdraw',
      target: '.trace-result',
      script:
        'If we just applied the edit, point to the two columns in the actual revision. Otherwise this is our recorded synthetic test. The important detail is which observation survived and which was withdrawn.',
      seconds: 16,
    },
    {
      who: 'Ananya',
      title: 'Rebuild the assessment from the corrected chart',
      text: 'Recorded synthetic test. The revised assessment retained the first sample and dropped the prior rise. Prediction was pending in this run.',
      page: 'how.html#revision',
      action: 'refresh',
      target: '.trace-result',
      script:
        'Ananya here. Check which revision the assessment describes. An applied edit invalidates the earlier draft. The refreshed assessment should stop relying on the withdrawn rise. On the recorded path, the test’s prediction was pending.',
      seconds: 17,
    },
    {
      who: 'Ananya',
      title: 'Does the cited guideline fit?',
      text: 'Find guidance searches the reviewed Canadian Cardiovascular Society collection using the confirmed findings. Read an applicable passage or its exclusion reason.',
      tab: 'assessment',
      target: '#guidancePanel',
      script:
        'We restrict retrieval to reviewed Canadian guidance and filter for applicability before reranking. Inspect the returned passage or exclusion. A passage about STEMI reperfusion needs evidence that it applies. Ammielle, where did the model’s ECG input come from?',
      seconds: 18,
    },
    {
      who: 'Ammielle',
      title: 'Trace an ECG finding to the note',
      text: 'Read the highlighted chart words. Preserving the negation in “No ST-segment elevation” matters when choosing guideline passages for review.',
      tab: 'chart',
      action: 'source',
      target: '#sourceMark, #sourceBody, #pullChart',
      script:
        'The source says no ST-segment elevation. That is an explicit negative finding. The note also describes other ECG abnormalities. We preserve the wording for a clinician to verify the model inputs.',
      seconds: 16,
    },
    {
      who: 'Ammielle',
      title: 'Which inputs moved the estimate?',
      text: 'Compare one fitted model term with its training reference. The other inputs stay fixed so the percentage comparison is interpretable.',
      tab: 'summary',
      action: 'explain',
      target: '#explanation',
      script:
        'Take the largest driver on this screen. The comparison returns that fitted term to its training reference and holds the other terms fixed. That explains a patient-specific model calculation. It doesn’t establish the cause of Shah’s symptoms.',
      seconds: 19,
    },
    {
      who: 'Ammielle',
      title: 'How did it perform on unseen encounters?',
      text: 'Among 3,000 held-out encounters, 159 had MI. AUROC was 0.889. The calibration slope was 1.055. The curve compares predicted probabilities with observed outcomes.',
      tab: 'summary',
      action: 'validation',
      target: '#model-validation img',
      script:
        'The released grader used three thousand held-out encounters. Of these, 159 had an MI. AUROC was point eight eight nine and the calibration slope was one point zero five five. The curve shows how closely predicted and observed risk agreed.',
      seconds: 22,
    },
    {
      who: 'Ammielle',
      title: 'What happens if you use it too early?',
      text: 'Given arrival-only inputs, the six-hour model underestimated average risk. In a separate experiment, a model trained for arrival came closer to the observed rate.',
      tab: 'summary',
      action: 'timing-study',
      target: '.timing-study',
      script:
        'We tested timing too. With arrival-only inputs, the six-hour model predicted just 1.17 percent on average. The arrival-specific research model predicted 5.28 percent against 5.30 percent observed. Maggie, what information travels to the bedside?',
      seconds: 18,
    },
    {
      who: 'Maggie',
      title: 'What reaches the next shift?',
      text: 'The nurse’s SBAR uses the confirmed chart revision. The nurse adds the bedside assessment and the request for the receiving clinician.',
      page: nurse,
      action: 'handoff',
      target: '.nurse-content .ledger',
      script:
        'The nurse needs a usable handoff. Here’s the situation, background and assessment for the confirmed chart revision. The nurse adds what they saw at the bedside and the request for the next shift. Check the actual troponin values in this draft.',
      seconds: 22,
    },
    {
      who: 'Maggie',
      title: 'What can Shah see?',
      text: 'Shah receives a plain-language explanation of the shared heart tests. Open the details to see what the team has confirmed for him.',
      page: patient,
      target: '.result, .result-letter',
      script:
        'Shah sees the shared visit brief in everyday language. He can open the details if he wants the numbers. The team controls when a confirmed result becomes available to him.',
      seconds: 18,
      character: 'patient',
    },
    {
      who: 'Maggie',
      title: 'Bring in a patient-owned Watch',
      text: 'Preview sample readings to explore heart and respiratory rate. A real sharing session uses the iPhone companion with the patient’s permission.',
      page: 'watch.html',
      target: '.watch-share',
      script:
        'For patients who opt in, the iPhone companion can share available Watch readings. Choose Preview for synthetic data. These measurements are displayed as optional context and stay outside the MI model.',
      seconds: 15,
      character: 'patient',
    },
    {
      who: 'Maggie',
      title: '“Mr. Shah, how are you feeling now?”',
      text: 'Back in bed 12, Shah can answer in his preferred language. His care team reviews what he reports alongside the tests and decides what happens next.',
      page: patient,
      target: '#survey, .questions',
      script:
        'Back in bed twelve, Dr. White can explain why he returned and ask, ‘Mr. Shah, how are you feeling now?’ Shah answers in his preferred language. That answer goes to the care team for review. The next decision is theirs.',
      seconds: 20,
      character: 'patient',
    },
  ];

  let host, card, frame, framePage, index, generation, anchor, updateId, origin, returnFocus;
  let currentStep, initialEdits, preparedSurface;
  let loading = false,
    suspended = false,
    unavailable = false,
    frameListeners,
    observer;
  const q = (selector, root = document) => root.querySelector(selector);
  const fmt = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  const rect = (left, top, width, height) => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const activeDoc = () => (frame ? frame.contentDocument : document);
  function visible(selector, doc = activeDoc()) {
    if (!doc) return null;
    for (const s of selector.split(', ')) {
      const node = q(s, doc);
      if (node?.tagName === 'IMG' && (!node.complete || !node.naturalWidth)) continue;
      if (node?.getBoundingClientRect().width && node.getBoundingClientRect().height) return node;
    }
    return null;
  }
  if (q('#tour-run-sheet')) {
    let elapsed = 0;
    for (const [i, step] of steps.entries()) {
      const section = document.createElement('section');
      const timing = document.createElement('small');
      const title = document.createElement('h2');
      const words = document.createElement('p');
      timing.textContent =
        fmt(elapsed) +
        '–' +
        fmt(elapsed + step.seconds) +
        ' · ' +
        step.who +
        ' · ' +
        chapters[Math.floor(elapsed / 75)].rubric;
      title.textContent = String(i + 1).padStart(2, '0') + '  ' + step.title;
      words.textContent = step.script;
      section.append(timing, title, words);
      q('#tour-run-sheet').append(section);
      elapsed += step.seconds;
    }
    q('#print-script').onclick = () => window.print();
    return;
  }
  function mount() {
    host = document.createElement('div');
    host.id = 'workspace-guide';
    host.innerHTML = `<div class="guide-backdrop"></div><div class="guide-ring"></div><svg class="guide-leader" aria-hidden="true"><path/></svg>
      <section class="guide-card" aria-label="Workspace walkthrough"><header><div class="guide-character" aria-hidden="true"></div><div class="guide-credit"><small></small><strong></strong></div><button type="button" data-guide="hide" title="Hide guide to explore" aria-label="Hide guide to explore">−</button><button type="button" data-guide="exit" title="Exit tour" aria-label="Exit tour">×</button></header>
      <div aria-live="polite" aria-atomic="true"><h2></h2><p></p><small class="guide-status"></small><button data-guide="prepare" type="button" hidden>Review chart</button><button data-guide="sample" type="button" hidden>Use sample request</button></div>
      <footer><span class="guide-count"></span><a class="guide-script" href="tour-notes.html" target="_blank" rel="noopener">Script ↗</a><button type="button" data-guide="back" aria-label="Previous feature">←</button><button type="button" data-guide="next"></button></footer></section>
      <button type="button" class="guide-resume" data-guide="resume">Resume guide ↑</button>`;
    document.body.append(host);
    card = q('.guide-card', host);
    host.onclick = (e) => {
      const command = e.target.closest('[data-guide]')?.dataset.guide;
      if (command === 'next') index === steps.length - 1 ? end() : move(index + 1);
      if (command === 'back') move(index - 1);
      if (command === 'exit') end();
      if (command === 'prepare') move(-1);
      if (command === 'sample') {
        const field = q('#physicianVoice textarea');
        if (field && !field.disabled && !field.value.trim()) {
          field.value =
            currentStep.action === 'voice'
              ? q('#askClinicalQuestion')?.textContent.replace('↗', '').trim() ||
                'What do the available troponin results tell us?'
              : 'Withdraw the 3-hour troponin of 342 ng/L. It belongs to a different encounter.';
          field.dispatchEvent(new Event('input', { bubbles: true }));
          field.focus({ preventScroll: true });
        } else if (field) {
          q('.guide-status', card).textContent = 'Clear the existing request to insert the sample.';
          field.focus();
        }
      }
      if (command === 'hide' || command === 'resume') pause(command === 'hide');
    };
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('load', schedule, true);
    observer = new MutationObserver(schedule);
    observe(document.querySelector('#main'));
  }
  function observe(node) {
    observer.disconnect();
    if (node)
      observer.observe(node, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'open', 'class'],
      });
  }
  function schedule() {
    if (host && !updateId)
      updateId = requestAnimationFrame(() => {
        updateId = 0;
        layout();
      });
  }
  function keyboard(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
    if (e.target.ownerDocument?.querySelector('dialog[open]')) return;
    if (e.key === 'Tab' && !suspended) {
      const controls =
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';
      const candidates = [
        ...(anchor?.matches(controls) ? [anchor] : []),
        ...Array.from(anchor?.querySelectorAll(controls) || []),
        ...card.querySelectorAll(controls),
      ];
      const stops = candidates.filter(
        (node) => node.getClientRects().length && !node.closest('[inert]'),
      );
      if (stops.length) {
        e.preventDefault();
        const at = stops.indexOf(e.target);
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      end();
      return;
    }
    if (suspended || e.target.closest?.('input,textarea,select,[contenteditable=true],[role=slider]'))
      return;
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'ArrowRight' && index === steps.length - 1) end();
    else if (e.key === 'ArrowRight' || index > 0) move(index + (e.key === 'ArrowRight' ? 1 : -1));
  }
  function pause(value) {
    suspended = value;
    host.classList.toggle('guide-paused', value);
    if (!value) move(index);
    q(value ? '.guide-resume' : '[data-guide=next]', host).focus({ preventScroll: true });
  }
  function removeFrame() {
    frameListeners?.abort();
    frameListeners = null;
    frame?.remove();
    frame = null;
    framePage = null;
  }
  function attachFrame(doc) {
    frameListeners?.abort();
    frameListeners = new AbortController();
    const opts = { capture: true, signal: frameListeners.signal };
    doc.addEventListener('keydown', keyboard, opts);
    doc.addEventListener('scroll', schedule, opts);
    observe(doc.body);
  }
  function openPage(page) {
    if (framePage === page) return;
    removeFrame();
    frame = document.createElement('iframe');
    frame.className = 'guide-workspace';
    frame.title = steps[index].title;
    framePage = page;
    frame.src = page;
    frame.addEventListener('load', () => {
      if (!frame?.contentDocument) return;
      attachFrame(frame.contentDocument);
      schedule();
    });
    document.body.insertBefore(frame, host);
  }
  function showWorkspace(step) {
    if (step.page) {
      openPage(step.page);
      return;
    }
    removeFrame();
    observe(q('#main'));
    if (!step.tab) {
      if (selectedId || view !== 'patients') showPatients();
      return;
    }
    if (selectedId !== shah) openPatient(shah);
    setTab(step.tab);
    prepareControls(step);
  }
  function prepareControls(step) {
    preparedSurface = q('#patientContent')?.firstElementChild;
    if (['explain', 'validation', 'timing-study'].includes(step.action)) {
      if (q('#explanation')?.hidden) q('#explain')?.click();
      if (['validation', 'timing-study'].includes(step.action) && q('#model-validation'))
        q('#model-validation').open = true;
    }
    if (step.action === 'first' || step.action === 'latest')
      q('[data-sample-cutoff="' + step.action + '"]')?.click();
    if (step.action === 'source') q('[data-fact="f28"]')?.click();
    if (step.action === 'voice' && q('#model-validation')?.open) {
      q('#model-validation').open = false;
      if (!q('#explanation').hidden) q('#explain').click();
    }
    if (
      ['voice', 'correction'].includes(step.action) &&
      q('#openPhysicianVoice')?.getAttribute('aria-expanded') === 'false'
    )
      q('#openPhysicianVoice').click();
  }
  function showFrameStep(step, doc) {
    if (!doc) return false;
    if (step.action === 'withdraw' || step.action === 'refresh') {
      const select = q('#traceSelect', doc);
      const option = Array.from(select?.options || []).find(
        (o) => o.text.includes('holdout-withdraw') && o.text.includes('command-'),
      );
      if (!option) return false;
      if (select.value !== option.value) {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const buttons = [...doc.querySelectorAll('[data-trace]')];
      const stage =
        step.action === 'withdraw'
          ? buttons.find((b) => b.textContent.includes('propose'))
          : buttons.at(-1);
      if (!stage) return false;
      if (stage.getAttribute('aria-pressed') !== 'true') stage.click();
    }
    if (step.action === 'handoff' || step.action === 'observations') {
      const button = q('[data-tab="' + step.action + '"]', doc);
      if (!button) return false;
      if (button.getAttribute('aria-pressed') !== 'true') button.click();
    }
    return true;
  }
  async function move(next) {
    if (next < -1 || next >= steps.length) return;
    index = next;
    const seq = ++generation;
    currentStep = index === -1 ? preparation : steps[index];
    const caseRecord = patients.find((p) => p.id === shah);
    if (
      currentStep.action === 'latest' &&
      new Set(troponinObservations(caseRecord).map((o) => o.availableAt)).size < 2
    ) {
      currentStep = {
        ...currentStep,
        title: 'Where does the evidence stop?',
        text: 'This revision has fewer than two result times. Dil shows the available measurement and leaves the change unquantified.',
      };
    }
    const applied = (caseRecord?.voiceSourceEvents?.length || 0) > initialEdits;
    if (applied && currentStep.action === 'withdraw') {
      currentStep = {
        ...currentStep,
        page: null,
        tab: 'summary',
        action: null,
        target: '.revision-comparison',
        text: 'Live chart revision. Compare the before and after columns: the retained sample, the withdrawn result and the scoring status all come from the confirmed edit.',
      };
    } else if (applied && currentStep.action === 'refresh') {
      currentStep = {
        ...currentStep,
        page: null,
        tab: 'history',
        action: null,
        target: '#voiceAssessment',
        text: 'This is the live assessment for the edited chart. Check its revision and refresh status, then inspect the remaining questions.',
      };
    }
    const step = currentStep;
    host.classList.toggle('guide-setup', step.action === 'prepare');
    host.classList.toggle(
      'guide-context',
      ['#evidenceReplay', '.risk-field', '#physicianVoice', '.vitals, .nurse-head'].includes(
        step.target,
      ),
    );
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      q('.guide-character', card).animate(
        [{ transform: 'translateY(3px) scale(.92)' }, { transform: 'none' }],
        { duration: 240, easing: 'ease-out' },
      );
    }
    q('[data-guide=prepare]', card).hidden = step.action !== 'opening' || !!caseRecord?.confirmed;
    const sampleButton = q('[data-guide=sample]', card);
    const canWithdraw =
      step.action === 'correction' &&
      caseRecord?.confirmed &&
      troponinObservations(caseRecord).some((o) => o.takenAt === 3 && o.value === 342);
    sampleButton.hidden = !(step.action === 'voice' || canWithdraw);
    sampleButton.textContent = step.action === 'voice' ? 'Use case question' : 'Use sample request';
    anchor = null;
    loading = true;
    unavailable = false;
    const seconds = steps.slice(0, Math.max(0, index)).reduce((n, s) => n + s.seconds, 0);
    q('.guide-credit small', host).textContent =
      index === -1 ? 'Before the presentation' : chapters[Math.floor(seconds / 75)].title;
    q('.guide-credit strong', host).textContent =
      index === -1
        ? 'Synthetic encounter · Bed 12'
        : step.who + ' · ' + fmt(seconds) + '–' + fmt(seconds + step.seconds);
    card.dataset.character = step.character || 'physician';
    q('h2', card).textContent = step.title;
    q('p', card).textContent =
      step.action === 'correction' && !canWithdraw
        ? 'The original repeat is unavailable for a new correction on this chart. Advance to inspect the recorded withdrawal test.'
        : step.text;
    q('.guide-count', card).textContent =
      index === -1 ? 'Setup' : String(index + 1).padStart(2, '0') + ' / ' + steps.length;
    q('[data-guide=back]', card).disabled = index <= 0;
    const advance = q('[data-guide=next]', card);
    advance.textContent =
      index === -1 ? 'Begin tour →' : index === steps.length - 1 ? 'Finish ✓' : 'Next →';
    q('.guide-status', card).textContent = 'Opening feature…';
    schedule();
    showWorkspace(step);
    advance.focus({ preventScroll: true });
    for (let n = 0; n < 80 && seq === generation; n++) {
      const doc = activeDoc();
      if ((!step.page || showFrameStep(step, doc)) && visible(step.target, doc)) {
        anchor = visible(step.target, doc);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (seq !== generation) return;
    loading = false;
    unavailable = !anchor;
    q('.guide-status', card).textContent = unavailable
      ? 'This feature is unavailable in the current view. Use Back to retry or continue.'
      : '';
    scrollToAnchor();
    schedule();
  }
  function scrollToAnchor() {
    if (!anchor || suspended) return;
    anchor.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }
  function layout() {
    if (!host || suspended) return;
    // Async results can rebuild the active tab with disclosures and controls reset.
    if (!currentStep.page && currentStep.tab === activeTab && selectedId === shah &&
        q('#patientContent')?.firstElementChild !== preparedSurface) {
      prepareControls(currentStep);
    }
    if (currentStep.action === 'prepare' && current()?.confirmed) {
      const state = scoreIsCurrent(current())
        ? 'Shah’s chart is confirmed and scored. Begin the presentation on his live estimate.'
        : busy.has(shah)
          ? 'Chart confirmed. The model is scoring the eligible results.'
          : 'Chart confirmed. The opening will show the current model status.';
      if (q('p', card).textContent !== state) q('p', card).textContent = state;
    }
    if (currentStep.action === 'opening') {
      const score = q('.reading .numeric')?.textContent.trim();
      const source = current()?.prediction?.model?.kind;
      const chestPain = factsOf(current()).filter((f) => f.field === 'chest_pain');
      const presentation =
        chestPain.length && chestPain.every((f) => f.status === 'absent')
          ? 'Shah is short of breath and denies chest pain.'
          : 'Shah came in short of breath.';
      const message = score
        ? presentation +
          ' ' +
          (source === 'mock' ? 'Illustrative prediction: ' : 'Dil estimates a ') +
          score +
          ' probability of MI at presentation. Rewind to see what his second blood test added.'
        : presentation + ' ' + (q('.reading p')?.textContent || 'The current estimate is unavailable.');
      if (q('p', card).textContent !== message) q('p', card).textContent = message;
    }
    // The app can replace the entire case surface when a prediction or a voice reply arrives.
    if (!loading) {
      const match = visible(currentStep.target);
      if (match && match !== anchor) {
        anchor = match;
        if (unavailable) {
          unavailable = false;
          q('.guide-status', card).textContent = '';
        }
        scrollToAnchor();
      }
      if (!match && anchor) {
        anchor = null;
        unavailable = true;
        q('.guide-status', card).textContent =
          'Feature outside this view. Use Back to revisit it or continue.';
      }
    }
    const w = innerWidth,
      h = innerHeight,
      pad = 12,
      gap = 20;
    const cw = card.offsetWidth,
      ch = card.offsetHeight;
    const r = anchor?.getBoundingClientRect();
    let area = null;
    if (r && r.right > 0 && r.left < w && r.bottom > 0 && r.top < h) {
      const l = clamp(r.left - 5, 3, w - 3),
        t = clamp(r.top - 5, 3, h - 3);
      area = rect(l, t, clamp(r.right + 5, 3, w - 3) - l, clamp(r.bottom + 5, 3, h - 3) - t);
    }
    const clampBox = (x, y) => rect(clamp(x, pad, w - cw - pad), clamp(y, pad, h - ch - pad), cw, ch);
    let box = clampBox((w - cw) / 2, h - ch - pad);
    if (area) {
      const midX = area.left + area.width / 2,
        midY = area.top + area.height / 2;
      const choices = [
        clampBox(area.right + gap, midY - ch / 2),
        clampBox(area.left - cw - gap, midY - ch / 2),
        clampBox(midX - cw / 2, area.bottom + gap),
        clampBox(midX - cw / 2, area.top - ch - gap),
      ];
      const overlap = (b) =>
        Math.max(0, Math.min(b.right, area.right) - Math.max(b.left, area.left)) *
        Math.max(0, Math.min(b.bottom, area.bottom) - Math.max(b.top, area.top));
      box = choices.sort((a, b) => overlap(a) - overlap(b))[0];
      if (overlap(box) > 0) {
        const above = box.top - area.top,
          below = area.bottom - box.bottom;
        if (above > below) area = rect(area.left, area.top, area.width, Math.max(0, above - 10));
        else area = rect(area.left, box.bottom + 10, area.width, Math.max(0, below - 10));
      }
    }
    card.style.left = box.left + 'px';
    card.style.top = box.top + 'px';
    const ring = q('.guide-ring', host),
      shade = q('.guide-backdrop', host),
      line = q('.guide-leader path', host);
    ring.hidden = !area || area.height < 2;
    if (ring.hidden) {
      shade.style.clipPath = 'none';
      line.setAttribute('d', '');
      return;
    }
    const { left: l, top: t, right: rgt, bottom: b } = area;
    Object.assign(ring.style, {
      left: l + 'px',
      top: t + 'px',
      width: area.width + 'px',
      height: area.height + 'px',
    });
    shade.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${l}px ${t}px,${l}px ${b}px,${rgt}px ${b}px,${rgt}px ${t}px,${l}px ${t}px)`;
    const ax = clamp(box.left + cw / 2, l + 2, rgt - 2),
      ay = clamp(box.top + ch / 2, t + 2, b - 2);
    const bx = clamp(ax, box.left, box.right),
      by = clamp(ay, box.top, box.bottom);
    const angle = Math.atan2(ay - by, ax - bx),
      arrow = 7;
    line.setAttribute(
      'd',
      `M${bx} ${by} L${ax} ${ay} m${-arrow * Math.cos(angle - 0.55)} ${-arrow * Math.sin(angle - 0.55)} L${ax} ${ay} l${-arrow * Math.cos(angle + 0.55)} ${-arrow * Math.sin(angle + 0.55)}`,
    );
  }
  function start(trigger) {
    if (host || typeof openPatient !== 'function') return;
    returnFocus = trigger;
    origin = { id: selectedId, tab: activeTab, view, y: scrollY };
    generation = (generation || 0) + 1;
    initialEdits = patients.find((p) => p.id === shah)?.voiceSourceEvents?.length || 0;
    suspended = false;
    mount();
    move(patients.find((p) => p.id === shah)?.confirmed ? 0 : -1);
  }
  function end() {
    if (!host) return;
    generation++;
    observer.disconnect();
    removeFrame();
    cancelAnimationFrame(updateId);
    updateId = 0;
    window.removeEventListener('scroll', schedule, true);
    window.removeEventListener('resize', schedule);
    document.removeEventListener('keydown', keyboard, true);
    document.removeEventListener('load', schedule, true);
    host.remove();
    host = null;
    anchor = null;
    if (origin.id) {
      if (selectedId !== origin.id) openPatient(origin.id);
      setTab(origin.tab);
    } else if (origin.view === 'settings') showSettings();
    else showPatients();
    window.scrollTo({ top: origin.y, behavior: 'instant' });
    (returnFocus?.isConnected
      ? returnFocus
      : q(selectedId ? '.desk-actions [data-start-guide]' : '.top-actions [data-start-guide]')
    )?.focus({ preventScroll: true });
    if (new URLSearchParams(location.search).has('tour')) {
      const url = new URL(location.href);
      url.searchParams.delete('tour');
      history.replaceState(null, '', url);
    }
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-start-guide]');
    if (link && typeof openPatient === 'function' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      start(link);
    }
  });
  const startFromUrl = () => {
    if (new URLSearchParams(location.search).get('tour') === '1') start();
  };
  document.addEventListener('workspace-ready', startFromUrl);
  startFromUrl();
})();
