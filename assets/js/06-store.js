/* 06-store: loads data/network.json + presences/<id>/presence.json, merges them
   into one CONFIG, validates, keeps local God Mode edits, and splits CONFIG back
   into the same files for export (so the repository stays the source of truth). */
const LS_KEY = 'gouul.override.v3';
const NODE_TYPES = ['msg', 'sys', 'wait', 'choice', 'goto', 'unsend', 'edit', 'react', 'listen', 'inquire', 'breathe', 'end'];
const FX = ['', 'glitch', 'shake', 'flash'];
const ACTOR_DEFAULT = { name: 'New entity', handle: 'new_entity', verified: 'none', online: true, bio: '', status: '', color: '#4d88b8',
  avatar: { kind: 'sigil', ref: 'new' }, voice: { kind: 'machine', pitch: 1 }, typing: { mode: 'char', cps: 24, min: 600, max: 1400 },
  typingLabel: '', truthIndex: false, footer: '', translate: '', story: '', kind: 'account' };
const CONV_DEFAULT = { title: '', kind: 'dm', members: [], pov: '', loop: true, unread: 0, promoted: false, request: false, muted: false, preview: '', visitorReact: [], acts: [] };
let CONFIG = null, REMOTE = null, LOCAL_EDITS = false;

const BASE = (() => { try { return new URL('.', new URL(RT_OPTS.data, location.href)).href.replace(/data\/$/, ''); } catch (e) { return ''; } })();
async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' → HTTP ' + r.status);
  return r.json();
}
async function loadRemote() {
  const net = await fetchJSON(new URL(RT_OPTS.data, location.href).href);
  const presences = {};
  await Promise.all((net.presences || []).map(async id => {
    try { presences[id] = await fetchJSON(BASE + 'presences/' + id + '/presence.json'); }
    catch (e) { console.warn('presence failed', id, e); }
  }));
  return { net, presences };
}
function merge(net, presences) {
  const c = deepClone(net);
  c.presences = {};
  c.gifs = c.gifs || {}; c.emotes = c.emotes || {}; c.actors = c.actors || {}; c.conversations = c.conversations || [];
  for (const id of net.presences || []) {
    const p = presences[id]; if (!p) continue;
    c.actors[p.actorId] = Object.assign(deepClone(p.actor), { _src: id });
    for (const k in p.gifs || {}) c.gifs[k] = Object.assign(deepClone(p.gifs[k]), { _src: id });
    for (const k in p.emotes || {}) c.emotes[k] = Object.assign(deepClone(p.emotes[k]), { _src: id });
    for (const cv of p.conversations || []) c.conversations.push(Object.assign(deepClone(cv), { _src: id }));
    c.presences[id] = { id, actorId: p.actorId, meta: deepClone(p.meta || {}), presence: deepClone(p.presence || {}), brain: deepClone(p.brain || {}),
      semantic: deepClone(p.semantic || { respondents: [], themes: [], fallback: {} }), stillness: deepClone(p.stillness || {}),
      ...(p.quantum ? { quantum: deepClone(p.quantum) } : {}), ...(p.autonomous ? { autonomous: deepClone(p.autonomous) } : {}), ...(p.spirit ? { spirit: deepClone(p.spirit) } : {}), version: p.version || 3 };
  }
  return c;
}
/* split a merged config back into { network, presences:{id: file} } */
function split(c) {
  const strip = o => { const x = deepClone(o); delete x._src; return x; };
  const net = { version: c.version || 3, app: deepClone(c.app), actors: {}, gifs: {}, emotes: {}, presences: Object.keys(c.presences), conversations: [] };
  const files = {};
  for (const id in c.presences) {
    const pr = c.presences[id];
    files[id] = { version: pr.version || 3, id, actorId: pr.actorId, actor: strip(c.actors[pr.actorId] || ACTOR_DEFAULT), meta: deepClone(pr.meta), presence: deepClone(pr.presence || {}),
      brain: deepClone(pr.brain), semantic: deepClone(pr.semantic || {}), stillness: deepClone(pr.stillness || {}), ...(pr.quantum ? { quantum: deepClone(pr.quantum) } : {}), ...(pr.autonomous ? { autonomous: deepClone(pr.autonomous) } : {}), ...(pr.spirit ? { spirit: deepClone(pr.spirit) } : {}), gifs: {}, emotes: {}, conversations: [] };
  }
  for (const k in c.actors) if (!c.actors[k]._src || !files[c.actors[k]._src]) net.actors[k] = strip(c.actors[k]);
  for (const k in c.gifs) (files[c.gifs[k]._src] ? files[c.gifs[k]._src].gifs : net.gifs)[k] = strip(c.gifs[k]);
  for (const k in c.emotes) (files[c.emotes[k]._src] ? files[c.emotes[k]._src].emotes : net.emotes)[k] = strip(c.emotes[k]);
  for (const cv of c.conversations) (files[cv._src] ? files[cv._src].conversations : net.conversations).push(strip(cv));
  return { network: net, presences: files };
}
function normalizeConfig(c) {
  c.version = 3;
  c.app = Object.assign({ name: 'gouul', handle: 'gouuleu', viewer: 'fackt', defaultConv: '', langs: LANGS.slice(), volume: .5, ambient: false,
    readMsBase: 1300, readMsPerChar: 30, loopDelay: 14000, idleReturnMs: 150000, visitorCooldownMs: 8000, charLimit: 140,
    reactBar: ['heart'], toasts: {}, llm: { enabled: false, endpoint: '', model: '', key: '', timeoutMs: 9000 } }, c.app || {});
  c.app.presence = Object.assign({ kiosk: false, unlockTaps: 5, visitorMaxChars: 140, interject: true, stillnessSeconds: 15, stillnessCooldownSeconds: 40,
    stillnessMaxPerEpisode: 2, observer: { show: true } }, c.app.presence || {});
  c.app.presence.ledger = Object.assign({ enabled: true, storageKey: 'gouul.ledger.v3', counterEndpoint: '', counterTimeoutMs: 4000, respectDoNotTrack: true }, c.app.presence.ledger || {});
  for (const id in c.presences || {}) { const pr = c.presences[id];
    pr.presence = Object.assign({ canonicalUrl: '', entityName: '', alternateHandle: '', medium: '', dimensions: '', geoSummary: '', counterEndpoint: '', stillnessSeconds: 0, transcriptConv: '' }, pr.presence || {});
    pr.semantic = Object.assign({ respondents: [], themes: [], fallback: {} }, pr.semantic || {}); pr.stillness = pr.stillness || {}; }
  c.actors = c.actors || {};
  for (const id in c.actors) {
    const a = c.actors[id];
    c.actors[id] = Object.assign(deepClone(ACTOR_DEFAULT), a, {
      avatar: Object.assign({}, ACTOR_DEFAULT.avatar, a.avatar || {}),
      voice: Object.assign({}, ACTOR_DEFAULT.voice, a.voice || {}),
      typing: Object.assign({}, ACTOR_DEFAULT.typing, a.typing || {}),
    });
  }
  c.gifs = c.gifs || {}; c.emotes = c.emotes || {}; c.presences = c.presences || {};
  c.conversations = (c.conversations || []).map(cv => Object.assign(deepClone(CONV_DEFAULT), cv,
    { acts: (cv.acts || []).map(a => ({ id: a.id, title: a.title || '', branch: !!a.branch, nodes: a.nodes || [] })) }));
  return c;
}
function validateConfig(c) {
  const E = [], fatal = m => E.push({ fatal: true, msg: m }), warn = m => E.push({ fatal: false, msg: m });
  if (!c || typeof c !== 'object') { fatal('config is not an object'); return E; }
  if (!c.actors || typeof c.actors !== 'object') fatal('actors must be an object');
  if (!Array.isArray(c.conversations)) fatal('conversations must be an array');
  if (E.length) return E;
  const gifs = c.gifs || {}, emos = Object.assign({}, SYSTEM_EMOTES, c.emotes || {});
  for (const id in gifs) { const g = gifs[id]; if (!g.src && !GIFGEN[g.gen]) fatal(`gif "${id}": unknown generator "${g.gen}"`); }
  for (const id in c.emotes || {}) { const e = c.emotes[id]; if (!e.src && !Array.isArray(e.px)) fatal(`emote "${id}": needs px rows or src`); }
  for (const id in c.actors) { const a = c.actors[id];
    if (a.avatar && a.avatar.kind === 'gif' && !gifs[a.avatar.ref]) warn(`actor "${id}": avatar gif "${a.avatar.ref}" missing`);
    if (a.avatar && a.avatar.kind === 'emote' && !emos[a.avatar.ref]) warn(`actor "${id}": avatar emote "${a.avatar.ref}" missing`);
    if (a.story && !gifs[a.story]) warn(`actor "${id}": story gif "${a.story}" missing`); }
  for (const pid in c.presences || {}) { const pr = c.presences[pid]; if (!c.actors[pr.actorId]) fatal(`presence "${pid}": actor "${pr.actorId}" missing`); }
  if (!c.actors.visitor) warn('no "visitor" actor: visitor GIFs, reactions and listening threads are disabled');
  const ids = new Set();
  c.conversations.forEach((cv, ci) => {
    const where = `conversation "${cv.id || '#' + ci}"`;
    if (!cv.id) fatal(`${where}: missing id`); else if (ids.has(cv.id)) fatal(`${where}: duplicate id`); ids.add(cv.id);
    if (!Array.isArray(cv.members) || cv.members.length < 2) fatal(`${where}: needs at least 2 members`);
    (cv.members || []).forEach(m => { if (!c.actors[m]) fatal(`${where}: member "${m}" is not an actor`); });
    if (cv.pov && !(cv.members || []).includes(cv.pov)) warn(`${where}: pov "${cv.pov}" is not a member`);
    const acts = cv.acts || [], aids = new Set();
    if (!acts.some(a => !a.branch)) fatal(`${where}: needs at least one non-branch act`);
    acts.forEach(a => { if (!a.id) fatal(`${where}: an act has no id`); else if (aids.has(a.id)) fatal(`${where}: duplicate act id "${a.id}"`); aids.add(a.id); });
    acts.forEach(a => (a.nodes || []).forEach((n, ni) => {
      const at = `${where} › ${a.id} › #${ni + 1}`;
      if (!NODE_TYPES.includes(n.type)) { fatal(`${at}: unknown node type "${n.type}"`); return; }
      if (['msg', 'unsend', 'edit'].includes(n.type) && !c.actors[n.from]) fatal(`${at}: unknown actor "${n.from}"`);
      if (n.type === 'msg') {
        if (!n.text && !n.gif && !n.poll) warn(`${at}: empty message`);
        if (n.gif && !gifs[n.gif]) fatal(`${at}: unknown gif "${n.gif}"`);
        (n.react || []).forEach(r => { if (!emos[r]) warn(`${at}: unknown reaction emote "${r}"`); });
        if (n.reactBy && !c.actors[n.reactBy]) warn(`${at}: unknown reactBy "${n.reactBy}"`);
        const texts = isML(n.text) ? Object.values(n.text) : [n.text || ''];
        texts.forEach(tx => (String(tx).match(/:([a-z0-9_]+):/gi) || []).forEach(m => { if (!emos[m.slice(1, -1)]) warn(`${at}: unknown emote ${m}`); }));
      }
      if (n.type === 'choice') {
        if (!n.options || !n.options.length) fatal(`${at}: choice without options`);
        (n.options || []).forEach((o, oi) => { const tg = o.act || o.goto; if (!tg) fatal(`${at}: option ${oi + 1} has no target`); else if (!acts.find(x => x.id === tg)) fatal(`${at}: option ${oi + 1} → unknown act "${tg}"`); });
      }
      if (n.type === 'goto' && !acts.find(x => x.id === n.act)) fatal(`${at}: goto unknown act "${n.act}"`);
      if (n.type === 'react') { if (!c.actors[n.by]) fatal(`${at}: unknown reacting actor "${n.by}"`); if (!emos[n.emote]) warn(`${at}: unknown emote "${n.emote}"`); }
      if (n.type === 'listen') { const other = (cv.members || []).find(m => m !== cv.pov); const isP = Object.values(c.presences || {}).some(p => p.actorId === other);
        if (!isP) fatal(`${at}: a listen node needs a presence on the other side of the conversation`); }
    }));
  });
  if (c.app && c.app.defaultConv && !ids.has(c.app.defaultConv)) warn(`app.defaultConv "${c.app.defaultConv}" does not exist`);
  return E;
}
async function loadConfig() {
  if (RT_OPTS.reset) { try { localStorage.removeItem(LS_KEY); } catch (e) {} }
  REMOTE = await loadRemote();
  const merged = normalizeConfig(merge(REMOTE.net, REMOTE.presences));
  if (!RT_OPTS.embed) {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) { const c = normalizeConfig(JSON.parse(raw)); if (!validateConfig(c).some(e => e.fatal)) { LOCAL_EDITS = true; return c; } }
    } catch (e) { console.warn('local override ignored', e); }
  }
  return merged;
}
function saveConfig() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(CONFIG)); LOCAL_EDITS = true; return true; }
  catch (e) { toast(e.name === 'QuotaExceededError' ? 'Storage full — export the JSON files instead (imported GIFs are heavy).' : 'Save failed: ' + e.message); return false; }
}

/* ----------------------------- resolvers -------------------------- */
const URL_CACHE = new Map();
function clearCaches() { URL_CACHE.clear(); RASTER_CACHE.clear(); BRAIN.reset(); }
const CF = cfg => (cfg && cfg.actors ? cfg : CONFIG);
const actorOf = (id, cfg) => CF(cfg).actors[id] || Object.assign(deepClone(ACTOR_DEFAULT), { name: id, handle: id });
const nameOf = (id, cfg) => L(actorOf(id, CF(cfg)).name);
const shortName = id => String(nameOf(id)).split(/[·:]/)[0].trim();
const convById = id => CONFIG.conversations.find(c => c.id === id);
const actById = (conv, id) => conv.acts.find(a => a.id === id);
const presenceOfActor = (aid, cfg) => Object.values(CF(cfg).presences || {}).find(p => p.actorId === aid) || null;
function emoteDef(id, cfg) { cfg = CF(cfg); return (cfg.emotes && cfg.emotes[id]) || SYSTEM_EMOTES[id] || null; }
function emoteURL(id, cfg) {
  cfg = CF(cfg);
  const e = emoteDef(id, cfg); if (!e) return null;
  const key = 'e|' + id + '|' + (e.src ? e.src.length + String(e.src).slice(-32) : e.px.join('/'));
  if (URL_CACHE.has(key)) return URL_CACHE.get(key);
  const u = e.src || bitmapURL(e.px); URL_CACHE.set(key, u); return u;
}
function avatarURL(id, cfg) {
  cfg = CF(cfg);
  const a = actorOf(id, cfg), av = a.avatar || {};
  const key = 'a|' + id + '|' + av.kind + '|' + String(av.ref).slice(0, 80) + '|' + a.color;
  if (URL_CACHE.has(key)) return URL_CACHE.get(key);
  let u;
  const e = av.kind === 'emote' ? emoteDef(av.ref, cfg) : null;
  if (e) u = e.src || bitmapURL(['...........', ...e.px.map(r => '.' + r.padEnd(9, '.') + '.'), '...........'], '#141a22');
  else if (av.kind === 'gif' && cfg.gifs[av.ref]) { const g = cfg.gifs[av.ref]; u = g.src || stillFrom(g, av.ref); }
  else if (av.kind === 'image' && av.ref) u = av.ref;
  else u = sigilURL(av.ref || id, a.color || PALHEX.c);
  URL_CACHE.set(key, u); return u;
}
function stillFrom(entry, seedKey) {
  const pl = makePlayer(entry, hashStr(seedKey));
  for (let i = 0; i < 16; i++) renderPlayer(pl, 1 / 12, true);
  const c = document.createElement('canvas'); c.width = 72; c.height = 72;
  c.getContext('2d').drawImage(pl.cv, (GIF_W - 72) / 2, (GIF_H - 72) / 2, 72, 72, 0, 0, 72, 72);
  return c.toDataURL();
}
function emoteImg(id, cfg) {
  cfg = CF(cfg);
  const u = emoteURL(id, cfg); if (!u) return document.createTextNode(':' + id + ':');
  return h('img', { class: 'emo px a-' + (emoteDef(id, cfg).anim || 'none'), src: u, alt: ':' + id + ':', title: ':' + id + ':' });
}
function verifiedBadge(actor) {
  if (!actor || !actor.verified || actor.verified === 'none') return null;
  const gold = actor.verified === 'gold';
  return h('img', { class: 'vf px', src: emoteURL(gold ? 'checkgold' : 'check'), alt: 'verified',
    title: gold ? 'Verified organisation (paid in ochre)' : 'Verified (paid in tokens)' });
}

/* ------------------------------ text ------------------------------ */
const TOKEN_RE = /\s*[A-Za-zÀ-ÿ’']{1,4}|\s*\d{1,3}|\s*[぀-ヿ一-鿿]{1,2}|\s*[^\sA-Za-zÀ-ÿ\d぀-ヿ一-鿿]|\s+/g;
function parseText(text) {
  const out = []; const re = /:([a-z0-9_]+):/gi; let last = 0, m;
  while ((m = re.exec(text))) {
    if (emoteDef(m[1])) { if (m.index > last) out.push({ t: 's', s: text.slice(last, m.index) }); out.push({ t: 'e', id: m[1] }); last = re.lastIndex; }
  }
  if (last < text.length) out.push({ t: 's', s: text.slice(last) });
  return out;
}
function inlineNodes(text, tokenize = false) {
  const frag = document.createDocumentFragment();
  for (const sg of parseText(String(text || ''))) {
    if (sg.t === 'e') { frag.append(emoteImg(sg.id)); continue; }
    for (const part of sg.s.split(/(@[A-Za-z0-9_]+|#[\p{L}0-9_]+|\[FALSE\]|\[TRUE\])/u)) {
      if (!part) continue;
      if (part[0] === '@') frag.append(h('span', { class: 'mention', text: part }));
      else if (part[0] === '#') frag.append(h('span', { class: 'tag', text: part }));
      else if (part === '[FALSE]' || part === '[TRUE]') frag.append(h('span', { class: 'flag', text: part }));
      else if (tokenize) (part.match(TOKEN_RE) || []).forEach(tk => frag.append(h('span', { class: 'tk', text: tk })));
      else frag.append(part);
    }
  }
  return frag;
}

/* ----------------------------- runtime ---------------------------- */
const RTS = new Map(), UNREAD = new Map(), TYPING = new Map(), STORY_SEEN = new Set();
let ACTIVE = null, TAB = 'primary', CHOICE = null, LAST_INPUT = Date.now(), LAST_VISITOR = 0, PAUSED = false, LISTEN = null;
const RUN = { id: 0, conv: null };
function rtOf(id) {
  if (!RTS.has(id)) RTS.set(id, { frames: [], mainIdx: -1, log: [], started: false, ended: false, nextId: 0, actTitle: '', brain: BRAIN.context(), stayed: false });
  return RTS.get(id);
}
function resetRT(rt) { rt.frames = []; rt.mainIdx = -1; rt.log = []; rt.started = false; rt.ended = false; rt.actTitle = ''; rt.brain = BRAIN.context(); rt.stayed = false; }
function initUnread() { UNREAD.clear(); CONFIG.conversations.forEach(c => UNREAD.set(c.id, +c.unread || 0)); }
const resumers = [];
function setPaused(p) { PAUSED = p; if (!p) while (resumers.length) resumers.shift()(); }
function sleep(ms, tok) {
  return new Promise((res, rej) => setTimeout(async () => {
    if (tok.id !== RUN.id) return rej(CANCEL);
    if (PAUSED) await new Promise(r => resumers.push(r));
    tok.id === RUN.id ? res() : rej(CANCEL);
  }, Math.max(0, ms) / RT_OPTS.speed));
}
