/* 08b-presence: the V3 PRESENCE layer.
   ─ OBSERVER_SIGNATURE  who is in front of the thread: HUMAN_OBSERVER // PASSIVE|ACTIVE_DWELL,
                         GALLERY_TERMINAL // …, or INDEXER_AGENT (userAgent, navigator.webdriver).
                         The signature is displayed, never used to change the text served:
                         humans and agents receive the same thread (no cloaking).
   ─ PRESENCE_LEDGER     localStorage record of this device: sessions, dwell, visitor turns.
                         Optional counterEndpoint: ONE anonymous POST per page load
                         (credentials omitted, no referrer, honours DNT/GPC). The number it
                         returns is shown as-is; when it fails, no number is shown.
   ─ STILLNESS_INDEX     time since the last input. Past the threshold, the Presence and
                         Fackt emit at most N quiet `sys` reflections per stillness episode.
   ─ Interjections       in threads flagged `interject`, the visitor writes ≤140 characters
                         as @visitor; the message is queued and answered between two nodes
                         by BRAIN.semantic (Fackt + the Presence), then the script resumes.
   ─ Kiosk               ?kiosk=1 or app.presence.kiosk: free text and God Mode are locked;
                         five taps on the gouul logo unlock them for the session.
   ─ Transcript          #canonical-transcript is re-rendered from the cartridge in the
                         current language with transcriptHTML (same renderer as build-geo). */
const PV3 = (() => {
  const cfg = () => (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.app && CONFIG.app.presence) || {};
  const BOT_RE = /(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|Google-Extended|Googlebot|Google-InspectionTool|GoogleOther|bingbot|BingPreview|PerplexityBot|Perplexity-User|CCBot|Bytespider|Applebot|Amazonbot|meta-externalagent|facebookexternalhit|DuckAssistBot|DuckDuckBot|YandexBot|Baiduspider|cohere-ai|Diffbot|HeadlessChrome|Lighthouse|PhantomJS|crawler|spider|\bbot\b)/i;
  const OBS = { kind: 'HUMAN_OBSERVER', interacted: false, reason: '', via: 'direct', referrer: '' };
  const LED = { data: null, requests: null, status: 'local', away: false, saveTick: 0 };
  const ST = { lastInput: 0, emitted: 0, last: 0, turn: 0 };
  let UNLOCKED = false, taps = [];

  /* ---------------- kiosk ---------------- */
  const isKiosk = () => RT_OPTS.kiosk != null ? !!RT_OPTS.kiosk : !!cfg().kiosk;
  const kioskLocked = () => isKiosk() && !UNLOCKED;
  function applyKiosk(announce) {
    document.body.classList.toggle('kiosk', kioskLocked());
    classify(); refresh();
    if (typeof setComposer === 'function') setComposer(!!LISTEN);
    if (announce) toast(kioskLocked() ? t('kioskOn') : t('kioskOff'));
  }
  function bindLogo() {
    const logo = $('#logo'); if (!logo) return;
    logo.addEventListener('pointerdown', () => {
      const now = Date.now(); taps = taps.filter(x => now - x < 2600); taps.push(now);
      if (taps.length >= Math.max(2, +cfg().unlockTaps || 5) && isKiosk()) { taps = []; UNLOCKED = !UNLOCKED; AU.chime(); applyKiosk(true); }
    });
  }

  /* ---------------- observer signature ---------------- */
  function classify() {
    const ua = navigator.userAgent || '';
    if (navigator.webdriver || BOT_RE.test(ua)) { OBS.kind = 'INDEXER_AGENT'; OBS.reason = navigator.webdriver ? 'navigator.webdriver' : ((ua.match(BOT_RE) || [''])[0]); }
    else if (isKiosk()) { OBS.kind = 'GALLERY_TERMINAL'; OBS.reason = 'kiosk'; }
    else { OBS.kind = 'HUMAN_OBSERVER'; OBS.reason = 'user agent'; }
    try { OBS.referrer = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { OBS.referrer = ''; }
    OBS.via = EMBED.parent ? 'embed' : OBS.referrer ? 'link' : 'direct'; OBS.done = true;
  }
  const signature = () => (OBS.done || classify(), OBS.kind === 'INDEXER_AGENT') ? 'INDEXER_AGENT' : OBS.kind + ' // ' + (OBS.interacted ? 'ACTIVE_DWELL' : 'PASSIVE_DWELL');
  function interacted() {
    if (OBS.interacted) return;
    OBS.interacted = true; refresh();
  }

  /* ---------------- ledger ---------------- */
  const ledOn = () => (cfg().ledger || {}).enabled !== false;
  const ledKey = () => (cfg().ledger || {}).storageKey || 'gouul.ledger.v3';
  function ledLoad() { try { return JSON.parse(localStorage.getItem(ledKey()) || 'null'); } catch (e) { return null; } }
  function ledSave() { if (!ledOn() || !LED.data) return; try { localStorage.setItem(ledKey(), JSON.stringify(LED.data)); } catch (e) {} }
  function ledInit() {
    LED.data = Object.assign({ v: 3, firstSeen: Date.now(), sessions: 0, dwellMs: 0, turns: 0, observers: {} }, ledOn() ? ledLoad() || {} : {});
    newSession();
  }
  function newSession() { if (!LED.data) return; LED.data.sessions++; LED.data.observers[OBS.kind] = (LED.data.observers[OBS.kind] || 0) + 1; ledSave(); refresh(); }
  function turn() { interacted(); if (!LED.data) return; LED.data.turns++; ledSave(); refresh(); }
  function endpoint() {
    const lc = cfg().ledger || {}, pid = currentPresence();
    const pr = pid && CONFIG.presences[pid];
    return ((pr && pr.presence && pr.presence.counterEndpoint) || lc.counterEndpoint || '').trim();
  }
  async function ping() {
    const lc = cfg().ledger || {}, ep = endpoint();
    if (!ep || !/^https:\/\/[^\s]+$/i.test(ep)) { LED.status = 'local'; refresh(); return; }
    if (lc.respectDoNotTrack !== false && (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true)) { LED.status = 'dnt'; refresh(); return; }
    LED.status = 'pending'; refresh();
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), +lc.counterTimeoutMs || 4000);
    try {
      const u = new URL(ep); u.searchParams.set('presence', currentPresence() || ''); u.searchParams.set('observer', OBS.kind);
      const r = await fetch(u.toString(), { method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json(), n = Number(j && (j.count != null ? j.count : j.hits != null ? j.hits : j.requests));
      if (Number.isFinite(n) && n >= 0) { LED.requests = Math.floor(n); LED.status = 'live'; } else { LED.requests = null; LED.status = 'offline'; }
    } catch (e) { LED.requests = null; LED.status = 'offline'; }
    finally { clearTimeout(tm); refresh(); }
  }

  /* ---------------- formatting & tokens ---------------- */
  const fmtNum = (n, lang) => { try { return Number(n || 0).toLocaleString(lang); } catch (e) { return String(n || 0); } };
  function fmtDur(ms, lang) {
    const s = Math.max(0, Math.round(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
    if (lang === 'ja') return hh ? `${hh}時間${mm}分` : mm ? `${mm}分${ss}秒` : `${ss}秒`;
    return hh ? `${hh} h ${String(mm).padStart(2, '0')} min` : mm ? `${mm} min ${String(ss).padStart(2, '0')} s` : `${ss} s`;
  }
  const stillMs = () => Math.max(0, Date.now() - LAST_INPUT);
  function requestsText(lang) {
    if (LED.status === 'live' && LED.requests != null) return fmtNum(LED.requests, lang);
    return L(UI[{ local: 'ledLocal', pending: 'ledPending', offline: 'ledOffline', dnt: 'ledDnt' }[LED.status] || 'ledLocal'], lang);
  }
  function values(lang) {
    const d = LED.data || {}, off = !ledOn(), dash = L(UI.ledOff, lang);
    return {
      sessions: off ? dash : fmtNum(d.sessions, lang), dwell: off ? dash : fmtDur(d.dwellMs, lang), turns: off ? dash : fmtNum(d.turns, lang),
      observer: signature(), stillness: fmtDur(stillMs(), lang), requests: requestsText(lang),
      ...(typeof QFACKT !== 'undefined' ? QFACKT.values(lang) : {}),
      ...(typeof AFACKT !== 'undefined' ? AFACKT.values(lang) : {}),
      ...(typeof SFACKT !== 'undefined' ? SFACKT.values(lang) : {}),
    };
  }
  const fillStr = (s, lang) => String(s).replace(/\{\{(\w+)\}\}/g, (m, k) => { const v = values(lang)[k]; return v != null ? v : m; });
  /* snapshot: ML or string with {{tokens}} → ML with the values of this instant */
  function fill(x) {
    const has = s => typeof s === 'string' && s.includes('{{');
    if (typeof x === 'string') return has(x) ? Object.fromEntries(LANGS.map(l => [l, fillStr(x, l)])) : x;
    if (isML(x) && LANGS.some(l => has(x[l]))) return Object.fromEntries(LANGS.map(l => [l, fillStr(L(x, l), l)]));
    return x;
  }

  /* ---------------- presence of the current view ---------------- */
  function currentPresence() {
    if (EMBED.presence) return EMBED.presence;
    const conv = typeof convById === 'function' && ACTIVE ? convById(ACTIVE) : null;
    if (conv && conv._src) return conv._src;
    if (conv) { const p = conv.members.map(m => presenceOfActor(m)).find(Boolean); if (p) return p.id; }
    return Object.keys(CONFIG.presences || {})[0] || null;
  }

  /* ---------------- stillness ---------------- */
  function mlAt(ml, i) { return Object.fromEntries(LANGS.map(l => { const a = L(ml, l) || []; return [l, a.length ? a[i % a.length] : '']; })); }
  function stillTick() {
    const p = cfg(), conv = ACTIVE && convById(ACTIVE);
    if (!conv || PAUSED || !$('#god').classList.contains('d-none') || !conv._src) return;
    const pr = CONFIG.presences[conv._src]; if (!pr || !pr.stillness) return;
    if (LAST_INPUT !== ST.lastInput) { ST.lastInput = LAST_INPUT; ST.emitted = 0; }
    const thr = Math.max(5, +(pr.presence && pr.presence.stillnessSeconds) || +p.stillnessSeconds || 15) * 1000;
    if (stillMs() < thr || ST.emitted >= Math.max(1, +p.stillnessMaxPerEpisode || 2)) return;
    if (Date.now() - ST.last < Math.max(10, +p.stillnessCooldownSeconds || 40) * 1000) return;
    if (TYPING.has(conv.id) || CHOICE || LISTEN || !$('#typing').classList.contains('d-none')) return;
    const speakers = conv.members.filter(m => pr.stillness[m] && (L(pr.stillness[m]) || []).length); if (!speakers.length) return;
    const by = speakers[ST.turn++ % speakers.length], list = L(pr.stillness[by]) || [];
    const text = fill(mlAt(pr.stillness[by], (R() * list.length) | 0));
    pushEntry(conv, rtOf(conv.id), { k: 'sys', text, by, still: true }); signal(conv, 'still', by);
    if (typeof SFACKT !== 'undefined') SFACKT.still(conv);
    ST.emitted++; ST.last = Date.now(); AU.blip && AU.blip();
  }

  /* ---------------- interjections ---------------- */
  const maxChars = () => Math.max(1, +cfg().visitorMaxChars || 140);
  const len = s => Array.from(String(s || '')).length;
  function canInterject(conv) { return !!(conv && conv.interject && cfg().interject !== false && CONFIG.actors.visitor && !kioskLocked() && !conv.request); }
  function counter() {
    const el = $('#vcnt'), inp = $('#msgInput'); if (!el || !inp) return;
    const n = len(inp.value), left = maxChars() - n;
    el.textContent = inp.disabled || !n ? '' : String(left);
    el.classList.toggle('warn', left <= 20 && left >= 0); el.classList.toggle('over', left < 0);
    const send = $('#sendBtn'); if (send && !inp.disabled) send.disabled = left < 0 || !n;
  }
  function lengthOk(v) { if (len(v) > maxChars()) { toast(t('tooLong', { n: maxChars() })); AU.glitch && AU.glitch(); return false; } return true; }
  function submitInterject(text) {
    const conv = convById(ACTIVE); text = String(text || '').trim();
    if (!text || !canInterject(conv) || !lengthOk(text)) return false;
    const now = Date.now(), cd = +CONFIG.app.visitorCooldownMs || 0;
    if (now - LAST_VISITOR < cd) { toast(t('slowDown', { s: Math.ceil((cd - (now - LAST_VISITOR)) / 1000) })); return false; }
    LAST_VISITOR = now; LAST_INPUT = now; bumpPresence(.1); turn();
    if (typeof SFACKT !== 'undefined' && SFACKT.isSpiritConv(conv)) SFACKT.turn(conv, 'visitor');   /* the pause is measured when the visitor writes, not when the reply is composed */
    const rt = rtOf(conv.id);
    pushEntry(conv, rt, { k: 'msg', from: 'visitor', text, reacts: {} }, { force: true }); AU.pop(); signal(conv, 'visitor', 'visitor', { chars: len(text) });
    (rt.queue = rt.queue || []).push(text);
    return true;
  }
  async function drain(conv, rt, tok) {
    while (rt.queue && rt.queue.length) {
      const text = rt.queue.shift(), pid = conv._src; if (!pid) continue;
      if (typeof QFACKT !== 'undefined' && QFACKT.active(pid)) { QFACKT.observe('visitor'); await QFACKT.run(conv, rt, tok, text); continue; }
      if (typeof AFACKT !== 'undefined' && AFACKT.active(pid)) { AFACKT.spark('visitor'); await AFACKT.run(conv, rt, tok, text); continue; }
      if (typeof SFACKT !== 'undefined' && SFACKT.active(pid)) { await SFACKT.run(conv, rt, tok, text); continue; }
      const res = BRAIN.semantic(pid, text, rt.brain);
      for (const r of res.replies) {
        if (!conv.members.includes(r.from)) continue;
        await deliver(conv, rt, tok, r.from, { text: r.text, via: r.via, lang: res.lang });
        await sleep(450, tok);
      }
      await sleep(700, tok);
    }
  }

  /* ---------------- transcript ---------------- */
  function renderTranscript() {
    const el = $('#canonical-transcript'); if (!el || typeof transcriptHTML !== 'function') return;
    const pid = currentPresence(); if (!pid) return;
    el.setAttribute('lang', LANG); el.dataset.presence = pid;
    el.innerHTML = transcriptHTML(CONFIG, pid, LANG, { idPrefix: 'canonical-transcript-' + pid });
  }

  /* ---------------- display ---------------- */
  function refresh() {
    const sig = $('#obsig');
    if (sig) { const show = cfg().observer ? cfg().observer.show !== false : true; sig.classList.toggle('d-none', !show);
      sig.textContent = signature(); sig.dataset.kind = OBS.kind; sig.title = t('obsLabel') + ' · ' + (OBS.reason || '') + ' · via ' + OBS.via; }
    const box = $('#ledgerPanel'); if (box) fillPanel(box);
  }
  function fillPanel(box) {
    const v = values(LANG); box.textContent = '';
    const row = (k, val) => h('div', { class: 'lrow' }, h('span', { text: t(k) }), h('b', { text: val }));
    box.append(row('obsLabel', v.observer), row('stillLabel', v.stillness), row('sessLabel', v.sessions), row('dwellLabel', v.dwell), row('turnsLabel', v.turns), row('witLabel', v.requests),
      h('p', { class: 'small text-secondary mt-2 mb-0', text: t('ledgerNote') }));
  }
  function drawerPanel() {
    const wrap = h('div', {}, h('h4', { text: t('ledgerTitle') }), h('div', { id: 'ledgerPanel', class: 'ledger' }),
      h('button', { type: 'button', class: 'opt', text: t('transcriptBtn'), onclick: () => { BS.drawer().hide(); openTranscript(); } }));
    fillPanel(wrap.querySelector('#ledgerPanel'));
    return wrap;
  }
  function openTranscript() { renderTranscript(); const m = $('#transcriptModal'); if (m && window.bootstrap) bootstrap.Modal.getOrCreateInstance(m).show(); }

  /* ---------------- clock ---------------- */
  function tick() {
    const now = Date.now(), gap = Math.max(30000, +CONFIG.app.idleReturnMs || 150000), idle = now - LAST_INPUT;
    if (idle > gap) LED.away = true;
    else if (LED.away) { LED.away = false; newSession(); }
    if (LED.data && document.visibilityState === 'visible' && !PAUSED && !LED.away) { LED.data.dwellMs += 1000; if (++LED.saveTick % 5 === 0) ledSave(); }
    stillTick();
    const panel = $('#ledgerPanel'); if (panel && $('#drawer').classList.contains('show')) fillPanel(panel);
  }
  function init() {
    classify(); ledInit(); bindLogo(); applyKiosk(false);
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, e => { if (!e.isTrusted) return; interacted(); }, { passive: true }));
    $('#msgInput').addEventListener('input', counter);
    const tb = $('[data-rail="transcript"]'); if (tb) tb.addEventListener('click', openTranscript);
    setInterval(tick, 1000);
    addEventListener('pagehide', ledSave);
    renderTranscript(); refresh(); ping();
  }
  return { init, fill, values, signature, refresh, renderTranscript, openTranscript, drawerPanel, counter, lengthOk, turn, interacted,
           canInterject, submitInterject, drain, kioskLocked, isKiosk, applyKiosk, textLocked: kioskLocked, currentPresence, OBS, LED };
})();
