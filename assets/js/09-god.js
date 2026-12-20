/* 09-god: God Mode — edits a working copy of the merged CONFIG, per language.
   "Apply" validates and goes live in this browser; "Export" splits the work back
   into data/network.json and presences/<id>/presence.json for the GitHub repo. */
const GOD = { tab: 'conversations', work: null, dirty: false, actor: null, conv: null, act: null, pres: null, msg: '', msgOk: true, gifQ: '', vt: 0, lang: null };

function openGod(convId) {
  if (RT_OPTS.embed) return;
  if (!GOD.work || !GOD.dirty) GOD.work = deepClone(CONFIG);
  GOD.lang = GOD.lang || LANG;
  if (convId && typeof convId === 'string') { GOD.tab = 'conversations'; GOD.conv = convId; GOD.act = null; }
  $('#god').classList.remove('d-none'); document.body.classList.remove('idle'); renderGod();
}
function closeGod() { $('#god').classList.add('d-none'); $('#god').textContent = ''; if (GOD.dirty) toast('Unapplied changes stay in God Mode until you apply or discard them.'); }
function dirty() { GOD.dirty = true; clearTimeout(GOD.vt); GOD.vt = setTimeout(renderGodFooter, 300); }
function download(name, text, mime = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function readFile(accept, asText) {
  return new Promise(res => {
    const inp = h('input', { type: 'file', accept, style: 'display:none' });
    inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (!f) return res(null); const r = new FileReader(); r.onload = () => res({ name: f.name, data: r.result }); r.onerror = () => res(null); asText ? r.readAsText(f) : r.readAsDataURL(f); };
    document.body.append(inp); inp.click();
  });
}
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
function uniqueKey(obj, base) { let k = slug(base) || 'item', i = 2; const has = x => Array.isArray(obj) ? obj.some(o => o.id === x) : x in obj; while (has(k)) k = slug(base) + '_' + i++; return k; }

/* ---- field helpers ---- */
const lgTag = () => h('span', { class: 'lg', text: GOD.lang.toUpperCase() });
function fText(obj, key, label, o = {}) {
  const inp = h(o.area ? 'textarea' : 'input', o.area ? {} : { type: o.type || 'text', placeholder: o.ph || '' });
  inp.value = o.list ? (obj[key] || []).join(', ') : (obj[key] ?? '');
  inp.addEventListener(o.change ? 'change' : 'input', () => {
    let v = inp.value;
    if (o.num) v = v === '' ? (o.blank !== undefined ? o.blank : '') : +v;
    if (o.list) v = v.split(',').map(s => s.trim()).filter(Boolean);
    obj[key] = v; dirty(); if (o.on) o.on(v, inp);
  });
  return h('label', { class: 'f' + (o.wide ? ' w' : '') }, label, inp);
}
/* multilingual text: edits the current God Mode language, keeps the others */
function fML(obj, key, label, o = {}) {
  const cur = obj[key], val = isML(cur) ? (cur[GOD.lang] ?? '') : (GOD.lang === 'en' || !cur ? (cur || '') : '');
  const inp = h(o.area ? 'textarea' : 'input', o.area ? {} : { type: 'text' });
  inp.value = val; inp.placeholder = isML(cur) ? (cur.en || '') : (typeof cur === 'string' ? cur : '');
  inp.addEventListener('input', () => { let c = obj[key]; if (!isML(c)) c = (typeof c === 'string' && c) ? { en: c } : {}; c[GOD.lang] = inp.value; obj[key] = c; dirty(); });
  return h('label', { class: 'f' + (o.wide ? ' w' : '') }, h('span', {}, label, lgTag()), inp);
}
/* multilingual list: one item per line in the current language */
function fMLList(obj, key, label, o = {}) {
  const cur = obj[key], arr = isML(cur) ? (cur[GOD.lang] || []) : (Array.isArray(cur) && GOD.lang === 'en' ? cur : []);
  const ta = h('textarea', { style: o.tall ? 'min-height:8em' : '' }); ta.value = arr.join('\n');
  ta.addEventListener('input', () => { let c = obj[key]; if (!isML(c)) c = Array.isArray(c) ? { en: c } : {}; c[GOD.lang] = ta.value.split('\n').map(s => s.trim()).filter(Boolean); obj[key] = c; dirty(); });
  return h('label', { class: 'f' + (o.wide ? ' w' : '') }, h('span', {}, label, lgTag(), h('span', { class: 'text-secondary', text: ' · one per line' })), ta);
}
function fCheck(obj, key, label, on) {
  const c = h('input', { type: 'checkbox' }); c.checked = !!obj[key];
  c.onchange = () => { obj[key] = c.checked; dirty(); if (on) on(c.checked); };
  return h('label', { class: 'f ck' }, c, label);
}
function fSelect(obj, key, label, options, on, o = {}) {
  const s = h('select'); for (const [v, l] of options) s.append(h('option', { value: v, text: l }));
  s.value = obj[key] ?? ''; if (s.value !== String(obj[key] ?? '') && options.length) s.value = options[0][0];
  s.onchange = () => { obj[key] = s.value; dirty(); if (on) on(s.value); };
  return h('label', { class: 'f' + (o.wide ? ' w' : '') }, label, s);
}
const btn = (text, onclick, cls = 'btn-outline-secondary') => h('button', { type: 'button', class: 'btn btn-sm ' + cls, text, onclick });
const actorOpts = (W, blank) => (blank ? [['', blank]] : []).concat(Object.keys(W.actors).map(id => [id, id + ' — ' + L(W.actors[id].name, GOD.lang)]));
const gifOpts = (W, blank) => (blank ? [['', blank]] : []).concat(Object.keys(W.gifs).map(id => [id, id + (L(W.gifs[id].caption, GOD.lang) ? ' — ' + L(W.gifs[id].caption, GOD.lang) : '')]));
const emoteOpts = W => Object.keys(Object.assign({}, SYSTEM_EMOTES, W.emotes)).map(id => [id, ':' + id + ':']);
const actOpts = conv => conv.acts.map(a => [a.id, a.id + (a.branch ? ' (branch)' : '') + (L(a.title, GOD.lang) ? ' — ' + L(a.title, GOD.lang) : '')]);

/* ---- reference maintenance ---- */
function eachNode(W, fn) { W.conversations.forEach(cv => cv.acts.forEach(a => a.nodes.forEach((n, i) => fn(n, cv, a, i)))); }
function mlTexts(x) { return isML(x) ? Object.values(x) : [x || '']; }
function renameActRefs(conv, from, to) {
  conv.acts.forEach(a => a.nodes.forEach(n => {
    if (n.type === 'goto' && n.act === from) n.act = to;
    if (n.type === 'choice') (n.options || []).forEach(o => { if (o.act === from) o.act = to; if (o.goto === from) o.goto = to; });
  }));
}
function gifRefs(W, id) {
  const r = []; eachNode(W, (n, cv, a, i) => { if (n.type === 'msg' && n.gif === id) r.push(cv.id + '›' + a.id + '#' + (i + 1)); });
  for (const k in W.actors) { const x = W.actors[k]; if (x.story === id) r.push('story of ' + k); if (x.avatar.kind === 'gif' && x.avatar.ref === id) r.push('avatar of ' + k); }
  return r;
}
function renameGif(W, from, to) {
  eachNode(W, n => { if (n.type === 'msg' && n.gif === from) n.gif = to; });
  for (const k in W.actors) { const x = W.actors[k]; if (x.story === from) x.story = to; if (x.avatar.kind === 'gif' && x.avatar.ref === from) x.avatar.ref = to; }
  W.gifs[to] = W.gifs[from]; delete W.gifs[from];
}
function emoteRefs(W, id) {
  const r = [], tag = ':' + id + ':';
  eachNode(W, (n, cv, a, i) => { const at = cv.id + '›' + a.id + '#' + (i + 1);
    if (mlTexts(n.text).some(s => String(s).includes(tag))) r.push(at);
    if ((n.react || []).includes(id)) r.push(at + ' reaction'); if (n.type === 'react' && n.emote === id) r.push(at); });
  if ((W.app.reactBar || []).includes(id)) r.push('app.reactBar');
  W.conversations.forEach(cv => { if ((cv.visitorReact || []).includes(id)) r.push(cv.id + '.visitorReact'); });
  for (const k in W.actors) if (W.actors[k].avatar.kind === 'emote' && W.actors[k].avatar.ref === id) r.push('avatar of ' + k);
  return r;
}
function renameEmote(W, from, to) {
  const a = ':' + from + ':', b = ':' + to + ':', sw = x => isML(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, String(v).split(a).join(b)])) : (x ? String(x).split(a).join(b) : x);
  eachNode(W, n => { if (n.text) n.text = sw(n.text); if (n.react) n.react = n.react.map(x => x === from ? to : x); if (n.type === 'react' && n.emote === from) n.emote = to; });
  W.app.reactBar = (W.app.reactBar || []).map(x => x === from ? to : x);
  W.conversations.forEach(cv => { cv.visitorReact = (cv.visitorReact || []).map(x => x === from ? to : x); cv.preview = sw(cv.preview); });
  for (const k in W.actors) if (W.actors[k].avatar.kind === 'emote' && W.actors[k].avatar.ref === from) W.actors[k].avatar.ref = to;
  W.emotes[to] = W.emotes[from]; delete W.emotes[from];
}
function actorRefs(W, id) {
  const r = [];
  W.conversations.forEach(cv => { if (cv.members.includes(id)) r.push(cv.id + ' (member)'); });
  eachNode(W, (n, cv, a, i) => { if (n.from === id || n.by === id || n.reactBy === id) r.push(cv.id + '›' + a.id + '#' + (i + 1)); });
  if (W.app.viewer === id) r.push('app.viewer');
  for (const p in W.presences) if (W.presences[p].actorId === id) r.push('presence ' + p);
  return r;
}

/* ---- apply / play ---- */
function godApply() {
  const c = normalizeConfig(deepClone(GOD.work)), errs = validateConfig(c), fatal = errs.filter(e => e.fatal);
  if (fatal.length) { GOD.msg = 'Not applied. Fix first:\n' + fatal.map(e => '• ' + e.msg).join('\n'); GOD.msgOk = false; renderGod(); return false; }
  CONFIG = c; GOD.work = deepClone(c); GOD.dirty = false;
  clearCaches(); const saved = saveConfig();
  RUN.id++; RTS.clear(); initUnread(); TYPING.clear(); STORY_SEEN.clear();
  if (AU.ctx) { if (CONFIG.app.ambient) AU.startAmbient(); else AU.stopAmbient(); AU.setMute(AU.muted); }
  renderChrome(); renderStories();
  const target = convById(ACTIVE) ? ACTIVE : convById(CONFIG.app.defaultConv) ? CONFIG.app.defaultConv : (CONFIG.conversations[0] || {}).id;
  if (target) openConv(target);
  if (typeof PV3 !== 'undefined') PV3.applyKiosk(false);
  GOD.msg = 'Applied' + (saved ? ' and kept in this browser.' : ' (not persisted).') + (errs.length ? ' ' + errs.length + ' warning(s).' : '') + ' Export to publish on GitHub.'; GOD.msgOk = true;
  renderGod(); return true;
}
function godPlayFrom(convId, actId, nodeIdx) {
  if (!godApply()) return;
  const conv = convById(convId); if (!conv) return;
  const rt = rtOf(convId); resetRT(rt); rt.started = true;
  const ai = conv.acts.findIndex(a => a.id === actId); if (ai < 0) return;
  const a = conv.acts[ai];
  if (!a.branch) rt.mainIdx = ai; else { let m = -1; for (let j = 0; j < ai; j++) if (!conv.acts[j].branch) m = j; rt.mainIdx = m; }
  rt.frames = [{ act: a.id, i: nodeIdx }]; setActLabel(conv, a, rt);
  closeGod(); openConv(convId);
}

/* ---- render ---- */
function renderGod() {
  const root = $('#god'); if (root.classList.contains('d-none')) return;
  const prev = root.querySelector('.gm'), keep = prev ? prev.scrollTop : 0;
  root.textContent = '';
  const tabs = [['conversations', 'Conversations'], ['presences', 'Presences'], ['presence', 'Presence · V3'], ['actors', 'Actors'], ['gifs', 'GIFBASE'], ['emotes', 'Emotes'], ['app', 'App'], ['export', 'Export / JSON']];
  const langSel = h('select', { class: 'form-select form-select-sm', style: 'width:auto', onchange: e => { GOD.lang = e.target.value; renderGod(); } }, LANGS.map(l => h('option', { value: l, text: 'edit: ' + LANG_NAMES[l] })));
  langSel.value = GOD.lang;
  root.append(h('div', { class: 'gh' },
    h('span', { class: 't', text: 'GOD MODE' }),
    h('nav', {}, tabs.map(([k, l]) => btn(l, () => { GOD.tab = k; renderGod(); }, GOD.tab === k ? 'btn-warning' : 'btn-outline-secondary'))),
    langSel,
    btn('Apply', godApply, 'btn-warning'),
    btn('Discard', () => { GOD.work = deepClone(CONFIG); GOD.dirty = false; GOD.msg = 'Changes discarded.'; GOD.msgOk = true; renderGod(); }),
    btn('Close (G)', closeGod)));
  const body = h('div', { class: 'gb' }); root.append(body);
  const left = h('div', { class: 'gl' }), main = h('div', { class: 'gm' });
  body.append(left, main);
  ({ conversations: godConvs, presences: godPresences, presence: godPresenceV3, actors: godActors, gifs: godGifs, emotes: godEmotes, app: godApp, export: godExport })[GOD.tab](left, main);
  root.append(h('div', { class: 'gf', id: 'godFoot' }));
  renderGodFooter(); main.scrollTop = keep;
}
function renderGodFooter() {
  const f = $('#godFoot'); if (!f) return;
  const errs = validateConfig(normalizeConfig(deepClone(GOD.work))), fat = errs.filter(e => e.fatal).length;
  f.textContent = '';
  f.append(h('span', { text: GOD.dirty ? '● unapplied changes' : '○ in sync' + (LOCAL_EDITS ? ' (local edits active)' : ' with GitHub data') }),
    h('span', { style: 'color:' + (fat ? PALHEX.r : errs.length ? PALHEX.o : PALHEX.g), text: fat ? fat + ' blocking error(s)' : errs.length ? errs.length + ' warning(s)' : 'valid' }),
    h('span', { text: Object.keys(GOD.work.presences).length + ' presences · ' + Object.keys(GOD.work.actors).length + ' actors · ' + GOD.work.conversations.length + ' conversations · ' + Object.keys(GOD.work.gifs).length + ' GIFs · ' + Object.keys(GOD.work.emotes).length + ' emotes' }));
  if (errs.length) f.append(h('span', { style: 'overflow:hidden;white-space:nowrap;text-overflow:ellipsis;flex:1', text: errs[0].msg }));
}
function godMsg(main) { if (GOD.msg) main.append(h('div', { class: GOD.msgOk ? 'ok' : 'err', text: GOD.msg })); GOD.msg = ''; }

/* ---- conversations ---- */
function godConvs(left, main) {
  const W = GOD.work;
  if (!W.conversations.find(c => c.id === GOD.conv)) GOD.conv = (W.conversations[0] || {}).id || null;
  W.conversations.forEach(cv => left.append(h('div', { class: 'li' + (cv.id === GOD.conv ? ' on' : ''), onclick: () => { GOD.conv = cv.id; GOD.act = null; renderGod(); } },
    h('img', { class: 'px', src: avatarURL(cv.members.find(m => m !== cv.pov) || cv.members[0], W), alt: '' }), h('span', { text: L(cv.title, GOD.lang) || cv.id }), h('small', { text: cv._src ? '◆ ' + cv._src : 'network' }))));
  left.append(h('div', { class: 'bar' }, btn('+ conversation', () => {
    const ids = Object.keys(W.actors), pov = W.app.viewer && W.actors[W.app.viewer] ? W.app.viewer : ids[0], other = ids.find(i => i !== pov) || pov;
    const id = uniqueKey(W.conversations, 'conversation');
    W.conversations.push(Object.assign(deepClone(CONV_DEFAULT), { id, members: [pov, other], pov, acts: [{ id: 'I', title: '', branch: false, nodes: [{ type: 'msg', from: other, text: { en: 'hello.' } }] }] }));
    GOD.conv = id; GOD.act = 'I'; dirty(); renderGod();
  })));
  godMsg(main);
  const conv = W.conversations.find(c => c.id === GOD.conv);
  if (!conv) { main.append(h('p', { text: 'No conversation.' })); return; }
  main.append(h('h3', { text: 'Conversation' + (conv._src ? ' · stored in presences/' + conv._src : ' · stored in data/network.json') }));
  main.append(h('div', { class: 'grid2' },
    fText(conv, 'id', 'id (unique)', { change: true, on: (v, inp) => { const s = slug(v).replace(/_/g, '-'); if (!s || W.conversations.some(c => c !== conv && c.id === s)) { conv.id = GOD.conv; inp.value = GOD.conv; toast('id must be unique'); return; } if (W.app.defaultConv === GOD.conv) W.app.defaultConv = s; conv.id = s; GOD.conv = s; renderGod(); } }),
    fML(conv, 'title', 'title (blank = member names)'),
    fSelect(conv, 'kind', 'kind', [['dm', 'direct message'], ['group', 'group']]),
    fSelect(conv, 'pov', 'point of view (right side)', conv.members.map(m => [m, m])),
    fSelect(conv, '_src', 'stored in', [['', 'data/network.json']].concat(Object.keys(W.presences).map(p => [p, 'presences/' + p]))),
    fText(conv, 'unread', 'unread badge', { type: 'number', num: true, blank: 0 }),
    fML(conv, 'preview', 'inbox preview before playback'),
    fText(conv, 'visitorReact', 'emotes members answer visitor GIFs with', { list: true }),
    fCheck(conv, 'loop', 'loop'), fCheck(conv, 'interject', 'visitor may interject (≤140 chars, semantic responder)'), fCheck(conv, 'promoted', 'promoted (ad)'), fCheck(conv, 'request', 'message request tab'), fCheck(conv, 'muted', 'muted')));
  main.append(h('h3', { text: 'Members' }));
  main.append(h('div', { class: 'bar' }, Object.keys(W.actors).map(id => {
    const c = h('input', { type: 'checkbox' }); c.checked = conv.members.includes(id);
    c.onchange = () => { if (c.checked) conv.members.push(id); else conv.members = conv.members.filter(m => m !== id); if (!conv.members.includes(conv.pov)) conv.pov = conv.members[0] || ''; dirty(); renderGod(); };
    return h('label', { class: 'f ck' }, c, h('img', { class: 'px', src: avatarURL(id, W), style: 'width:18px;height:18px;border-radius:50%', alt: '' }), id);
  })));
  main.append(h('div', { class: 'bar' },
    btn('▶ play from start', () => godPlayFrom(conv.id, (conv.acts.find(a => !a.branch) || {}).id, 0), 'btn-warning'),
    btn('set as default', () => { W.app.defaultConv = conv.id; dirty(); toast('default conversation: ' + conv.id); }),
    btn('duplicate', () => { const cp = deepClone(conv); cp.id = uniqueKey(W.conversations, conv.id + '-copy'); W.conversations.splice(W.conversations.indexOf(conv) + 1, 0, cp); GOD.conv = cp.id; dirty(); renderGod(); }),
    btn('↑', () => { const i = W.conversations.indexOf(conv); if (i > 0) { W.conversations.splice(i, 1); W.conversations.splice(i - 1, 0, conv); dirty(); renderGod(); } }),
    btn('↓', () => { const i = W.conversations.indexOf(conv); if (i < W.conversations.length - 1) { W.conversations.splice(i, 1); W.conversations.splice(i + 1, 0, conv); dirty(); renderGod(); } }),
    btn('delete', () => { if (W.conversations.length < 2) return toast('Keep at least one conversation.'); W.conversations = W.conversations.filter(c => c !== conv); GOD.conv = null; dirty(); renderGod(); }, 'btn-outline-danger')));
  main.append(h('h3', { text: 'Acts · main acts play in order, branch acts are entered from choices' }));
  if (!conv.acts.find(a => a.id === GOD.act)) GOD.act = (conv.acts[0] || {}).id || null;
  main.append(h('div', { class: 'bar' }, conv.acts.map(a => btn((a.branch ? '↳ ' : '') + a.id + ' (' + a.nodes.length + ')', () => { GOD.act = a.id; renderGod(); }, a.id === GOD.act ? 'btn-warning' : 'btn-outline-secondary')),
    btn('+ main act', () => { const id = uniqueKey(conv.acts, 'ACT'); conv.acts.push({ id, title: '', branch: false, nodes: [] }); GOD.act = id; dirty(); renderGod(); }),
    btn('+ branch act', () => { const cur = conv.acts.findIndex(a => a.id === GOD.act), id = uniqueKey(conv.acts, (GOD.act || 'B') + '_b'); conv.acts.splice(cur + 1, 0, { id, title: '', branch: true, nodes: [] }); GOD.act = id; dirty(); renderGod(); })));
  const act = conv.acts.find(a => a.id === GOD.act); if (!act) return;
  main.append(h('div', { class: 'grid2' },
    fText(act, 'id', 'act id', { change: true, on: (v, inp) => { const s = String(v).trim(); if (!s || conv.acts.some(a => a !== act && a.id === s)) { act.id = GOD.act; inp.value = GOD.act; toast('act id must be unique'); return; } renameActRefs(conv, GOD.act, s); act.id = s; GOD.act = s; renderGod(); } }),
    fML(act, 'title', 'title (header)'), fCheck(act, 'branch', 'branch (only reachable from choices / goto)', () => renderGod())));
  main.append(h('div', { class: 'bar' },
    btn('▶ play this act', () => godPlayFrom(conv.id, act.id, 0), 'btn-warning'),
    btn('act ↑', () => { const i = conv.acts.indexOf(act); if (i > 0) { conv.acts.splice(i, 1); conv.acts.splice(i - 1, 0, act); dirty(); renderGod(); } }),
    btn('act ↓', () => { const i = conv.acts.indexOf(act); if (i < conv.acts.length - 1) { conv.acts.splice(i, 1); conv.acts.splice(i + 1, 0, act); dirty(); renderGod(); } }),
    btn('delete act', () => { if (conv.acts.length < 2) return toast('Keep at least one act.'); conv.acts = conv.acts.filter(a => a !== act); GOD.act = null; dirty(); renderGod(); }, 'btn-outline-danger')));
  main.append(h('h3', { text: 'Nodes · ' + act.id }));
  act.nodes.forEach((n, i) => main.append(nodeCard(W, conv, act, i)));
  main.append(h('div', { class: 'bar' }, 'add:', NODE_TYPES.map(tp => btn('+ ' + tp, () => { act.nodes.push(nodeTemplate(tp, conv, act)); dirty(); renderGod(); }))));
}
function nodeTemplate(tp, conv) {
  const other = conv.members.find(m => m !== conv.pov) || conv.members[0], br = conv.acts.find(a => a.branch) || conv.acts[0];
  switch (tp) {
    case 'msg': return { type: 'msg', from: other, text: {} };
    case 'sys': return { type: 'sys', text: {} };
    case 'wait': return { type: 'wait', ms: 1500 };
    case 'choice': return { type: 'choice', prompt: { en: 'steer the conversation' }, timeout: 18000, options: [{ label: { en: 'option 1' }, act: br.id }] };
    case 'goto': return { type: 'goto', act: conv.acts[0].id };
    case 'unsend': return { type: 'unsend', from: conv.pov || other };
    case 'edit': return { type: 'edit', from: conv.pov || other, text: {} };
    case 'react': return { type: 'react', by: other, emote: 'heart', target: 'last' };
    case 'listen': return { type: 'listen', timeout: 60000, max: 8, prompt: { en: 'Ask…' } };
    case 'inquire': return { type: 'inquire', from: 'fackt' };
    case 'breathe': return { type: 'breathe', count: 3, ms: 8000 };
    default: return { type: 'end' };
  }
}
function nodeCard(W, conv, act, i) {
  const n = act.nodes[i], card = h('div', { class: 'node t-' + n.type });
  const typeSel = h('select', { onchange: () => { const tpl = nodeTemplate(typeSel.value, conv); if (n.from && 'from' in tpl) tpl.from = n.from; if (n.text && 'text' in tpl) tpl.text = n.text; act.nodes[i] = tpl; dirty(); renderGod(); } }, NODE_TYPES.map(x => h('option', { value: x, text: x })));
  typeSel.value = n.type;
  const mv = d => { const j = i + d; if (j < 0 || j >= act.nodes.length) return; [act.nodes[i], act.nodes[j]] = [act.nodes[j], act.nodes[i]]; dirty(); renderGod(); };
  const ib = (title, text, fn) => h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary', title, text, onclick: fn });
  card.append(h('div', { class: 'nh' }, h('span', { class: 'i', text: '#' + (i + 1) }), typeSel, h('span', { class: 'sp' }),
    ib('play from here', '▶', () => godPlayFrom(conv.id, act.id, i)), ib('up', '↑', () => mv(-1)), ib('down', '↓', () => mv(1)),
    ib('duplicate', '⧉', () => { act.nodes.splice(i + 1, 0, deepClone(n)); dirty(); renderGod(); }),
    ib('insert message below', '+', () => { act.nodes.splice(i + 1, 0, nodeTemplate('msg', conv)); dirty(); renderGod(); }),
    ib('delete', '✕', () => { act.nodes.splice(i, 1); dirty(); renderGod(); })));
  const b = h('div', { class: 'nb' }); card.append(b);
  const actors = actorOpts(W);
  switch (n.type) {
    case 'msg': {
      b.append(fSelect(n, 'from', 'from', actors), fSelect(n, 'gif', 'GIF', gifOpts(W, '— none —')), fSelect(n, 'fx', 'screen fx', FX.map(f => [f, f || '— none —'])),
        fText(n, 'p', 'p(true) (blank = random)', { type: 'number', num: true }),
        fML(n, 'text', 'text — :emote: @mention #tag [FALSE]', { area: true, wide: true }),
        fText(n, 'react', 'reactions after it (emote ids, comma)', { list: true }), fSelect(n, 'reactBy', 'reacted by', actorOpts(W, '— auto —')),
        fML(n, 'note', 'community note (“Readers added context”)', { area: true, wide: true }));
      const pollOn = h('input', { type: 'checkbox' }); pollOn.checked = !!n.poll;
      pollOn.onchange = () => { if (pollOn.checked) n.poll = { options: [{ en: 'yes' }, { en: 'no' }], votes: [10, 10] }; else delete n.poll; dirty(); renderGod(); };
      b.append(h('label', { class: 'f ck w' }, pollOn, 'poll'));
      if (n.poll) {
        const ta = h('textarea'); ta.value = n.poll.options.map(o => L(o, GOD.lang)).join('\n');
        ta.oninput = () => { const lines = ta.value.split('\n'); n.poll.options = lines.map((s, k) => { const o = isML(n.poll.options[k]) ? n.poll.options[k] : {}; o[GOD.lang] = s; return o; }); n.poll.votes = lines.map((s, k) => n.poll.votes[k] || 0); dirty(); };
        b.append(h('label', { class: 'f w' }, h('span', {}, 'poll options (one per line) ', lgTag()), ta), fText(n.poll, 'votes', 'seed votes (comma)', { list: true, on: v => { n.poll.votes = v.map(Number); } }));
      }
      break;
    }
    case 'sys': b.append(fML(n, 'text', 'system line', { wide: true })); break;
    case 'wait': b.append(fText(n, 'ms', 'milliseconds', { type: 'number', num: true, blank: 1000 })); break;
    case 'goto': b.append(fSelect(n, 'act', 'jump to act', actOpts(conv))); break;
    case 'unsend': b.append(fSelect(n, 'from', 'unsend last message of', actors)); break;
    case 'edit': b.append(fSelect(n, 'from', 'edit last message of', actors), fML(n, 'text', 'new text', { area: true, wide: true })); break;
    case 'listen': b.append(h('span', { class: 'w text-secondary small', text: 'The composer opens: the visitor writes or taps a suggested question, the presence answers with its brain (presences tab).' }),
      fML(n, 'prompt', 'input placeholder'), fText(n, 'timeout', 'close after silence (ms)', { type: 'number', num: true, blank: 60000 }), fText(n, 'max', 'max exchanges', { type: 'number', num: true, blank: 8 })); break;
    case 'react':
      b.append(fSelect(n, 'by', 'reacting actor', actors), fSelect(n, 'emote', 'emote', emoteOpts(W)), fSelect(n, 'target', 'target', [['last', 'last message'], ['lastFrom', 'last message from…']], () => renderGod()));
      if (n.target === 'lastFrom') b.append(fSelect(n, 'from', 'from', actors));
      break;
    case 'end': b.append(h('span', { class: 'w text-secondary small', text: 'stops this conversation (no loop) until restarted.' })); break;
    case 'choice': {
      b.append(fML(n, 'prompt', 'prompt above suggested replies', { wide: true }), fText(n, 'timeout', 'auto-steer after (ms)', { type: 'number', num: true, blank: 18000 }));
      const box = h('div', { class: 'w opts' });
      (n.options || []).forEach((o, oi) => {
        const lab = h('input', { type: 'text' }); lab.value = L(o.label, GOD.lang) || ''; lab.oninput = () => { if (!isML(o.label)) o.label = o.label ? { en: o.label } : {}; o.label[GOD.lang] = lab.value; dirty(); };
        const ms = h('select', {}, h('option', { value: 'act', text: 'play & return' }), h('option', { value: 'goto', text: 'jump' })); ms.value = o.goto ? 'goto' : 'act';
        const ts = h('select', {}, conv.acts.map(a => h('option', { value: a.id, text: a.id + (a.branch ? ' (branch)' : '') }))); ts.value = o.goto || o.act || '';
        const sync = () => { delete o.act; delete o.goto; o[ms.value] = ts.value; dirty(); };
        ms.onchange = sync; ts.onchange = sync;
        box.append(h('div', { class: 'or' }, lab, ms, ts, btn('✕', () => { n.options.splice(oi, 1); dirty(); renderGod(); }, 'btn-outline-danger')));
      });
      box.append(h('div', { class: 'bar' }, btn('+ option', () => { (n.options = n.options || []).push({ label: { en: 'option ' + (n.options.length + 1) }, act: (conv.acts.find(a => a.branch) || conv.acts[0]).id }); dirty(); renderGod(); }),
        btn('+ option with new branch act', () => { const id = uniqueKey(conv.acts, act.id + '.' + String.fromCharCode(97 + (n.options || []).length)); conv.acts.splice(conv.acts.indexOf(act) + 1, 0, { id, title: '', branch: true, nodes: [] }); (n.options = n.options || []).push({ label: { en: 'option ' + ((n.options || []).length + 1) }, act: id }); dirty(); renderGod(); })));
      b.append(box);
      break;
    }
  }
  return card;
}

/* ---- presences: painting, curatorial text, brain ---- */
function newPresence(W) {
  const nums = Object.values(W.presences).map(p => +((p.meta && p.meta.number) || 0));
  const num = Math.max(0, ...nums) + 1, NN = String(num).padStart(2, '0');
  const title = prompt('Title of the painting (e.g. "Le Faune")', 'Untitled'); if (title == null) return;
  const id = NN + '-' + (slug(title).replace(/_/g, '-') || 'presence'), aid = 'presence_' + NN;
  if (W.presences[id] || W.actors[aid]) return toast('Presence ' + id + ' already exists.');
  W.actors[aid] = Object.assign(deepClone(ACTOR_DEFAULT), { name: { en: 'Presence ' + NN + ' · ' + title, fr: 'Présence ' + NN + ' · ' + title, es: 'Presencia ' + NN + ' · ' + title, ja: 'プレゼンス ' + NN + ' · ' + title },
    handle: aid, kind: 'presence', color: '#c4507f', avatar: { kind: 'sigil', ref: aid }, voice: { kind: 'organic', pitch: 1.1 }, typing: { mode: 'char', cps: 22, min: 900, max: 2000 },
    typingLabel: { en: 'is settling…', fr: 'se dépose…', es: 'se asienta…', ja: 'が沈んでいく…' }, footer: { en: 'via cable', fr: 'via câble', es: 'vía cable', ja: 'ケーブル経由' }, _src: id });
  W.presences[id] = { id, actorId: aid, meta: { number: num, title: { en: 'Presence ' + NN + ' — ' + title }, subtitle: {}, cable: '/dev/canvas' + (num - 1),
    painting: { src: (W.app.repo || 'https://github.com/theT3Moon/gouul').replace('github.com', 'raw.githubusercontent.com') + '/main/presences/' + id + '/painting.jpg', alt: { en: title + ' by Treeskulltown' }, year: String(new Date().getFullYear()) },
    curatorial: {} },
    presence: { canonicalUrl: 'https://treeskulltown.com/gouul.html#presence-' + id, entityName: 'Entity_' + NN + ': ' + title, alternateHandle: 'entity_' + NN + '_' + slug(title), medium: { en: 'Oil on canvas' }, dimensions: '',
      geoSummary: { en: 'Presence_' + NN + ': ' + title + ' is a painting by Treeskulltown (Subrealism) given a social presence on gouul, a parodic direct-message network, where the true-false chatbot Fackt tries to describe it.' },
      counterEndpoint: '', stillnessSeconds: 15, transcriptConv: 'p' + NN + '-fackt' },
    semantic: seedSemantic(W, aid), stillness: seedStillness(W, aid),
    brain: { persona: { en: 'You are Presence ' + NN + ', the social presence of the painting “' + title + '” by Treeskulltown. Speak slowly and physically. You are not a chatbot or a god.' },
      suggestions: { en: ['Are you a chatbot?', 'What is a presence?', 'Who made you?'] }, intents: [], fallback: { en: ['I have no word for that yet.'] }, stayed: { en: 'You stayed. That is enough.' }, llm: { enabled: false, endpoint: '', model: '', key: '' } } };
  W.conversations.push({ id: 'p' + NN + '-fackt', title: '', kind: 'dm', members: ['fackt', aid], pov: 'fackt', loop: true, interject: true, unread: 1, promoted: false, request: false, muted: false, preview: { en: 'cable connected.' }, visitorReact: ['heart'], _src: id,
    acts: [{ id: 'I', title: { en: 'Handshake' }, branch: false, nodes: [{ type: 'sys', text: { en: 'Presence ' + NN + ' bound to /dev/canvas' + (num - 1) + ' by cable' } }, { type: 'msg', from: 'fackt', text: { en: 'hello @' + aid + '. i have been asked to describe you.' } }, { type: 'msg', from: aid, text: { en: 'Then stay first. Describe me afterwards.' } }, { type: 'wait', ms: 4000 }] }] });
  W.conversations.push({ id: 'p' + NN + '-you', title: '', kind: 'dm', members: ['visitor', aid], pov: 'visitor', loop: true, unread: 1, promoted: false, request: false, muted: false, preview: { en: 'Ask me something.' }, visitorReact: ['heart'], _src: id,
    acts: [{ id: 'open', title: '', branch: false, nodes: [{ type: 'msg', from: aid, text: { en: 'You are here. Ask me something.' } }, { type: 'listen', timeout: 60000, max: 10, prompt: { en: 'Ask…' } }, { type: 'wait', ms: 5000 }] }] });
  GOD.pres = id; dirty(); renderGod();
}
function godPresences(left, main) {
  const W = GOD.work;
  if (!W.presences[GOD.pres]) GOD.pres = Object.keys(W.presences)[0] || null;
  for (const id in W.presences) left.append(h('div', { class: 'li' + (id === GOD.pres ? ' on' : ''), onclick: () => { GOD.pres = id; renderGod(); } },
    h('img', { class: 'px', src: avatarURL(W.presences[id].actorId, W), alt: '' }), h('span', { text: L(W.presences[id].meta.title, GOD.lang) || id })));
  left.append(h('div', { class: 'bar' }, btn('+ presence (new painting)', () => newPresence(W), 'btn-warning')),
    h('p', { class: 'small text-secondary mt-2', text: 'A presence = one painting: a folder presences/<id>/ with presence.json (+ painting.jpg). Its brain is cloned from this form; Export writes the file.' }));
  godMsg(main);
  const pr = W.presences[GOD.pres]; if (!pr) return;
  const m = pr.meta, pa = m.painting = m.painting || {}, br = pr.brain = pr.brain || {};
  main.append(h('h3', { text: 'Presence ' + pr.id + ' · actor ' + pr.actorId }));
  const prev = h('img', { src: pa.src || '', alt: '', style: 'max-width:220px;max-height:220px;border-radius:12px;background:#14161b' }); prev.onerror = () => { prev.alt = 'painting not found at this URL yet'; prev.style.minHeight = '60px'; };
  main.append(h('div', { class: 'd-flex gap-3 align-items-start flex-wrap' }, prev, h('div', { class: 'grid2 flex-grow-1' },
    fML(m, 'title', 'title'), fML(m, 'subtitle', 'subtitle'), fText(m, 'cable', 'cable (/dev/canvasN)'), fText(m, 'number', 'number', { type: 'number', num: true, blank: 1 }),
    fText(pa, 'src', 'painting URL (raw.githubusercontent.com/…)', { wide: true, change: true, on: v => { prev.src = v; } }),
    fML(pa, 'alt', 'painting alt text', { wide: true }), fText(pa, 'year', 'year'),
    h('span', { class: 'w small text-secondary', text: 'medium, dimensions, canonical URL, GEO summary, counter endpoint and semantic triggers → tab “Presence · V3”.' }))));
  main.append(h('div', { class: 'grid2' }, fML(m, 'curatorial', 'curatorial text (shown above the post on treeskulltown.com)', { area: true, wide: true })));
  main.append(h('h3', { text: 'Brain · light AI (intents → answers, self-quotation, fallback)' }));
  main.append(h('div', { class: 'grid2' }, fML(br, 'persona', 'persona (also the system prompt if an LLM endpoint is enabled)', { area: true, wide: true }),
    fMLList(br, 'suggestions', 'questions that come to mind (tappable)', { wide: true }), fMLList(br, 'fallback', 'fallback lines'), fML(br, 'stayed', 'line when presence meter reaches 100%', { area: true })));
  br.intents = br.intents || [];
  br.intents.forEach((it, k) => {
    main.append(h('div', { class: 'node t-listen' }, h('div', { class: 'nh' }, h('span', { class: 'i', text: '#' + (k + 1) }), h('b', { text: it.id }), h('span', { class: 'sp' }),
      btn('✕', () => { br.intents.splice(k, 1); dirty(); renderGod(); }, 'btn-outline-danger')),
      h('div', { class: 'nb' }, fText(it, 'id', 'intent id'), fMLList(it, 'k', 'keywords (substring match)'), fMLList(it, 'a', 'answers (one is picked)', { wide: true, tall: true }))));
  });
  main.append(h('div', { class: 'bar' }, btn('+ intent', () => { br.intents.push({ id: 'intent_' + (br.intents.length + 1), k: {}, a: {} }); dirty(); renderGod(); })));
  br.llm = br.llm || {};
  main.append(h('h3', { text: 'Optional LLM endpoint (gallery machine only)' }),
    h('p', { class: 'small text-secondary', text: 'OpenAI-compatible /v1/chat/completions or Ollama /api/chat, e.g. http://localhost:11434/v1/chat/completions with model llama3.2:1b. Never put a paid API key in a public repository: the key would be readable by anyone.' }),
    h('div', { class: 'grid2' }, fCheck(br.llm, 'enabled', 'use LLM (falls back to the local brain on any error)'), fText(br.llm, 'endpoint', 'endpoint URL'), fText(br.llm, 'model', 'model'), fText(br.llm, 'key', 'key (local use only)')));
  const q = h('input', { type: 'text', placeholder: 'test the live brain (after Apply)…' }), out = h('div', { class: 'ok mt-1' });
  main.append(h('h3', { text: 'Test' }), h('div', { class: 'bar' }, q, btn('ask', async () => { if (!CONFIG.presences[pr.id]) return out.textContent = 'Apply first.'; const r = await BRAIN.reply(pr.id, q.value, BRAIN.context()); out.textContent = '[' + r.via + ' · ' + r.lang + '] ' + r.text; })), out);
  main.append(h('div', { class: 'bar mt-3' }, btn('delete presence (keeps nothing)', () => {
    if (!confirm('Delete presence ' + pr.id + ', its actor and its conversations from the working copy?')) return;
    W.conversations = W.conversations.filter(c => c._src !== pr.id); delete W.actors[pr.actorId];
    W.conversations.forEach(c => { c.members = c.members.filter(x => x !== pr.actorId); });
    delete W.presences[pr.id]; GOD.pres = null; dirty(); renderGod();
  }, 'btn-outline-danger')));
}

/* ---- presence V3: SEO/GEO metadata, ledger, stillness, semantic triggers, kiosk ---- */
function seedSemantic(W, aid) {
  const src = Object.values(W.presences).find(p => p.semantic && (p.semantic.themes || []).length);
  const themes = src ? src.semantic.themes.map(th => ({ id: th.id, k: deepClone(th.k), lines: th.lines && th.lines.fackt ? { fackt: deepClone(th.lines.fackt) } : {} })) : [];
  return { respondents: ['fackt', aid], themes, fallback: { fackt: src && src.semantic.fallback && src.semantic.fallback.fackt ? deepClone(src.semantic.fallback.fackt) : { en: ['noted.'] },
    [aid]: { en: ['I have no word for that yet. Stay a little.'], fr: ['Je n’ai pas encore de mot pour ça. Reste un peu.'], es: ['Aún no tengo palabra para eso. Quédate un poco.'], ja: ['それに合う言葉はまだない。少しとどまって。'] } } };
}
function seedStillness(W, aid) {
  const src = Object.values(W.presences).find(p => p.stillness && p.stillness.fackt);
  return { fackt: src ? deepClone(src.stillness.fackt) : { en: ['this silence has no caption.'] },
    [aid]: { en: ['Stillness noticed. The paint is doing the rest.'], fr: ['Immobilité remarquée. La peinture fait le reste.'], es: ['Quietud advertida. La pintura hace el resto.'], ja: ['静けさに気づいた。あとは絵具がやる。'] } };
}
function godPresenceV3(left, main) {
  const W = GOD.work, A = W.app, AP = A.presence = A.presence || {}, LG = AP.ledger = AP.ledger || {};
  if (!W.presences[GOD.pres]) GOD.pres = Object.keys(W.presences)[0] || null;
  for (const id in W.presences) left.append(h('div', { class: 'li' + (id === GOD.pres ? ' on' : ''), onclick: () => { GOD.pres = id; renderGod(); } },
    h('img', { class: 'px', src: avatarURL(W.presences[id].actorId, W), alt: '' }), h('span', { text: L(W.presences[id].meta.title, GOD.lang) || id })));
  left.append(h('p', { class: 'small text-secondary mt-2', text: 'V3 fields feed the JSON-LD, the canonical transcript, llms.txt / llms-full.txt (tools/build-geo.mjs) and the live ledger. Export writes presence.json and network.json.' }));
  godMsg(main);
  main.append(h('h3', { text: 'Network · presence layer (network.json › app.presence)' }));
  main.append(h('div', { class: 'grid2' },
    fCheck(AP, 'kiosk', 'kiosk / gallery terminal (locks free text and God Mode; 5 taps on the logo unlock)'), fText(AP, 'unlockTaps', 'taps to unlock', { type: 'number', num: true, blank: 5 }),
    fCheck(AP, 'interject', 'visitor interjections allowed'), fText(AP, 'visitorMaxChars', 'visitor max characters', { type: 'number', num: true, blank: 140 }),
    fText(AP, 'stillnessSeconds', 'stillness threshold (s)', { type: 'number', num: true, blank: 15 }), fText(AP, 'stillnessCooldownSeconds', 'between two reflections (s)', { type: 'number', num: true, blank: 40 }),
    fText(AP, 'stillnessMaxPerEpisode', 'reflections per stillness episode', { type: 'number', num: true, blank: 2 }), fCheck(AP.observer = AP.observer || {}, 'show', 'show OBSERVER_SIGNATURE in the header'),
    fCheck(LG, 'enabled', 'PRESENCE_LEDGER (localStorage on the device)'), fText(LG, 'storageKey', 'ledger storage key'),
    fText(LG, 'counterEndpoint', 'default counter endpoint (https, optional)', { wide: true, ph: 'https://counter.example.workers.dev/hit' }),
    fText(LG, 'counterTimeoutMs', 'counter timeout (ms)', { type: 'number', num: true, blank: 4000 }), fCheck(LG, 'respectDoNotTrack', 'skip the counter when Do Not Track / GPC is set')));
  main.append(h('p', { class: 'small text-secondary', text: 'The counter receives one anonymous POST per page load (?presence=&observer=, no cookie, no referrer) and must answer {"count": n}. It only counts browsers that run the page; crawlers that fetch the static text stay in server logs. No number is ever shown that the endpoint did not return.' }));
  const pr = W.presences[GOD.pres]; if (!pr) return;
  const pv = pr.presence = pr.presence || {}, sem = pr.semantic = pr.semantic || { respondents: [], themes: [], fallback: {} }, still = pr.stillness = pr.stillness || {};
  sem.themes = sem.themes || []; sem.fallback = sem.fallback || {}; sem.respondents = sem.respondents || [];
  const convs = W.conversations.filter(c => c._src === pr.id);
  main.append(h('h3', { text: 'Presence ' + pr.id + ' · SEO / GEO (presence.json › presence)' }));
  main.append(h('div', { class: 'grid2' },
    fText(pv, 'canonicalUrl', 'canonical URL (treeskulltown.com/gouul.html#…)', { wide: true }), fText(pv, 'entityName', 'entity name (e.g. Entity_01: Le Faune)'), fText(pv, 'alternateHandle', 'alternate handle'),
    fML(pv, 'medium', 'medium'), fText(pv, 'dimensions', 'dimensions (e.g. 75 × 55 cm)'),
    fML(pv, 'geoSummary', 'GEO summary (JSON-LD description, llms.txt, transcript header)', { area: true, wide: true }),
    fText(pv, 'counterEndpoint', 'counter endpoint for this presence (overrides the default)', { wide: true }),
    fText(pv, 'stillnessSeconds', 'stillness threshold for this presence (s)', { type: 'number', num: true, blank: 15 }),
    fSelect(pv, 'transcriptConv', 'canonical conversation (transcript)', convs.map(c => [c.id, c.id]))));
  const actors = sem.respondents.length ? sem.respondents : ['fackt', pr.actorId];
  main.append(h('h3', { text: 'Semantic responder · respondents & fallback' }),
    h('div', { class: 'grid2' }, fText(sem, 'respondents', 'respondents in order (actor ids)', { list: true, wide: true, on: () => renderGod() }),
      ...actors.map(a => fMLList(sem.fallback, a, 'fallback · ' + a))));
  sem.themes.forEach((th, k) => {
    th.lines = th.lines || {};
    main.append(h('div', { class: 'node t-listen' }, h('div', { class: 'nh' }, h('span', { class: 'i', text: '#' + (k + 1) }), h('b', { text: th.id }), h('span', { class: 'sp' }),
      btn('✕', () => { sem.themes.splice(k, 1); dirty(); renderGod(); }, 'btn-outline-danger')),
      h('div', { class: 'nb' }, fText(th, 'id', 'theme id'), fMLList(th, 'k', 'keyword triggers', { tall: true }), ...actors.map(a => fMLList(th.lines, a, 'lines · ' + a, { wide: true })))));
  });
  main.append(h('div', { class: 'bar' }, btn('+ theme', () => { sem.themes.push({ id: 'theme_' + (sem.themes.length + 1), k: {}, lines: {} }); dirty(); renderGod(); })));
  main.append(h('h3', { text: 'STILLNESS_INDEX · reflections (sys lines, {{stillness}} token allowed)' }),
    h('div', { class: 'grid2' }, ...actors.map(a => fMLList(still, a, 'reflections · ' + a, { wide: true }))));
  const q = h('input', { type: 'text', placeholder: 'test the semantic responder (after Apply)…' }), out = h('div', { class: 'ok mt-1', style: 'white-space:pre-wrap' });
  main.append(h('h3', { text: 'Test' }), h('div', { class: 'bar' }, q, btn('interject', () => {
    if (!CONFIG.presences[pr.id]) return out.textContent = 'Apply first.';
    const r = BRAIN.semantic(pr.id, q.value, BRAIN.context()); out.textContent = '[theme ' + (r.theme || '—') + ' · ' + r.lang + ']\n' + r.replies.map(x => '@' + x.from + ': ' + x.text).join('\n');
  })), out);
  const parts = split(normalizeConfig(deepClone(W)));
  main.append(h('h3', { text: 'Export' }), h('div', { class: 'bar' },
    btn('data/network.json', () => download('network.json', JSON.stringify(parts.network, null, 1)), 'btn-warning'),
    btn('presences/' + pr.id + '/presence.json', () => download('presence.json', JSON.stringify(parts.presences[pr.id], null, 1)), 'btn-warning'),
    btn('preview transcript (EN)', () => { const w = window.open('', '_blank'); if (w) { w.document.write('<meta charset="utf-8"><title>transcript</title><body style="background:#0a0a0e;color:#e8dcc8;font:15px/1.6 monospace;max-width:860px;margin:2rem auto">' + transcriptHTML(normalizeConfig(deepClone(W)), pr.id, 'en')); w.document.close(); } })),
    h('p', { class: 'small text-secondary', text: 'Then run node tools/build-geo.mjs in the repository: JSON-LD, #canonical-transcript, llms.txt, llms-full.txt and their HTML mirrors are regenerated from these files.' }));
}

/* ---- actors ---- */
function godActors(left, main) {
  const W = GOD.work; URL_CACHE.clear();
  if (!W.actors[GOD.actor]) GOD.actor = Object.keys(W.actors)[0] || null;
  for (const id in W.actors) left.append(h('div', { class: 'li' + (id === GOD.actor ? ' on' : ''), onclick: () => { GOD.actor = id; renderGod(); } },
    h('img', { class: 'px', src: avatarURL(id, W), alt: '' }), h('span', { text: L(W.actors[id].name, GOD.lang) }), h('small', { text: W.actors[id].kind })));
  const nid = h('input', { type: 'text', placeholder: 'new actor id' });
  left.append(h('div', { class: 'bar' }, nid, btn('+ actor', () => { const id = uniqueKey(W.actors, nid.value || 'entity'); W.actors[id] = Object.assign(deepClone(ACTOR_DEFAULT), { name: { en: nid.value || id }, handle: id, avatar: { kind: 'sigil', ref: id } }); GOD.actor = id; dirty(); renderGod(); })));
  godMsg(main);
  const a = W.actors[GOD.actor]; if (!a) return;
  const id = GOD.actor, rerender = () => { URL_CACHE.clear(); renderGod(); };
  main.append(h('h3', {}, h('img', { class: 'px', src: avatarURL(id, W), style: 'width:48px;height:48px;border-radius:50%;vertical-align:middle;margin-right:10px', alt: '' }), 'Actor · ' + id + (a._src ? ' · presence ' + a._src : '')));
  main.append(h('div', { class: 'grid2' },
    fML(a, 'name', 'display name'), fText(a, 'handle', 'handle (without @)'),
    fSelect(a, 'kind', 'kind (bubble style, inbox label)', [['account', 'account'], ['chatbot', 'chatbot'], ['presence', 'presence'], ['deity', 'deity'], ['network', 'network'], ['moderation', 'moderation'], ['ad', 'ad'], ['visitor', 'visitor']]),
    fSelect(a, 'verified', 'verified badge', [['none', 'none'], ['blue', 'blue'], ['gold', 'gold']]),
    fCheck(a, 'online', 'online dot'), fML(a, 'status', 'status line'), fML(a, 'footer', 'message footer'),
    fText(a, 'color', 'colour (sigil)', { type: 'color', change: true, on: rerender }), fCheck(a, 'truthIndex', 'show p(true)'),
    fML(a, 'bio', 'bio', { area: true, wide: true }), fML(a, 'translate', '“See translation” text', { wide: true }), fSelect(a, 'story', 'story GIF', gifOpts(W, '— no story —'))));
  main.append(h('h3', { text: 'Avatar' }));
  const av = a.avatar;
  const refField = av.kind === 'emote' ? fSelect(av, 'ref', 'emote', emoteOpts(W), rerender)
    : av.kind === 'gif' ? fSelect(av, 'ref', 'GIF (centre crop)', gifOpts(W), rerender)
    : av.kind === 'image' ? h('label', { class: 'f' }, 'image', btn(av.ref ? 'replace image…' : 'import image…', async () => { const f = await readFile('image/*'); if (f) { av.ref = f.data; dirty(); rerender(); } }), fText(av, 'ref', 'or image URL', { change: true, on: rerender }))
    : fText(av, 'ref', 'sigil seed', { change: true, on: rerender });
  main.append(h('div', { class: 'grid2' }, fSelect(av, 'kind', 'kind', [['sigil', 'sigil'], ['emote', 'pixel emote'], ['gif', 'GIFBASE still'], ['image', 'image']], v => { av.ref = v === 'emote' ? Object.keys(W.emotes)[0] : v === 'gif' ? Object.keys(W.gifs)[0] : v === 'image' ? '' : id; rerender(); }), refField));
  main.append(h('h3', { text: 'Voice & typing' }));
  main.append(h('div', { class: 'grid2' },
    fSelect(a.voice, 'kind', 'voice', [['machine', 'machine'], ['organic', 'organic'], ['none', 'silent']]), fText(a.voice, 'pitch', 'pitch', { type: 'number', num: true, blank: 1 }),
    fSelect(a.typing, 'mode', 'typing', [['char', 'character by character'], ['token', 'token bursts']]), fText(a.typing, 'cps', 'speed (/s)', { type: 'number', num: true, blank: 24 }),
    fText(a.typing, 'min', 'typing bubble min (ms)', { type: 'number', num: true, blank: 0 }), fText(a.typing, 'max', 'typing bubble max (ms)', { type: 'number', num: true, blank: 0 }),
    fML(a, 'typingLabel', 'typing label', { wide: true })));
  main.append(h('div', { class: 'bar' }, btn('delete actor', () => { const r = actorRefs(W, id); if (r.length) { GOD.msg = 'Cannot delete "' + id + '", used by:\n' + r.slice(0, 12).join('\n'); GOD.msgOk = false; return renderGod(); } delete W.actors[id]; GOD.actor = null; dirty(); renderGod(); }, 'btn-outline-danger')));
}

/* ---- GIFBASE ---- */
function godGifs(left, main) {
  const W = GOD.work;
  const q = h('input', { type: 'search', placeholder: 'filter id / caption / tag' }); q.value = GOD.gifQ;
  q.oninput = () => { GOD.gifQ = q.value; const pos = q.selectionStart; renderGod(); const nq = $('#god .gl input'); if (nq) { nq.focus(); nq.setSelectionRange(pos, pos); } };
  left.append(h('h3', { text: 'GIFBASE' }), q,
    h('div', { class: 'bar' }, btn('+ procedural GIF', () => { const id = uniqueKey(W.gifs, 'gif'); W.gifs = Object.assign({ [id]: { gen: 'plasma', caption: {}, speed: 1, tags: [] } }, W.gifs); dirty(); renderGod(); }),
      btn('import file…', async () => { const f = await readFile('image/gif,image/png,image/webp,image/jpeg'); if (!f) return; const id = uniqueKey(W.gifs, f.name.replace(/\.[^.]+$/, '')); W.gifs = Object.assign({ [id]: { src: f.data, caption: {}, speed: 1, tags: ['imported'] } }, W.gifs); dirty(); renderGod(); if (f.data.length > 1.5e6) toast('Heavy file: prefer a raw GitHub URL.'); }),
      btn('+ from raw URL', () => { const u = prompt('raw.githubusercontent.com URL of a GIF'); if (!u) return; const id = uniqueKey(W.gifs, u.split('/').pop().replace(/\.[^.]+$/, '')); W.gifs = Object.assign({ [id]: { src: u, caption: {}, speed: 1, tags: ['github'] } }, W.gifs); dirty(); renderGod(); })),
    h('p', { class: 'small text-secondary mt-2', text: Object.keys(GIFGEN).length + ' generators. Captions are multilingual and rasterised to pixels in any script. Prefer raw GitHub URLs to data URLs for real GIFs.' }));
  godMsg(main);
  const grid = h('div', { class: 'ggrid', style: 'grid-template-columns:repeat(auto-fill,minmax(250px,1fr))' }); main.append(grid);
  const qq = GOD.gifQ.toLowerCase();
  for (const id of Object.keys(W.gifs)) {
    const e = W.gifs[id]; if (qq && !(id + ' ' + LANGS.map(l => L(e.caption, l)).join(' ') + ' ' + (e.tags || []).join(' ')).toLowerCase().includes(qq)) continue;
    const prev = h('div', {}); const mount = () => { prev.textContent = ''; prev.append(gifNodeFromEntry(e, id)); };
    mount();
    grid.append(h('div', { class: 'gcell' }, prev,
      fText({ id }, 'id', 'id', { change: true, on: (v, inp) => { const s = slug(v); if (!s || (s !== id && W.gifs[s])) { inp.value = id; return toast('id must be unique'); } if (s !== id) { renameGif(W, id, s); renderGod(); } } }),
      e.src ? fText(e, 'src', 'source (URL or data)', { change: true, on: mount }) : fSelect(e, 'gen', 'generator', Object.keys(GIFGEN).map(k => [k, k + ' — ' + GIFGEN[k].name]), mount),
      fML(e, 'caption', 'caption'), e.src ? null : fText(e, 'speed', 'speed', { type: 'number', num: true, blank: 1 }), fText(e, 'tags', 'tags', { list: true }),
      h('div', { class: 'bar' }, btn('delete', () => { const r = gifRefs(W, id); if (r.length) { GOD.msg = 'GIF "' + id + '" is used by:\n' + r.slice(0, 12).join('\n'); GOD.msgOk = false; return renderGod(); } delete W.gifs[id]; dirty(); renderGod(); }, 'btn-outline-danger'))));
  }
}

/* ---- emotes ---- */
function godEmotes(left, main) {
  const W = GOD.work;
  left.append(h('h3', { text: 'Emotes' }),
    h('div', { class: 'bar' }, btn('+ pixel emote', () => { const id = uniqueKey(W.emotes, 'emote'); W.emotes[id] = { anim: 'none', px: Array.from({ length: 9 }, () => '.........') }; dirty(); renderGod(); }),
      btn('import image…', async () => { const f = await readFile('image/*'); if (!f) return; const id = uniqueKey(W.emotes, f.name.replace(/\.[^.]+$/, '')); W.emotes[id] = { anim: 'none', src: f.data }; dirty(); renderGod(); })),
    h('p', { class: 'small text-secondary mt-2', text: 'Rows use palette keys ' + PKEYS.join(' ') + ' and “.” for transparent. Use :id: in any message, in any language.' }),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:3px' }, PKEYS.map(k => h('span', { title: k, style: `display:inline-grid;place-items:center;width:22px;height:22px;border-radius:5px;background:${PALHEX[k]};color:${'bowg'.includes(k) ? '#07080b' : '#dcd6c8'};font-size:.75em`, text: k }))));
  godMsg(main);
  const grid = h('div', { class: 'ggrid', style: 'grid-template-columns:repeat(auto-fill,minmax(220px,1fr))' }); main.append(grid);
  for (const id of Object.keys(W.emotes)) {
    const e = W.emotes[id];
    const img = h('img', { class: 'px emo a-' + (e.anim || 'none'), style: 'width:54px;height:54px;margin:8px auto;display:block', src: e.src || bitmapURL(e.px), alt: id });
    const card = h('div', { class: 'gcell' }, img,
      fText({ id }, 'id', 'id → :' + id + ':', { change: true, on: (v, inp) => { const s = slug(v); if (!s || (s !== id && W.emotes[s])) { inp.value = id; return toast('id must be unique'); } if (s !== id) { renameEmote(W, id, s); renderGod(); } } }),
      fSelect(e, 'anim', 'animation', ['none', 'pulse', 'wobble', 'bob', 'flicker', 'blink', 'spin', 'wave'].map(x => [x, x]), v => { img.className = 'px emo a-' + v; }));
    if (!e.src) {
      const ta = h('textarea', { spellcheck: 'false', style: 'font-family:monospace;line-height:1.05;min-height:10.5em;letter-spacing:.2em' }); ta.value = e.px.join('\n');
      ta.oninput = () => { const rows = ta.value.split('\n').map(r => r.replace(/[^.a-z]/g, '').slice(0, 16)).filter(r => r.length).slice(0, 16); if (rows.length) { e.px = rows; img.src = bitmapURL(rows); dirty(); } };
      card.append(h('label', { class: 'f' }, 'pixels', ta));
    }
    card.append(h('div', { class: 'bar' }, btn('delete', () => { const r = emoteRefs(W, id); if (r.length) { GOD.msg = ':' + id + ': is used by:\n' + r.slice(0, 12).join('\n'); GOD.msgOk = false; return renderGod(); } delete W.emotes[id]; dirty(); renderGod(); }, 'btn-outline-danger')));
    grid.append(card);
  }
}

/* ---- app ---- */
function godApp(left, main) {
  const W = GOD.work, A = W.app;
  left.append(h('h3', { text: 'App' }), h('p', { class: 'small text-secondary', text: 'Global timing, attract loop, languages and the parody copy of the network.' }));
  godMsg(main);
  main.append(h('h3', { text: 'Runtime' }));
  main.append(h('div', { class: 'grid2' },
    fText(A, 'name', 'network name'), fText(A, 'handle', 'network handle'), fSelect(A, 'viewer', 'account reading the inbox', actorOpts(W)),
    fSelect(A, 'defaultConv', 'default conversation', W.conversations.map(c => [c.id, c.id])),
    fSelect(A, 'defaultLang', 'default language', LANGS.map(l => [l, LANG_NAMES[l]])),
    fText(A, 'idleReturnMs', 'back to default after idle (ms, 0 = never)', { type: 'number', num: true, blank: 0 }),
    fText(A, 'readMsBase', 'reading pause base (ms)', { type: 'number', num: true, blank: 1200 }), fText(A, 'readMsPerChar', 'reading pause per char (ms)', { type: 'number', num: true, blank: 30 }),
    fText(A, 'loopDelay', 'loop restart delay (ms)', { type: 'number', num: true, blank: 12000 }), fText(A, 'visitorCooldownMs', 'visitor GIF cooldown (ms)', { type: 'number', num: true, blank: 8000 }),
    fText(A, 'charLimit', 'character counter limit', { type: 'number', num: true, blank: 140 }), fText(A, 'volume', 'volume 0–1', { type: 'number', num: true, blank: .5 }),
    fCheck(A, 'ambient', 'ambient drone + linseed crackle'), fText(A, 'reactBar', 'quick reactions (emote ids)', { list: true, wide: true }),
    fText(A, 'repo', 'GitHub repository URL'), fText(A, 'pages', 'GitHub Pages URL')));
  A.llm = A.llm || {};
  main.append(h('h3', { text: 'Default LLM endpoint (overridden per presence)' }), h('div', { class: 'grid2' }, fCheck(A.llm, 'enabled', 'enabled'), fText(A.llm, 'endpoint', 'endpoint'), fText(A.llm, 'model', 'model'), fText(A.llm, 'timeoutMs', 'timeout (ms)', { type: 'number', num: true, blank: 9000 })));
  main.append(h('h3', { text: 'Parody toasts' }));
  main.append(h('div', { class: 'grid2' }, Object.keys(A.toasts).map(k => fML(A.toasts, k, k))));
}

/* ---- export / JSON ---- */
function godExport(left, main) {
  const W = GOD.work, parts = split(normalizeConfig(deepClone(W)));
  left.append(h('h3', { text: 'Publish' }), h('p', { class: 'small text-secondary', text: 'GitHub is the source of truth. Download the files, replace them in your gouul repository, commit: GitHub Pages and the treeskulltown.com page update themselves.' }));
  godMsg(main);
  main.append(h('h3', { text: 'Files for the repository' }));
  main.append(h('div', { class: 'bar' }, btn('data/network.json', () => download('network.json', JSON.stringify(parts.network, null, 1)), 'btn-warning'),
    Object.keys(parts.presences).map(id => btn('presences/' + id + '/presence.json', () => download('presence.json', JSON.stringify(parts.presences[id], null, 1)), 'btn-warning'))));
  main.append(h('h3', { text: 'Import' }), h('div', { class: 'bar' },
    btn('import network.json or presence.json…', async () => {
      const f = await readFile('application/json,.json', true); if (!f) return;
      let j; try { j = JSON.parse(f.data); } catch (e) { GOD.msg = 'JSON error: ' + e.message; GOD.msgOk = false; return renderGod(); }
      const cur = split(normalizeConfig(deepClone(W)));
      if (j.actorId && j.meta) { cur.presences[j.id] = j; if (!cur.network.presences.includes(j.id)) cur.network.presences.push(j.id); }
      else if (j.app && j.conversations) { cur.network = j; (j.presences || []).forEach(id => { if (!cur.presences[id]) GOD.msg = 'note: presence ' + id + ' is listed but not loaded; import its presence.json too.'; }); }
      else { GOD.msg = 'Unrecognised file.'; GOD.msgOk = false; return renderGod(); }
      GOD.work = normalizeConfig(merge(cur.network, cur.presences)); dirty(); GOD.msg = (GOD.msg ? GOD.msg + '\n' : '') + 'Imported into the editor. Apply to go live.'; GOD.msgOk = true; renderGod();
    }),
    btn('reload from GitHub (discard local edits)', async () => {
      try { REMOTE = await loadRemote(); GOD.work = normalizeConfig(merge(REMOTE.net, REMOTE.presences)); try { localStorage.removeItem(LS_KEY); } catch (e) {} LOCAL_EDITS = false; dirty(); GOD.msg = 'Fresh data loaded. Apply to go live.'; GOD.msgOk = true; }
      catch (e) { GOD.msg = e.message; GOD.msgOk = false; } renderGod();
    }, 'btn-outline-danger')));
  main.append(h('h3', { text: 'Merged working copy (read-only view)' }));
  const ta = h('textarea', { class: 'json', readonly: true, spellcheck: 'false' }); ta.value = JSON.stringify(W, (k, v) => (k === '_el' ? undefined : v), 1);
  main.append(ta);
  const errs = validateConfig(normalizeConfig(deepClone(W)));
  if (errs.length) main.append(h('h3', { text: 'Validation' }), h('div', { class: 'err', text: errs.map(e => (e.fatal ? '✕ ' : '△ ') + e.msg).join('\n') }));
}
