/* 07-view: inbox, stories, thread rendering, drawer, pickers, toasts */
const msgsEl = $('#msgs');
const BS = {
  toast: () => bootstrap.Toast.getOrCreateInstance($('#toast'), { delay: 2800 }),
  drawer: () => bootstrap.Offcanvas.getOrCreateInstance($('#drawer')),
  inbox: () => bootstrap.Offcanvas.getOrCreateInstance($('#inbox')),
  gif: () => bootstrap.Modal.getOrCreateInstance($('#gifModal')),
  help: () => bootstrap.Modal.getOrCreateInstance($('#helpModal')),
};
function toast(text) { $('#toastBody').textContent = text; BS.toast().show(); }
function relTime(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 45) return { en: 'now', fr: 'maintenant', es: 'ahora', ja: '今' }[LANG];
  if (s < 3600) return Math.round(s / 60) + ({ en: 'm', fr: ' min', es: ' min', ja: '分' }[LANG]);
  return Math.round(s / 3600) + ({ en: 'h', fr: ' h', es: ' h', ja: '時間' }[LANG]);
}
function convOthers(conv) { return conv.members.filter(m => m !== conv.pov); }
function convTitle(conv) { return L(conv.title) || convOthers(conv).map(nameOf).join(', ') || conv.id; }
function dotFor(aid) {
  const a = actorOf(aid); if (!a.online) return null;
  return h('span', { class: 'pdot' + (a.kind === 'presence' ? ' presence' : '') });
}
function convAvatarNode(conv) {
  const o = convOthers(conv), wrap = h('div', { class: 'av' });
  wrap.append(h('img', { class: 'px', src: avatarURL(o[0] || conv.members[0]), alt: '' }));
  if (conv.kind === 'group' && o[1]) wrap.append(h('img', { class: 'px b', src: avatarURL(o[1]), alt: '' }));
  else if (o[0]) { const d = dotFor(o[0]); if (d) wrap.append(d); }
  return wrap;
}
function lastMsg(rt) { for (let i = rt.log.length - 1; i >= 0; i--) if (rt.log[i].k === 'msg') return rt.log[i]; return null; }
function previewNodes(conv) {
  const tAct = TYPING.get(conv.id);
  if (tAct) return { cls: 'pv typing', nodes: [t('typing', { n: shortName(tAct) })] };
  const rt = RTS.get(conv.id), m = rt && lastMsg(rt);
  if (!m) return { cls: 'pv', nodes: [inlineNodes(L(conv.preview))] };
  const who = m.from === conv.pov ? t('you') : conv.kind === 'group' ? shortName(m.from) + ': ' : '';
  const body = m.unsent ? t('unsentShort') : m.gif && !m.text ? t('sentGif') : null;
  return { cls: 'pv', nodes: [who, body ? body : inlineNodes(L(m.text))] };
}
function renderInbox() {
  const q = $('#search').value.trim().toLowerCase(), list = $('#convs');
  list.textContent = '';
  const reqs = CONFIG.conversations.filter(c => c.request).length;
  $('#reqn').textContent = reqs || '';
  for (const conv of CONFIG.conversations) {
    if ((TAB === 'requests') !== !!conv.request) continue;
    const hay = (convTitle(conv) + ' ' + conv.members.map(m => actorOf(m).handle).join(' ') + ' ' + L(conv.preview)).toLowerCase();
    if (q && !hay.includes(q)) continue;
    const rt = RTS.get(conv.id), lm = rt && lastMsg(rt), un = UNREAD.get(conv.id) || 0;
    const lead = actorOf(convOthers(conv)[0]), pv = previewNodes(conv);
    const kindLabel = conv.promoted ? t('promoted') : (lead.kind === 'presence' || lead.kind === 'chatbot' || lead.kind === 'deity') ? t('k_' + lead.kind) : '';
    list.append(h('div', { class: 'conv' + (conv.id === ACTIVE ? ' on' : '') + (un ? ' unread' : ''), role: 'listitem', tabindex: '0', 'data-id': conv.id,
      onclick: () => openConv(conv.id), onkeydown: e => { if (e.key === 'Enter') openConv(conv.id); } },
      convAvatarNode(conv),
      h('div', { class: 'mid' },
        h('div', { class: 'nm' }, h('b', { text: convTitle(conv) }), conv.kind === 'dm' ? verifiedBadge(lead) : null),
        kindLabel ? h('div', { class: 'kind ' + (conv.promoted ? '' : lead.kind), text: kindLabel }) : null,
        h('div', { class: pv.cls }, pv.nodes)),
      h('div', { class: 'rt' }, h('span', { text: lm ? relTime(lm.ts) : '' }), un ? h('i', { class: 'ub' }) : null,
        conv.muted ? h('i', { class: 'bi bi-bell-slash' }) : null)));
  }
  if (!list.children.length) list.append(h('div', { class: 'sys' }, h('span', { text: TAB === 'requests' ? t('noReqs') : t('noConvs') })));
  const others = [...UNREAD.entries()].filter(([id, n]) => n && id !== ACTIVE);
  const total = others.reduce((s, [, n]) => s + n, 0);
  $('#mbadge').textContent = others.length; $('#mbadge').classList.toggle('d-none', !others.length);
  $('#nbadge').textContent = total; $('#nbadge').classList.toggle('d-none', !total);
}
function renderStories() {
  const box = $('#stories'); box.textContent = '';
  for (const id in CONFIG.actors) {
    const a = CONFIG.actors[id]; if (!a.story || !CONFIG.gifs[a.story]) continue;
    box.append(h('button', { class: 'story' + (STORY_SEEN.has(id) ? ' seen' : ''), onclick: () => openStory(id), title: nameOf(id) },
      h('div', { class: 'ring' }, h('img', { class: 'px', src: avatarURL(id), alt: '' })), h('span', { text: a.handle })));
  }
  box.classList.toggle('d-none', !box.children.length);
}
function renderHeader(conv) {
  const o = convOthers(conv), leadId = o[0] || conv.members[0], lead = actorOf(leadId);
  $('#tav').src = avatarURL(leadId);
  const dot = $('#tdot'); dot.className = 'pdot' + (lead.kind === 'presence' ? ' presence' : ''); dot.style.display = lead.online && conv.kind === 'dm' ? '' : 'none';
  const n = $('#tname'); n.textContent = '';
  n.append(h('span', { text: convTitle(conv) })); const vb = conv.kind === 'dm' ? verifiedBadge(lead) : null; if (vb) n.append(vb);
  $('#tstatus').textContent = conv.kind === 'group' ? conv.members.map(m => '@' + actorOf(m).handle).join(' · ') : '@' + lead.handle + ' · ' + L(lead.status);
  $('#tact').textContent = (RTS.get(conv.id) || {}).actTitle || '';
  $('#pmeter').classList.toggle('on', !!presenceOfActor(leadId));
  renderEmbedTabs(conv);
}
function renderEmbedTabs(conv) {
  const box = $('#embedTabs'); box.textContent = '';
  if (!RT_OPTS.embed || !EMBED.presence) return;
  const convs = CONFIG.conversations.filter(c => c._src === EMBED.presence);
  convs.forEach(c => {
    const label = c.pov === 'visitor' ? t('tabYou') : t('tabFackt');
    box.append(h('button', { type: 'button', class: 'btn btn-outline-secondary' + (c.id === conv.id ? ' active' : ''), text: label, onclick: () => openConv(c.id) }));
  });
}
function setActLabel(conv, act, rt) {
  const ti = L(act.title), roman = /^([IVXLC]+|CODA)$/.test(act.id);
  rt.actTitle = act.branch ? '' : roman ? act.id + (ti ? ' — ' + ti : '') : (ti || act.id);
  if (conv.id === ACTIVE) $('#tact').textContent = rt.actTitle;
}
function nearBottom() { return msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 240; }
function toBottom(force) { if (force || nearBottom()) msgsEl.scrollTop = msgsEl.scrollHeight; }
function prevMsgOf(rt, entry) { const i = rt.log.indexOf(entry); const j = i < 0 ? rt.log.length - 1 : i - 1; return j >= 0 ? rt.log[j] : null; }

function pollBox(entry, conv, rt) {
  const p = entry.poll, total = p.votes.reduce((a, b) => a + b, 0) || 1, voted = p.mine != null;
  return h('div', { class: 'poll' }, p.options.map((o, i) => {
    const pct = Math.round(p.votes[i] / total * 100);
    return h('button', { type: 'button', class: p.mine === i ? 'mine' : '', onclick: ev => { ev.stopPropagation(); if (p.mine != null) return; p.mine = i; p.votes[i]++; AU.pop(); updateRow(entry, conv, rt); } },
      h('i', { style: 'width:' + (voted ? pct : 0) + '%' }), h('span', {}, h('b', { text: L(o) }), voted ? h('small', { text: pct + '%' }) : null));
  }), h('small', { text: t('votes', { n: total }) }));
}
function buildRow(entry, conv, rt, opts = {}) {
  if (entry.k === 'sys') {
    if (entry.by) { const a = actorOf(entry.by);
      return h('div', { class: 'sys still', style: '--sc:' + (a.color || '#8a8a8a') }, h('span', {}, h('b', { text: shortName(entry.by) }), ' · ', h('em', { text: L(entry.text) }))); }
    if (entry.breath) return h('div', { class: 'sys breath' }, h('span', { text: L(entry.text) }));
    return h('div', { class: 'sys' }, h('span', { text: L(entry.text) }));
  }
  if (entry.k === 'div') return h('div', { class: 'divider', text: entry.text });
  const a = actorOf(entry.from), me = entry.from === conv.pov;
  const prev = opts.prev !== undefined ? opts.prev : prevMsgOf(rt, entry);
  const cont = prev && prev.k === 'msg' && prev.from === entry.from && entry.ts - prev.ts < 90000;
  const bub = h('div', { class: 'bub k-' + (a.kind || 'account') + (entry.unsent ? ' unsent' : '') + (entry.gif && !entry.text && !entry.unsent ? ' gifb' : '') });
  let tx = null;
  if (entry.unsent) bub.append(me ? t('youUnsent') : t('unsent', { n: shortName(entry.from) }));
  else {
    if (entry.gif) {
      bub.append(gifNode(entry.gif));
      const ge = gifEntry(entry.gif);
      bub.append(h('div', { class: 'giflab' }, h('span', { text: t('gif') }), h('span', { text: ge && ge.src ? t('imported') : t('viaGifbase') })));
    }
    if (entry.text || opts.typing) { tx = h('div', { class: 'tx' }); if (!opts.typing) tx.append(inlineNodes(L(entry.text), a.typing && a.typing.mode === 'token')); bub.append(tx); }
  }
  const col = h('div', { class: 'col' });
  if (!cont && !me) col.append(h('div', { class: 'who' }, h('b', { text: nameOf(entry.from) }), verifiedBadge(a), h('span', { text: '@' + a.handle })));
  col.append(bub);
  if (entry.poll && !opts.typing) col.append(pollBox(entry, conv, rt));
  const rk = Object.keys(entry.reacts || {}).filter(k => entry.reacts[k].n > 0);
  if (rk.length) col.append(h('div', { class: 'reacts' }, rk.map(k => h('span', { title: entry.reacts[k].by.map(nameOf).join(', ') }, emoteImg(k), entry.reacts[k].n > 1 ? entry.reacts[k].n : ''))));
  if (!opts.typing && !entry.unsent) {
    if (entry.note) col.append(noteBox(entry));
    const foot = h('div', { class: 'foot' }, h('span', { text: clock(new Date(entry.ts)) }));
    if (L(a.footer)) foot.append(h('span', { text: L(a.footer) }));
    if (a.truthIndex && entry.p != null) foot.append(h('span', { class: 'via', text: 'p(true)=' + Number(entry.p).toFixed(2) }));
    if (entry.via) foot.append(h('span', { class: 'via', title: t('aiDisclosure'), text: 'engine:' + entry.via + (entry.lang && entry.lang !== LANG ? ' · ' + entry.lang : '') }));
    if (entry.ab) foot.append(h('span', { class: 'via abadge', title: t('aDisclosure'), text: entry.ab }));
    if (entry.sb) foot.append(h('span', { class: 'via sbadge', title: t('sDisclosure'), text: entry.sb }));
    if (entry.q) foot.append(h('span', { class: 'via qbadge', title: t('qDisclosure'), text: (entry.via ? '' : 'engine:quantum-fackt · ') + entry.q }));
    if (entry.edited) foot.append(h('span', { text: t('edited') }));
    if (L(a.translate) && entry.text) foot.append(h('a', { text: t('seeTrans'), onclick: ev => { ev.stopPropagation(); const c = ev.target.closest('.col'), ex = c.querySelector('.trans'); if (ex) ex.remove(); else c.append(h('div', { class: 'trans', text: L(a.translate) })); } }));
    col.append(foot);
  }
  const row = h('div', { class: 'row-msg' + (me ? ' me' : '') + (cont ? ' cont' : ''), 'data-e': entry.id },
    h('img', { class: 'ava px', src: avatarURL(entry.from), alt: '' }), col);
  if (CONFIG.actors.visitor && !entry.unsent) row.append(h('div', { class: 'rbar' }, (CONFIG.app.reactBar || []).filter(e => emoteDef(e)).map(e => h('button', { type: 'button', title: ':' + e + ':', onclick: ev => { ev.stopPropagation(); visitorReact(conv, entry, e); } }, emoteImg(e)))));
  row.addEventListener('click', () => { $$('.row-msg.rb').forEach(r => r !== row && r.classList.remove('rb')); row.classList.toggle('rb'); });
  row._tx = tx;
  return row;
}
function noteBox(entry) {
  const box = h('div', { class: 'note' }, h('h6', {}, emoteImg('eye'), t('readers')), h('p', { text: L(entry.note) }));
  const yes = h('button', { type: 'button', text: t('yes') }), no = h('button', { type: 'button', text: t('no') });
  const set = v => { entry.rated = v; yes.classList.toggle('on', v === 1); no.classList.toggle('on', v === -1); };
  yes.onclick = e => { e.stopPropagation(); set(1); }; no.onclick = e => { e.stopPropagation(); set(-1); };
  set(entry.rated || 0);
  box.append(h('div', { class: 'rate' }, t('helpful'), yes, no));
  return box;
}
function appendRow(entry, conv, rt, opts = {}) {
  if (conv.id !== ACTIVE) return null;
  const row = buildRow(entry, conv, rt, opts);
  entry._el = row; msgsEl.append(row);
  while (msgsEl.children.length > 180) msgsEl.firstChild.remove();
  toBottom(opts.force);
  return row;
}
function updateRow(entry, conv, rt) {
  if (conv.id !== ACTIVE || !entry._el || !entry._el.isConnected) return;
  const n = buildRow(entry, conv, rt); entry._el.replaceWith(n); entry._el = n; toBottom();
}
function updateSeen(conv, rt) {
  if (conv.id !== ACTIVE) return;
  $$('.seen', msgsEl).forEach(e => e.remove());
  let lastPov = -1, otherAfter = null;
  rt.log.forEach((e, i) => { if (e.k !== 'msg') return; if (e.from === conv.pov) { lastPov = i; otherAfter = null; } else if (lastPov >= 0) otherAfter = otherAfter || e; });
  if (lastPov < 0 || !otherAfter) return;
  const e = rt.log[lastPov]; if (!e._el || !e._el.isConnected) return;
  e._el.querySelector('.col').append(h('div', { class: 'seen', text: t('seen') + ' · ' + clock(new Date(otherAfter.ts)) }));
}
function renderLog(conv, rt) {
  msgsEl.textContent = '';
  msgsEl.append(h('div', { class: 'divider', text: t('today') + ' · ' + clock(new Date(rt.log.length ? rt.log[0].ts : Date.now())) }));
  let prev = null;
  for (const e of rt.log.slice(-160)) { const r = buildRow(e, conv, rt, { prev }); e._el = r; msgsEl.append(r); prev = e; }
  updateSeen(conv, rt); toBottom(true);
}
function showTyping(conv, actorId) {
  TYPING.set(conv.id, actorId); renderInbox();
  if (conv.id !== ACTIVE) return;
  const a = actorOf(actorId), tEl = $('#typing'); tEl.textContent = '';
  tEl.append(h('img', { class: 'ava px', src: avatarURL(actorId), alt: '' }), h('span', { class: 'dots' }, h('i'), h('i'), h('i')),
    h('span', { class: 'lab', text: shortName(actorId) + ' ' + (L(a.typingLabel) || t('typing', { n: '' }).trim()) }));
  tEl.classList.remove('d-none'); toBottom();
}
function hideTyping(conv) { if (conv) TYPING.delete(conv.id); if (!conv || conv.id === ACTIVE) $('#typing').classList.add('d-none'); renderInbox(); }
function setCounter(n) {
  const c = $('#cnt'), lim = +CONFIG.app.charLimit || 0;
  if (n == null) { c.textContent = ''; c.classList.remove('over'); return; }
  c.textContent = lim ? n + '/' + lim : String(n); c.classList.toggle('over', !!lim && n > lim);
}
function applyFx(fx) {
  if (!fx) return; const th = $('#thread');
  th.classList.remove('fx-glitch', 'fx-shake', 'fx-flash'); void th.offsetWidth; th.classList.add('fx-' + fx);
  if (fx === 'glitch') AU.glitch();
  clearTimeout(applyFx._t); applyFx._t = setTimeout(() => th.classList.remove('fx-' + fx), 900);
}
function renderDrawer() {
  const d = $('#drawerBody'); d.textContent = '';
  const conv = convById(ACTIVE); if (!conv) return;
  const pr = conv.members.map(m => presenceOfActor(m)).find(Boolean);
  if (pr) {
    const m = pr.meta || {}, pa = m.painting || {}, pv = pr.presence || {};
    d.append(h('h4', { text: L(m.title) || pr.id }));
    const img = h('img', { class: 'painting', src: pa.src || '', alt: L(pa.alt) || '', loading: 'lazy' });
    img.onerror = () => img.remove();
    d.append(h('div', { class: 'presence-card' }, img, h('div', { class: 'small text-light mb-1', text: [L(pv.medium || pa.medium), pv.dimensions || pa.dimensions, pa.year].filter(Boolean).join(' · ') }),
      h('div', { text: m.cable ? 'cable → ' + m.cable : '' }), h('p', { class: 'mt-2 mb-0', text: L(m.curatorial) })));
  }
  if (typeof PV3 !== 'undefined') d.append(PV3.drawerPanel());
  if (typeof QFACKT !== 'undefined' && pr && QFACKT.active(pr.id)) d.append(QFACKT.drawerPanel());
  if (typeof AFACKT !== 'undefined' && pr && AFACKT.active(pr.id)) d.append(AFACKT.drawerPanel());
  if (typeof SFACKT !== 'undefined' && pr && SFACKT.active(pr.id)) d.append(SFACKT.drawerPanel());
  d.append(h('h4', { text: t('members') }));
  for (const m of conv.members) { const a = actorOf(m); d.append(h('div', { class: 'mem' }, h('img', { class: 'px', src: avatarURL(m), alt: '' }), h('div', {}, h('b', { text: nameOf(m) }), ' ', verifiedBadge(a), h('p', { text: '@' + a.handle + (L(a.bio) ? ' — ' + L(a.bio) : '') })))); }
  const rt = rtOf(conv.id), media = rt.log.filter(e => e.k === 'msg' && e.gif && !e.unsent).slice(-9).reverse();
  d.append(h('h4', { text: t('media') + ' · ' + media.length }));
  d.append(h('div', { class: 'media' }, media.map(e => gifNode(e.gif))));
  d.append(h('h4', { text: t('settings') }));
  d.append(h('button', { type: 'button', class: 'opt', text: conv.muted ? t('unmute') : t('mute'), onclick: () => { conv.muted = !conv.muted; toast(L(CONFIG.app.toasts.mute)); renderDrawer(); renderInbox(); } }));
  d.append(h('button', { type: 'button', class: 'opt', text: t('restart'), onclick: () => { BS.drawer().hide(); restartActive(); } }));
  if (!RT_OPTS.embed && !(typeof PV3 !== 'undefined' && PV3.kioskLocked())) d.append(h('button', { type: 'button', class: 'opt', text: t('openGod'), onclick: () => { BS.drawer().hide(); openGod(conv.id); } }));
  d.append(h('button', { type: 'button', class: 'opt dng', text: t('report'), onclick: () => toast(L(CONFIG.app.toasts.report)) }));
}
function openStory(actorId) {
  const a = actorOf(actorId); if (!a.story) return;
  const ov = $('#story'), body = $('#storyBody'); body.textContent = '';
  const head = $('#storyHead'); head.textContent = '';
  head.append(h('img', { class: 'px', src: avatarURL(actorId), alt: '' }), h('b', { text: nameOf(actorId) }));
  const vb = verifiedBadge(a); if (vb) head.append(vb);
  head.append(h('span', { class: 'text-secondary', text: '· ' + t('storyH', { n: 1 + (hashStr(actorId) % 23) }) }));
  body.append(gifNode(a.story, 'sg'));
  const ge = gifEntry(a.story); $('#storyCap').textContent = ge && ge.tags ? ge.tags.map(x => '#' + x).join(' ') : '';
  ov.classList.remove('d-none');
  const t0 = performance.now(), dur = 6000, bar = $('#storyBar');
  const close = () => { ov.classList.add('d-none'); body.textContent = ''; STORY_SEEN.add(actorId); renderStories(); cancelAnimationFrame(openStory._r); ov.onclick = null; };
  ov.onclick = close; openStory._close = close;
  const step = () => { const k = (performance.now() - t0) / dur; bar.style.width = clamp(k, 0, 1) * 100 + '%'; if (k >= 1) close(); else openStory._r = requestAnimationFrame(step); };
  step();
}
function openGifPicker() {
  if (!CONFIG.actors.visitor) { toast('No visitor actor is configured.'); return; }
  $('#gifq').value = ''; renderGifGrid(''); BS.gif().show(); setTimeout(() => $('#gifq').focus(), 250);
}
function renderGifGrid(q) {
  const g = $('#gifgrid'); g.textContent = ''; q = q.toLowerCase().trim();
  for (const id in CONFIG.gifs) {
    const e = CONFIG.gifs[id], hay = (id + ' ' + LANGS.map(l => L(e.caption, l)).join(' ') + ' ' + (e.tags || []).join(' ')).toLowerCase();
    if (q && !hay.includes(q)) continue;
    g.append(h('div', { class: 'gcell', onclick: () => { BS.gif().hide(); sendVisitorGif(id); } }, gifNode(id), h('span', { text: (e.tags || []).map(x => '#' + x).join(' ') || id })));
  }
  if (!g.children.length) g.append(h('div', { class: 'sys' }, h('span', { text: t('noGif') })));
}
function openEmotePicker(anchor) {
  const p = $('#emopick'); p.textContent = '';
  for (const id in CONFIG.emotes) p.append(h('button', { type: 'button', title: ':' + id + ':', onclick: () => {
    p.classList.add('d-none'); const conv = convById(ACTIVE), rt = conv && rtOf(conv.id);
    const target = rt && [...rt.log].reverse().find(e => e.k === 'msg' && e.from !== 'visitor' && !e.unsent);
    if (target) visitorReact(conv, target, id); else toast(t('nothingReact'));
  } }, emoteImg(id)));
  const r = anchor.getBoundingClientRect();
  p.classList.remove('d-none');
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px'; p.style.top = Math.max(8, r.top - p.offsetHeight - 8) + 'px';
}
function renderLangMenu() {
  const m = $('#langMenu'); m.textContent = '';
  for (const l of (CONFIG && CONFIG.app.langs) || LANGS) m.append(h('li', {}, h('button', { type: 'button', class: 'dropdown-item' + (l === LANG ? ' active' : ''), text: LANG_NAMES[l], onclick: () => setLang(l) })));
  $('#langCur').textContent = LANG.toUpperCase();
}
