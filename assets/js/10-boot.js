/* 10-boot: chrome, boot screen, embed mode, start */
function renderChrome() {
  pixelLabel($('#logo'), (CONFIG.app.name || 'gouul').slice(0, 1), PALHEX.o, 4);
  $('#viewer').textContent = '@' + actorOf(CONFIG.app.viewer).handle;
  document.title = (CONFIG.app.name || 'gouul') + ' — ' + t('messages');
  applyStaticI18n(); renderLangMenu(); soundIcon();
}
function bootScreen(lines, final) {
  const b = $('#boot'); b.textContent = '';
  if (RT_OPTS.embed || RT_OPTS.noboot) { b.classList.add('d-none'); return Promise.resolve(); }
  let i = 0;
  return new Promise(resolve => {
    const step = () => { if (i < lines.length) { b.append(h('div', { class: 'l', html: lines[i++] })); setTimeout(step, 160); } else { if (final) b.append(h('div', { class: 'go', text: t('tap') })); resolve(); } };
    step();
    const done = () => { if (b.classList.contains('d-none')) return; b.classList.add('d-none'); AU.init(); removeEventListener('keydown', done, true); removeEventListener('pointerdown', done, true); };
    if (final) { addEventListener('keydown', done, true); addEventListener('pointerdown', done, true); setTimeout(done, 5200); }
  });
}
function resolvePresence(q) { if (!q) return null; const ids = Object.keys(CONFIG.presences); return ids.find(id => id === q) || ids.find(id => id.startsWith(String(q).padStart(2, '0'))) || null; }
async function start() {
  if (RT_OPTS.embed) document.body.classList.add('embed');
  if (RT_OPTS.crt) document.body.classList.add('crt');
  applyStaticI18n();
  try { CONFIG = await loadConfig(); }
  catch (e) {
    console.error(e);
    const b = $('#boot'); b.classList.remove('d-none'); b.classList.add('err'); b.textContent = '';
    b.append(h('div', { text: t('loadFail') }), h('div', { class: 'mt-2 small', text: String(e.message || e) }));
    return;
  }
  if (!RT_OPTS.lang && !localStorage.getItem('gouul.lang') && CONFIG.app.defaultLang && !LANGS.includes((navigator.language || '').slice(0, 2))) LANG = CONFIG.app.defaultLang;
  if (RT_OPTS.kiosk === null && CONFIG.app.presence && CONFIG.app.presence.kiosk) document.body.classList.add('kiosk');
  initUnread(); renderChrome(); bindInput(); renderStories(); renderInbox();
  requestAnimationFrame(gifTicker);
  setInterval(idleWatch, 2000); setInterval(renderInbox, 30000);
  requestWake();
  let first = RT_OPTS.conv && convById(RT_OPTS.conv) ? RT_OPTS.conv : null;
  EMBED.presence = resolvePresence(RT_OPTS.presence);
  if (EMBED.presence) {
    const convs = CONFIG.conversations.filter(c => c._src === EMBED.presence);
    EMBED.home = (convs.find(c => c.pov !== 'visitor') || convs[0] || {}).id;
    first = first || EMBED.home;
  }
  first = first || (convById(CONFIG.app.defaultConv) ? CONFIG.app.defaultConv : (CONFIG.conversations[0] || {}).id);
  if (RT_OPTS.embed && 'IntersectionObserver' in window) {
    new IntersectionObserver(es => { const vis = es[0].isIntersecting; setPaused(!vis); postParent({ type: vis ? 'visible' : 'hidden' }); }, { threshold: .15 }).observe($('#app'));
  }
  await bootScreen([
    `#! <b>${CONFIG.app.name}</b> archive daemon 2.0 · @${CONFIG.app.handle || 'gouuleu'}`,
    `[ ok ] direct_messages.db · <em>${CONFIG.conversations.length}</em> threads · ${(CONFIG.app.langs || LANGS).join(' / ')}`,
    `[ ok ] presences · <em>${Object.keys(CONFIG.presences).length}</em> painting(s) cabled · ${Object.values(CONFIG.presences).map(p => p.meta.cable).join(' ')}`,
    `[ ok ] GIFBASE · <em>${Object.keys(CONFIG.gifs).length}</em> loops · ${Object.keys(GIFGEN).length} generators · 0 servers`,
    `[ ok ] emotes · <em>${Object.keys(CONFIG.emotes).length}</em> pixel glyphs`,
    `[ ok ] presence ledger · local${(CONFIG.app.presence.ledger || {}).counterEndpoint ? ' + counter endpoint' : ''} · observer ${PV3.signature()}${PV3.isKiosk() ? ' · <em>kiosk</em>' : ''}`,
    `[ ok ] brain · local engine + semantic responder${CONFIG.app.llm && CONFIG.app.llm.enabled ? ' + llm endpoint' : ''}${LOCAL_EDITS ? ' · <em>local God Mode edits active</em>' : ''}`,
    `[warn] synth asleep until the glass is touched`,
  ], true);
  if (typeof QFACKT !== 'undefined') QFACKT.init();
  if (typeof AFACKT !== 'undefined') AFACKT.init();   /* before the first thread opens: opening a quantum thread is an observation */
  if (typeof SFACKT !== 'undefined') SFACKT.init();
  if (first) openConv(first);
  PV3.init();
  postParent({ type: 'ready', lang: LANG, presence: EMBED.presence });
  if (RT_OPTS.god && !PV3.kioskLocked()) { $('#boot').classList.add('d-none'); openGod(); }
}
start();
