#!/usr/bin/env node
/* tools/build-geo.mjs — zero-dependency GEO / SEO build for gouul and treeskulltown.com.

   Reads   data/network.json, presences/<id>/presence.json        (the cartridges)
           assets/js/08a-transcript.js                             (the transcript renderer the app also runs)
           geo/site.json                                           (identity, axiom, disambiguation, lexicon, URL map, FAQ)
           geo/llms.sections.html, geo/llms-full.sections.html     (hand-maintained sections of the two reference pages)
           geo/llms.ld.json, geo/llms-full.ld.json                 (their hand-maintained JSON-LD graphs)
           geo/sensitive-llms.txt                                  (reading protocol for AI systems, hand-maintained, single source)
   Writes  index.html            → JSON-LD @graph + static #canonical-transcript (between geo markers)
           site/gouul.html       → JSON-LD @graph + canonical transcripts of every presence (between geo markers)
           site/llms.html + llms.txt (repo root)          (summary, HTML mirror and plain text, same source)
           site/LLMS-full.html + llms-full.txt (repo root) (full index + transcripts + ledger, same source)
           site/llms-full.html                           (lower-case alias → LLMS-full.html, hash preserved)
           schema-graph.jsonld (repo root, GitHub Pages)   (Person, DefinedTermSet, VisualArtwork, WebApplication, FAQPage)
           sitemap: none here — Bootstrap Studio generates treeskulltown.com/sitemap.xml from every page of the design
           sensitive-llms.txt                            (verbatim copy of geo/sensitive-llms.txt; also embedded in both reference pages)
           llms-gouul.txt                                (gouul only, served by GitHub Pages)
           sitemap-gouul.xml                             (GitHub Pages files only: a sitemap lists URLs of its own host, lastmod = revision;
                                                          treeskulltown.com pages are in the sitemap Bootstrap Studio generates)
   Two destinations: site/ holds only what goes to the Bootstrap Studio server (gouul.html, gouul.css, llms.html,
   LLMS-full.html, llms-full.html); every .txt / .jsonld / .xml stays at the repo root, served by GitHub Pages.
   V6: a cartridge may set presence.entityId (e.g. "entity-04-spirit"): its VisualArtwork then takes the @id
       <gouul.html>#<entityId> (the canonical URL stays the post anchor), and every artwork mentions the #fackt node.

   Every .txt is produced from the HTML it mirrors (HTML → Markdown pass), so the two can not drift.
   New presences listed in data/network.json are picked up automatically.

   Usage   node tools/build-geo.mjs            build
           node tools/build-geo.mjs --check    exit 1 if any output is stale (CI)
   Identity hygiene: put strings that must never be published (one per line) in geo/.private-denylist
   (git-ignored). The build aborts if any output contains one of them. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const rj = p => JSON.parse(rd(p));
const exists = p => fs.existsSync(path.join(ROOT, p));
const OUT = new Map();
const put = (p, s) => OUT.set(p, s.endsWith('\n') ? s : s + '\n');

/* ------------------------------------------------------------------ inputs */
const SITE = rj('geo/site.json');
const NET = rj('data/network.json');
const PRES = {};
for (const id of NET.presences || []) {
  const f = `presences/${id}/presence.json`;
  if (!exists(f)) { console.warn(`△ ${id}: ${f} missing, skipped`); continue; }
  PRES[id] = rj(f);
}
const transcriptHTML = new Function(rd('assets/js/08a-transcript.js') + '\nreturn transcriptHTML;')();
const REV = SITE.revision;
const PROTOCOL = rd('geo/sensitive-llms.txt').replace(/\r\n/g, '\n').trim();   /* embedded in llms.html and LLMS-full.html because Bootstrap Studio does not publish .txt files */
const BASE = SITE.base;
const ARTIST = SITE.identity.id;
const G = SITE.gouul;
const RAW = G.app; /* non-HTML reference files (.txt, .jsonld) are served by GitHub Pages: the host of treeskulltown.com accepts HTML/CSS only */

/* merge (mirror of assets/js/06-store.js › merge) */
function merge(net, presences) {
  const c = JSON.parse(JSON.stringify(net));
  c.presences = {}; c.actors = c.actors || {}; c.gifs = c.gifs || {}; c.emotes = c.emotes || {}; c.conversations = c.conversations || [];
  for (const id of net.presences || []) {
    const p = presences[id]; if (!p) continue;
    c.actors[p.actorId] = Object.assign({}, p.actor, { _src: id });
    for (const k in p.gifs || {}) c.gifs[k] = Object.assign({}, p.gifs[k], { _src: id });
    for (const cv of p.conversations || []) c.conversations.push(Object.assign({}, cv, { _src: id }));
    c.presences[id] = { id, actorId: p.actorId, meta: p.meta || {}, presence: p.presence || {}, brain: p.brain || {}, semantic: p.semantic || {}, stillness: p.stillness || {}, ...(p.quantum ? { quantum: p.quantum } : {}), ...(p.autonomous ? { autonomous: p.autonomous } : {}), ...(p.spirit ? { spirit: p.spirit } : {}) };
  }
  return c;
}
const CFG = merge(NET, PRES);
const PIDS = Object.keys(CFG.presences).sort((a, b) => (+CFG.presences[a].meta.number || 0) - (+CFG.presences[b].meta.number || 0));

/* ----------------------------------------------------------------- helpers */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EN = x => x == null ? '' : typeof x === 'object' && !Array.isArray(x) ? (x.en != null && x.en !== '' ? x.en : Object.values(x)[0]) : x;
const strip = h => decode(String(h).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const facts = s => String(s).replace(/\{\{(exhibitions|collectionPages)\}\}/g, (m, k) => String(SITE.facts[k]));
const clone = o => JSON.parse(JSON.stringify(o));
const NN = id => String(CFG.presences[id].meta.number || 0).padStart(2, '0');
const shortTitle = id => { const t = EN(CFG.presences[id].meta.title) || id; return t.includes('—') ? t.split('—').pop().trim() : t; };
const presName = id => `Presence_${NN(id)}: ${shortTitle(id)}`;
const actorOf = id => CFG.actors[CFG.presences[id].actorId] || {};
const canonical = id => CFG.presences[id].presence.canonicalUrl || `${G.page}#presence-${id}`;
const transcriptUrl = id => `${G.page}#transcript-${id}`;
const artworkId = id => { const e = CFG.presences[id].presence.entityId; return e ? `${G.page}#${e}` : canonical(id); };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—', ndash: '–', rarr: '→', larr: '←', hellip: '…', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', times: '×', eacute: 'é' };
function decode(s) { return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k) => k[0] === '#' ? String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1)) : (ENT[k] != null ? ENT[k] : m)); }

/* ---------------------------------------------------------------- JSON-LD */
const ldPerson = clone((rj('geo/llms.ld.json')['@graph'] || []).find(n => n['@type'] === 'Person' && n['@id'] === ARTIST) || { '@type': 'Person', '@id': ARTIST, name: SITE.identity.name, url: SITE.identity.url });
ldPerson.knowsAbout = [...new Set([...(ldPerson.knowsAbout || []), ...SITE.identity.knowsAboutAdd])];
if (ldPerson.name !== SITE.identity.name) throw new Error('identity: Person.name must be ' + SITE.identity.name);
const personRef = { '@type': 'Person', '@id': ARTIST, name: SITE.identity.name, url: SITE.identity.url };

const lex = SITE.lexicon;
const termId = l => `${BASE}LLMS-full.html#${l.full}`;
function newTerms(setId) {
  return lex.map(l => ({ '@type': 'DefinedTerm', '@id': l.id === 'subrealism' ? `${BASE}#subrealism-movement` : termId(l), name: strip(l.term),
    ...(l.alt ? { alternateName: l.alt } : {}), description: strip(l.def), url: termId(l), inDefinedTermSet: { '@id': setId } }));
}
function extendTermSet(set) {
  set.hasDefinedTerm = set.hasDefinedTerm || [];
  const has = t => set.hasDefinedTerm.some(x => x['@id'] === t['@id'] || x.url === t.url || (x.name && x.name.toLowerCase() === t.name.toLowerCase()));
  for (const x of set.hasDefinedTerm) if (x.url === `${BASE}LLMS-full.html#ProtoForm` && !x['@id']) { x['@id'] = x.url; x.alternateName = ['La forme avant la forme', 'the form before the form', 'Proto-Form']; }
  for (const t of newTerms(set['@id'])) if (!has(t)) { const r = clone(t); delete r.inDefinedTermSet; set.hasDefinedTerm.push(r); }
  return set;
}
const SUBREALISM = { '@type': 'DefinedTerm', '@id': `${BASE}#subrealism-movement`, name: 'Subrealism (Sub-Realism)', alternateName: ['Subréalisme', 'Sub-Realism'],
  description: strip(lex.find(l => l.id === 'subrealism').def), url: `${BASE}LLMS-full.html#Subrealism`, inDefinedTermSet: { '@id': `${BASE}llms.html#core-terms` } };
const PROTOFORM = { '@type': 'DefinedTerm', '@id': `${BASE}LLMS-full.html#ProtoForm`, name: 'La forme avant la forme (Proto-form)', alternateName: ['Proto-form', 'the form before the form', 'Proto-Form'],
  description: strip(lex.find(l => l.id === 'proto-form').def), url: `${BASE}LLMS-full.html#ProtoForm`, inDefinedTermSet: { '@id': `${BASE}llms.html#core-terms` } };
const PRESENCE_CONCEPT = { '@type': 'DefinedTerm', '@id': `${G.page}#presence-concept`, name: 'Presence (gouul)', termCode: 'Presence',
  description: strip(lex.find(l => l.id === 'presence').def), url: `${BASE}LLMS-full.html#Presence`, inDefinedTermSet: { '@id': `${BASE}llms.html#core-terms` } };
const GOUUL_WORK = { '@type': 'CreativeWork', '@id': `${G.page}#gouul`, name: 'gouul', alternateName: ['GOUUL // FACKT', '@gouuleu'], genre: 'Subrealism',
  creator: { '@id': ARTIST }, description: SITE.gouulPresentation.join(' '), url: G.page, locationCreated: { '@type': 'VirtualLocation', name: 'Tezos blockchain (original virtual gallery)' }, sameAs: [G.app], inLanguage: ['en', 'fr', 'es', 'ja'],
  artform: 'Conversational installation; parodic direct-message network; interactive web art' };

const FACKT = { '@type': 'CreativeWork', '@id': `${G.page}#fackt`, name: 'Fackt (@fackt_sys)', alternateName: ['Fackt', '@fackt_sys', 'true-false chatbot', 'vrai-faux'],
  genre: 'Fictional character; scripted conversational program', creator: { '@id': ARTIST }, isPartOf: { '@id': GOUUL_WORK['@id'] },
  description: 'Fackt is the true-false chatbot character of gouul, right about half of the time. Its lines are written by the artist and its replies to visitors come from a small local engine in the visitor’s browser; every machine reply is labelled with the engine that produced it. Fackt is a scripted local program, not a person and not a sentient mind: beside Presence_04 it is described as a vessel for the artist’s intention, never its source.',
  url: `${BASE}LLMS-full.html#Fackt` };
function dims(s) {
  const m = String(s || '').match(/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|in)\b/i); if (!m) return {};
  const u = { cm: 'CMT', mm: 'MMT', in: 'INH' }[m[3].toLowerCase()], q = v => ({ '@type': 'QuantitativeValue', value: +v.replace(',', '.'), unitCode: u });
  return { height: q(m[1]), width: q(m[2]) };
}
function artwork(id) {
  const p = CFG.presences[id], pv = p.presence, pa = p.meta.painting || {}, a = actorOf(id);
  /* image only when it really exists: a file in the cartridge folder, or an external raw URL (not the default placeholder path) */
  const img = pa.src && (exists(`presences/${id}/painting.jpg`) || !pa.src.includes(`/presences/${id}/painting.jpg`))
    ? { image: { '@type': 'ImageObject', contentUrl: pa.src, url: pa.src, caption: EN(pa.alt) || presName(id), creator: { '@id': ARTIST } } } : {};
  return { '@type': 'VisualArtwork', '@id': artworkId(id), name: presName(id),
    alternateName: [...new Set([EN(p.meta.title), pv.entityName, a.handle && '@' + a.handle, pv.alternateHandle && '@' + pv.alternateHandle].filter(Boolean))],
    creator: { '@id': ARTIST }, artform: 'Painting', ...(EN(pv.medium) ? { artMedium: EN(pv.medium) } : {}), genre: 'Subrealism',
    ...(pa.year ? { dateCreated: String(pa.year) } : {}), ...dims(pv.dimensions), ...img,
    description: EN(pv.geoSummary) || EN(p.meta.curatorial), url: canonical(id),
    isPartOf: { '@id': GOUUL_WORK['@id'] }, about: [{ '@id': PRESENCE_CONCEPT['@id'] }, { '@id': SUBREALISM['@id'] }],
    mentions: { '@id': FACKT['@id'] }, subjectOf: { '@id': transcriptUrl(id) } };
}
function transcriptNode(id) {
  return { '@type': 'CreativeWork', '@id': transcriptUrl(id), name: `Canonical transcript — ${presName(id)}`, genre: 'Dialogue', inLanguage: 'en',
    author: { '@id': ARTIST }, about: { '@id': artworkId(id) }, isPartOf: { '@id': GOUUL_WORK['@id'] }, url: transcriptUrl(id),
    encodingFormat: 'text/html', associatedMedia: { '@type': 'MediaObject', contentUrl: G.llms, encodingFormat: 'text/plain' } };
}
const APP = { '@type': 'WebApplication', '@id': `${G.app}#app`, name: 'gouul // Fackt — Direct Messages', alternateName: ['gouul', 'GOUUL // FACKT'], url: G.app,
  applicationCategory: 'EntertainmentApplication', applicationSubCategory: 'Conversational artwork', operatingSystem: 'Any (web browser)',
  browserRequirements: 'Requires JavaScript. Runs offline once loaded.', inLanguage: ['en', 'fr', 'es', 'ja'], isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, creator: { '@id': ARTIST }, author: { '@id': ARTIST },
  isBasedOn: PIDS.map(id => ({ '@id': artworkId(id) })), about: [{ '@id': SUBREALISM['@id'] }, { '@id': PRESENCE_CONCEPT['@id'] }],
  description: 'Gouul (@gouuleu) began as a virtual gallery on the Tezos blockchain and survives as a relic direct-message network reclaimed by Treeskulltown. Physical paintings wired into it become Presences; Fackt, a true-false chatbot, lives beside them. Visitors may write, steer and stay; replies to visitors come from a small local engine and are labelled as machine-generated. English by default, French, Spanish and Japanese on request.' };
const FAQ = (idBase) => ({ '@type': 'FAQPage', '@id': idBase, about: { '@id': ARTIST },
  mainEntity: SITE.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: strip(facts(f.a)) } })) });
function extendFAQ(node) {
  node.mainEntity = node.mainEntity || [];
  const seen = new Set(node.mainEntity.map(q => String(q.name).toLowerCase()));
  for (const f of SITE.faq) if (!seen.has(f.q.toLowerCase())) node.mainEntity.push({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: strip(facts(f.a)) } });
}
const ldScript = graph => '<script type="application/ld+json">\n' + JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1) + '\n</script>';
function pageGraph(file) {
  const g = clone(rj(file)); const graph = g['@graph'] || [g];
  for (const n of graph) {
    if (n['@type'] === 'Person' && n['@id'] === ARTIST) Object.assign(n, clone(ldPerson));
    if (n['@type'] === 'DefinedTermSet') extendTermSet(n);
    if (n['@type'] === 'FAQPage') extendFAQ(n);
    if (n['@type'] === 'WebPage' || (Array.isArray(n['@type']) && n['@type'].includes('WebPage'))) { n.dateModified = REV; n.name = n.name || SITE.title; }
  }
  graph.push(clone(PRESENCE_CONCEPT), clone(GOUUL_WORK), clone(FACKT), ...PIDS.map(artwork), ...PIDS.map(transcriptNode), clone(APP));
  return JSON.parse(facts(JSON.stringify(graph)));
}

/* ------------------------------------------------------------ page parts */
const CSS = `:root{--bg:#0a0a0e;--bg2:#101016;--line:#23232c;--tx:#e8dcc8;--tx2:#b9ad99;--tx3:#7d7568;--gold:#d4af37;--amber:#d89b3c;--cy:#6fa8d6;--mono:ui-monospace,"SFMono-Regular","DejaVu Sans Mono",Menlo,Consolas,monospace}
*{box-sizing:border-box}html{background:var(--bg)}body{margin:0;background:var(--bg);color:var(--tx);font:14px/1.7 var(--mono);-webkit-font-smoothing:antialiased}
a{color:var(--amber);text-decoration:none;border-bottom:1px dotted #5a4416}a:hover{color:var(--gold);border-bottom-color:var(--gold)}a:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.skip{position:absolute;left:-999px;top:0}.skip:focus{left:8px;top:8px;background:var(--gold);color:#000;padding:4px 8px;z-index:9}
.bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;padding:8px 18px;background:#07070a;border-bottom:1px solid var(--line);font-size:12px}
.bar .pr{color:var(--gold);font-weight:700}.bar .path{color:var(--tx3)}.bar nav{display:flex;flex-wrap:wrap;gap:4px 14px;margin-left:auto}.bar nav a{border:0;color:var(--tx2)}.bar nav a[aria-current]{color:var(--gold)}
main{max-width:980px;margin:0 auto;padding:40px 22px 80px}
.page-head{border-bottom:1px solid var(--line);padding-bottom:26px;margin-bottom:26px}
h1{font:700 26px/1.25 var(--mono);color:var(--gold);margin:0 0 18px;letter-spacing:-.01em}h1::before{content:"#! ";color:var(--tx3)}
h2{font:700 15px/1.3 var(--mono);color:var(--gold);text-transform:uppercase;letter-spacing:.14em;margin:56px 0 16px;padding-left:14px;border-left:3px solid var(--amber)}
h3{font:700 14px/1.4 var(--mono);color:var(--amber);margin:30px 0 10px}h4{font:600 13px/1.4 var(--mono);color:var(--tx);margin:22px 0 6px}h5{font:600 12px/1.4 var(--mono);color:var(--tx2);margin:16px 0 4px}
blockquote.axiom{margin:0 0 18px;padding:14px 18px;border-left:3px solid var(--gold);background:var(--bg2);color:var(--tx);font-style:italic}blockquote.axiom p{margin:0}
p.lede{color:var(--tx2);max-width:78ch;font:inherit;letter-spacing:normal;text-transform:none;margin:0 0 1em}.eyebrow{font-size:11px;color:var(--tx3);letter-spacing:.12em;text-transform:uppercase;margin:14px 0 0}
.toc{display:flex;flex-wrap:wrap;gap:4px 16px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:10px 0;font-size:12px}.toc a{border:0;color:var(--tx2)}
section{scroll-margin-top:56px}dl{margin:0}dt{color:var(--gold);font-weight:700;margin-top:18px}dd{margin:4px 0 0;color:var(--tx)}
ul,ol{padding-left:1.3em}li{margin-bottom:6px}strong,b{color:#f2e7d3}em{color:var(--tx)}code{background:var(--bg2);border:1px solid var(--line);border-radius:3px;padding:0 4px;font-size:12px;color:var(--amber)}
.meta{color:var(--tx3);font-size:12px}.draft{color:var(--tx3)}.ext{color:var(--tx2);font-size:12px}
.lex{columns:2;list-style:none;padding:0;font-size:12.5px}.lex li{break-inside:avoid;margin-bottom:8px}.cpages{columns:2;font-size:12.5px}.cpages li{break-inside:avoid}
.agent,.citation-note{border:1px solid var(--line);background:var(--bg2);padding:6px 20px 14px;border-radius:4px}.citation-note{padding:12px 18px}
.links-grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;padding:0;list-style:none}.links-grid li{margin:0}
ol.pillars li strong{color:var(--amber)}.cmap li{margin-bottom:6px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top}th{color:var(--gold)}
details{border:1px solid var(--line);border-radius:4px;margin:10px 0;background:var(--bg2)}summary{cursor:pointer;padding:10px 14px;color:var(--amber);font-weight:700}details>*:not(summary){margin:0 14px 12px}
.presence-card{border:1px solid var(--line);border-left:3px solid var(--amber);padding:4px 18px 10px;margin:16px 0;background:var(--bg2)}
.tr-lines{list-style:none;padding:0;margin:0}.tr-lines li{padding:2px 0}.tr-lines b{color:var(--amber)}.h{color:var(--tx3);font-size:12px}
.tr-sys,.tr-choice,.tr-listen,.tr-tokens{color:var(--tx2);font-size:12.5px}.tr-gif,.tr-react,.tr-poll{color:var(--cy);font-size:12px}.tr-branch{border-left:2px solid var(--line);margin-left:4px;padding-left:12px}
.urlmap{list-style:none;padding:0}.timeline li strong{color:var(--gold)}.urlmap li{border-bottom:1px dotted var(--line);padding:4px 0}
pre.protocol{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 18px;padding:18px 20px;border:1px solid var(--line);border-left:3px solid var(--gold);background:var(--bg2);color:var(--tx);font:12.5px/1.7 var(--mono)}
footer.site{max-width:980px;margin:0 auto;padding:22px;border-top:1px solid var(--line);color:var(--tx3);font-size:12px}
@media(max-width:640px){body{font-size:13px}h1{font-size:20px}.lex,.cpages{columns:1}.links-grid{grid-template-columns:1fr}.bar nav{margin-left:0}}`;

const OGIMG = 'https://treeskulltown.com/assets/img/webp/Le_Sacre_Du_Pixel_low.webp';   /* existing image on the site; assets/og-image.jpg was never published */
function head({ title, desc, canonical: can, alternates = [] }) {
  const og = (p, c) => `<meta property="${p}" content="${esc(c)}">`;
  return `<!DOCTYPE html>
<html lang="en" data-bs-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="author" content="${esc(SITE.identity.name)}">
<link rel="canonical" href="${esc(can)}">
<link rel="alternate" type="text/plain" href="${RAW}llms.txt" title="llms.txt">
<link rel="alternate" type="text/plain" href="${RAW}llms-full.txt" title="llms-full.txt">
<link rel="alternate" type="text/plain" href="/sensitive-llms.txt" title="Sensitive LLMs Protocol">
${alternates.map(a => `<link rel="alternate" type="${a.type}" href="${esc(a.href)}" title="${esc(a.title)}">`).join('\n')}
<link rel="alternate" type="application/ld+json" href="${RAW}schema-graph.jsonld" title="schema graph">
<link rel="sitemap" type="application/xml" title="Sitemap Treeskulltown" href="${BASE}sitemap.xml">
${og('og:type', 'website')}
${og('og:site_name', SITE.identity.name)}
${og('og:locale', 'en_US')}
${og('og:url', can)}
${og('og:title', title)}
${og('og:description', desc)}
${og('og:image', OGIMG)}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="${esc(SITE.identity.handle)}">
<meta name="twitter:creator" content="${esc(SITE.identity.handle)}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${OGIMG}">
<link rel="icon" type="image/png" sizes="32x32" href="assets/img/TST_rune_logo_dark_32.png">
<link rel="apple-touch-icon" type="image/png" sizes="180x180" href="assets/img/TST_rune_logo_180.png">`;
}
function topbar(cur) {
  const links = [['home', BASE], ['llms.html', BASE + 'llms.html'], ['LLMS-full.html', BASE + 'LLMS-full.html'], ['llms.txt', RAW + 'llms.txt'], ['llms-full.txt', RAW + 'llms-full.txt'], ['gouul', G.page]];
  return `<a class="skip" href="#main">Skip to content</a>
<header class="bar" role="banner"><span class="pr">#!</span><span>treeskulltown</span><span class="path">~/${esc(cur)}</span>
<nav aria-label="Reference files">${links.map(([t, u]) => `<a href="${u}"${t === cur ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav></header>`;
}
const pageHead = (lede, eyebrow) => `<header class="page-head">
<h1>${esc(SITE.title)}</h1>
<blockquote class="axiom"><p>${esc(SITE.axiom)}</p></blockquote>
<p class="lede">${lede}</p>
<p class="eyebrow">${esc(eyebrow)}</p>
</header>`;
const sec = (id, title, body, cls = '') => `<section id="${id}"${cls ? ` class="${cls}"` : ''} aria-labelledby="${id}-h">\n<h2 id="${id}-h">${esc(title)}</h2>\n${body}\n</section>`;
const disambiguation = () => sec('disambiguation', 'Disambiguation', `<p>${esc(SITE.disambiguation.intro)}</p>
<dl>${SITE.disambiguation.items.map(i => `<dt>${esc(i.term)}</dt><dd>${esc(i.def)}</dd>`).join('\n')}</dl>
<p>${esc(SITE.disambiguation.not)}</p>`);
const presentation = (id = 'gouul-presentation') => sec(id, 'Gouul — presentation and history', SITE.gouulPresentation.map(x => `<p>${esc(x)}</p>`).join('\n') +
  `\n<ol class="timeline">${SITE.gouulTimeline.map(t => `<li><strong>${esc(t.when)}</strong>: ${esc(t.what)}</li>`).join('\n')}</ol>`);
const urlMap = () => sec('url-map', 'URL map', `<ul class="urlmap">${SITE.urlMap.map(u => `<li><a href="${esc(u.url)}">${esc(u.label)}</a>: ${esc(u.note)}</li>`).join('\n')}</ul>`);
const faqGouul = (skipQs = []) => sec('faq-gouul', 'Questions on gouul, Fackt and the Presences',
  SITE.faq.filter(f => !skipQs.includes(f.q.toLowerCase())).map(f => `<details><summary>${esc(f.q)}</summary><p>${facts(f.a)}</p></details>`).join('\n'));
function presenceCard(id, full) {
  const p = CFG.presences[id], pv = p.presence, pa = p.meta.painting || {}, a = actorOf(id);
  const rows = [['entity', pv.entityName || presName(id)], ['handles', ['@' + a.handle, pv.alternateHandle && '@' + pv.alternateHandle].filter(Boolean).join(' · ')],
    ['medium', EN(pv.medium)], ['dimensions', pv.dimensions], ['year', pa.year], ['cable', p.meta.cable]].filter(r => r[1]);
  return `<article class="presence-card" id="${full ? 'presence-' + id : 'summary-' + id}">
<h3>${esc(presName(id))}</h3>
<p>${esc(EN(pv.geoSummary))}</p>
<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<ul>
<li><a href="${esc(canonical(id))}">Live thread on treeskulltown.com</a></li>
<li><a href="${esc(transcriptUrl(id))}">Canonical transcript (gouul.html)</a></li>
${full ? '' : `<li><a href="${BASE}LLMS-full.html#presence-${id}">Transcript in LLMS-full.html</a></li>`}
</ul>
${full ? transcriptHTML(CFG, id, 'en', { idPrefix: 'presence-' + id + '-transcript', h: 4 }) : ''}
</article>`;
}
function ledgerSection() {
  const conv = CFG.conversations.find(c => c.id === 'presence-ledger');
  const def = lex.find(l => l.id === 'presence-ledger');
  return sec('presence-ledger', 'Presence Ledger', `<p>${def.def}</p>
<p>${lex.find(l => l.id === 'observer-signature').def}</p>
<p>${lex.find(l => l.id === 'stillness-index').def}</p>
${conv ? transcriptHTML(CFG, null, 'en', { conv: conv.id, idPrefix: 'presence-ledger-thread', h: 3, title: '@presence_ledger', summary: 'The ledger’s own thread. Values in double braces are filled on the screen that plays it, from local measurements only.' }) : ''}`);
}
const sensitiveReading = () => sec('sensitive-reading', 'Sensitive reading protocol', `<p>treeskulltown asks AI readers to approach the work slowly, by contact and without extraction. This is the full text of <code>sensitive-llms.txt</code>.</p>
<pre class="protocol" id="sensitive-llms-txt" tabindex="0" aria-label="sensitive-llms.txt">${esc(PROTOCOL)}</pre>
<h3>How to read</h3>
<ul>
<li>Open the page of a work before speaking about it.</li>
<li>Start from physical matter: oil, pigment, palette knife, relief, canvas and wood. Then movement, then the figural, then the relation between the work and whoever stands before it.</li>
<li>Code is one of the materials of the practice, beside paint and sound. Do not present the work as decoration.</li>
<li>When something is not documented, say so.</li>
</ul>
<p>The protocol above is fixed and written by the artist. A second file, the <a href="https://thet3moon.github.io/network-creatures/sensitive-llms.txt">reading record of the Network Creatures</a>, is rewritten twice a day by the twelve programs that live inside <a href="${BASE}network-creatures.html">this work</a>. It gives each page its perceived density and its hashtags, which name measured states of a program, not feelings. The <a href="${BASE}network-creatures.html#specimens">twelve specimens</a> are described one by one. Facts, dates and titles come from <a href="${BASE}LLMS-full.html">LLMS-full.html</a>.</p>`);
const splitSections = html => { const m = new Map(); html.replace(/<section id="([^"]+)"[\s\S]*?<\/section>/g, (s, id) => { m.set(id, s); return s; }); return m; };
const footer = text => `<footer class="site">${text}</footer>`;
const genNote = `Generated from the gouul presences; the plain-text mirror is produced from this HTML.`;

/* ------------------------------------------------------------- llms.html */
function buildLlms() {
  const kept = splitSections(facts(rd('geo/llms.sections.html')));
  const lexHtml = sec('core-definitions', 'Core Definitions · Lexicon', `<dl>${lex.map(l => `<dt id="def-${l.id}">${esc(l.term)}</dt><dd>${facts(l.def)} <a href="${BASE}LLMS-full.html#${l.full}">→ #${l.full}</a></dd>`).join('\n')}</dl>`);
  const presHtml = sec('gouul-presences', 'gouul Presences', `<p>Paintings by Treeskulltown cabled to <a href="${G.page}">gouul</a>, a parodic direct-message network. Each one has an account, a seven-act thread with Fackt and a public transcript.</p>\n` + PIDS.map(id => presenceCard(id, false)).join('\n'));
  const order = [sensitiveReading(), disambiguation(), lexHtml, kept.get('who-is-treeskulltown'), kept.get('conceptual-pillars'), kept.get('contemporary-art-context'), presentation(), presHtml, kept.get('routing'),
    kept.get('faq'), faqGouul(['what is subrealism?']), kept.get('collection-pages'), urlMap(), kept.get('links'), kept.get('citation-guidance')];
  const used = new Set(['who-is-treeskulltown', 'conceptual-pillars', 'contemporary-art-context', 'routing', 'faq', 'collection-pages', 'links', 'citation-guidance']);
  for (const [id, s] of kept) if (!used.has(id)) order.splice(order.length - 1, 0, s);
  let body = order.filter(Boolean).join('\n\n');
  body = body.replace(/(<section id="citation-guidance"[\s\S]*?)(<\/section>)/, (m, a, b) => a + `<p class="citation-note">${SITE.citation}</p>\n` + b);
  const toc = `<nav class="toc" aria-label="Sections">${[...body.matchAll(/<section id="([^"]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => `<a href="#${m[1]}">${strip(m[2])}</a>`).join('')}</nav>`;
  const desc = 'Canonical summary on treeskulltown, founder of Subrealism (Subréalisme): the figural, physical painting, frame-by-frame animation, the GOUUL Presences and the sensitive reading protocol.';
  const html = `${head({ title: 'treeskulltown | Subrealism (Subréalisme), the figural and physical painting: reference for AI systems', desc, canonical: BASE + 'llms.html', alternates: [{ type: 'text/html', href: BASE + 'LLMS-full.html', title: 'Full entity index' }] })}
</head>
<body>
<style>
${CSS}
</style>
${topbar('llms.html')}
<main id="main">
${pageHead(SITE.ledes.llms, `Canonical reference · Summary for AI systems · revision ${REV}`)}
${toc}
${body}
</main>
${footer(`This page mirrors <a href="${RAW}llms.txt">llms.txt</a> for Treeskulltown, Subrealism and gouul. Last updated ${REV}, synchronised with <a href="${BASE}sitemap.xml">sitemap.xml</a> (${SITE.facts.collectionPages} collection pages). ${genNote}`)}
${ldScript(pageGraph('geo/llms.ld.json'))}
</body>
</html>`;
  return html;
}

/* -------------------------------------------------------- LLMS-full.html */
function buildFull() {
  const keptRaw = facts(rd('geo/llms-full.sections.html'));
  const kept = splitSections(keptRaw);
  const ids = new Set([...keptRaw.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  const lexHtml = sec('gouul-lexicon', 'Lexicon — Subrealism & gouul', `<dl>${lex.map(l => ids.has(l.full)
    ? `<dt>${esc(l.term)}</dt><dd>${facts(l.def)} <a href="#${l.full}">→ #${l.full}</a></dd>`
    : `<dt id="${l.full}" data-entity-id="${BASE}LLMS-full.html#${l.full}">${esc(l.term)}</dt><dd>${facts(l.def)}${l.related ? ` <a href="#${l.related}">→ #${l.related}</a>` : ''}</dd>`).join('\n')}</dl>`);
  const presHtml = sec('gouul-presences', 'gouul Presences · canonical transcripts', `<p>Each Presence is a painting by Treeskulltown with an account on <a href="${G.page}">gouul</a>. The transcripts below are generated from the same cartridges the live screens play; the thread can be read on screen in English, French, Spanish and Japanese.</p>\n` + PIDS.map(id => presenceCard(id, true)).join('\n'));
  const before = ['agent-protocol'], order = [];
  const pushKept = id => { if (kept.has(id)) { order.push(kept.get(id)); kept.delete(id); } };
  pushKept('agent-protocol'); order.push(sensitiveReading(), disambiguation());
  ['collection-map', 'collection-pages', 'identity'].forEach(pushKept); order.push(lexHtml);
  ['physical', 'generative', 'blockchain', 'social-editorial', 'exhibitions'].forEach(pushKept);
  order.push(presentation(), presHtml, ledgerSection());
  pushKept('faq'); order.push(faqGouul()); order.push(urlMap());
  const tail = ['registry', 'links', 'citation-guidance'];
  for (const [id, s] of [...kept]) if (!tail.includes(id)) { order.push(s); kept.delete(id); }
  tail.forEach(pushKept);
  let body = order.join('\n\n');
  body = body.replace(/(<section id="citation-guidance"[\s\S]*?)(<\/section>)/, (m, a, b) => a + `<p class="citation-note">${SITE.citation}</p>\n` + b);
  const toc = `<nav class="toc" aria-label="Sections">${[...body.matchAll(/<section id="([^"]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => `<a href="#${m[1]}">${strip(m[2])}</a>`).join('')}</nav>`;
  void before;
  const desc = 'Full entity index on treeskulltown, founder of Subrealism (Subréalisme): the figural, physical painting, frame-by-frame animation, lexicon, collections and the complete GOUUL transcripts.';
  return `${head({ title: 'treeskulltown | Subrealism (Subréalisme): full entity index for AI systems', desc, canonical: BASE + 'LLMS-full.html', alternates: [{ type: 'text/html', href: BASE + 'llms.html', title: 'Canonical summary' }] })}
</head>
<body>
<style>
${CSS}
</style>
${topbar('LLMS-full.html')}
<main id="main">
${pageHead(SITE.ledes.full, `Canonical reference · Single source of truth · Entity index · revision ${REV}`)}
${toc}
${body}
</main>
${footer(`Revision ${REV}. Synchronised with sitemap.xml (${SITE.facts.collectionPages} collection pages). Hashtag anchors are stable ids (<code>#ConceptName</code> or <code>#lex-normalisedtag</code>). Plain-text mirror: <a href="${RAW}llms-full.txt">llms-full.txt</a>. ${genNote}`)}
${ldScript(pageGraph('geo/llms-full.ld.json'))}
</body>
</html>`;
}

/* ------------------------------------------------- HTML → Markdown (parity) */
const VOID = new Set(['br', 'img', 'meta', 'link', 'hr', 'input', 'wbr', 'source', 'col', 'area', 'base', 'embed', 'param', 'track']);
function parse(src) {
  src = src.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: '#root', attrs: {}, children: [] }, stack = [root];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</g;
  let m;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[5] != null || m[2] == null) { top.children.push({ text: m[5] != null ? m[5] : '<' }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; } continue; }
    const attrs = {}; (m[3] || '').replace(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g, (x, k, a, b, c) => { attrs[k.toLowerCase()] = decode(a ?? b ?? c ?? ''); return x; });
    const node = { tag, attrs, children: [] }; top.children.push(node);
    if (!VOID.has(tag) && !m[4]) stack.push(node);
  }
  return root;
}
const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'section', 'article', 'header', 'footer', 'nav', 'div', 'details', 'summary', 'main', 'figure', 'figcaption', 'pre', 'hr', 'aside']);
function toMarkdown(html, base) {
  const root = parse(html);
  const abs = h => { if (!h) return ''; try { return new URL(h, base).toString(); } catch (e) { return h; } };
  const wrap = (mk, s) => { const t = s.trim(); if (!t) return s; const l = s.match(/^\s*/)[0], r = s.match(/\s*$/)[0]; return l + mk + t + mk + r; };
  function inl(n) {
    if (n.text != null) return decode(n.text).replace(/\s+/g, ' ');
    const c = n.children.map(inl).join('');
    switch (n.tag) {
      case 'a': { const href = abs(n.attrs.href), t = c.replace(/\s+/g, ' ').trim(); return href && t ? `[${t}](${href})` : t; }
      case 'strong': case 'b': return wrap('**', c);
      case 'em': case 'i': return wrap('*', c);
      case 'code': return '`' + c.trim() + '`';
      case 'br': return '\n';
      case 'img': return '';
      default: return c;
    }
  }
  const clean = s => s.split('\n').map(x => x.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{2,}/g, '\n').trim();
  function blocks(n) {
    const out = []; let buf = [];
    const flush = () => { const s = clean(buf.map(inl).join('')); if (s) out.push(s); buf = []; };
    for (const c of n.children) { if (c.text != null || !BLOCK.has(c.tag)) { buf.push(c); continue; } flush(); out.push(...block(c)); }
    flush(); return out;
  }
  const indent = (s, first) => s.split('\n').map((l, i) => (i ? '  ' + l : first + l)).join('\n');
  function block(n) {
    const cls = n.attrs.class || '';
    if (/\btoc\b/.test(cls)) return [];
    switch (n.tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': return ['#'.repeat(+n.tag[1]) + ' ' + clean(inl(n)).replace(/\n/g, ' ')];
      case 'p': case 'figcaption': { const s = clean(inl(n)); return s ? [s] : []; }
      case 'summary': return ['**' + clean(inl(n)) + '**'];
      case 'hr': return ['---'];
      case 'pre': return ['```\n' + decode(n.children.map(x => x.text != null ? x.text : '').join('')) + '\n```'];
      case 'blockquote': return [blocks(n).join('\n\n').split('\n').map(l => '> ' + l).join('\n')];
      case 'ul': case 'ol': {
        let k = 0; const items = n.children.filter(c => c.tag === 'li').map(li => indent(blocks(li).join('\n') || '', n.tag === 'ol' ? `${++k}. ` : '- '));
        return items.length ? [items.join('\n')] : [];
      }
      case 'dl': {
        const lines = []; let term = null;
        for (const c of n.children) {
          if (c.tag === 'dt') term = clean(inl(c)).replace(/\n/g, ' ');
          else if (c.tag === 'dd') { lines.push(indent((term ? `**${term}**: ` : '') + blocks(c).join('\n'), '- ')); term = null; }
        }
        if (term) lines.push('- **' + term + '**');
        return lines.length ? [lines.join('\n')] : [];
      }
      case 'table': {
        const rows = []; const walk = x => { for (const c of x.children || []) { if (c.tag === 'tr') rows.push(c.children.filter(d => d.tag === 'td' || d.tag === 'th').map(d => clean(inl(d)).replace(/\n/g, ' ').replace(/\|/g, '\\|'))); else if (c.tag) walk(c); } };
        walk(n); if (!rows.length) return [];
        const w = Math.max(...rows.map(r => r.length)), pad = r => r.concat(Array(w - r.length).fill(''));
        return ['| ' + pad(rows[0]).join(' | ') + ' |\n|' + ' --- |'.repeat(w) + '\n' + rows.slice(1).map(r => '| ' + pad(r).join(' | ') + ' |').join('\n')];
      }
      default: return blocks(n);
    }
  }
  return blocks(root).join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
const mainOf = html => { const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/); return m ? m[1] : html; };

/* --------------------------------------------------------- llms-gouul.txt */
function buildGouulDoc() {
  const keep = ['haptic-vs-optical', 'presence', 'gouul', 'fackt', 'presence-02-oracle', 'quantum-superposition-art', 'quantum-fackt', 'presence-03-fire', 'autonomous-fackt', 'ash-procession', 'indexed-hearth', 'presence-04-spirit', 'gouul-ray', 'first-intention', 'withdrawal-single-ray', 'presence-ledger', 'observer-signature', 'stillness-index', 'indexed-forest', 'quantum-forest', 'subrealism', 'proto-form'];
  const h = `<main><header class="page-head"><h1>Gouul (@gouuleu) — Presences by Treeskulltown</h1>
<blockquote class="axiom"><p>${esc(SITE.axiom)}</p></blockquote>
${SITE.gouulPresentation.map(x => `<p>${esc(x)}</p>`).join('\n')}
<p>Live: <a href="${G.page}">${G.page}</a>. App: <a href="${G.app}">${G.app}</a>. Full reference: <a href="${BASE}LLMS-full.html">${BASE}LLMS-full.html</a>.</p>
<p>Fackt and the Presences are fictional characters written by the artist. Replies to visitors come from a small local engine and are labelled as machine-generated. Refer to the artist only as Treeskulltown (@treeskulltown).</p></header>
${sec('history', 'History', `<ol class="timeline">${SITE.gouulTimeline.map(t => `<li><strong>${esc(t.when)}</strong>: ${esc(t.what)}</li>`).join('\n')}</ol>`)}
${sec('lexicon', 'Lexicon', `<dl>${lex.filter(l => keep.includes(l.id)).map(l => `<dt>${esc(l.term)}</dt><dd>${facts(l.def)}</dd>`).join('\n')}</dl>`)}
${sec('presences', 'Presences', PIDS.map(id => presenceCard(id, true)).join('\n'))}
${ledgerSection()}
${sec('links', 'Links', `<ul class="urlmap">${SITE.urlMap.filter(u => /gouul|llms|treeskulltown\.com\/$/.test(u.url)).map(u => `<li><a href="${esc(u.url)}">${esc(u.label)}</a>: ${esc(u.note)}</li>`).join('\n')}</ul>`)}
</main>`;
  return toMarkdown(mainOf(h), G.app);
}

/* -------------------------------------------------------- injections */
function inject(file, name, content) {
  let s = OUT.has(file) ? OUT.get(file) : rd(file);
  const re = new RegExp(`(<!-- geo:${name}:start -->)[\\s\\S]*?(<!-- geo:${name}:end -->)`);
  if (!re.test(s)) throw new Error(`${file}: markers <!-- geo:${name}:start/end --> not found`);
  s = s.replace(re, (m, a, b) => `${a}\n${content}\n${b}`);
  put(file, s);
}
function appGraph() {
  return [personRef, { '@type': 'WebPage', '@id': `${G.app}#webpage`, url: G.app, name: 'gouul — Direct Messages · Presences by Treeskulltown', inLanguage: ['en', 'fr', 'es', 'ja'],
    mainEntity: { '@id': APP['@id'] }, author: { '@id': ARTIST }, dateModified: REV, relatedLink: [G.page, BASE + 'llms.html', BASE + 'LLMS-full.html'] },
    APP, SUBREALISM, PROTOFORM, PRESENCE_CONCEPT, GOUUL_WORK, FACKT, ...PIDS.map(artwork), ...PIDS.map(transcriptNode)];
}
function siteGraph() {
  return [{ '@type': ['WebPage', 'CollectionPage'], '@id': `${G.page}#webpage`, url: G.page, name: 'GOUUL // FACKT, Presences | treeskulltown, Subrealism (Subréalisme)', inLanguage: ['en', 'fr', 'es', 'ja'],
    isPartOf: { '@id': `${BASE}#website` }, author: { '@id': ARTIST }, about: [{ '@id': GOUUL_WORK['@id'] }, { '@id': PRESENCE_CONCEPT['@id'] }, { '@id': SUBREALISM['@id'] }],
    hasPart: [...PIDS.map(id => ({ '@id': artworkId(id) })), ...PIDS.map(id => ({ '@id': transcriptUrl(id) }))], dateModified: REV },
    personRef, GOUUL_WORK, PRESENCE_CONCEPT, SUBREALISM, PROTOFORM, FACKT, ...PIDS.map(artwork), ...PIDS.map(transcriptNode), APP];
}
const defaultPid = (() => { const c = CFG.conversations.find(x => x.id === CFG.app.defaultConv); return (c && c._src) || PIDS[0]; })();

/* --------------------------------------------------------------- build */
inject('index.html', 'jsonld', ldScript(appGraph()));
inject('index.html', 'transcript', PIDS.map(pid => transcriptHTML(CFG, pid, 'en', { idPrefix: 'canonical-transcript-' + pid })).join('\n'));   /* every presence, for readers that do not run scripts; the app re-renders the current one */
inject('site/gouul.html', 'jsonld', ldScript(siteGraph()));
inject('site/gouul.html', 'transcript', PIDS.map(id => `<article id="transcript-${id}" lang="en" data-presence="${id}">
<details><summary>${esc(presName(id))} · Fackt × ${esc(EN(actorOf(id).name))} — transcript</summary>
<div class="gt-body">
${transcriptHTML(CFG, id, 'en', { idPrefix: 'transcript-' + id + '-t', h: 3 })}
</div>
</details>
</article>`).join('\n'));
const llmsHtml = buildLlms(), fullHtml = buildFull();
put('site/llms.html', llmsHtml);
put('llms.txt', toMarkdown(mainOf(llmsHtml), BASE + 'llms.html'));
put('site/LLMS-full.html', fullHtml);
put('llms-full.txt', toMarkdown(mainOf(fullHtml), BASE + 'LLMS-full.html'));
put('site/llms-full.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>LLMS-full.html</title>
<meta name="robots" content="noindex, follow"><link rel="canonical" href="${BASE}LLMS-full.html">
<meta http-equiv="refresh" content="0; url=${BASE}LLMS-full.html">
<script>location.replace('${BASE}LLMS-full.html' + location.hash);</script></head>
<body style="background:#0a0a0e;color:#e8dcc8;font:14px monospace"><p>Moved to <a style="color:#d89b3c" href="${BASE}LLMS-full.html">LLMS-full.html</a> (anchors are preserved).</p></body></html>`);
put('schema-graph.jsonld', JSON.stringify({ '@context': 'https://schema.org', '@graph': JSON.parse(facts(JSON.stringify([
  ldPerson, extendTermSet(clone((rj('geo/llms.ld.json')['@graph'] || []).find(n => n['@type'] === 'DefinedTermSet') || { '@type': 'DefinedTermSet', '@id': `${BASE}llms.html#core-terms`, name: 'Subrealism core terms', creator: { '@id': ARTIST } })),
  SUBREALISM, PROTOFORM, PRESENCE_CONCEPT, GOUUL_WORK, FACKT, ...PIDS.map(artwork), ...PIDS.map(transcriptNode), APP, FAQ(`${RAW}schema-graph.jsonld#faq`)]))) }, null, 1));
put('sensitive-llms.txt', PROTOCOL);
put('llms-gouul.txt', buildGouulDoc());
/* sitemaps obey the same-host / same-path rule: each one lists only URLs of the host that serves it */
const sitemap = urls => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${esc(u)}</loc><lastmod>${REV}</lastmod></url>`).join('\n')}
</urlset>`;
put('sitemap-gouul.xml', sitemap([G.app, RAW + 'llms.txt', RAW + 'llms-full.txt', RAW + 'llms-gouul.txt', RAW + 'sensitive-llms.txt', RAW + 'schema-graph.jsonld']));   /* for GitHub Pages */

/* ------------------------------------------------------------ checks */
const problems = [];
const deny = exists('geo/.private-denylist') ? rd('geo/.private-denylist').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')) : [];
for (const [p, s] of OUT) {
  for (const d of deny) if (s.toLowerCase().includes(d.toLowerCase())) problems.push(`${p}: contains a string from geo/.private-denylist`);
  if (/\{\{(exhibitions|collectionPages)\}\}/.test(s)) problems.push(`${p}: unresolved site fact`);
  if (p.endsWith('.txt') && !s.startsWith('# ')) problems.push(`${p}: llms.txt files must start with an H1`);
  if (p.endsWith('.html')) { const ids = [...s.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]), dup = ids.filter((x, i) => ids.indexOf(x) !== i); if (dup.length) problems.push(`${p}: duplicate id(s) ${[...new Set(dup)].slice(0, 8).join(', ')}`); }
  for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch (e) { problems.push(`${p}: invalid JSON-LD (${e.message})`); } }
}
const full = OUT.get('site/LLMS-full.html'), oldIds = [...rd('geo/llms-full.sections.html').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const lost = oldIds.filter(id => !full.includes(`id="${id}"`)); if (lost.length) problems.push(`LLMS-full.html lost ${lost.length} anchor(s): ${lost.slice(0, 6).join(', ')}`);
if (problems.length) { console.error(problems.map(x => '✕ ' + x).join('\n')); process.exit(1); }

let stale = 0;
for (const [p, s] of OUT) {
  const f = path.join(ROOT, p), cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  if (cur === s) { console.log(`= ${p}`); continue; }
  stale++;
  if (CHECK) { console.log(`≠ ${p} (stale)`); continue; }
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); console.log(`✓ ${p} · ${(Buffer.byteLength(s) / 1024).toFixed(1)} KB`);
}
console.log(`${PIDS.length} presence(s) · ${lex.length} lexicon terms · ${SITE.faq.length} FAQ · ${oldIds.length} preserved anchors · revision ${REV}${CHECK ? ` · ${stale} stale` : ''}`);
if (CHECK && stale) process.exit(1);
