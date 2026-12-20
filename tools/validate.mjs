#!/usr/bin/env node
/* Validate the repository data before pushing (V3 schema).
   usage: node tools/validate.mjs        (exit code 1 on blocking errors)
   Checks cartridges, actors, GIF generators, node references, multilingual completeness,
   the V3 presence block (canonicalUrl, medium, dimensions, geoSummary, counterEndpoint,
   stillnessSeconds, transcriptConv), the semantic responder, stillness reflections,
   ledger tokens and app.presence.
   V4: the `quantum` block (QUANTUM_FACKT: actor, storageKey, entangledWith, art × science matrix,
   templates and their slots), `inquire` nodes (only in threads of a quantum presence) and the
   quantum tokens {{psi}} {{observed}} {{echoes}} {{questions}} (only if a quantum presence exists).
   V5: the `autonomous` block (AUTONOMOUS_FACKT) and the ash_procession link mode.
   V6: the `spirit` block (SPIRIT_FACKT: actor, storageKey, ray lexicon × faune / oracle / fire nodes,
   reflect templates ordered by clarity band, log), the single_ray link mode and its crest, the `breathe`
   node, the spirit tokens {{clarity}} {{pauses}} {{syntheses}}, and a sha256 lock on the cartridges that
   a release declares frozen (tools/presences.lock.json: a changed hash is reported, never rewritten). */
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'fr', 'es', 'ja'];
const TYPES = ['msg', 'sys', 'wait', 'choice', 'goto', 'unsend', 'edit', 'react', 'listen', 'end', 'inquire', 'breathe'];
const GENS = (readFileSync(join(root, 'assets/js/02-gifbase.js'), 'utf8').match(/^\s{2}([a-z_]+): \{ name:/gm) || []).map(s => s.trim().split(':')[0]);
const TOKENS = ['sessions', 'dwell', 'turns', 'observer', 'stillness', 'requests'];
const QTOKENS = ['psi', 'observed', 'echoes', 'questions'];
const quantumPids = new Set();
/* V5: AUTONOMOUS_FACKT tokens and presences */
const ATOKENS = ['sparks', 'heat', 'reflections'];
const autoPids = new Set();
const LINK_MODES = ['cable', 'ash_procession', 'single_ray'];
/* V6: SPIRIT_FACKT tokens and presences */
const STOKENS = ['clarity', 'pauses', 'syntheses'];
const spiritPids = new Set();
const URL_RE = /^https:\/\/[^\s"<>]+$/;
const errors = [], warnings = [];
const fatal = m => errors.push(m), warn = m => warnings.push(m);
const isML = x => x && typeof x === 'object' && !Array.isArray(x) && LANGS.some(l => l in x);
const mlCheck = (x, at) => { if (isML(x)) { const miss = LANGS.filter(l => x[l] == null || x[l] === '' || (Array.isArray(x[l]) && !x[l].length)); if (miss.length) warn(`${at}: missing ${miss.join(',')}`); } };

const net = JSON.parse(readFileSync(join(root, 'data/network.json'), 'utf8'));
const LOCK = existsSync(join(root, 'tools/presences.lock.json')) ? JSON.parse(readFileSync(join(root, 'tools/presences.lock.json'), 'utf8')) : {};
const actors = { ...net.actors }, gifs = { ...net.gifs }, emotes = { ...net.emotes, check: 1, checkgold: 1, eye: 1 }, convs = [...net.conversations], presences = {};
for (const id of net.presences || []) {
  const f = join(root, 'presences', id, 'presence.json');
  if (!existsSync(f)) { fatal(`presence ${id}: presences/${id}/presence.json missing`); continue; }
  const raw = readFileSync(f), p = JSON.parse(raw.toString('utf8'));
  if (LOCK[id] && LOCK[id] !== createHash('sha256').update(raw).digest('hex')) warn(`${id}: presence.json differs from the frozen hash in tools/presences.lock.json (released ${LOCK._release || '?'}) — intended?`);
  if (p.id !== id) fatal(`presence ${id}: file id is "${p.id}"`);
  if (actors[p.actorId]) fatal(`presence ${id}: actor id ${p.actorId} already used`);
  actors[p.actorId] = p.actor; Object.assign(gifs, p.gifs || {}); Object.assign(emotes, p.emotes || {});
  convs.push(...(p.conversations || []).map(c => ({ ...c, _src: id }))); presences[id] = p;
  mlCheck(p.meta.title, `${id}.meta.title`); mlCheck(p.meta.curatorial, `${id}.meta.curatorial`);
  if (!p.meta.painting || !p.meta.painting.src) warn(`${id}: no painting.src`);
  else if (!existsSync(join(root, 'presences', id, 'painting.jpg')) && p.meta.painting.src.includes(`/presences/${id}/painting.jpg`)) warn(`${id}: painting.jpg not in the folder yet`);
  (p.brain.intents || []).forEach((it, i) => { mlCheck(it.k, `${id}.brain.intents[${i}].k`); mlCheck(it.a, `${id}.brain.intents[${i}].a`); });
  /* ---- V3 presence block ---- */
  if ((p.version || 2) < 3) warn(`${id}: version ${p.version || 2} cartridge (V3 adds presence / semantic / stillness)`);
  const pv = p.presence;
  if (!pv) fatal(`${id}: V3 "presence" block missing (canonicalUrl, medium, dimensions, geoSummary, counterEndpoint)`);
  else {
    if (!URL_RE.test(pv.canonicalUrl || '')) fatal(`${id}.presence.canonicalUrl: an https URL is required`);
    else if (!/^https:\/\/treeskulltown\.com\//.test(pv.canonicalUrl)) warn(`${id}.presence.canonicalUrl is not on treeskulltown.com`);
    if (!isML(pv.medium) && !(typeof pv.medium === 'string' && pv.medium)) fatal(`${id}.presence.medium: required`); else mlCheck(pv.medium, `${id}.presence.medium`);
    if (typeof pv.dimensions !== 'string') fatal(`${id}.presence.dimensions: string expected ("" if unknown)`);
    else if (pv.dimensions && !/\d+(?:[.,]\d+)?\s*[×x]\s*\d+(?:[.,]\d+)?\s*(cm|mm|in)\b/i.test(pv.dimensions)) warn(`${id}.presence.dimensions: write "H × W cm" so build-geo can emit height/width`);
    else if (!pv.dimensions) warn(`${id}.presence.dimensions: empty (JSON-LD will omit height/width)`);
    if (!isML(pv.geoSummary)) fatal(`${id}.presence.geoSummary: multilingual summary required`); else { mlCheck(pv.geoSummary, `${id}.presence.geoSummary`); if (String(pv.geoSummary.en || '').length > 600) warn(`${id}.presence.geoSummary.en: over 600 characters`); }
    if (pv.counterEndpoint && !URL_RE.test(pv.counterEndpoint)) fatal(`${id}.presence.counterEndpoint: must be empty or an https URL`);
    if (pv.stillnessSeconds != null && !(+pv.stillnessSeconds >= 5)) fatal(`${id}.presence.stillnessSeconds: number ≥ 5 expected`);
    if (pv.transcriptConv && !(p.conversations || []).some(c => c.id === pv.transcriptConv)) fatal(`${id}.presence.transcriptConv: ${pv.transcriptConv} is not a conversation of this presence`);
  }
  const sem = p.semantic;
  if (!sem) warn(`${id}: no semantic responder (visitor interjections will get no reply)`);
  else {
    (sem.respondents || []).forEach(r => { if (r !== p.actorId && !net.actors[r]) fatal(`${id}.semantic.respondents: unknown actor ${r}`); });
    const tids = new Set();
    (sem.themes || []).forEach((th, i) => {
      const at = `${id}.semantic.themes[${i}] (${th.id})`;
      if (!th.id || tids.has(th.id)) fatal(`${at}: missing or duplicate id`); tids.add(th.id);
      if (!isML(th.k)) fatal(`${at}: keyword triggers must be multilingual lists`); else mlCheck(th.k, `${at}.k`);
      for (const who in th.lines || {}) { if (!(sem.respondents || []).includes(who)) warn(`${at}: lines for ${who}, who is not a respondent`); mlCheck(th.lines[who], `${at}.lines.${who}`); }
    });
    (sem.respondents || []).forEach(r => { if (!(sem.fallback || {})[r]) warn(`${id}.semantic.fallback: no fallback for ${r}`); });
  }
  /* ---- V4 quantum block ---- */
  const q = p.quantum;
  if (q && q.enabled !== false) {
    quantumPids.add(id);
    if (!net.actors[q.actor]) fatal(`${id}.quantum.actor: unknown network actor ${q.actor}`);
    if (!q.storageKey || typeof q.storageKey !== 'string') fatal(`${id}.quantum.storageKey: string required`);
    if (q.entangledWith && !(net.presences || []).includes(q.entangledWith)) fatal(`${id}.quantum.entangledWith: ${q.entangledWith} is not a registered presence`);
    if (q.entangledWith === id) fatal(`${id}.quantum.entangledWith: a presence cannot be entangled with itself`);
    const M = q.matrix || {};
    for (const side of ['art', 'science']) {
      const list = M[side] || [], seen = new Set();
      if (list.length < 2) fatal(`${id}.quantum.matrix.${side}: at least two nodes required`);
      list.forEach((n, i) => {
        const at = `${id}.quantum.matrix.${side}[${i}] (${n.id})`;
        if (!n.id || seen.has(n.id)) fatal(`${at}: missing or duplicate id`); seen.add(n.id);
        if (!n.name) fatal(`${at}: name required`); if (!n.ref) warn(`${at}: no ref (source)`);
        for (const k of ['k', 'ax', 'q', 'o']) { if (!isML(n[k])) fatal(`${at}.${k}: multilingual list required`); else { mlCheck(n[k], `${at}.${k}`);
          const lens = LANGS.map(l => (n[k][l] || []).length); if (k !== 'k' && new Set(lens).size > 1) warn(`${at}.${k}: languages have different counts (${lens.join('/')}) — the same index is used in every language`); } }
      });
    }
    const TP = q.templates || {};
    const slots = { reflect: ['A', 'S', 'axA', 'axS', 'q'], echo: ['echo'], log: ['n', 'q'] };
    for (const k in slots) {
      if (!isML(TP[k])) { fatal(`${id}.quantum.templates.${k}: multilingual template required`); continue; }
      mlCheck(TP[k], `${id}.quantum.templates.${k}`);
      for (const l of LANGS) for (const tpl of [].concat(TP[k][l] || [])) {
        for (const m of String(tpl).matchAll(/\{\{(\w+)\}\}/g)) if (!slots[k].includes(m[1])) fatal(`${id}.quantum.templates.${k}.${l}: unknown slot {{${m[1]}}}`);
        if (k === 'reflect') for (const need of ['axA', 'axS', 'q']) if (!String(tpl).includes(`{{${need}}}`)) warn(`${id}.quantum.templates.reflect.${l}: a template omits {{${need}}}`);
      }
      if (Array.isArray(TP[k].en)) { const lens = LANGS.map(l => (TP[k][l] || []).length); if (new Set(lens).size > 1) fatal(`${id}.quantum.templates.${k}: languages have different counts (${lens.join('/')})`); }
    }
  }
  /* ---- V5 autonomous block ---- */
  const lk = p.meta && p.meta.link;
  if (lk && !LINK_MODES.includes(lk.mode)) fatal(`${id}.meta.link.mode: ${lk.mode} (expected ${LINK_MODES.join(' | ')})`);
  const au = p.autonomous;
  if (au && au.enabled !== false) {
    autoPids.add(id);
    if (q) fatal(`${id}: a presence carries either a quantum block or an autonomous block, not both`);
    if (!net.actors[au.actor]) fatal(`${id}.autonomous.actor: unknown network actor ${au.actor}`);
    if (!au.storageKey || typeof au.storageKey !== 'string') fatal(`${id}.autonomous.storageKey: string required`);
    const LX = au.lexicon || {};
    if (!(LX.fire || []).length) fatal(`${id}.autonomous.lexicon.fire: at least one node required`);
    if (!((LX.faune || []).length + (LX.oracle || []).length)) fatal(`${id}.autonomous.lexicon: faune or oracle nodes required`);
    const nid = new Set();
    for (const side of ['fire', 'faune', 'oracle']) (LX[side] || []).forEach((n, i) => {
      const at = `${id}.autonomous.lexicon.${side}[${i}] (${n.id})`;
      if (!n.id || nid.has(n.id)) fatal(`${at}: missing or duplicate id`); nid.add(n.id);
      if (!n.name) fatal(`${at}: name required`);
      for (const f of side === 'fire' ? ['k', 'ax', 'p', 'o'] : ['k', 'ax']) {
        if (!isML(n[f])) { fatal(`${at}.${f}: multilingual list required`); continue; }
        mlCheck(n[f], `${at}.${f}`);
        if (Array.isArray(n[f].en) && f !== 'k') { const lens = LANGS.map(l => (n[f][l] || []).length); if (new Set(lens).size > 1) fatal(`${at}.${f}: languages have different counts (${lens.join('/')})`); }
      }
    });
    const TP = au.templates || {}, slots = { reflect: ['F', 'X', 'axF', 'axX', 'p'], log: ['n', 'p'] };
    for (const k of Object.keys(slots)) {
      if (!isML(TP[k])) { fatal(`${id}.autonomous.templates.${k}: multilingual template required`); continue; }
      mlCheck(TP[k], `${id}.autonomous.templates.${k}`);
      for (const l of LANGS) for (const tpl of [].concat(TP[k][l] || []))
        for (const m of String(tpl).matchAll(/\{\{(\w+)\}\}/g)) if (!slots[k].includes(m[1])) fatal(`${id}.autonomous.templates.${k}.${l}: unknown slot {{${m[1]}}}`);
      if (Array.isArray(TP[k].en)) { const lens = LANGS.map(l => (TP[k][l] || []).length); if (new Set(lens).size > 1) fatal(`${id}.autonomous.templates.${k}: languages have different counts (${lens.join('/')})`); }
    }
  }
  /* ---- V6 spirit block ---- */
  if (lk && lk.mode === 'single_ray') {
    const cr = lk.crest;
    if (cr != null && !(cr && +cr.x >= 0 && +cr.x <= 1 && +cr.y >= 0 && +cr.y <= 1)) fatal(`${id}.meta.link.crest: {x, y} fractions in [0, 1] of the painting expected`);
    const HEX = /^#[0-9a-f]{6}$/i, nT = lk.threads == null ? 72 : +lk.threads;
    if (!(Number.isInteger(nT) && nT >= 1 && nT <= 144)) fatal(`${id}.meta.link.threads: integer 1–144 expected`);
    if (lk.light != null && !HEX.test(lk.light)) fatal(`${id}.meta.link.light: #rrggbb expected (the crest colour measured on the photo)`);
    if (lk.palette != null) {
      if (!Array.isArray(lk.palette) || lk.palette.length !== nT || !lk.palette.every(h => HEX.test(h))) fatal(`${id}.meta.link.palette: ${nT} #rrggbb colours expected (one per row of the painting)`);
      else if (lk.light) { const Y = h => { const n = parseInt(h.slice(1), 16); return .2126 * (n >> 16) + .7152 * (n >> 8 & 255) + .0722 * (n & 255); };
        const over = lk.palette.filter(h => Y(h) > Y(lk.light) + .5); if (over.length) fatal(`${id}.meta.link.palette: ${over.length} colour(s) brighter than meta.link.light — the link may never outshine the painting`); }
    } else warn(`${id}.meta.link.palette: none — GOUUL_RAY will measure the photo at run time (needs CORS) or fall back to dark copper`);
  }
  const sp = p.spirit;
  if (sp && sp.enabled !== false) {
    spiritPids.add(id);
    if (q || (au && au.enabled !== false)) fatal(`${id}: a presence carries one engine block (quantum, autonomous or spirit), not several`);
    if (!net.actors[sp.actor]) fatal(`${id}.spirit.actor: unknown network actor ${sp.actor}`);
    if (!sp.storageKey || typeof sp.storageKey !== 'string') fatal(`${id}.spirit.storageKey: string required`);
    const LX = sp.lexicon || {};
    if ((LX.ray || []).length < 2) fatal(`${id}.spirit.lexicon.ray: at least two nodes required`);
    if (!((LX.faune || []).length + (LX.oracle || []).length + (LX.fire || []).length)) fatal(`${id}.spirit.lexicon: faune, oracle or fire nodes required`);
    const nid = new Set();
    for (const side of ['ray', 'faune', 'oracle', 'fire']) (LX[side] || []).forEach((n, i) => {
      const at = `${id}.spirit.lexicon.${side}[${i}] (${n.id})`;
      if (!n.id || nid.has(n.id)) fatal(`${at}: missing or duplicate id`); nid.add(n.id);
      if (!n.name) fatal(`${at}: name required`); if (!n.ref) warn(`${at}: no ref (source)`);
      for (const f of side === 'ray' ? ['k', 'ax', 'p', 'o'] : ['k', 'ax']) {
        if (!isML(n[f])) { fatal(`${at}.${f}: multilingual list required`); continue; }
        mlCheck(n[f], `${at}.${f}`);
        if (Array.isArray(n[f].en) && f !== 'k') { const lens = LANGS.map(l => (n[f][l] || []).length); if (new Set(lens).size > 1) fatal(`${at}.${f}: languages have different counts (${lens.join('/')})`); }
      }
    });
    const TP = sp.templates || {}, slots = { reflect: ['R', 'X', 'axR', 'axX', 'p'], log: ['n', 'p'] };
    for (const k of Object.keys(slots)) {
      if (!isML(TP[k])) { fatal(`${id}.spirit.templates.${k}: multilingual template required`); continue; }
      mlCheck(TP[k], `${id}.spirit.templates.${k}`);
      for (const l of LANGS) for (const tpl of [].concat(TP[k][l] || [])) {
        for (const m of String(tpl).matchAll(/\{\{(\w+)\}\}/g)) if (!slots[k].includes(m[1])) fatal(`${id}.spirit.templates.${k}.${l}: unknown slot {{${m[1]}}}`);
        if (!String(tpl).includes('{{p}}')) fatal(`${id}.spirit.templates.${k}.${l}: every template must carry {{p}} (the synthesis kept)`);
      }
      if (Array.isArray(TP[k].en)) { const lens = LANGS.map(l => (TP[k][l] || []).length); if (new Set(lens).size > 1) fatal(`${id}.spirit.templates.${k}: languages have different counts (${lens.join('/')})`); }
    }
  }
  for (const who in p.stillness || {}) { if (who !== p.actorId && !net.actors[who]) fatal(`${id}.stillness: unknown actor ${who}`); mlCheck(p.stillness[who], `${id}.stillness.${who}`); }
}
/* ---- app.presence ---- */
const ap = (net.app || {}).presence;
if (!ap) warn('app.presence missing: defaults apply (ledger on, 140 chars, stillness 15 s)');
else {
  if (ap.visitorMaxChars != null && !(+ap.visitorMaxChars > 0)) fatal('app.presence.visitorMaxChars: positive number expected');
  if (ap.stillnessSeconds != null && !(+ap.stillnessSeconds >= 5)) fatal('app.presence.stillnessSeconds: number ≥ 5 expected');
  if (ap.ledger && ap.ledger.counterEndpoint && !URL_RE.test(ap.ledger.counterEndpoint)) fatal('app.presence.ledger.counterEndpoint: must be empty or an https URL');
  if (ap.kiosk) warn('app.presence.kiosk is on: every screen starts locked (five taps on the logo unlock)');
}
if ((net.app || {}).llm && net.app.llm.key) warn('app.llm.key is set: never publish a paid API key in a public repository');
for (const [k, g] of Object.entries(gifs)) if (!g.src && !GENS.includes(g.gen)) fatal(`gif ${k}: unknown generator ${g.gen}`);
const ids = new Set();
for (const c of convs) {
  const at = `conversation ${c.id}`;
  if (ids.has(c.id)) fatal(`${at}: duplicate id`); ids.add(c.id);
  (c.members || []).forEach(m => { if (!actors[m]) fatal(`${at}: member ${m} unknown`); });
  const acts = new Set((c.acts || []).map(a => a.id));
  if (!(c.acts || []).some(a => !a.branch)) fatal(`${at}: no main act`);
  for (const a of c.acts || []) (a.nodes || []).forEach((n, i) => {
    const w = `${at} › ${a.id} #${i + 1}`;
    if (!TYPES.includes(n.type)) return fatal(`${w}: type ${n.type}`);
    if (['msg', 'unsend', 'edit'].includes(n.type) && !actors[n.from]) fatal(`${w}: actor ${n.from}`);
    if (n.gif && !gifs[n.gif]) fatal(`${w}: gif ${n.gif}`);
    if (n.text) { mlCheck(n.text, w); for (const t of JSON.stringify(n.text).matchAll(/\{\{(\w+)\}\}/g)) {
      if (QTOKENS.includes(t[1])) { if (!quantumPids.size) fatal(`${w}: quantum token {{${t[1]}}} but no presence has a quantum block`); }
      else if (ATOKENS.includes(t[1])) { if (!autoPids.size) fatal(`${w}: autonomous token {{${t[1]}}} but no presence has an autonomous block`); }
      else if (STOKENS.includes(t[1])) { if (!spiritPids.size) fatal(`${w}: spirit token {{${t[1]}}} but no presence has a spirit block`); }
      else if (!TOKENS.includes(t[1])) fatal(`${w}: unknown ledger token {{${t[1]}}}`); } }
    if (n.type === 'inquire') { if (!c._src || !(quantumPids.has(c._src) || autoPids.has(c._src) || spiritPids.has(c._src))) fatal(`${w}: inquire node outside the thread of a quantum, autonomous or spirit presence`); if (n.from && !actors[n.from]) fatal(`${w}: actor ${n.from}`); }
    (n.react || []).forEach(r => { if (!emotes[r]) warn(`${w}: emote ${r}`); });
    if (n.type === 'choice') (n.options || []).forEach(o => { if (!acts.has(o.act || o.goto)) fatal(`${w}: target ${o.act || o.goto}`); });
    if (n.type === 'goto' && !acts.has(n.act)) fatal(`${w}: goto ${n.act}`);
    if (n.type === 'breathe') { if (n.count != null && !(+n.count >= 1 && +n.count <= 9)) fatal(`${w}: breathe.count must be 1–9`); if (n.ms != null && !(+n.ms >= 2000)) fatal(`${w}: breathe.ms must be ≥ 2000`); }
  });
}
warnings.slice(0, 60).forEach(m => console.log('△ ' + m)); if (warnings.length > 60) console.log(`△ … ${warnings.length - 60} more`);
errors.forEach(m => console.log('✕ ' + m));
console.log(`${Object.keys(presences).length} presences · ${Object.keys(actors).length} actors · ${convs.length} conversations · ${Object.keys(gifs).length} GIFs · ${Object.keys(net.emotes || {}).length} emotes · ${errors.length} error(s) · ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
