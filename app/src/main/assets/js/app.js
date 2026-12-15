/* Clinotes by Clinton Tech. Notes that you can record, tidy with AI, and export. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const N = window.Native || {
    getNet: () => (navigator.onLine ? 'wifi' : 'none'), micGranted: () => true, askMic() {}, openUrl: u => { window.open(u, '_blank'); return true; },
    setBars() {}, getPref: () => '', setPref() {}, saveFile: () => false, hasAI: () => false, aiList: () => '[]',
    aiSave: () => '{"ok":false,"error":"Open this in the Clinotes app"}', aiRemove: () => '{"ok":true}', aiActive: () => '{"ok":true}', aiAsk() {}, aiTest() {}
  };
  const NAu = window.ClinNoteAudio || null;

  const ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1-1.5 2M12 17h.01"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/>', play: '<path d="M8 5l11 7-11 7z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    pin: '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/>', share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/>', undo: '<path d="M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3"/>'
  };
  const svg = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>';
  const ib = (id, name, label, cls) => `<button class="ibtn ${cls || ''}" id="${id}" aria-label="${label}">${svg(name)}</button>`;

  const toast = (() => { let t = 0; return m => { const el = $('#toast'); el.textContent = m; el.classList.add('show'); clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), 2600); }; })();
  const dur = ms => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const when = ts => { const d = new Date(ts), n = new Date(); return d.toDateString() === n.toDateString() ? d.toTimeString().slice(0, 5) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  const online = () => { try { const s = N.getNet(); return s ? s !== 'none' : navigator.onLine; } catch (e) { return navigator.onLine; } };
  const j = s => { try { return JSON.parse(s); } catch (e) { return {}; } };

  /* ---------- providers (keys are kept by the Android side, never in this page) ---------- */
  const PROVIDERS = [
    { id: 'gemini', name: 'Google Gemini', link: 'https://aistudio.google.com/apikey', model: 'gemini-2.5-flash', note: 'Reads voice clips and tidies notes.' },
    { id: 'openai', name: 'OpenAI', link: 'https://platform.openai.com/api-keys', model: 'gpt-4o-mini', note: 'Reads voice clips (Whisper) and tidies notes.' },
    { id: 'groq', name: 'Groq', link: 'https://console.groq.com/keys', model: 'llama-3.1-8b-instant', note: 'Reads voice clips (Whisper) and tidies notes.' },
    { id: 'anthropic', name: 'Anthropic (Claude)', link: 'https://console.anthropic.com/settings/keys', model: 'claude-sonnet-5-5', note: 'Tidies notes. It cannot turn voice clips into text.' },
    { id: 'custom', name: 'Custom server', link: '', model: '', note: 'Any server that follows the OpenAI format, for example one running on your own computer.' }
  ];
  let profiles = [];
  const loadProfiles = () => { try { profiles = JSON.parse(N.aiList() || '[]'); } catch (e) { profiles = []; } };
  const hasAI = () => { try { return !!N.hasAI(); } catch (e) { return false; } };

  const cbs = {}; let seq = 0;
  window.__ai = (id, js) => { const f = cbs[id]; if (f) { delete cbs[id]; f(j(js)); } };
  const askAI = (system, prompt, max) => new Promise(res => { const id = 'a' + (++seq); cbs[id] = res; try { N.aiAsk(id, system, prompt, max); } catch (e) { delete cbs[id]; res({ ok: false, error: 'Request failed' }); } });
  const testAI = provider => new Promise(res => { const id = 'a' + (++seq); cbs[id] = res; try { N.aiTest(id, provider); } catch (e) { delete cbs[id]; res({ ok: false, error: 'Request failed' }); } });

  /* ---------- notes ---------- */
  let notes = LS.get('clinotes.notes', []);
  notes.forEach(n => (n.a || []).forEach(c => { if (c.s === 'w') c.s = 'q'; }));
  const saveN = () => LS.set('clinotes.notes', notes);
  const title = n => (n.t.split('\n')[0] || '').trim() || (n.a && n.a.length ? 'Voice note' : 'New note');
  const keep = n => !!(n.t.trim() || (n.a && n.a.length));
  const waiting = n => (n.a || []).filter(c => c.s === 'q' || c.s === 'w').length;
  const newNote = () => ({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 });

  const AI_COMMON = ' The text is Nigerian English, Nigerian Pidgin, or a mix of both, and nothing else. Keep each part in the language it was spoken in: keep Pidgin as Pidgin and English as English, never translate Pidgin into standard English, and fix Pidgin spelling to the usual Nigerian Pidgin spelling. Write the summary in the same language as most of the text. Write plain text only: no markdown, no asterisks, no hash signs. The text is a rough speech-to-text recording, so expect mistakes, misheard words, filler, repeats and broken sentences, and work out what was meant. Fix every word that does not make sense in its place by replacing it with the sound-alike word that fits the sentence (for example song for son, present for presence, camel for kingdom, chain for change, Genesis for Genesis only when it is the book). Read each sentence twice: if it sounds like nonsense, it is a mishearing, so repair it from the context. When the speaker is quoting or reading a Bible verse, correct it to the wording of that verse (use the King James wording), and add the book, chapter and verse in brackets if you are sure of it. Use your own initiative like a careful human note-taker: drop filler and calling words that add no meaning (such as bro, oh, o, sha, you know, like, abeg when it is only a filler, and repeated words), and when a sentence is broken or half-heard, rewrite it into the clear sentence the speaker most likely meant, even if you must change several words. Never leave a nonsense phrase as it is, and never answer that you cannot understand. Never invent facts, names, numbers or dates. Finish with a blank line, then a line "Summary:" and then 2 to 4 short sentences that sum up the whole text. Reply with the result only, no commentary.';
  const MODES = {
    note: { label: 'Note', help: 'Tidies a rough recording into clear notes.', p: 'Turn the text into clear, well-organised notes. Correct errors, join broken sentences and drop filler and repeats, but keep every fact, name, number and date. Group related things under short headings that end with a colon, and put details on short lines that start with "- ".' },
    speaker: { label: 'Speaker', help: 'Keeps only what the speakers said and drops crowd and background talk.', p: 'The recording may include a crowd or background voices such as chatter, side conversations, audience noise and people talking over the speaker. Keep only what the speaker or speakers said and leave out the crowd and background talk. If two or more speakers can be told apart, start their lines with "Speaker 1:", "Speaker 2:" and so on. If there is one speaker, write the speech as plain paragraphs with no labels. Correct mistakes so it reads clearly and keep the speaker\'s meaning and wording. If you cannot tell whether a line belongs to the speaker or the crowd, keep it.' },
    points: { label: 'Points', help: 'Pulls out the topic, the key points and any assignments.', p: 'Pull out what matters. Write a line "Topic: " followed by the topic in a few words. Then a line "Key points:" followed by short lines that start with "- ". Then a line "Assignments:" followed by short lines that start with "- " for every assignment, homework, task, deadline, reading or thing someone has to do, with who and when if it was said. If there are several topics, repeat that block for each one. Leave out the Assignments part if there are none.' }
  };
  let nmode = LS.get('clinotes.mode', 'note'); if (!MODES[nmode]) nmode = 'note';

  /* ---------- voice clips: record now, convert to text when there is a network ---------- */
  const mockN = { t: 0, busy: false };
  const NA = {
    can: () => NAu ? NAu.canTranscribe() : true,
    start: id => NAu ? NAu.start(id) : (mockN.t = Date.now(), true),
    stop: () => NAu ? NAu.stop() : Math.max(1000, Date.now() - mockN.t),
    play: id => NAu ? NAu.play(id) : false, playing: () => NAu ? NAu.playing() : '', stopPlay: () => { if (NAu) NAu.stopPlayback(); },
    del: id => { if (NAu) NAu.remove(id); }, keep: on => { try { if (NAu) NAu.keepAlive(!!on); } catch (e) {} }, busy: () => NAu ? NAu.busy() : mockN.busy,
    run: (id, from) => {
      if (NAu) return NAu.transcribe(id, '', from | 0);
      mockN.busy = true; setTimeout(() => { mockN.busy = false; tx(id, 'part', JSON.stringify({ i: 0, t: 'preview text from a voice clip' })); tx(id, 'done', ''); }, 1500); return true;
    }
  };
  let nrOn = false, nrNote = null, nrId = '', nrT0 = 0, nrIv = 0, npiv = 0, txCur = null, cur = null;

  const ensureMic = cb => {
    let ok = true; try { ok = N.micGranted(); } catch (e) {}
    if (ok) { cb(); return; }
    window.__perm = (k, g) => { window.__perm = null; if (g) cb(); else toast('Microphone permission is needed to record'); };
    try { N.askMic(); } catch (e) {}
  };
  function startRec(n) {
    if (nrOn) return;
    ensureMic(() => {
      NA.stopPlay();
      const id = n.id + '-' + Date.now().toString(36);
      if (!NA.start(id)) { toast('Could not start recording'); return; }
      nrOn = true; nrNote = n; nrId = id; nrT0 = Date.now();
      const m = $('#nmic'); if (m) m.classList.add('on');
      const ta = $('#nt'); if (ta) ta.blur();
      nrIv = setInterval(() => { const l = $('#nlive'); if (l) l.textContent = 'Recording ' + dur(Date.now() - nrT0); }, 250);
    });
  }
  function stopRec() {
    if (!nrOn) return;
    clearInterval(nrIv); nrOn = false;
    const n = nrNote, id = nrId; nrNote = null;
    const ms = NA.stop();
    const m = $('#nmic'); if (m) m.classList.remove('on');
    const l = $('#nlive'); if (l) l.textContent = '';
    if (!ms) { toast('Recording too short'); return; }
    (n.a || (n.a = [])).push({ id, d: ms, s: NA.can() ? 'q' : 'u', p: 0, x: '', k: 0 });
    n.u = Date.now(); if (!notes.includes(n)) notes.push(n); saveN();
    refreshClips(); pump();
  }
  const STAT = {
    q: () => online() ? 'Converting soon' : 'Waiting for network', w: () => 'Converting to text', d: () => 'Added to the note', e: () => 'No text found. Tap Retry',
    f: () => 'Could not convert. Tap to retry', u: () => 'Add a Gemini, OpenAI or Groq key in Settings to convert this'
  };
  const clipLine = c => {
    if ((c.s === 'e' || c.s === 'f' || (c.s === 'q' && c.k > 0)) && c.why) return c.why;
    return STAT[c.s] ? STAT[c.s]() : '';
  };
  const refreshClips = () => { if (cur && $('#nclips')) renderClips(cur); };
  function renderClips(n) {
    const el = $('#nclips'); if (!el) return; const cs = n.a || [];
    el.innerHTML = cs.map(c => `<div class="clip" data-c="${esc(c.id)}"><button class="ibtn pl" aria-label="Play">${svg(NA.playing() === c.id ? 'stop' : 'play')}</button><div class="t"><b>Voice clip</b><small>${dur(c.d)} · ${esc(clipLine(c))}</small></div>${c.s === 'w' ? '' : '<button class="ibtn rt" aria-label="Retry">' + svg('refresh') + '</button>'}<button class="ibtn dl" aria-label="Delete clip">${svg('trash')}</button></div>`).join('');
    $$('.clip', el).forEach(r => {
      const c = cs.find(x => x.id === r.dataset.c); if (!c) return;
      $('.pl', r).onclick = () => { const on = NA.play(c.id); clearInterval(npiv); if (on) npiv = setInterval(() => { if (NA.playing() !== c.id) { clearInterval(npiv); renderClips(n); } }, 500); renderClips(n); };
      const retry = () => { if (c.s === 'w') return; if (c.s === 'd') toast('Converting again. The new text will be added to the note'); c.s = NA.can() ? 'q' : 'u'; c.k = 0; c.r = 0; c.p = 0; c.x = ''; c.why = ''; saveN(); renderClips(n); pump(); };
      const rt = $('.rt', r); if (rt) rt.onclick = retry;
      $('.t', r).onclick = () => { if (c.s === 'f' || c.s === 'e') retry(); };
      $('.dl', r).onclick = () => {
        if (r.dataset.x) { NA.del(c.id); n.a = cs.filter(x => x !== c); saveN(); renderClips(n); toast('Clip deleted'); }
        else { r.dataset.x = 1; $('.dl', r).textContent = 'Sure?'; setTimeout(() => { if (r.isConnected) renderClips(n); }, 2500); }
      };
    });
  }
  const fmtText = t => { const s = String(t || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
  function appendText(n, raw) {
    const f = fmtText(raw); if (!f) return;
    const ta = cur === n ? $('#nt') : null;
    if (ta) { const v = ta.value; ta.value = v + (v && !/\s$/.test(v) ? '\n' : '') + f; ta.dispatchEvent(new Event('input')); ta.scrollTop = ta.scrollHeight; }
    else { const v = n.t; n.t = v + (v && !/\s$/.test(v) ? '\n' : '') + f; n.u = Date.now(); saveN(); }
  }
  const allClips = () => { const o = []; notes.forEach(n => (n.a || []).forEach(c => o.push({ n, c }))); return o; };
  let keepOn = false;
  function syncKeep() {
    const on = allClips().some(x => x.c.s === 'w' || (x.c.s === 'q' && x.c.k < 3));
    if (on !== keepOn) { keepOn = on; NA.keep(on); }
  }
  function pump() {
    syncKeep();
    if (txCur || !online() || NA.busy()) return;
    const k = allClips().find(x => (x.c.s === 'q' || (x.c.s === 'u' && NA.can())) && !(x.c.r > Date.now())); if (!k) return;
    k.c.s = 'w'; txCur = k.c.id; saveN(); refreshClips();
    if (!NA.run(k.c.id, k.c.p | 0)) { k.c.s = 'q'; k.c.r = Date.now() + 15000; txCur = null; saveN(); refreshClips(); }
  }
  function tx(id, type, text) {
    const k = allClips().find(x => x.c.id === id);
    if (type === 'part') {
      if (k) { try { const o = JSON.parse(text); k.c.x = ((k.c.x || '') + ' ' + (o.t || '')).trim(); k.c.p = o.i + 1; saveN(); } catch (e) {} }
      return;
    }
    if (txCur === id) txCur = null;
    if (k) {
      const c = k.c;
      if (type === 'done') {
        const t = (c.x || '').trim(); c.x = '';
        if (t) { c.s = 'd'; c.why = ''; appendText(k.n, t); toast('Voice clip added to the note'); }
        else { c.s = 'e'; c.why = 'No text found. The API answered, but it returned no words. Speak closer or raise Microphone range in Settings, then tap the clip to retry. Use Check API if the key cannot read audio.'; }
      }
      else if (text === 'network') { c.s = 'q'; c.r = Date.now() + 20000; c.why = 'Waiting for the network'; }
      else if (text === 'unsupported') { c.s = 'u'; c.why = ''; }
      else if (text.indexOf('key:') === 0) { c.s = 'f'; c.why = text.slice(4); }
      else if (text.indexOf('fail:') === 0) { c.why = text.slice(5); c.k = (c.k | 0) + 1; if (c.k >= 3) c.s = 'f'; else { c.s = 'q'; c.r = Date.now() + 30000; } }
      else { c.why = text || 'Could not convert'; c.k = (c.k | 0) + 1; if (c.k >= 3) c.s = 'f'; else { c.s = 'q'; c.r = Date.now() + 30000; } }
      saveN(); refreshClips();
    }
    pump();
  }
  window.__tx = tx;
  const _tx0 = tx; window.__tx = (a, b, c) => { _tx0(a, b, c); syncKeep(); };
  setInterval(pump, 15000); setTimeout(pump, 3000);
  window.addEventListener('online', pump);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pump(); });

  /* ---------- screens ---------- */
  const app = $('#app');
  let view = 'list', prevView = 'list', helpFrom = 'list', query = '';
  function go(v, arg) {
    if (v !== 'edit') { stopRec(); NA.stopPlay(); }
    prevView = view === 'help' || view === 'settings' ? prevView : view;
    view = v; cur = null;
    if (v === 'list') list();
    else if (v === 'edit') edit(arg.n, arg.rec, arg.isNew);
    else if (v === 'settings') settings();
    else if (v === 'help') help();
    window.scrollTo(0, 0);
  }

  function list() {
    const q = query.trim().toLowerCase();
    const ns = notes.filter(n => !q || n.t.toLowerCase().includes(q)).sort((a, b) => (b.pin | 0) - (a.pin | 0) || b.u - a.u);
    const sub = n => waiting(n) ? (online() ? 'Converting voice to text' : 'Waiting for network') : (n.t.split('\n').slice(1).join(' ').trim() || 'No more text');
    app.innerHTML = `<div class="bar"><h1>Clinotes</h1>${ib('bhelp', 'help', 'Instructions')}${ib('bset', 'gear', 'Settings')}</div>
      <div class="scroll">
        ${hasAI() ? '' : '<div class="card hint"><span>Add an API key to turn voice clips into text and to tidy notes with AI.</span><button class="btn small fill" id="bkey">Add key</button></div>'}
        ${notes.length > 4 ? `<input class="search" id="q" placeholder="Search notes" value="${esc(query)}">` : ''}
        <div class="row" style="margin:0 0 14px"><button class="btn fill" id="bnew">${svg('plus').replace('<svg', '<svg width="20" height="20" style="stroke:currentColor;fill:none;stroke-width:2"')}New note</button><button class="btn" id="brec">${svg('mic').replace('<svg', '<svg width="20" height="20" style="stroke:currentColor;fill:none;stroke-width:2"')}Record</button></div>
        <div id="nl">${ns.length ? ns.map(n => `<button class="note" data-id="${n.id}"><b>${n.pin ? '• ' : ''}${esc(title(n))}</b><small>${when(n.u)} · ${esc(sub(n).slice(0, 70))}</small></button>`).join('') : `<div class="empty">${q ? 'No notes match.' : 'No notes yet.<br>Write one, or tap Record and talk.'}</div>`}</div>
      </div>`;
    $('#bhelp').onclick = () => { helpFrom = 'list'; go('help'); }; $('#bset').onclick = () => go('settings');
    const bk = $('#bkey'); if (bk) bk.onclick = () => go('settings');
    $('#bnew').onclick = () => go('edit', { n: newNote(), isNew: true });
    $('#brec').onclick = () => go('edit', { n: newNote(), rec: true });
    const qi = $('#q'); if (qi) qi.oninput = () => { query = qi.value; const pos = qi.selectionStart; list(); const x = $('#q'); x.focus(); x.setSelectionRange(pos, pos); };
    $$('.note').forEach(b => b.onclick = () => go('edit', { n: notes.find(n => n.id === b.dataset.id) }));
    pump();
  }

  function edit(n, rec, isNew) {
    cur = n;
    app.innerHTML = `<div class="bar">${ib('nback', 'back', 'Back')}<h2></h2>${ib('nmic', 'mic', 'Record voice', nrOn ? 'on' : '')}${ib('nundo', 'undo', 'Undo')}${ib('npin', 'pin', n.pin ? 'Unpin' : 'Pin')}${ib('nexp', 'share', 'Export')}${ib('ndel', 'trash', 'Delete note')}</div>
      <div class="scroll">
        <div class="chips" id="nmodes">${Object.keys(MODES).map(k => `<button class="chip" data-m="${k}">${MODES[k].label}</button>`).join('')}</div>
        <p class="modehelp" id="mhelp"></p>
        <div class="row" style="margin:0 0 8px"><button class="btn fill" id="nai" style="flex:1">Make sense</button></div>
        <textarea id="nt" class="ntxt" placeholder="Write something, or record a voice clip" spellcheck="true"></textarea>
        <div class="live" id="nlive"></div><div id="nclips"></div><div class="meta" id="nm"></div>
      </div>`;
    const ta = $('#nt'); ta.value = n.t;
    $('#nundo').hidden = n.bak == null; if (n.pin) $('#npin').style.color = 'var(--red)';
    const meta = () => { $('#nm').textContent = ta.value.trim().split(/\s+/).filter(Boolean).length + ' words · ' + when(n.u); };
    meta(); renderClips(n);
    ta.oninput = () => { n.t = ta.value; n.u = Date.now(); if (!notes.includes(n) && keep(n)) notes.push(n); saveN(); meta(); };
    const leave = () => { stopRec(); NA.stopPlay(); n.t = ta.value; if (!keep(n)) notes = notes.filter(x => x.id !== n.id); else if (!notes.includes(n)) notes.push(n); saveN(); };
    $('#nback').onclick = () => { leave(); go('list'); };
    $('#nmic').onclick = () => { if (nrOn) stopRec(); else startRec(n); };
    $('#npin').onclick = () => { n.pin = n.pin ? 0 : 1; if (!notes.includes(n) && keep(n)) notes.push(n); saveN(); edit(n); };
    $('#ndel').onclick = () => {
      const b = $('#ndel');
      if (!b.dataset.x) { b.dataset.x = 1; b.classList.add('on'); toast('Tap delete again to remove this note'); setTimeout(() => { b.classList.remove('on'); delete b.dataset.x; }, 3000); return; }
      stopRec(); NA.stopPlay(); (n.a || []).forEach(c => NA.del(c.id)); notes = notes.filter(x => x.id !== n.id); saveN(); go('list'); toast('Note deleted');
    };
    const paint = () => { $$('#nmodes .chip').forEach(b => b.classList.toggle('on', b.dataset.m === nmode)); $('#mhelp').textContent = MODES[nmode].help; };
    $$('#nmodes .chip').forEach(b => b.onclick = () => { nmode = b.dataset.m; LS.set('clinotes.mode', nmode); paint(); });
    paint();
    $('#nai').onclick = async () => {
      const txt = ta.value.trim();
      if (!txt) { toast('Write or record something first'); return; }
      if (txt.length > 24000) { toast('Too long for one pass. Split the note first'); return; }
      if (!hasAI()) { toast('Add an API key in Settings first'); return; }
      const b = $('#nai'); b.disabled = true; b.textContent = 'Working';
      const r = await askAI(MODES[nmode].p + AI_COMMON, txt, 6000);
      if (!$('#nt') || cur !== n) return;
      b.disabled = false; b.textContent = 'Make sense';
      if (!r.ok || !String(r.text || '').trim()) { toast(r.error || 'The AI did not answer'); return; }
      n.bak = ta.value; ta.value = String(r.text).trim(); ta.dispatchEvent(new Event('input')); $('#nundo').hidden = false;
    };
    $('#nundo').onclick = () => { if (n.bak == null) return; ta.value = n.bak; n.bak = null; ta.dispatchEvent(new Event('input')); $('#nundo').hidden = true; };
    $('#nexp').onclick = () => exportSheet(n, ta);
    if (rec) setTimeout(() => startRec(n), 250); else if (isNew) setTimeout(() => ta.focus(), 120);
  }

  /* ---------- export ---------- */
  const sheet = $('#sheet');
  const closeSheet = () => { sheet.hidden = true; sheet.innerHTML = ''; };
  sheet.onclick = e => { if (e.target === sheet) closeSheet(); };
  const saveOut = (b64, name, mime, kind) => {
    if (window.Native && N.saveFile) return !!N.saveFile(b64, name, mime, kind);
    const a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + b64; a.download = name; a.click(); return true;
  };
  function exportSheet(n, ta) {
    const text = ta.value.trim(); if (!text) { toast('Nothing to export yet'); return; }
    sheet.hidden = false;
    sheet.innerHTML = `<div class="pane"><h3>Export this note</h3>
      <button class="opt" data-k="png"><b>Handwritten, PNG images</b><small>A4 notebook pages, one image per page. Saved to Pictures/Clinotes.</small></button>
      <button class="opt" data-k="pdfhand"><b>Handwritten, PDF</b><small>The same notebook pages in one PDF. Saved to Downloads/Clinotes.</small></button>
      <button class="opt" data-k="pdftyped"><b>Typed, PDF</b><small>Clean printed text you can select and copy. Saved to Downloads/Clinotes.</small></button>
      <button class="btn" id="xc" style="width:100%;margin-top:4px">Cancel</button></div>`;
    $('#xc').onclick = closeSheet;
    $$('.opt', sheet).forEach(b => b.onclick = async () => {
      const k = b.dataset.k, lab = $('b', b), orig = lab.textContent;
      $$('.opt', sheet).forEach(x => x.disabled = true);
      const prog = (i, t) => { lab.textContent = 'Page ' + i + ' of ' + t; };
      let msg;
      try {
        const st = Hand.stamp(new Date());
        if (k === 'png') {
          let ok = 0, total = 0;
          total = await Hand.render(n.id, text, async (cv, i, t, s) => { prog(i + 1, t); const url = cv.toDataURL('image/png'); if (saveOut(url.slice(url.indexOf(',') + 1), 'clinotes_' + s + '_p' + (i + 1) + '.png', 'image/png', 'pic')) ok++; });
          msg = ok ? 'Saved ' + ok + (ok > 1 ? ' pages' : ' page') + ' to Pictures/Clinotes' : 'Could not save the images';
        } else if (k === 'pdfhand') {
          const b64 = await Pdf.handwritten(n.id, text, prog);
          msg = saveOut(b64, 'clinotes_' + st + '_handwritten.pdf', 'application/pdf', 'doc') ? 'Saved the PDF to Downloads/Clinotes' : 'Could not save the PDF';
        } else {
          lab.textContent = 'Making the PDF';
          const b64 = await Pdf.typed(text, Hand.dateText(new Date()));
          msg = saveOut(b64, 'clinotes_' + st + '_typed.pdf', 'application/pdf', 'doc') ? 'Saved the PDF to Downloads/Clinotes' : 'Could not save the PDF';
        }
      } catch (e) { msg = 'Export failed. Try a shorter note.'; }
      lab.textContent = orig; closeSheet(); toast(msg);
    });
  }

  /* ---------- settings ---------- */
  function settings() {
    loadProfiles();
    const saved = id => profiles.find(p => p.provider === id);
    const range = (N.getPref('vrange') || '3');
    app.innerHTML = `<div class="bar">${ib('sback', 'back', 'Back')}<h2>Settings</h2></div>
      <div class="scroll">
        <div class="sec"><h3>AI keys</h3>
          <p style="margin:0 0 12px;color:var(--ink2);font-size:.88rem">Add a key from any provider below. Voice clips are converted by a key that can read audio (Gemini, OpenAI, Groq). Make sense uses the key marked active. Keys stay on this phone.</p>
          <div class="row"><button class="btn fill" id="acheck">Check API</button></div>
          <div class="status" id="acheckm"></div>
          ${PROVIDERS.map(p => {
            const s = saved(p.id);
            return `<div class="card prov" data-p="${p.id}"><div class="top"><h4>${p.name}</h4><span>${s ? (s.active ? '<span class="tag ok">Active</span>' : '<span class="tag">Saved</span>') : ''}</span></div>
              <p>${p.note}</p>
              ${p.id === 'custom' ? `<input class="fld" data-f="base" placeholder="Server address, for example http://192.168.1.5:8080/v1" value="${esc(s ? s.baseUrl : '')}" autocapitalize="off" autocomplete="off">` : ''}
              <input class="fld" data-f="key" type="password" placeholder="${s ? 'Key saved: ' + esc(s.masked) + '. Paste a new one to replace it' : 'Paste your API key'}" autocapitalize="off" autocomplete="off">
              <input class="fld" data-f="model" placeholder="Model (default: ${esc(p.model || 'enter a model name')})" value="${esc(s ? s.model : '')}" autocapitalize="off" autocomplete="off">
              <div class="row"><button class="btn small fill" data-a="save">Save</button>${s ? '<button class="btn small" data-a="test">Check API</button>' : ''}${s && !s.active ? '<button class="btn small" data-a="use">Use for Make sense</button>' : ''}${p.link ? '<button class="btn small" data-a="get">Get a key</button>' : ''}${s ? '<button class="btn small red" data-a="rm">Remove</button>' : ''}</div>
              <div class="status"></div></div>`;
          }).join('')}
        </div>
        <div class="sec"><h3>Microphone range</h3>
          <select class="fld" id="vr">${['Near (about 30 cm)', 'Room', 'Far', 'Very far', 'Max'].map((l, i) => `<option value="${i + 1}" ${String(i + 1) === range ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <p style="margin:0;color:var(--ink2);font-size:.85rem">Raises quiet or distant voices while recording. A bigger range also raises background noise.</p></div>
        <div class="sec"><h3>About</h3><button class="btn" id="shelp" style="width:100%">Instructions</button></div>
        <div class="foot"><b>Clinotes</b><br>Made by Clinton Tech</div>
      </div>`;
    $('#sback').onclick = () => go(prevView === 'edit' ? 'list' : prevView);
    $('#shelp').onclick = () => { helpFrom = 'settings'; go('help'); };
    const acheck = $('#acheck'), acheckm = $('#acheckm');
    if (acheck) acheck.onclick = async () => {
      const p = profiles.find(x => x.active) || profiles[0];
      if (!p) { acheckm.textContent = 'Add a key first, then check it.'; acheckm.className = 'status bad'; return; }
      acheck.disabled = true; acheckm.textContent = 'Checking ' + p.name + '… text, then voice.'; acheckm.className = 'status';
      const r = await testAI(p.provider || p.id);
      acheck.disabled = false;
      if (r.ok) { acheckm.textContent = r.note || 'The API answered.'; acheckm.className = 'status good'; }
      else { acheckm.textContent = r.error || 'The check failed'; acheckm.className = 'status bad'; }
    };
    $('#vr').onchange = e => N.setPref('vrange', e.target.value);
    $$('.prov').forEach(card => {
      const id = card.dataset.p, p = PROVIDERS.find(x => x.id === id), st = $('.status', card), f = n => $('[data-f="' + n + '"]', card);
      const say = (m, cls) => { st.textContent = m; st.className = 'status ' + (cls || ''); };
      $$('[data-a]', card).forEach(b => b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'get') { if (!N.openUrl(p.link)) say('Could not open the link. Copy it: ' + p.link, 'bad'); return; }
        if (a === 'save') {
          const r = j(N.aiSave(id, f('key').value, f('model').value, f('base') ? f('base').value : ''));
          if (!r.ok) { say(r.error || 'Could not save', 'bad'); return; }
          toast(p.name + ' key saved'); settings(); pump();
        } else if (a === 'use') { const r = j(N.aiActive(id)); if (r.ok) { toast(p.name + ' is now active'); settings(); } else say(r.error, 'bad'); }
        else if (a === 'rm') { if (!b.dataset.x) { b.dataset.x = 1; b.textContent = 'Tap again to remove'; return; } N.aiRemove(id); toast('Key removed'); settings(); }
        else if (a === 'test') { b.disabled = true; say('Checking text, then voice…'); const r = await testAI(id); b.disabled = false; r.ok ? say(r.note || 'The API answered.', 'good') : say(r.error || 'The check failed', 'bad'); }
      });
    });
  }

  /* ---------- instructions ---------- */
  function help() {
    app.innerHTML = `<div class="bar">${ib('hback', 'back', 'Back')}<h2>Instructions</h2></div>
      <div class="scroll help">
        <div class="sec"><h3>Set up</h3><ol>
          <li>Open Settings and pick a provider. Tap Get a key, sign in on the provider's page and create an API key.</li>
          <li>Paste the key into Clinotes and tap Save. Tap Check API. It asks for a short text reply, then, for Gemini, OpenAI and Groq, sends a tiny clip to the voice endpoint and shows the real error if that model cannot read audio.</li>
          <li>For voice clips, use a key from Gemini, OpenAI or Groq. Anthropic keys can tidy notes but cannot read audio.</li></ol></div>
        <div class="sec"><h3>Write or record</h3><ol>
          <li>Tap New note to type, or Record to talk. In a note, the microphone button starts and stops a voice clip.</li>
          <li>Recording works with no network. Clips are saved on the phone and you can play them back.</li>
          <li>When the phone is online, each clip is converted to text and added to the note. If the connection drops, it carries on later.</li></ol></div>
        <div class="sec"><h3>Language</h3><p>Clinotes is for Nigerian English and Nigerian Pidgin, or a mix of both. Voice clips are typed the way they are spoken, so Pidgin stays Pidgin and is not turned into standard English. Make sense keeps it that way too.</p></div>
        <div class="sec"><h3>Make sense</h3>
          <p>Pick a mode, then tap Make sense. The AI reads the rough text and rewrites it. Every result ends with a summary. Undo brings back your original text.</p>
          <ol><li><b>Note</b> turns a rough recording into clear notes with short headings.</li>
          <li><b>Speaker</b> keeps only what the speakers said and drops crowd and background talk. It works from the words, so if it cannot tell, it keeps the line.</li>
          <li><b>Points</b> pulls out the topic, the key points and any assignments, tasks and deadlines.</li></ol></div>
        <div class="sec"><h3>Export</h3>
          <p>Tap the export button in a note.</p>
          <ol><li><b>Handwritten PNG</b> writes the note by hand on A4 notebook paper, one image per page, saved in Pictures/Clinotes.</li>
          <li><b>Handwritten PDF</b> puts those pages into one PDF, saved in Downloads/Clinotes.</li>
          <li><b>Typed PDF</b> is clean printed text you can select and copy, saved in Downloads/Clinotes.</li></ol></div>
        <div class="sec"><h3>Privacy</h3>
          <p>Notes and recordings stay on this phone. Text or audio is only sent to the provider you chose, and only when you convert a clip or tap Make sense. Your key is stored on the phone and is never shown in full.</p></div>
        <div class="foot"><b>Clinotes</b><br>Made by Clinton Tech</div>
      </div>`;
    $('#hback').onclick = () => go(helpFrom);
  }

  /* ---------- system ---------- */
  window.__back = () => {
    if (!sheet.hidden) { closeSheet(); return true; }
    if (view === 'edit') { const b = $('#nback'); if (b) b.click(); return true; }
    if (view === 'help') { go(helpFrom); return true; }
    if (view !== 'list') { go('list'); return true; }
    return false;
  };
  const bars = () => { try { const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); N.setBars(bg, matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) {} };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bars); } catch (e) {}
  bars();
  go('list');
})();
