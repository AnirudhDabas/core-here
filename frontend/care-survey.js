'use strict';
/* Adds the bedside survey to the care views without changing them.
   Patient view: a "How are you feeling?" card with "Answer here" and a QR code for the patient's own phone. Both open
   patient.html, which has the five questions (tap or own words), translation and voice.
   Nurse view: "From the patient", the latest answers with anything to act on first.
   One link per encounter is shared through the server, so the physician workspace, these views and the phone see the
   same answers. Reads `record` and `role` from care.js. */
(() => {
  if (!['patient', 'nurse'].includes(role) || !caseId) return;
  const SYM = {chest_pain: 'Chest pain, pressure or tightness', spreading_pain: 'Pain spreading to arm, jaw, neck, back or shoulder', breathless: 'Trouble breathing',
    sweating: 'Sweating', nausea: 'Nausea', dizzy: 'Dizzy or faint', cough_or_fever: 'Cough or fever', tired: 'Unusually tired', none: 'None of these'};
  const FEEL = {better: 'Better than on arrival', same: 'About the same as on arrival', worse: 'Worse than on arrival'};
  const LANGS = 'English · Français · Español · हिन्दी · ਪੰਜਾਬੀ · ગુજરાતી';
  let link = null, busy = false, failed = '';

  const time = ms => new Date(ms).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  async function getJSON(url, body) {
    const r = await fetch(url, body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {});
    if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).detail || r.statusText); e.status = r.status; throw e; }
    return r.json();
  }
  /* A plain brief for the phone page, used only if the physician workspace hasn't shared a richer one yet. */
  function careBrief(p) {
    let offset = 0; try { offset = Number(localStorage.getItem('better-clock-offset-v1')) || 0; } catch {}
    const hoursIn = Math.max(0, (Date.now() + offset - (Date.parse(p.arrivedAt) || Date.now())) / 3.6e6);
    const rows = troponinObservations(p, Math.min(6, hoursIn));   // only results that exist by now on the demo clock
    const tests = [{key: 'troponin', name: 'Heart blood test (troponin)', status: rows.length ? 'done' : 'pending', when: ''}];
    if (rows.length > 1) tests.push({key: 'troponin_repeat', name: 'Repeat heart blood test', status: 'done', when: ''});
    else if (rows.length === 1) tests.push({key: 'troponin_repeat', name: 'Repeat heart blood test', status: 'due', when: 'in the next few hours'});
    if (p.input) tests.push({key: 'ecg', name: 'Heart tracing (ECG)', status: p.input.ecg ? 'done' : 'not_ordered', when: ''});
    const parts = String(p.name || '').trim().split(/\s+/);
    return {patient_id: p.id, first_name: /^(mr|mrs|ms|miss|mx|dr)\.?$/i.test(parts[0] || '') ? parts.slice(0, 2).join(' ') : parts[0] || 'there',
      bed: p.bed || '', arrived_at: (Date.parse(p.arrivedAt) || Date.now()) - offset, tests, next_steps: ['Your doctor will go through your results with you.'],
      results_confirmed: !!p.confirmed, troponins: p.confirmed ? rows.map(o => ({hours: o.takenAt, value: o.value})) : [], ecg_documented: !!(p.confirmed && p.input?.ecg),
      conditions: p.confirmed ? [...(p.input?.comorbidities || [])] : [], sex: ['M', 'F'].includes(p.input?.sex) ? p.input.sex : null};
  }
  async function refresh(create = false) {
    if (busy) return;
    busy = true;
    try {
      const find = async () => (await getJSON('/patient-view/links')).find(l => l.patient_id === caseId) || null;
      link = await find(); failed = '';
      if (!link && create && record) { await getJSON('/patient-view/share', careBrief(record)); link = await find(); }
    } catch (e) { failed = e.message; }
    finally { busy = false; }
    inject(true);
  }
  function qrSvg(text) {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({cellSize: 4, margin: 2, scalable: true, alt: 'QR code to open this on your phone'});
  }

  function patientCard() {
    const last = link?.submissions?.at(-1);
    const here = link ? link.path : '#', phone = link ? (link.lan_origin || location.origin) + link.path : '';
    return `<section class="feel-card" id="feelCard" aria-labelledby="feelTitle"><div class="feel-text"><span class="eyebrow">Tell your care team</span>
        <h2 id="feelTitle">How are you feeling?</h2>
        <p>Five quick questions, by tapping or in your own words. Your answers go straight to your nurse and doctor.</p>
        <p class="feel-langs">${LANGS}</p>
        ${last ? `<p class="feel-done">✓ Your care team has your answers from ${time(last.at)}. You can update them any time.</p>` : ''}
        ${failed ? `<p class="feel-err">The questions are unavailable right now. Tell your nurse how you feel.</p>` : ''}
        <a class="feel-btn ${link ? '' : 'disabled'}" id="feelAnswer" href="${here}" target="_blank" rel="noopener" ${link ? '' : 'aria-disabled="true"'}>${last ? 'Update my answers' : 'Answer here'}</a></div>
      ${link ? `<div class="feel-qr"><div>${qrSvg(phone)}</div><small>Or scan with your phone</small></div>` : ''}</section>`;
  }
  function nurseCard() {
    const subs = link?.submissions || [], last = subs.at(-1);
    if (!last) return `<section class="from-patient quiet" id="fromPatient"><h2>From the patient</h2>
      <p>${link ? 'The patient has the questions but hasn’t answered yet.' : 'No answers yet. The patient can answer from the Patient view, or by scanning its QR code with their phone.'}</p></section>`;
    const note = last.note_en || last.note, said = last.said_en || last.said;
    return `<section class="from-patient ${last.flags.length ? 'worry' : ''}" id="fromPatient" aria-labelledby="fpTitle"><div class="fp-head"><h2 id="fpTitle">From the patient</h2>
        <small>Bedside survey · ${time(last.at)}${last.language !== 'en' ? ' · translated to English' : ''}${subs.length > 1 ? ' · ' + subs.length + ' answers' : ''}</small></div>
      ${last.flags.length ? `<p class="fp-flags"><strong>Check first:</strong> ${esc(last.flags.join(' · '))}</p>` : ''}
      <dl class="fp-grid"><div><dt>Feeling</dt><dd>${esc(FEEL[last.feeling] || 'Not answered')}</dd></div>
        <div><dt>Pain now</dt><dd>${last.pain_score != null ? last.pain_score + ' / 10' : '—'}</dd></div>
        <div><dt>Own health today</dt><dd>${last.health_today != null ? last.health_today + ' / 100' : '—'}</dd></div></dl>
      <p class="fp-syms">${last.symptoms.length ? last.symptoms.map(s => `<span>${esc(SYM[s] || s)}</span>`).join('') : '<span>Symptoms not answered</span>'}</p>
      ${said ? `<blockquote><small>In their words</small>${esc(said)}</blockquote>` : ''}${note ? `<blockquote><small>Note for the care team</small>${esc(note)}</blockquote>` : ''}
      <p class="fp-hint">Symptom answers go to the physician as suggestions to approve before the risk model uses them.</p></section>`;
  }
  function inject(force = false) {
    if (!record) return;
    const exists = document.getElementById(role === 'patient' ? 'feelCard' : 'fromPatient');
    if (exists && !force) return;
    exists?.remove();
    if (role === 'patient') document.querySelector('.patient-grid')?.insertAdjacentHTML('afterend', patientCard());
    else document.querySelector('.nurse-head')?.insertAdjacentHTML('afterend', nurseCard());
  }
  if (role === 'patient') {
    // One patient page for every route in (this menu item or the QR code): open it once the shared link exists.
    const go = async (tries = 0) => {
      await refresh(true);
      if (link) location.replace(link.path);
      else if (tries < 20) setTimeout(() => go(tries + 1), 300);
      else root.innerHTML = '<section class="unavailable"><h1>Your visit page is unavailable</h1><p>Please ask your nurse.</p></section>';
    };
    root.innerHTML = '<p style="padding:60px 0;text-align:center">Opening your visit…</p>';
    go();
    return;
  }
  // care.js redraws by replacing the page; put the card back after each redraw.
  new MutationObserver(() => inject()).observe(root, {childList: true});
  refresh(false);
  setInterval(() => { if (!document.hidden) refresh(false); }, 15000);
})();
