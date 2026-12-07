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
