/* Guided screenshare. Clinical controls remain owned by their respective workspaces. */
(() => {
  'use strict';
  const shah = 'shah-demo';
  const nurse = 'care.html?view=nurse&case=shah-demo';
  const patient = 'care.html?view=patient&case=shah-demo';
  const chapters = ['Clinical impact', 'Prediction task', 'Use of Cohere', 'Creativity & ambition'];
  const steps = [
    {
      who: 'Mahek',
      title: '5:30 p.m. on Dr. White’s shift',
      text: 'A monitored room may open soon. Dr. White turns to his roster to decide which patient needs another look.',
      target: '.board-head',
      seconds: 12,
    },
    {
      who: 'Mahek',
      title: 'Find Mr. Shah in bed 12',
      text: 'Shortness of breath and sweating brought Shah in. Look at his presenting concern alongside the repeat-test status.',
      target: '[data-row="shah-demo"] .patient-name, #recentPatients [data-patient="shah-demo"]',
      seconds: 15,
    },
    {
      who: 'Mahek',
      title: 'What had arrived by hour three?',
      text: 'Drag the cutoff from arrival to three hours. Each measured troponin appears when it becomes available.',
      target: '#rosterWindow',
      seconds: 15,
    },
    {
      who: 'Mahek',
      title: 'Read the words behind the finding',
      text: 'Read the ECG wording in Shah’s note. His risk assessment depends on preserving the difference between an absent finding and an unknown one.',
      tab: 'chart',
      action: 'source',
      target: '#sourceMark, #sourceBody, #pullChart',
      seconds: 18,
    },
    {
      who: 'Mahek',
      title: 'Look back at the prior record',
      text: 'Past problems, labs and encounters provide context. Check the source and date before comparing an old finding with today’s presentation.',
      tab: 'chart',
      target: '.sticky-source + .panel, #pullChart',
      seconds: 15,
    },
    {
      who: 'Ammielle',
      title: 'Confirm the model inputs',
      text: 'Review the extracted findings. If the chart is unconfirmed, press Confirm chart & score here to run the selected model.',
      tab: 'chart',
      target: '.review-foot, #pullChart',
      seconds: 20,
    },
    {
      who: 'Ammielle',
      title: 'Read Shah’s current estimate',
      text: 'This is the current chart’s scoring state. When a probability is available, read it aloud with its model label.',
      tab: 'summary',
      target: '.reading',
      seconds: 20,
    },
    {
      who: 'Ammielle',
      title: 'Which terms move the estimate?',
      text: 'The model compares each driver with its reference value while holding the others fixed. Read one percentage comparison aloud.',
      tab: 'summary',
      action: 'explain',
      target: '#explanation',
      seconds: 18,
    },
    {
      who: 'Ammielle',
      title: 'Check the held-out results',
      text: 'On 3,000 held-out encounters, the evaluated model achieved 0.889 AUROC and a calibration slope of 1.055. The diagonal represents perfect calibration.',
      tab: 'summary',
      action: 'validation',
      target: '#model-validation figure',
      seconds: 17,
    },
    {
      who: 'Ananya',
      title: 'Ask the physician copilot',
      text: 'Ask “How does kidney disease affect this interpretation?” by voice or text. Ask a follow-up in the same conversation.',
      tab: 'summary',
      action: 'voice',
      target: '#physicianVoice',
      seconds: 17,
    },
    {
      who: 'Ananya',
      title: 'Inspect the guideline evidence',
      text: 'Select Find guidance to search the reviewed CCS collection. Inspect the returned wording, applicability, or the reason no passage qualified.',
      tab: 'assessment',
      target: '#guidancePanel',
      seconds: 15,
    },
    {
      who: 'Ananya',
      title: 'Document the conversation',
      text: 'Session notes stay with this encounter. The session tools also support recording and drafting documentation for clinician review.',
      tab: 'encounter',
      target: '#noteForm',
      seconds: 10,
    },
    {
      who: 'Anirudh',
      title: 'Propose a chart correction',
      text: 'In this synthetic scenario the repeat was filed on the wrong encounter. Enter the sample request, send it, then inspect the proposal before choosing Apply update.',
      tab: 'summary',
      action: 'correction',
      target: '#physicianVoice',
      seconds: 18,
    },
    {
      who: 'Anirudh',
      title: 'Inspect the assessment refresh',
      text: 'This recorded withdrawal test retained the original result in history and refreshed the assessment. Prediction was pending in that run.',
      page: 'how.html#revision',
      action: 'refresh',
      target: '.trace-result',
      seconds: 15,
    },
    {
      who: 'Anirudh',
      title: 'Hand over the bedside observations',
      text: 'The nurse sees the chart revision and time-stamped measurements. Open a vital sign to read its chart source.',
      page: nurse,
      action: 'observations',
      target: '.vitals, .nurse-head',
      seconds: 15,
    },
    {
      who: 'Maggie',
      title: 'Prepare the next shift’s handoff',
      text: 'Situation, background and assessment use confirmed results. The bedside nurse adds observations and a request before copying the handoff.',
      page: nurse,
      action: 'handoff',
      target: '.nurse-content .ledger',
      seconds: 15,
    },
    {
      who: 'Maggie',
      title: 'Explain the visit to Shah',
      text: 'The patient receives a plain-language account of the shared heart tests. Results awaiting confirmation are labelled in the brief.',
      page: patient,
      target: '.result, .result-letter',
      seconds: 15,
      character: 'patient',
    },
    {
      who: 'Maggie',
      title: 'Bring optional Watch readings to the bedside',
      text: 'Choose Preview sample readings to explore heart and respiratory rate. A real session requires the patient’s iPhone companion and permission.',
      page: 'watch.html',
      target: '.watch-share',
      seconds: 15,
      character: 'patient',
    },
    {
      who: 'Maggie',
      title: 'Back at the bedside',
      text: 'Shah can answer the bedside questions in his preferred language. The care team can review what he reports.',
      page: patient,
      target: '#survey, .questions',
      seconds: 15,
      character: 'patient',
    },
  ];

  let host, card, frame, framePage, index, generation, anchor, updateId, origin, returnFocus;
  let currentStep, initialEdits;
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
      if (node?.getBoundingClientRect().width && node.getBoundingClientRect().height) return node;
    }
    return null;
  }
  function mount() {
    host = document.createElement('div');
    host.id = 'workspace-guide';
    host.innerHTML = `<div class="guide-backdrop"></div><div class="guide-ring"></div><svg class="guide-leader" aria-hidden="true"><path/></svg>
      <section class="guide-card" aria-label="Workspace walkthrough"><header><div class="guide-character" aria-hidden="true"></div><div class="guide-credit"><small></small><strong></strong></div><button type="button" data-guide="hide" title="Hide guide to explore" aria-label="Hide guide to explore">−</button><button type="button" data-guide="exit" title="Exit tour" aria-label="Exit tour">×</button></header>
      <div aria-live="polite" aria-atomic="true"><h2></h2><p></p><small class="guide-status"></small><button data-guide="sample" type="button" hidden>Use sample request</button></div>
      <footer><span class="guide-count"></span><button type="button" data-guide="back" aria-label="Previous feature">←</button><button type="button" data-guide="next"></button></footer></section>
      <button type="button" class="guide-resume" data-guide="resume">Resume guide ↑</button>`;
    document.body.append(host);
    card = q('.guide-card', host);
    host.onclick = (e) => {
      const command = e.target.closest('[data-guide]')?.dataset.guide;
      if (command === 'next') index === steps.length - 1 ? end() : move(index + 1);
      if (command === 'back') move(index - 1);
      if (command === 'exit') end();
      if (command === 'sample') {
        const field = q('#physicianVoice textarea');
        if (field && !field.disabled && !field.value.trim()) {
          field.value = 'Withdraw the 3-hour troponin of 342 ng/L. It belongs to a different encounter.';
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
    else move(index + (e.key === 'ArrowRight' ? 1 : -1));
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
    if (step.action === 'explain' || step.action === 'validation') {
      if (q('#explanation')?.hidden) q('#explain')?.click();
      if (step.action === 'validation' && q('#model-validation')) q('#model-validation').open = true;
    }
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
    if (next < 0 || next >= steps.length) return;
    index = next;
    const seq = ++generation;
    currentStep = steps[index];
    const caseRecord = patients.find((p) => p.id === shah);
    if (
      currentStep.action === 'refresh' &&
      (caseRecord?.voiceSourceEvents?.length || 0) > initialEdits
    ) {
      currentStep = {
        ...currentStep,
        page: null,
        tab: 'assessment',
        action: null,
        target: '#voiceAssessment, .review-surface',
        text: 'This is the live assessment for the edited chart. Inspect its revision, refresh status and remaining questions.',
      };
    }
    const step = currentStep;
    host.classList.toggle(
      'guide-context',
      ['#rosterWindow', '.reading', '#physicianVoice', '.vitals, .nurse-head'].includes(step.target),
    );
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      q('.guide-character', card).animate(
        [{ transform: 'translateY(3px) scale(.92)' }, { transform: 'none' }],
        { duration: 240, easing: 'ease-out' },
      );
    }
    q('[data-guide=sample]', card).hidden = step.action !== 'correction';
    anchor = null;
    loading = true;
    unavailable = false;
    const seconds = steps.slice(0, index).reduce((n, s) => n + s.seconds, 0);
    q('.guide-credit small', host).textContent = chapters[Math.floor(seconds / 75)];
    q('.guide-credit strong', host).textContent =
      step.who + ' · ' + fmt(seconds) + '–' + fmt(seconds + step.seconds);
    card.dataset.character = step.character || 'physician';
    q('h2', card).textContent = step.title;
    q('p', card).textContent = step.text;
    q('.guide-count', card).textContent = String(index + 1).padStart(2, '0') + ' / ' + steps.length;
    q('[data-guide=back]', card).disabled = index === 0;
    const advance = q('[data-guide=next]', card);
    advance.textContent = index === steps.length - 1 ? 'Finish ✓' : 'Next →';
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
    if (currentStep.target === '.reading') {
      const score = q('.reading .numeric')?.textContent.trim();
      const source = current()?.prediction?.model?.kind;
      const message = score
        ? (source === 'mock'
            ? 'Illustrative prediction. The development model'
            : 'Using the confirmed chart, the model') +
          ' estimates a ' +
          score +
          ' probability of acute MI at presentation. Open Model details to inspect the inputs.'
        : q('.reading p')?.textContent || currentStep.text;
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
    move(0);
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
      : q(selectedId ? '.view-switch summary' : '.tour-link')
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
