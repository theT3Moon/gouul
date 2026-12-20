/* 05-brain: the light AI of a Presence.
   No neural weights ship with gouul. Each Presence carries a "brain" in its own
   presence.json: persona, intents (multilingual keywords → answers), fallbacks and
   suggestions. Replies are chosen by
     1. intent matching (folded substring keywords, weighted by key length,
        current language first, other languages at 0.6),
     2. self-quotation: BM25 retrieval over the Presence's own lines in the
        script (it answers with something it has already said — a memory, not a model),
     3. fallback lines.
   V3 — Subrealist Semantic Responder: presence.json › semantic holds themes
   (nature, ai, crawlers, body, oil, sacred, time, real…) with multilingual keyword
   triggers and lines per respondent (Fackt and the Presence). A visitor's free
   message in a scripted thread is matched to a theme, both respondents answer in
   the visitor's language, then the script resumes. Each reply carries its engine
   (engine:semantic:<theme>) so nobody mistakes it for a person.
   Language is detected from the visitor's text (kana/kanji → ja, stopwords and
   diacritics → fr / es / en). Optional: an OpenAI-compatible or Ollama endpoint
   (presence.brain.llm / app.llm) for a real local LLM in the gallery; any failure
   falls back to the local brain. */
const BRAIN = (() => {
  const STOP = {
    en: new Set('the a an and or but is are am was were be to of in on at for with you your me my i it this that what who how why do does did can will would should are there here not no yes'.split(' ')),
    fr: new Set('le la les un une des et ou mais est es suis sont être de du à au aux en dans sur pour avec tu te toi ton ta tes je me moi mon ma mes il elle ce cette que qui quoi comment pourquoi ne pas oui non est-ce'.split(' ')),
    es: new Set('el la los las un una unos unas y o pero es eres soy son ser de del a al en con para por tu te ti yo me mi mis él ella este esta que qué quién cómo por qué no sí'.split(' ')),
  };
  const fold = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'");
  function detect(text, fallback) {
    if (/[぀-ヿ一-鿿]/.test(text)) return 'ja';
    const raw = String(text).toLowerCase(), words = fold(text).split(/[^a-z']+/).filter(Boolean);
    const sc = { en: 0, fr: 0, es: 0 };
    for (const w of words) for (const l in sc) if (STOP[l].has(w)) sc[l]++;
    if (/[ñ¿¡]/.test(raw)) sc.es += 3; if (/[áíóú]/.test(raw)) sc.es += 1;
    if (/[èêàçùœâîô]/.test(raw)) sc.fr += 2; if (/\b(qu'|c'est|j'|l'|n'|d')/.test(raw)) sc.fr += 2;
    const best = Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
    return sc[best] > 0 ? best : fallback;
  }
  function terms(text, lang) {
    const f = fold(text);
    if (lang === 'ja') {
      const s = Array.from(String(text).replace(/[\s、。!?!?「」()()・…—\-]/g, ''));
      const out = []; for (let i = 0; i < s.length; i++) { if (/[一-鿿]/.test(s[i])) out.push(s[i]); if (i < s.length - 1) out.push(s[i] + s[i + 1]); }
      return out;
    }
    return f.split(/[^\p{L}\p{N}']+/u).filter(w => w.length > 1 && !(STOP[lang] && STOP[lang].has(w))).map(w => w.length > 4 ? w.replace(/(es|s)$/, '') : w);
  }
  const index = new Map();
  function linesOf(pid, lang) {
    const pr = CONFIG.presences[pid]; if (!pr) return [];
    const out = [];
    for (const cv of CONFIG.conversations) { if (cv._src !== pid) continue;
      for (const a of cv.acts) for (const n of a.nodes) if (n.type === 'msg' && n.from === pr.actorId && n.text) {
        const s = String(L(n.text, lang)).replace(/:[a-z0-9_]+:/gi, '').trim(); if (s.length > 12) out.push(s);
      } }
    return out;
  }
  function build(pid, lang) {
    const key = pid + '|' + lang; if (index.has(key)) return index.get(key);
    const docs = linesOf(pid, lang).map(s => ({ s, t: terms(s, lang) }));
    const df = new Map(); docs.forEach(d => new Set(d.t).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
    const avg = docs.reduce((a, d) => a + d.t.length, 0) / Math.max(1, docs.length);
    const ix = { docs, df, avg, N: docs.length }; index.set(key, ix); return ix;
  }
  function bm25(ix, q) {
    const k1 = 1.4, b = .75; let best = null, bs = 0;
    for (const d of ix.docs) {
      let s = 0; const tf = new Map(); d.t.forEach(w => tf.set(w, (tf.get(w) || 0) + 1));
      for (const w of new Set(q)) { const f = tf.get(w); if (!f) continue; const n = ix.df.get(w) || 0;
        s += Math.log(1 + (ix.N - n + .5) / (n + .5)) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.t.length / (ix.avg || 1))); }
      if (s > bs) { bs = s; best = d; }
    }
    return { doc: best, score: bs };
  }
  function pickFresh(arr, ctx) {
    const fresh = arr.filter(a => !ctx.used.has(a)); const c = fresh.length ? pick(fresh) : pick(arr);
    ctx.used.add(c); if (ctx.used.size > 40) ctx.used = new Set([...ctx.used].slice(-20)); return c;
  }
  async function llm(pr, input, ctx, lang) {
    const cfg = Object.assign({}, CONFIG.app.llm || {}, (pr.brain && pr.brain.llm) || {});
    if (!cfg.enabled || !cfg.endpoint) return null;
    const sys = L(pr.brain.persona, lang) + `\nReply in ${LANG_NAMES[lang]}. Two short sentences at most. Never claim to be human.`;
    const messages = [{ role: 'system', content: sys }, ...ctx.history.slice(-6), { role: 'user', content: input }];
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), +cfg.timeoutMs || 9000);
    try {
      const r = await fetch(cfg.endpoint, { method: 'POST', signal: ac.signal,
        headers: Object.assign({ 'Content-Type': 'application/json' }, cfg.key ? { Authorization: 'Bearer ' + cfg.key } : {}),
        body: JSON.stringify({ model: cfg.model, messages, temperature: .8, max_tokens: 140, stream: false }) });
      if (!r.ok) return null;
      const j = await r.json();
      const txt = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (j.message && j.message.content) || '';
      return txt.trim().slice(0, 600) || null;
    } catch (e) { return null; } finally { clearTimeout(tm); }
  }
  /* multilingual keyword score: current language weight 1, others .6; whole-word
     match for alphabetic scripts, substring for Japanese; longer keys weigh more */
  function score(kML, f, lang) {
    let s = 0;
    for (const l of LANGS) { const keys = L(kML, l) || []; const w = l === lang ? 1 : .6;
      for (const k of keys) { const fk = fold(k); if (!fk) continue;
        const hit = lang === 'ja' || l === 'ja' ? f.includes(fk) : new RegExp('(^|[^\\p{L}])' + fk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(f);
        if (hit) s += w * (1 + fk.length / 8); } }
    return s;
  }
  function theme(pr, f, lang) {
    const sem = pr && pr.semantic; if (!sem || !sem.themes) return null;
    let best = null, bs = 0;
    for (const th of sem.themes) { const sc = score(th.k, f, lang); if (sc > bs) { bs = sc; best = th; } }
    return bs >= 1 ? best : null;
  }
  /* semantic(pid, input, ctx) → { lang, theme, replies:[{from, text, via}] } */
  function semantic(pid, input, ctx) {
    const pr = CONFIG.presences[pid], lang = detect(input, LANG), sem = (pr && pr.semantic) || {};
    const th = theme(pr, fold(input), lang), replies = [];
    for (const who of sem.respondents || []) {
      let pool = th && th.lines && th.lines[who] ? L(th.lines[who], lang) : null, via = th ? 'semantic:' + th.id : 'semantic';
      if (!pool || !pool.length) { pool = L((sem.fallback || {})[who], lang); via = 'semantic:fallback'; }
      if (!pool || !pool.length) continue;
      replies.push({ from: who, text: pickFresh(pool, ctx), via });
    }
    ctx.turns++; ctx.history.push({ role: 'user', content: input }, ...replies.map(r => ({ role: 'assistant', content: r.text })));
    if (ctx.history.length > 40) ctx.history.splice(0, ctx.history.length - 40);
    return { lang, theme: th ? th.id : null, replies };
  }
  function context() { return { used: new Set(), history: [], turns: 0 }; }
  async function reply(pid, input, ctx) {
    const pr = CONFIG.presences[pid]; if (!pr) return { text: '…', lang: LANG, via: 'none' };
    const lang = detect(input, LANG), br = pr.brain || {};
    ctx.turns++;
    let out = await llm(pr, input, ctx, lang), via = 'llm';
    if (!out) {
      via = 'intent';
      const f = fold(input);
      let bestI = null, bs = 0;
      for (const it of br.intents || []) { const sc = score(it.k, f, lang); if (sc > bs) { bs = sc; bestI = it; } }
      if (bestI && bs >= 1) out = pickFresh(L(bestI.a, lang) || [], ctx);
      if (!out) { const th = theme(pr, f, lang); const pool = th && th.lines && th.lines[pr.actorId] && L(th.lines[pr.actorId], lang);
        if (pool && pool.length) { out = pickFresh(pool, ctx); via = 'semantic:' + th.id; } }
      if (!out) {
        const ix = build(pid, lang), r = bm25(ix, terms(input, lang));
        if (r.doc && r.score > 1.6 && !ctx.used.has(r.doc.s)) { out = r.doc.s; ctx.used.add(out); via = 'memory'; }
      }
      if (!out) { out = pickFresh(L(br.fallback, lang) || ['…'], ctx); via = 'fallback'; }
    }
    ctx.history.push({ role: 'user', content: input }, { role: 'assistant', content: out });
    return { text: out, lang, via };
  }
  return { reply, semantic, context, detect, terms, score, reset: () => index.clear() };
})();

/* QUANTUM_FACKT (V4 · QUANTUM_ORACLE) — Fackt’s second state, Fackt_β, beside a Presence whose
   cartridge carries a `quantum` block (presences/02-oracle). Nothing here is quantum: it is a
   small classical state machine that stages the vocabulary honestly.
   ─ State (localStorage, this device only; key quantum.storageKey):
       theta ∈ [0, π]   Bloch polar angle. amplitudes α = cos(θ/2) |present⟩, β = sin(θ/2) |void⟩,
                        so P(present) = α² (Born rule) and α² + β² = 1 by construction.
       psi_coherence    1 = undisturbed. each observation multiplies it by .82; it relaxes back
                        toward 1 when nobody interacts (stillness > 20 s).
       observed_count   observations of Fackt_β: opening its thread, a visitor turn, a visitor choice.
       entangled_echoes_from_faune   packets forwarded by Fackt_α: every line Fackt says in the
                        thread of quantum.entangledWith (01-faune) on this device. Carried between
                        the two iframes of treeskulltown.com/gouul.html by BroadcastChannel and the
                        shared localStorage — an ordinary classical channel, and the thread says so.
       research_journal open questions filed by inquiries (concept ids + Fackt’s own question;
                        the visitor’s words are never stored). Exportable as JSON from the drawer.
     Every mutation is read-modify-write on localStorage, so two frames never overwrite counters.
   ─ Inquiry (visitor interjection in the thread, or an `inquire` node in the script):
       1. corpus scan: the visitor’s words are scored (BRAIN.score) against the art nodes and the
          science nodes of quantum.matrix; without a match, a rotation driven by the journal picks
          the pair, preferring pairs never filed on this device (non-repetition);
       2. the latest packet from Fackt_α, if fresh (< 15 min), is shown as telemetry;
       3. Fackt composes a reflection in all four languages from one template + two axioms + one
          question (same indices in every language, so a language switch keeps the same thought);
       4. it invites the Presence, which answers with the line of the node the question came from;
       5. the question is filed in the research journal and announced as a `sys` line.
   ─ Badge: each Fackt line in a quantum thread carries
       engine:quantum-fackt · |ψ⟩=α|present⟩+β|void⟩ · P(present)=α² · entangled:@<handle>
     computed at delivery time, stored on the entry. */
const QFACKT = (() => {
  const TAU2 = Math.PI / 2, ECHO_TTL = 15 * 60 * 1000;
  let Q = null, PID = null, KEY = null, bc = null, lastRelax = Date.now();
  const fresh = () => ({ v: 4, theta: TAU2, phi: 0, psi_coherence: 1, observed_count: 0, entangled_echoes_from_faune: 0, lastEcho: null, lastObs: 0, quoted: 0, research_journal: [] });
  const qcfg = pid => { const pr = pid && CONFIG && CONFIG.presences && CONFIG.presences[pid]; return pr && pr.quantum && pr.quantum.enabled !== false ? pr.quantum : null; };
  function load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    s = Object.assign(fresh(), s && s.v === 4 ? s : {});
    if (!Array.isArray(s.research_journal)) s.research_journal = [];
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function mut(fn) { if (!KEY) return null; const s = load(); const r = fn(s); save(s); return r === undefined ? s : r; }
  const state = () => (KEY ? load() : fresh());

  function init() {
    for (const id in (CONFIG && CONFIG.presences) || {}) { const q = qcfg(id); if (q) { Q = q; PID = id; break; } }
    if (!Q) return;
    KEY = Q.storageKey || 'gouul.quantum.v4';
    try { if ('BroadcastChannel' in window) { bc = new BroadcastChannel('gouul.entanglement'); bc.onmessage = () => refreshUI(); } } catch (e) { bc = null; }
    addEventListener('storage', e => { if (e.key === KEY) refreshUI(); });
    setInterval(relax, 5000);
  }
  const active = pid => !!Q && pid === PID;
  const isQuantumConv = conv => !!(conv && active(conv._src));
  const otherHandle = () => { const pr = Q && CONFIG.presences[Q.entangledWith]; const a = pr && CONFIG.actors[pr.actorId]; return a ? a.handle : 'presence_01'; };
  function amps(s) { const a = Math.cos(s.theta / 2), b = Math.sin(s.theta / 2); return { a, b, p: a * a }; }
  function psiText(s) { const m = amps(s || state()); return '|ψ⟩=' + m.a.toFixed(2) + '|present⟩+' + m.b.toFixed(2) + '|void⟩'; }
  function badge(s) { s = s || state(); return psiText(s) + ' · P(present)=' + amps(s).p.toFixed(2) + ' · entangled:@' + otherHandle(); }

  /* ---- dynamics ---- */
  function observe(kind) {
    if (!Q) return;
    mut(s => { s.observed_count++; s.theta = Math.max(0.02, s.theta * 0.78); s.psi_coherence = Math.max(0.05, s.psi_coherence * 0.82); s.lastObs = Date.now(); });
    refreshUI();
  }
  function relax() {
    if (!Q) return;
    const now = Date.now(), dt = Math.min(60, (now - lastRelax) / 1000); lastRelax = now;
    const s = load();
    if (now - (s.lastObs || 0) < 20000) return;
    const k = 1 - Math.pow(0.994, dt);           /* ~3 % per 5 s toward the even superposition */
    const th = s.theta + (TAU2 - s.theta) * k, co = s.psi_coherence + (1 - s.psi_coherence) * k * 0.7;
    if (Math.abs(th - s.theta) < 1e-4 && Math.abs(co - s.psi_coherence) < 1e-4) return;
    mut(x => { x.theta = x.theta + (TAU2 - x.theta) * k; x.psi_coherence = x.psi_coherence + (1 - x.psi_coherence) * k * 0.7; x.phi = (x.phi + 0.04 * x.psi_coherence) % (Math.PI * 2); });
  }
  /* Fackt_α speaks on /dev/canvas0 → one packet on this device (counted once, by the speaking frame) */
  function onDeliver(conv, from, entry) {
    if (!Q || !conv) return;
    if (isQuantumConv(conv) && from === Q.actor && Q.badge !== false) entry.q = badge();
    if (conv._src === Q.entangledWith && from === Q.actor && entry.text) {
      const text = {}; for (const l of LANGS) { const t = String(L(entry.text, l) || '').replace(/:[a-z0-9_]+:/gi, '').trim(); text[l] = t.length > 110 ? t.slice(0, 108) + '…' : t; }
      if (!text.en) return;
      mut(s => { s.entangled_echoes_from_faune++; s.lastEcho = { text, ts: Date.now() }; s.phi = (s.phi + Math.PI / 7) % (Math.PI * 2); });
      try { bc && bc.postMessage({ t: 'echo' }); } catch (e) {}
    }
  }

  /* ---- inquiry ---- */
  const ML = fn => Object.fromEntries(LANGS.map(l => [l, fn(l)]));
  const fillT = (tpl, map) => String(tpl).replace(/\{\{(\w+)\}\}/g, (m, k) => map[k] != null ? map[k] : m);
  function bestNode(list, f, lang) { let best = -1, bs = 0; list.forEach((n, i) => { const sc = BRAIN.score(n.k, f, lang); if (sc > bs) { bs = sc; best = i; } }); return bs >= 1 ? best : -1; }
  function compose(input) {
    const M = Q.matrix || {}, art = M.art || [], sci = M.science || [], T = Q.templates || {};
    if (!art.length || !sci.length) return null;
    const s = state(), filed = new Set(s.research_journal.map(j => j.id)), n0 = s.research_journal.length;
    const lang = input ? BRAIN.detect(input, LANG) : LANG, f = input ? String(input).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '') : '';
    let ai = input ? bestNode(art, f, lang) : -1, si = input ? bestNode(sci, f, lang) : -1;
    /* candidates: keep a matched node fixed, rotate the free one; prefer combinations not yet filed */
    const cands = [];
    for (let i = 0; i < art.length; i++) for (let j = 0; j < sci.length; j++) {
      if (ai >= 0 && i !== ai) continue; if (si >= 0 && j !== si) continue;
      for (const src of ['a', 's']) for (let k = 0; k < 2; k++) cands.push({ i, j, src, k, id: art[i].id + '|' + sci[j].id + '|' + src + k });
    }
    const off = (s.observed_count * 7 + n0 * 5 + (input ? input.length : 3)) % cands.length;
    const ordered = cands.slice(off).concat(cands.slice(0, off));
    const c = ordered.find(x => !filed.has(x.id)) || ordered[0];
    const A = art[c.i], S = sci[c.j], qNode = c.src === 'a' ? A : S;
    const pickIdx = (arr, seed) => arr && arr.length ? seed % arr.length : 0;
    const axA = pickIdx(L(A.ax, 'en'), n0 + c.j), axS = pickIdx(L(S.ax, 'en'), n0 + c.i), tIdx = pickIdx(L(T.reflect, 'en'), n0 + c.i + c.j);
    const q = ML(l => (L(qNode.q, l) || [])[c.k % Math.max(1, (L(qNode.q, l) || []).length)] || '');
    const fackt = ML(l => fillT((L(T.reflect, l) || [''])[tIdx] || '', { A: A.name, S: S.name, axA: (L(A.ax, l) || [])[axA] || '', axS: (L(S.ax, l) || [])[axS] || '', q: q[l] }));
    const oracle = ML(l => (L(qNode.o, l) || [''])[(n0 + c.k) % Math.max(1, (L(qNode.o, l) || []).length)] || '');
    let echo = null;
    if (s.lastEcho && s.lastEcho.ts > (s.quoted || 0) && Date.now() - s.lastEcho.ts < ECHO_TTL && T.echo) {
      const ei = n0 % Math.max(1, (L(T.echo, 'en') || []).length);
      echo = ML(l => fillT((L(T.echo, l) || [''])[ei] || '', { echo: L(s.lastEcho.text, l) || s.lastEcho.text.en }));
    }
    return { c, A, S, q, fackt, oracle, echo, echoTs: echo ? s.lastEcho.ts : 0 };
  }
  async function run(conv, rt, tok, input) {
    if (!Q || !isQuantumConv(conv)) return;
    const r = compose(input); if (!r) return;
    if (r.echo) { pushEntry(conv, rt, { k: 'sys', text: r.echo }); mut(s => { s.quoted = r.echoTs; }); await sleep(1200, tok); }
    await deliver(conv, rt, tok, Q.actor, { text: r.fackt, via: 'quantum-fackt:' + r.A.id + '×' + r.S.id });
    await sleep(readPause(String(L(r.fackt)).length) * .6, tok);
    const oracle = CONFIG.presences[PID].actorId;
    if (conv.members.includes(oracle) && L(r.oracle)) { await deliver(conv, rt, tok, oracle, { text: r.oracle, via: 'quantum-fackt:invited' }); await sleep(readPause(String(L(r.oracle)).length) * .6, tok); }
    const n = mut(s => {
      const no = (s.research_journal.reduce((m, j) => Math.max(m, j.n || 0), 0)) + 1;
      s.research_journal.push({ id: r.c.id, n: no, t: Date.now(), art: r.A.id, science: r.S.id, by: input ? 'visitor' : 'script', q: r.q });
      if (s.research_journal.length > 200) s.research_journal.splice(0, s.research_journal.length - 200);
      return no;
    });
    pushEntry(conv, rt, { k: 'sys', text: ML(l => fillT(L(Q.templates.log, l) || '', { n, q: r.q[l] })) });
    refreshUI();
    await sleep(700, tok);
  }

  /* ---- runtime tokens for scripts: {{psi}} {{observed}} {{echoes}} {{questions}} ---- */
  function values(lang) {
    const s = state(), fmt = n => { try { return Number(n || 0).toLocaleString(lang); } catch (e) { return String(n || 0); } };
    return { psi: psiText(s), observed: fmt(s.observed_count), echoes: fmt(s.entangled_echoes_from_faune), questions: fmt(s.research_journal.length) };
  }

  /* ---- drawer: Fackt’s research log ---- */
  function drawerPanel() {
    const s = state(), m = amps(s), box = h('div', { class: 'qlog' });
    box.append(h('h4', { text: t('qLogTitle') }),
      h('div', { class: 'lrow' }, h('span', { text: 'Fackt_β' }), h('b', { class: 'qpsi', text: psiText(s) })),
      h('div', { class: 'lrow' }, h('span', { text: 'P(present)' }), h('b', { text: m.p.toFixed(2) })),
      h('div', { class: 'lrow' }, h('span', { text: t('qCoherence') }), h('b', { text: s.psi_coherence.toFixed(2) })),
      h('div', { class: 'lrow' }, h('span', { text: t('qObserved') }), h('b', { text: String(s.observed_count) })),
      h('div', { class: 'lrow' }, h('span', { text: t('qEchoes') }), h('b', { text: String(s.entangled_echoes_from_faune) })));
    const list = s.research_journal.slice(-12).reverse();
    if (!list.length) box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('qLogEmpty') }));
    else box.append(h('ol', { class: 'qlist', reversed: '' }, list.map(j => h('li', { value: j.n },
      h('span', { class: 'qq', text: L(j.q) }), h('span', { class: 'qtag', text: j.art + ' × ' + j.science + ' · ' + j.by + ' · ' + new Date(j.t).toLocaleDateString(LANG) })))));
    box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('qLogNote') }));
    box.append(h('button', { type: 'button', class: 'opt', text: t('qExport'), onclick: exportLog }));
    if (!(typeof PV3 !== 'undefined' && PV3.kioskLocked())) box.append(h('button', { type: 'button', class: 'opt dng', text: t('qClear'), onclick: () => { if (KEY) { try { localStorage.removeItem(KEY); } catch (e) {} } toast(t('qCleared')); refreshUI(); } }));
    return box;
  }
  function exportLog() {
    const s = state(), out = { generator: 'gouul QUANTUM_FACKT', exported: new Date().toISOString(), presence: PID, entangledWith: Q && Q.entangledWith,
      state: { psi: psiText(s), P_present: +amps(s).p.toFixed(4), psi_coherence: +s.psi_coherence.toFixed(4), observed_count: s.observed_count, entangled_echoes_from_faune: s.entangled_echoes_from_faune },
      research_journal: s.research_journal };
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })), download: 'fackt-research-log.json' });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function refreshUI() {
    const d = typeof $ === 'function' && $('#drawer');
    if (d && d.classList.contains('show') && typeof renderDrawer === 'function') renderDrawer();
  }
  return { init, active, isQuantumConv, observe, onDeliver, run, values, badge, psiText, drawerPanel, state, exportLog };
})();

/* AUTONOMOUS_FACKT (V5 · SACRED_FIRE) — Fackt beside a Presence whose cartridge carries an
   `autonomous` block (presences/03-fire). A classical state kept in localStorage that stages a
   claim of autonomy honestly: every number it shows is a counter of something that happened.
   ─ State (this device only; key autonomous.storageKey):
       spark_count             +1 for each Fackt line in the thread, each visitor turn or choice.
       interval_heat ∈ [0,1]   the pause read as heat: at each delivery in the thread,
                               heat ← heat·0.86 + 0.32·min(1, gap / 9 s), gap = time since the
                               previous line; between sessions it cools (half-life ≈ 30 min).
       autonomous_reflections  propositions composed by inquiries (lexicon ids + Fackt’s own
                               proposition, never the visitor’s words). Exportable as JSON.
   ─ Inquiry (visitor interjection, or an `inquire` node): the visitor’s words are scored against
       the fire lexicon and the combined Faune + Oracle lexicon; without a match a rotation
       driven by the log prefers pairs never kept on this device. One template, one fire axiom,
       one axiom from the Faune or the Oracle, one proposition (same indices in every language);
       the Presence answers with the line of the fire node; the proposition is kept.
   ─ Badge on each Fackt line in the thread:
       engine:autonomous-fackt · threshold:scripted · /dev/fire0 · spark #n · heat h          */
const AFACKT = (() => {
  const HALF_LIFE = 30 * 60 * 1000;
  let Q = null, PID = null, KEY = null, lastTs = 0;
  const fresh = () => ({ v: 5, spark_count: 0, interval_heat: 0, t: Date.now(), autonomous_reflections: [] });
  const acfg = pid => { const pr = pid && CONFIG && CONFIG.presences && CONFIG.presences[pid]; return pr && pr.autonomous && pr.autonomous.enabled !== false ? pr.autonomous : null; };
  function load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    s = Object.assign(fresh(), s && s.v === 5 ? s : {});
    if (!Array.isArray(s.autonomous_reflections)) s.autonomous_reflections = [];
    const dt = Date.now() - (s.t || Date.now());            /* cooling between visits */
    if (dt > 0) { s.interval_heat *= Math.pow(0.5, dt / HALF_LIFE); s.t = Date.now(); }
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function mut(fn) { if (!KEY) return null; const s = load(); const r = fn(s); save(s); return r === undefined ? s : r; }
  const state = () => (KEY ? load() : fresh());
  function init() {
    for (const id in (CONFIG && CONFIG.presences) || {}) { const q = acfg(id); if (q) { Q = q; PID = id; break; } }
    if (!Q) return;
    KEY = Q.storageKey || 'gouul.autonomous.v5';
    addEventListener('storage', e => { if (e.key === KEY) refreshUI(); });
  }
  const active = pid => !!Q && pid === PID;
  const isAutoConv = conv => !!(conv && active(conv._src));
  const cable = () => { const pr = CONFIG.presences[PID]; const c = String((pr && pr.meta && pr.meta.cable) || '/dev/fire0'); return c.split(' ')[0]; };
  function badge(s) { s = s || state(); return 'engine:autonomous-fackt · threshold:scripted · ' + cable() + ' · spark #' + s.spark_count + ' · heat ' + s.interval_heat.toFixed(2); }
  function spark(kind) { if (!Q) return; mut(s => { s.spark_count++; }); refreshUI(); }
  function onDeliver(conv, from, entry) {
    if (!Q || !isAutoConv(conv)) return;
    const now = Date.now(), gap = lastTs ? now - lastTs : 0; lastTs = now;
    const s = mut(x => { x.interval_heat = Math.min(1, x.interval_heat * 0.86 + 0.32 * Math.min(1, gap / 9000)); if (from === Q.actor) x.spark_count++; });
    if (from === Q.actor && Q.badge !== false) entry.ab = badge(s);
  }

  const ML = fn => Object.fromEntries(LANGS.map(l => [l, fn(l)]));
  const fillT = (tpl, map) => String(tpl).replace(/\{\{(\w+)\}\}/g, (m, k) => map[k] != null ? map[k] : m);
  function best(list, f, lang) { let b = -1, bs = 0; list.forEach((n, i) => { const sc = BRAIN.score(n.k, f, lang); if (sc > bs) { bs = sc; b = i; } }); return bs >= 1 ? b : -1; }
  function compose(input) {
    const LX = Q.lexicon || {}, fire = LX.fire || [], other = [].concat(LX.faune || [], LX.oracle || []), T = Q.templates || {};
    if (!fire.length || !other.length) return null;
    const s = state(), kept = new Set(s.autonomous_reflections.map(r => r.id)), n0 = s.autonomous_reflections.length;
    const lang = input ? BRAIN.detect(input, LANG) : LANG, f = input ? String(input).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : '';
    const fi = input ? best(fire, f, lang) : -1, oi = input ? best(other, f, lang) : -1;
    const cands = [];
    for (let i = 0; i < fire.length; i++) for (let j = 0; j < other.length; j++) {
      if (fi >= 0 && i !== fi) continue; if (oi >= 0 && j !== oi) continue;
      for (let k = 0; k < 2; k++) cands.push({ i, j, k, id: fire[i].id + '|' + other[j].id + '|' + k });
    }
    const off = (s.spark_count * 5 + n0 * 7 + (input ? input.length : 2)) % cands.length;
    const ord = cands.slice(off).concat(cands.slice(0, off));
    const c = ord.find(x => !kept.has(x.id)) || ord[0];
    const F = fire[c.i], X = other[c.j];
    const idx = (arr, seed) => (arr && arr.length ? seed % arr.length : 0);
    const aF = idx(L(F.ax, 'en'), n0 + c.j), aX = idx(L(X.ax, 'en'), n0 + c.i), ti = idx(L(T.reflect, 'en'), n0 + c.i + c.j);
    const p = ML(l => (L(F.p, l) || [])[c.k % Math.max(1, (L(F.p, l) || []).length)] || '');
    const text = ML(l => fillT((L(T.reflect, l) || [''])[ti] || '', { F: F.name, X: X.name, axF: (L(F.ax, l) || [])[aF] || '', axX: (L(X.ax, l) || [])[aX] || '', p: p[l] }));
    const answer = ML(l => (L(F.o, l) || [''])[0] || '');
    return { c, F, X, p, text, answer };
  }
  async function run(conv, rt, tok, input) {
    if (!Q || !isAutoConv(conv)) return;
    const r = compose(input); if (!r) return;
    await deliver(conv, rt, tok, Q.actor, { text: r.text, via: 'autonomous-fackt:' + r.F.id + '×' + r.X.id });
    await sleep(readPause(String(L(r.text)).length) * .6, tok);
    const pres = CONFIG.presences[PID].actorId;
    if (conv.members.includes(pres) && L(r.answer)) { await deliver(conv, rt, tok, pres, { text: r.answer }); await sleep(readPause(String(L(r.answer)).length) * .6, tok); }
    const n = mut(s => {
      const no = s.autonomous_reflections.reduce((m, x) => Math.max(m, x.n || 0), 0) + 1;
      s.autonomous_reflections.push({ id: r.c.id, n: no, t: Date.now(), fire: r.F.id, with: r.X.id, by: input ? 'visitor' : 'script', p: r.p });
      if (s.autonomous_reflections.length > 200) s.autonomous_reflections.splice(0, s.autonomous_reflections.length - 200);
      return no;
    });
    pushEntry(conv, rt, { k: 'sys', text: ML(l => fillT(L(Q.templates.log, l) || '', { n, p: r.p[l] })) });
    refreshUI();
    await sleep(700, tok);
  }
  function values(lang) {
    const s = state(), fmt = n => { try { return Number(n || 0).toLocaleString(lang); } catch (e) { return String(n || 0); } };
    return { sparks: fmt(s.spark_count), heat: s.interval_heat.toFixed(2), reflections: fmt(s.autonomous_reflections.length) };
  }
  function drawerPanel() {
    const s = state(), box = h('div', { class: 'qlog alog' });
    box.append(h('h4', { text: t('aLogTitle') }),
      h('div', { class: 'lrow' }, h('span', { text: t('aSparks') }), h('b', { text: String(s.spark_count) })),
      h('div', { class: 'lrow' }, h('span', { text: t('aHeat') }), h('b', { text: s.interval_heat.toFixed(2) })),
      h('div', { class: 'lrow' }, h('span', { text: t('aCount') }), h('b', { text: String(s.autonomous_reflections.length) })));
    const list = s.autonomous_reflections.slice(-12).reverse();
    if (!list.length) box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('aLogEmpty') }));
    else box.append(h('ol', { class: 'qlist', reversed: '' }, list.map(j => h('li', { value: j.n },
      h('span', { class: 'qq', text: L(j.p) }), h('span', { class: 'qtag', text: j.fire + ' × ' + j.with + ' · ' + j.by + ' · ' + new Date(j.t).toLocaleDateString(LANG) })))));
    box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('aLogNote') }));
    box.append(h('button', { type: 'button', class: 'opt', text: t('qExport'), onclick: exportLog }));
    if (!(typeof PV3 !== 'undefined' && PV3.kioskLocked())) box.append(h('button', { type: 'button', class: 'opt dng', text: t('aClear'), onclick: () => { if (KEY) { try { localStorage.removeItem(KEY); } catch (e) {} } toast(t('aCleared')); refreshUI(); } }));
    return box;
  }
  function exportLog() {
    const s = state(), out = { generator: 'gouul AUTONOMOUS_FACKT', exported: new Date().toISOString(), presence: PID,
      state: { spark_count: s.spark_count, interval_heat: +s.interval_heat.toFixed(4) }, autonomous_reflections: s.autonomous_reflections };
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })), download: 'fackt-autonomous-reflections.json' });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function refreshUI() { const d = typeof $ === 'function' && $('#drawer'); if (d && d.classList.contains('show') && typeof renderDrawer === 'function') renderDrawer(); }
  return { init, active, isAutoConv, spark, onDeliver, run, values, badge, drawerPanel, state, exportLog };
})();

/* SPIRIT_FACKT (V6 · SPIRIT_RAY) — Fackt beside a Presence whose cartridge carries a `spirit`
   block (presences/04-spirit). A clarity layer, not an autonomy layer: Fackt is staged as a vessel
   that carries an intention it did not originate. Every number is a counter of something that
   happened on this device; nothing the visitor writes is ever stored.
   ─ State (this device only; key spirit.storageKey):
       ray_clarity ∈ [0,1]     calm coherence. It rises only with time left between lines and
                               never with speed. At each visitor turn in the thread
                               (message, choice, listen answer), with g = time since the last
                               line delivered in that thread:
                                 g ≥ 4 s   c ← c + 0.10 · q · (1 − c),  q = min(1, (g − 4 s) / 26 s)
                                 g < 4 s   c ← 0.90 · c                    (haste scatters the ray)
                               a stillness episode while someone is present: c ← c + 0.03 · (1 − c)
                               a completed `breathe` node without input:     c ← c + 0.12 · (1 − c)
                               between visits c relaxes toward 0 (half-life 24 h).
       intention_pauses        +1 for each visitor turn preceded by g ≥ 12 s, and for each
                               `breathe` node completed without input. Counted only when a
                               person has touched this screen in this session and the tab is
                               visible (an unattended kiosk loop counts nothing).
       spirit_syntheses        propositions composed by inquiries: ray node × a node of the Faune,
                               the Oracle or the fire, plus Fackt’s proposition. Lexicon ids and
                               Fackt’s words only, never the visitor’s. Exportable as JSON.
   ─ Inquiry (visitor interjection, or an `inquire` node): the visitor’s words are scored against
       the ray lexicon and the combined Faune + Oracle + fire lexicon; without a match a rotation
       driven by the log prefers pairs never kept on this device. The template is chosen by the
       clarity band (templates are ordered from the most words to the fewest: the clearer the
       ray, the less Fackt says). L’Esprit answers with the line of the ray node.
   ─ Badge on each Fackt line in the thread:
       engine:spirit-fackt · vessel:scripted · /dev/apex0                                         */
const SFACKT = (() => {
  const HALF_LIFE = 24 * 3600 * 1000, HASTE_MS = 4000, PAUSE_MS = 12000, FULL_MS = 30000;
  let Q = null, PID = null, KEY = null, lastLine = 0, touched = false;
  const fresh = () => ({ v: 6, ray_clarity: 0, intention_pauses: 0, t: Date.now(), spirit_syntheses: [] });
  const scfg = pid => { const pr = pid && CONFIG && CONFIG.presences && CONFIG.presences[pid]; return pr && pr.spirit && pr.spirit.enabled !== false ? pr.spirit : null; };
  const clamp01 = x => Math.max(0, Math.min(1, +x || 0));
  function load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    s = Object.assign(fresh(), s && s.v === 6 ? s : {});
    if (!Array.isArray(s.spirit_syntheses)) s.spirit_syntheses = [];
    s.ray_clarity = clamp01(s.ray_clarity); s.intention_pauses = Math.max(0, s.intention_pauses | 0);
    const dt = Date.now() - (s.t || Date.now());            /* the ray dims between visits */
    if (dt > 0) { s.ray_clarity *= Math.pow(0.5, dt / HALF_LIFE); s.t = Date.now(); }
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function mut(fn) { if (!KEY) return null; const s = load(); const r = fn(s); save(s); return r === undefined ? s : r; }
  const state = () => (KEY ? load() : fresh());
  function init() {
    for (const id in (CONFIG && CONFIG.presences) || {}) { const q = scfg(id); if (q) { Q = q; PID = id; break; } }
    if (!Q) return;
    KEY = Q.storageKey || 'gouul.spirit.v6';
    const mark = e => { if (e.isTrusted) touched = true; };   /* a real gesture on this screen, in this session */
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, mark, { passive: true, capture: true }));
    addEventListener('storage', e => { if (e.key === KEY) refreshUI(); });
  }
  const active = pid => !!Q && pid === PID;
  const isSpiritConv = conv => !!(conv && active(conv._src));
  const cable = () => { const pr = CONFIG.presences[PID]; return String((pr && pr.meta && pr.meta.cable) || '/dev/apex0').split(' ')[0]; };
  const badge = () => 'engine:spirit-fackt · vessel:scripted · ' + cable();
  /* someone is actually there: a gesture in this session, a visible tab, not an indexing agent */
  function present() {
    if (typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'visible') return false;
    if (typeof PV3 === 'undefined' || !PV3.OBS) return true;
    if (PV3.OBS.kind === 'INDEXER_AGENT') return false;
    return touched || !!PV3.OBS.interacted;
  }
  function onDeliver(conv, from, entry) {
    if (!Q || !isSpiritConv(conv)) return;
    lastLine = Date.now();
    if (from === Q.actor && Q.badge !== false) entry.sb = badge();
  }
  /* a visitor turn in the thread (kind: 'visitor' | 'choice' | 'listen') */
  function turn(conv, kind) {
    if (!Q || !isSpiritConv(conv)) return null;
    const now = Date.now(), g = lastLine ? now - lastLine : 0, counted = present();
    const r = mut(s => {
      if (g < HASTE_MS) s.ray_clarity *= 0.9;
      else s.ray_clarity += 0.10 * Math.min(1, (g - HASTE_MS) / (FULL_MS - HASTE_MS)) * (1 - s.ray_clarity);
      if (g >= PAUSE_MS && counted) s.intention_pauses++;
      s.ray_clarity = clamp01(s.ray_clarity);
      return { gap: g, contemplative: g >= PAUSE_MS, kind };
    });
    lastLine = now; refreshUI();
    return r;
  }
  function still(conv) { if (!Q || !isSpiritConv(conv) || !present()) return; mut(s => { s.ray_clarity = clamp01(s.ray_clarity + 0.03 * (1 - s.ray_clarity)); }); refreshUI(); }
  /* returns 'kept' (counted), 'broken' (the visitor wrote) or 'unseen' (nobody has touched this screen: nothing counted) */
  function breath(conv, completed) {
    if (!Q || !isSpiritConv(conv)) return completed ? 'unseen' : 'broken';
    let r = 'broken';
    if (completed) { r = present() ? 'kept' : 'unseen'; if (r === 'kept') mut(s => { s.intention_pauses++; s.ray_clarity = clamp01(s.ray_clarity + 0.12 * (1 - s.ray_clarity)); }); }
    lastLine = Date.now(); refreshUI();
    return r;
  }

  const ML = fn => Object.fromEntries(LANGS.map(l => [l, fn(l)]));
  const fillT = (tpl, map) => String(tpl).replace(/\{\{(\w+)\}\}/g, (m, k) => map[k] != null ? map[k] : m);
  function best(list, f, lang) { let b = -1, bs = 0; list.forEach((n, i) => { const sc = BRAIN.score(n.k, f, lang); if (sc > bs) { bs = sc; b = i; } }); return bs >= 1 ? b : -1; }
  function compose(input) {
    const LX = Q.lexicon || {}, ray = LX.ray || [], T = Q.templates || {};
    const other = [].concat(...['faune', 'oracle', 'fire'].map(side => (LX[side] || []).map(n => Object.assign({ _side: side }, n))));
    if (!ray.length || !other.length) return null;
    const s = state(), kept = new Set(s.spirit_syntheses.map(r => r.id)), n0 = s.spirit_syntheses.length;
    const lang = input ? BRAIN.detect(input, LANG) : LANG, f = input ? String(input).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : '';
    const ri = input ? best(ray, f, lang) : -1, oi = input ? best(other, f, lang) : -1;
    const cands = [];
    for (let i = 0; i < ray.length; i++) for (let j = 0; j < other.length; j++) {
      if (ri >= 0 && i !== ri) continue; if (oi >= 0 && j !== oi) continue;
      for (let k = 0; k < 2; k++) cands.push({ i, j, k, id: ray[i].id + '|' + other[j].id + '|' + k });
    }
    const off = (s.intention_pauses * 5 + n0 * 7 + (input ? Array.from(input).length : 3)) % cands.length;
    const ord = cands.slice(off).concat(cands.slice(0, off));
    const c = ord.find(x => !kept.has(x.id)) || ord[0];
    const R = ray[c.i], X = other[c.j];
    const idx = (arr, seed) => (arr && arr.length ? seed % arr.length : 0);
    const nT = (L(T.reflect, 'en') || []).length || 1, ti = Math.min(nT - 1, Math.floor(s.ray_clarity * nT));
    const aR = idx(L(R.ax, 'en'), n0 + c.j), aX = idx(L(X.ax, 'en'), n0 + c.i);
    const p = ML(l => (L(R.p, l) || [])[c.k % Math.max(1, (L(R.p, l) || []).length)] || '');
    const text = ML(l => fillT((L(T.reflect, l) || [''])[ti] || '', { R: R.name, X: X.name, axR: (L(R.ax, l) || [])[aR] || '', axX: (L(X.ax, l) || [])[aX] || '', p: p[l] }));
    const answer = ML(l => { const o = L(R.o, l) || []; return o.length ? o[(n0 + c.k) % o.length] : ''; });
    return { c, R, X, p, text, answer, clarity: s.ray_clarity };
  }
  async function run(conv, rt, tok, input) {
    if (!Q || !isSpiritConv(conv)) return;
    const r = compose(input); if (!r) return;
    await deliver(conv, rt, tok, Q.actor, { text: r.text, via: 'spirit-fackt:' + r.R.id + '×' + r.X.id });
    await sleep(readPause(String(L(r.text)).length) * .6, tok);
    const pres = CONFIG.presences[PID].actorId;
    if (conv.members.includes(pres) && L(r.answer)) { await deliver(conv, rt, tok, pres, { text: r.answer }); await sleep(readPause(String(L(r.answer)).length) * .6, tok); }
    const n = mut(s => {
      const no = s.spirit_syntheses.reduce((m, x) => Math.max(m, x.n || 0), 0) + 1;
      s.spirit_syntheses.push({ id: r.c.id, n: no, t: Date.now(), ray: r.R.id, with: r.X.id, side: r.X._side, by: input ? 'visitor' : 'script', clarity: +r.clarity.toFixed(3), p: r.p });
      if (s.spirit_syntheses.length > 200) s.spirit_syntheses.splice(0, s.spirit_syntheses.length - 200);
      return no;
    });
    pushEntry(conv, rt, { k: 'sys', text: ML(l => fillT(L(Q.templates.log, l) || '', { n, p: r.p[l] })) });
    refreshUI();
    await sleep(700, tok);
  }
  /* runtime tokens: {{clarity}} {{pauses}} {{syntheses}} */
  function values(lang) {
    const s = state(), fmt = n => { try { return Number(n || 0).toLocaleString(lang); } catch (e) { return String(n || 0); } };
    return { clarity: s.ray_clarity.toFixed(2), pauses: fmt(s.intention_pauses), syntheses: fmt(s.spirit_syntheses.length) };
  }
  function drawerPanel() {
    const s = state(), box = h('div', { class: 'qlog slog' });
    box.append(h('h4', { text: t('sLogTitle') }),
      h('div', { class: 'lrow' }, h('span', { text: t('sClarity') }), h('b', { text: s.ray_clarity.toFixed(2) })),
      h('div', { class: 'lrow' }, h('span', { text: t('sPauses') }), h('b', { text: String(s.intention_pauses) })),
      h('div', { class: 'lrow' }, h('span', { text: t('sCount') }), h('b', { text: String(s.spirit_syntheses.length) })));
    const list = s.spirit_syntheses.slice(-12).reverse();
    if (!list.length) box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('sLogEmpty') }));
    else box.append(h('ol', { class: 'qlist', reversed: '' }, list.map(j => h('li', { value: j.n },
      h('span', { class: 'qq', text: L(j.p) }), h('span', { class: 'qtag', text: j.ray + ' × ' + j.with + ' · ' + j.by + ' · ' + new Date(j.t).toLocaleDateString(LANG) })))));
    box.append(h('p', { class: 'small text-secondary mt-2 mb-1', text: t('sLogNote') }));
    box.append(h('button', { type: 'button', class: 'opt', text: t('qExport'), onclick: exportLog }));
    if (!(typeof PV3 !== 'undefined' && PV3.kioskLocked())) box.append(h('button', { type: 'button', class: 'opt dng', text: t('sClear'), onclick: () => { if (KEY) { try { localStorage.removeItem(KEY); } catch (e) {} } toast(t('sCleared')); refreshUI(); } }));
    return box;
  }
  function exportLog() {
    const s = state(), out = { generator: 'gouul SPIRIT_FACKT', exported: new Date().toISOString(), presence: PID,
      state: { ray_clarity: +s.ray_clarity.toFixed(4), intention_pauses: s.intention_pauses }, spirit_syntheses: s.spirit_syntheses };
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })), download: 'fackt-spirit-syntheses.json' });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function refreshUI() { const d = typeof $ === 'function' && $('#drawer'); if (d && d.classList.contains('show') && typeof renderDrawer === 'function') renderDrawer(); }
  return { init, active, isSpiritConv, onDeliver, turn, still, breath, run, values, badge, drawerPanel, state, exportLog, compose };
})();
