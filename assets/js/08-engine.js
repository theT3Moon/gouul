/* 08-engine: act interpreter, typing, choices, listening (visitor ↔ presence brain),
   interjections drained between nodes (see 08b-presence),
   visitor participation, language switching, embed protocol, input bindings.
   Main acts play in order; branch acts are entered by a choice (play & return)
   or a goto (jump). The frame stack advances only after a node completes, so a
   thread interrupted by switching conversations resumes on the same node. */
const EMBED = { presence: null, parent: window.parent !== window };
let PRESENCE_LEVEL = 0, PRESENCE_TOUCH = 0;

function nextMain(conv, from) { for (let i = from + 1; i < conv.acts.length; i++) if (!conv.acts[i].branch) return i; return -1; }
function peekNode(conv, rt) {
  for (let guard = 0; guard < 10000; guard++) {
    if (!rt.frames.length) {
      const nx = nextMain(conv, rt.mainIdx); if (nx < 0) return null;
      rt.mainIdx = nx; rt.frames.push({ act: conv.acts[nx].id, i: 0 }); setActLabel(conv, conv.acts[nx], rt); continue;
    }
    const f = rt.frames[rt.frames.length - 1], a = actById(conv, f.act);
    if (!a || f.i >= a.nodes.length) { rt.frames.pop(); continue; }
    return { frame: f, node: a.nodes[f.i] };
  }
  return null;
}
function jumpTo(conv, rt, actId) {
  const idx = conv.acts.findIndex(a => a.id === actId);
  if (idx < 0) throw new Error('goto: unknown act ' + actId);
  if (!conv.acts[idx].branch) rt.mainIdx = idx;
  rt.frames = [{ act: actId, i: 0 }]; setActLabel(conv, conv.acts[idx], rt);
}
function pushEntry(conv, rt, entry, opts) {
  entry.id = entry.id || ++rt.nextId; entry.ts = entry.ts || Date.now();
  rt.log.push(entry); if (rt.log.length > 400) rt.log.splice(0, rt.log.length - 400);
  appendRow(entry, conv, rt, opts); updateSeen(conv, rt); renderInbox();
  return entry;
}
function addReaction(conv, rt, entry, emote, by) {
  entry.reacts = entry.reacts || {};
  const r = entry.reacts[emote] = entry.reacts[emote] || { n: 0, by: [] };
  const i = r.by.indexOf(by);
  if (i >= 0) { if (by !== 'visitor') return; r.by.splice(i, 1); r.n--; }
  else { r.by.push(by); r.n++; AU.pop(); }
  updateRow(entry, conv, rt); updateSeen(conv, rt);
}
function lastMsgFrom(rt, from) { for (let i = rt.log.length - 1; i >= 0; i--) { const e = rt.log[i]; if (e.k === 'msg' && !e.unsent && (!from || e.from === from)) return e; } return null; }

async function typeOut(el, text, actor, tok) {
  const mode = (actor.typing && actor.typing.mode) || 'char', cps = Math.max(1, +(actor.typing && actor.typing.cps) || 24), voice = actor.voice;
  const cjk = /[぀-ヿ一-鿿]/.test(text);
  let n = 0; setCounter(0);
  for (const sg of parseText(text)) {
    if (sg.t === 'e') { el.append(emoteImg(sg.id)); n++; setCounter(n); AU.tick(voice); toBottom(); await sleep(140, tok); continue; }
    if (mode === 'token') {
      for (const tk of sg.s.match(TOKEN_RE) || []) {
        el.append(h('span', { class: 'tk', text: tk })); n += tk.length; setCounter(n); AU.tick(voice); toBottom();
        await sleep(R() < .28 ? 12 : 1000 / cps * (.45 + R()), tok);
      }
    } else {
      const node = document.createTextNode(''); el.append(node);
      for (const ch of sg.s) {
        node.data += ch; n++; setCounter(n);
        if (ch !== ' ' && n % 2 === 0) AU.tick(voice);
        let d = 1000 / cps * (.6 + R() * .8) * (cjk ? 1.6 : 1);
        if ('.!?。!?'.includes(ch)) d += 260; else if (',;:、,'.includes(ch)) d += 120; else if (ch === '—' || ch === '…') d += 180;
        if (n % 6 === 0) toBottom();
        await sleep(d, tok);
      }
    }
  }
}
/* thread pulses for the host page (embed only): the halo around the painting follows them */
function signal(conv, ev, from, extra) {
  if (!EMBED.parent || !conv || conv.id !== ACTIVE) return;
  postParent(Object.assign({ type: 'pulse', ev, from, kind: (actorOf(from) || {}).kind || '', presence: conv._src || EMBED.presence || '' }, extra || {}));
}
async function deliver(conv, rt, tok, from, payload) {
  const actor = actorOf(from), ty = actor.typing || {};
  if (payload.fx) applyFx(payload.fx);
  const lo = +ty.min || 0, hi = Math.max(lo, +ty.max || 0), pause = lo + R() * (hi - lo);
  if (pause > 0) { signal(conv, 'typing', from); showTyping(conv, from); try { await sleep(pause, tok); } finally { hideTyping(conv); } }
  const entry = Object.assign({ k: 'msg', id: ++rt.nextId, from, text: '', gif: null, ts: Date.now(), reacts: {} }, payload);
  if (typeof QFACKT !== 'undefined') QFACKT.onDeliver(conv, from, entry);   /* V4: ψ badge in quantum threads, Fackt_α packets from 01-faune */
  if (typeof AFACKT !== 'undefined') AFACKT.onDeliver(conv, from, entry);   /* V5: interval heat + autonomous badge in 03-fire */
  if (typeof SFACKT !== 'undefined') SFACKT.onDeliver(conv, from, entry);   /* V6: vessel badge + line clock for ray clarity in 04-spirit */
  const resolved = String(L(entry.text) || '');
  const row = appendRow(entry, conv, rt, { typing: !!resolved, force: true });
  signal(conv, 'say', from, { chars: resolved.length, gif: !!entry.gif });
  AU.pop();
  if (resolved && row && row._tx) {
    TYPING.set(conv.id, from);
    try { await typeOut(row._tx, resolved, actor, tok); } finally { TYPING.delete(conv.id); if (conv.id === ACTIVE) setCounter(null); }
  }
  rt.log.push(entry); updateRow(entry, conv, rt); updateSeen(conv, rt); renderInbox();
  return entry;
}
const readPause = len => (+CONFIG.app.readMsBase || 1200) + len * (+CONFIG.app.readMsPerChar || 30);
async function doMessage(node, conv, rt, tok) {
  const actor = actorOf(node.from);
  const p = node.p != null && node.p !== '' ? +node.p : actor.truthIndex ? +(0.41 + R() * 0.18).toFixed(2) : null;
  const entry = await deliver(conv, rt, tok, node.from, { text: PV3.fill(node.text || ''), gif: node.gif || null, note: node.note || '', p, fx: node.fx || '',
    poll: node.poll ? { options: node.poll.options, votes: (node.poll.votes || node.poll.options.map(() => 0)).slice(), mine: null } : null });
  if (node.react && node.react.length) {
    await sleep(700, tok);
    const by = node.reactBy || convOthers(conv).find(m => m !== node.from) || conv.pov;
    for (const e of node.react) { addReaction(conv, rt, entry, e, by); await sleep(250, tok); }
  }
  await sleep(readPause(String(L(entry.text)).length + (entry.gif ? 50 : 0) + (entry.poll ? 120 : 0)), tok);
}
function awaitChoice(node, conv, tok) {
  return new Promise((res, rej) => {
    const opts = node.options || [], timeout = Math.max(2000, +node.timeout || 18000), box = $('#chips'), ops = $('#chipOps');
    let done = false, raf = 0; const t0 = performance.now();
    const paint = () => { ops.textContent = ''; $('#chipPrompt').textContent = '↳ ' + (L(node.prompt) || ''); opts.forEach((o, i) => ops.append(h('button', { type: 'button', onclick: () => finish(i, 'visitor') }, h('kbd', { text: i + 1 }), L(o.label)))); };
    const finish = (i, by) => {
      if (done) return; done = true; CHOICE = null; cancelAnimationFrame(raf);
      const b = ops.children[i]; if (b) b.classList.add('pick');
      setTimeout(() => box.classList.add('d-none'), 350); res({ i, by });
    };
    paint();
    CHOICE = { n: opts.length, pick: i => { if (i >= 0 && i < opts.length) finish(i, 'visitor'); }, repaint: paint };
    box.classList.remove('d-none'); AU.chime(); toBottom(true);
    let paused = 0, pStart = 0;
    const loop = () => {
      if (tok.id !== RUN.id) { done = true; CHOICE = null; box.classList.add('d-none'); rej(CANCEL); return; }
      if (done) return;
      if (PAUSED) { if (!pStart) pStart = performance.now(); raf = requestAnimationFrame(loop); return; }
      if (pStart) { paused += performance.now() - pStart; pStart = 0; }
      const el = performance.now() - t0 - paused;
      $('#chipBar').style.width = clamp(1 - el / timeout, 0, 1) * 100 + '%';
      $('#chipTime').textContent = t('autoIn', { s: Math.ceil((timeout - el) / 1000) });
      if (el >= timeout) finish((R() * opts.length) | 0, 'auto'); else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  });
}

/* ---- listening: the visitor writes, the Presence answers with its brain ---- */
function setComposer(on, placeholder) {
  const inp = $('#msgInput'), send = $('#sendBtn'), pv = typeof PV3 !== 'undefined';
  const conv = ACTIVE && convById(ACTIVE), locked = pv && PV3.textLocked(), inter = !on && pv && PV3.canInterject(conv);
  const enabled = (on || inter) && !locked;
  inp.disabled = !enabled; send.disabled = !enabled;
  inp.placeholder = locked ? t('kioskText') : on ? (placeholder || t('ask')) : inter ? t('interjectPh', { n: +(CONFIG.app.presence || {}).visitorMaxChars || 140 }) : t('reading');
  if (!enabled) inp.value = '';
  if (pv) PV3.counter();
}
function showSuggestions(pr, onPick) {
  const box = $('#chips'), ops = $('#chipOps'), list = (pr && L(pr.brain && pr.brain.suggestions)) || [];
  if (!list.length) return;
  const picks = list.slice().sort(() => R() - .5).slice(0, 3);
  $('#chipPrompt').textContent = '↳ ' + t('suggested'); $('#chipTime').textContent = ''; $('#chipBar').style.width = '0%';
  ops.textContent = '';
  picks.forEach((q, i) => ops.append(h('button', { type: 'button', onclick: () => onPick(q) }, h('kbd', { text: i + 1 }), q)));
  CHOICE = { n: picks.length, pick: i => { if (picks[i]) onPick(picks[i]); }, repaint: () => showSuggestions(pr, onPick) };
  box.classList.remove('d-none');
}
async function doListen(node, conv, rt, tok) {
  const other = convOthers(conv)[0], pr = presenceOfActor(other);
  if (!pr) return;
  const max = Math.max(1, +node.max || 8), timeout = Math.max(5000, +node.timeout || 60000);
  let turns = 0;
  while (turns < max) {
    const text = await new Promise((res, rej) => {
      let last = Date.now();
      const submit = q => { q = String(q || '').trim(); if (!q) return; cleanup(); res(q); };
      LISTEN = { submit };
      setComposer(true, L(node.prompt)); showSuggestions(pr, submit);
      const tick = setInterval(() => {
        if (tok.id !== RUN.id) { cleanup(); rej(CANCEL); return; }
        if (PAUSED || document.activeElement === $('#msgInput') && $('#msgInput').value) last = Date.now();
        if (Date.now() - last > timeout / RT_OPTS.speed) { cleanup(); res(null); }
      }, 250);
      function cleanup() { clearInterval(tick); LISTEN = null; CHOICE = null; setComposer(false); $('#chips').classList.add('d-none'); }
    });
    if (text == null) break;
    turns++; LAST_INPUT = Date.now(); bumpPresence(.1); if (typeof PV3 !== 'undefined') PV3.turn(); signal(conv, 'visitor', 'visitor');
    if (typeof QFACKT !== 'undefined' && QFACKT.active(pr.id)) QFACKT.observe('visitor');
    if (typeof AFACKT !== 'undefined' && AFACKT.active(pr.id)) AFACKT.spark('visitor');
    if (typeof SFACKT !== 'undefined' && SFACKT.active(pr.id)) SFACKT.turn(conv, 'listen');
    pushEntry(conv, rt, { k: 'msg', from: conv.pov, text, reacts: {} }, { force: true }); AU.pop();
    const r = await BRAIN.reply(pr.id, text, rt.brain);
    await deliver(conv, rt, tok, other, { text: r.text, via: r.via, lang: r.lang });
    if (!rt.stayed && PRESENCE_LEVEL >= .98 && pr.brain && pr.brain.stayed) { rt.stayed = true; await sleep(900, tok); await deliver(conv, rt, tok, other, { text: pr.brain.stayed }); }
    await sleep(600, tok);
  }
}
/* V6 · `breathe` node: {count = 3, ms = 8000 per breath}. One system line per breath, a 'breath' pulse to the
   host page (GOUUL_RAY breathes with it), no input expected. If the visitor wrote nothing during the whole node, SPIRIT_FACKT
   keeps one intention pause on this device; if someone did, nothing is counted and the thread goes on. */
async function doBreathe(node, conv, rt, tok) {
  const n = Math.max(1, Math.min(9, +node.count || 3)), ms = Math.max(2000, +node.ms || 8000), t0 = LAST_VISITOR;   /* moving the pointer is not an interruption; writing is */
  const ml = (key, vars) => LANGS.reduce((m, l) => { let s = L(UI[key], l) || key; for (const k in vars) s = s.split('{' + k + '}').join(vars[k]); m[l] = s; return m; }, {});
  for (let i = 1; i <= n; i++) {
    pushEntry(conv, rt, { k: 'sys', text: ml('breathIn', { i, n }), breath: true });
    signal(conv, 'breath', node.from || conv.pov, { i, n, ms });
    await sleep(ms, tok);
  }
  const done = LAST_VISITOR === t0, r = typeof SFACKT !== 'undefined' ? SFACKT.breath(conv, done) : (done ? 'unseen' : 'broken');
  pushEntry(conv, rt, { k: 'sys', text: ml(r === 'kept' ? 'breathKept' : r === 'unseen' ? 'breathUnseen' : 'breathBroken', { n }) });   /* the line says exactly what was counted */
  return sleep(900, tok);
}
async function execNode(node, conv, rt, tok) {
  switch (node.type) {
    case 'msg': return doMessage(node, conv, rt, tok);
    case 'sys': pushEntry(conv, rt, { k: 'sys', text: PV3.fill(node.text || '') }); return sleep(1500, tok);
    case 'wait': return sleep(+node.ms || 1000, tok);
    case 'listen': return doListen(node, conv, rt, tok);
    case 'choice': {
      const { i, by } = await awaitChoice(node, conv, tok), o = (node.options || [])[i];
      if (!o) return;
      pushEntry(conv, rt, { k: 'sys', text: LANGS.reduce((m, l) => (m[l] = L(UI[by === 'visitor' ? 'visitorSteer' : 'autoSteer'], l) + L(o.label, l), m), {}) });
      if (by === 'visitor') { bumpPresence(.12); PV3.turn(); if (typeof QFACKT !== 'undefined' && QFACKT.isQuantumConv(conv)) QFACKT.observe('choice'); if (typeof AFACKT !== 'undefined' && AFACKT.isAutoConv(conv)) AFACKT.spark('choice'); if (typeof SFACKT !== 'undefined' && SFACKT.isSpiritConv(conv)) SFACKT.turn(conv, 'choice'); }
      if (o.goto) jumpTo(conv, rt, o.goto);
      else if (o.act) { const a = actById(conv, o.act); if (a) rt.frames.push({ act: a.id, i: 0 }); }
      return sleep(500, tok);
    }
    case 'goto': jumpTo(conv, rt, node.act); return;
    case 'unsend': { const e = lastMsgFrom(rt, node.from); if (!e) return; applyFx('glitch'); e.unsent = true; updateRow(e, conv, rt); renderInbox(); return sleep(1100, tok); }
    case 'edit': { const e = lastMsgFrom(rt, node.from); if (!e) return; e.text = node.text || ''; e.edited = true; updateRow(e, conv, rt); renderInbox(); return sleep(1300, tok); }
    case 'react': { const e = node.target === 'lastFrom' ? lastMsgFrom(rt, node.from) : lastMsgFrom(rt, null); if (e) addReaction(conv, rt, e, node.emote, node.by); return sleep(700, tok); }
    case 'inquire':
      if (typeof QFACKT !== 'undefined' && QFACKT.isQuantumConv(conv)) return QFACKT.run(conv, rt, tok, null);
      if (typeof AFACKT !== 'undefined' && AFACKT.isAutoConv(conv)) return AFACKT.run(conv, rt, tok, null);
      if (typeof SFACKT !== 'undefined' && SFACKT.isSpiritConv(conv)) return SFACKT.run(conv, rt, tok, null);
      return;
    case 'breathe': return doBreathe(node, conv, rt, tok);
    case 'end': return;
    default: throw new Error('unknown node type ' + node.type);
  }
}
async function runConv(convId) {
  const tok = { id: ++RUN.id }; RUN.conv = convId;
  const conv = convById(convId); if (!conv) return;
  const rt = rtOf(convId);
  if (!rt.started) { rt.started = true; rt.mainIdx = -1; rt.frames = []; }
  try {
    for (;;) {
      if (tok.id !== RUN.id || rt.ended) return;
      if (rt.queue && rt.queue.length) { await PV3.drain(conv, rt, tok); continue; }
      const nx = peekNode(conv, rt);
      if (!nx) {
        if (conv.loop) { await sleep(+CONFIG.app.loopDelay || 12000, tok); resetRT(rt); rt.started = true; if (conv.id === ACTIVE) renderLog(conv, rt); continue; }
        rt.ended = true; pushEntry(conv, rt, { k: 'sys', text: UI.ended }); return;
      }
      try { await execNode(nx.node, conv, rt, tok); }
      catch (e) { if (e === CANCEL) throw e; console.error(e); pushEntry(conv, rt, { k: 'sys', text: 'runtime error skipped: ' + e.message }); }
      nx.frame.i++;
      if (nx.node.type === 'end') { rt.ended = true; pushEntry(conv, rt, { k: 'sys', text: UI.ended }); return; }
    }
  } catch (e) { if (e !== CANCEL) console.error(e); }
}
function openConv(id) {
  const conv = convById(id); if (!conv) return;
  ACTIVE = id; UNREAD.set(id, 0);
  const want = conv.request ? 'requests' : 'primary';
  if (TAB !== want) { TAB = want; $$('.tabs .nav-link').forEach(b => b.classList.toggle('active', b.dataset.tab === TAB)); }
  $('#chips').classList.add('d-none'); CHOICE = null; LISTEN = null; setComposer(false); setCounter(null);
  $('#typing').classList.add('d-none'); TYPING.clear();
  const rt = rtOf(id);
  renderHeader(conv); renderLog(conv, rt); renderInbox();
  if ($('#drawer').classList.contains('show')) renderDrawer();
  if (window.innerWidth < 992 && $('#inbox').classList.contains('show')) BS.inbox().hide();
  postParent({ type: 'conv', conv: id });
  if (typeof QFACKT !== 'undefined' && QFACKT.isQuantumConv(conv)) QFACKT.observe('open');   /* opening the thread wakes Fackt_β: one observation */
  if (typeof PV3 !== 'undefined') { PV3.renderTranscript(); PV3.refresh(); }
  runConv(id);
}
function restartActive() { const conv = convById(ACTIVE); if (!conv) return; resetRT(rtOf(conv.id)); openConv(conv.id); }

/* ---- presence meter: attention accumulates, absence erodes it ---- */
function bumpPresence(v) { PRESENCE_LEVEL = clamp(PRESENCE_LEVEL + v, 0, 1); PRESENCE_TOUCH = Date.now(); }
setInterval(() => {
  const idle = (Date.now() - LAST_INPUT) / 1000;
  if (!PAUSED) PRESENCE_LEVEL = clamp(PRESENCE_LEVEL + (idle < 20 ? .006 : -.004), 0, 1);
  const bar = $('#pmeterBar'); if (bar) bar.style.width = Math.round(PRESENCE_LEVEL * 100) + '%';
}, 1000);

/* ---- visitor participation ---- */
function sendVisitorGif(id) {
  const conv = convById(ACTIVE); if (!conv || !CONFIG.actors.visitor) return;
  const now = Date.now(), cd = +CONFIG.app.visitorCooldownMs || 0;
  if (now - LAST_VISITOR < cd) { toast(t('slowDown', { s: Math.ceil((cd - (now - LAST_VISITOR)) / 1000) })); return; }
  LAST_VISITOR = now; bumpPresence(.08); PV3.turn();
  if (typeof SFACKT !== 'undefined' && SFACKT.isSpiritConv(conv)) SFACKT.turn(conv, 'visitor');
  const rt = rtOf(conv.id);
  const e = pushEntry(conv, rt, { k: 'msg', from: 'visitor', text: '', gif: id, reacts: {} }, { force: true });
  AU.pop();
  const pool = (conv.visitorReact || []).filter(x => emoteDef(x));
  if (pool.length) setTimeout(() => { if (ACTIVE !== conv.id) return; addReaction(conv, rt, e, pick(pool), pick(conv.members.filter(m => m !== 'visitor'))); }, 1500 + R() * 1500);
}
function visitorReact(conv, entry, emote) { if (!CONFIG.actors.visitor) return; bumpPresence(.04); PV3.interacted(); addReaction(conv, rtOf(conv.id), entry, emote, 'visitor'); }

/* ---- language ---- */
function setLang(l, fromParent) {
  if (!LANGS.includes(l) || l === LANG) return;
  LANG = l; try { localStorage.setItem('gouul.lang', l); } catch (e) {}
  applyStaticI18n(); renderLangMenu(); RASTER_CACHE.clear();
  const conv = convById(ACTIVE);
  if (conv) { const rt = rtOf(conv.id); renderHeader(conv); renderLog(conv, rt); }
  if (CHOICE && CHOICE.repaint) CHOICE.repaint();
  setComposer(!!LISTEN);
  renderInbox(); renderStories();
  if ($('#drawer').classList.contains('show')) renderDrawer();
  if (!$('#god').classList.contains('d-none') && typeof renderGod === 'function') renderGod();
  PV3.renderTranscript(); PV3.refresh();
  if (!fromParent) postParent({ type: 'lang', lang: l });
}

/* ---- embed protocol: parent page ⇄ iframe ---- */
function postParent(msg) { if (EMBED.parent) try { window.parent.postMessage(Object.assign({ gouul: 1 }, msg), '*'); } catch (e) {} }
addEventListener('message', ev => {
  const d = ev.data; if (!d || !d.gouul) return;
  if (d.type === 'lang') setLang(d.lang, true);
  if (d.type === 'pause') setPaused(true);
  if (d.type === 'play') setPaused(false);
  if (d.type === 'mute') AU.setMute(!!d.value);
});

/* ---- input ---- */
function isTypingTarget(tg) { return tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable); }
function closeOverlays() {
  let any = false;
  if (!$('#emopick').classList.contains('d-none')) { $('#emopick').classList.add('d-none'); any = true; }
  if (!$('#story').classList.contains('d-none') && openStory._close) { openStory._close(); any = true; }
  return any;
}
function cycleLang() { const ls = CONFIG.app.langs || LANGS; setLang(ls[(ls.indexOf(LANG) + 1) % ls.length]); }
function soundIcon() { const b = $('[data-rail="sound"] i'); if (b) b.className = 'bi ' + (AU.muted ? 'bi-volume-mute' : 'bi-volume-up'); }
function bindInput() {
  const wake = () => { LAST_INPUT = Date.now(); document.body.classList.remove('idle'); AU.init(); };
  ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'].forEach(ev => addEventListener(ev, wake, { passive: true }));
  addEventListener('keydown', e => {
    if (isTypingTarget(e.target)) { if (e.key === 'Escape') e.target.blur(); return; }
    const godOpen = !$('#god').classList.contains('d-none');
    if (e.key === 'Escape') { if (closeOverlays()) return; if (godOpen) closeGod(); return; }
    if (godOpen) { if (e.key === 'g' || e.key === 'G') closeGod(); return; }
    if (CHOICE && /^[1-9]$/.test(e.key)) { CHOICE.pick(+e.key - 1); return; }
    switch (e.key.toLowerCase()) {
      case 'g': if (!RT_OPTS.embed && !PV3.kioskLocked()) openGod(); break;
      case 't': PV3.openTranscript(); break;
      case 'l': cycleLang(); break;
      case 'm': AU.setMute(!AU.muted); soundIcon(); toast(AU.muted ? t('soundOff') : t('soundOn')); break;
      case 'c': document.body.classList.toggle('crt'); break;
      case 'i': renderDrawer(); BS.drawer().toggle(); break;
      case 'r': restartActive(); break;
      case 'f': if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); break;
      case 'h': case '?': BS.help().toggle(); break;
    }
  });
  $$('#rail .rail-btn').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.rail;
    if (k === 'messages') return;
    if (k === 'god') return PV3.kioskLocked() ? null : openGod();
    if (k === 'transcript') return;
    if (k === 'sound') { AU.init(); AU.setMute(!AU.muted); soundIcon(); return; }
    if (k === 'stories') { const first = Object.keys(CONFIG.actors).find(id => CONFIG.actors[id].story && !STORY_SEEN.has(id)) || Object.keys(CONFIG.actors).find(id => CONFIG.actors[id].story); if (first) return openStory(first); }
    toast(L(CONFIG.app.toasts[k]) || '—');
  }));
  $$('.thead [data-th]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.th; if (k === 'info') { renderDrawer(); BS.drawer().show(); } else toast(L(CONFIG.app.toasts[k]) || ''); }));
  $('#emoBtn').addEventListener('click', e => { e.stopPropagation(); const p = $('#emopick'); if (!p.classList.contains('d-none')) p.classList.add('d-none'); else openEmotePicker(e.currentTarget); });
  addEventListener('click', e => { const p = $('#emopick'); if (!p.classList.contains('d-none') && !p.contains(e.target) && !e.target.closest('#emoBtn')) p.classList.add('d-none'); });
  $('#gifBtn').addEventListener('click', openGifPicker);
  $('#gifModal').addEventListener('hidden.bs.modal', () => { $('#gifgrid').textContent = ''; });
  $('#gifq').addEventListener('input', e => renderGifGrid(e.target.value));
  $('#search').addEventListener('input', renderInbox);
  $$('.tabs .nav-link').forEach(b => b.addEventListener('click', () => { TAB = b.dataset.tab; $$('.tabs .nav-link').forEach(x => x.classList.toggle('active', x === b)); renderInbox(); }));
  $('#composer').addEventListener('submit', e => {
    e.preventDefault(); const inp = $('#msgInput'), v = inp.value; if (!v.trim() || inp.disabled || !PV3.lengthOk(v)) return;
    if (LISTEN) { inp.value = ''; LISTEN.submit(v); }
    else if (PV3.submitInterject(v)) inp.value = '';
    PV3.counter();
  });
  $('#msgInput').addEventListener('input', () => { bumpPresence(.004); });
  $('#msgInput').closest('.composer').addEventListener('click', e => { if ($('#msgInput').disabled && e.target.id === 'msgInput') toast(L(CONFIG.app.toasts.compose)); });
  document.addEventListener('visibilitychange', () => { requestWake(); if (!RT_OPTS.embed) setPaused(document.hidden); });
}
let wakeLock = null;
async function requestWake() { try { if (!RT_OPTS.embed && 'wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
function idleWatch() {
  const idle = Date.now() - LAST_INPUT;
  if (idle > 4000 && $('#god').classList.contains('d-none') && !RT_OPTS.embed) document.body.classList.add('idle');
  const back = +CONFIG.app.idleReturnMs || 0, home = RT_OPTS.embed ? EMBED.home : CONFIG.app.defaultConv;
  if (back && idle > back && $('#god').classList.contains('d-none') && ACTIVE !== home && convById(home) && !LISTEN) { closeOverlays(); openConv(home); LAST_INPUT = Date.now(); }
}
