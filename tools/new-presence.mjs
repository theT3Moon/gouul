#!/usr/bin/env node
/* Clone the V3 presence template for a new painting.
   usage:  node tools/new-presence.mjs 02-sensation                 (number + slug; title from the slug)
           node tools/new-presence.mjs 02-sensation "Sensation"     (explicit title)
           node tools/new-presence.mjs 2 "La Nymphe" [slug]         (legacy form)
   → presences/02-sensation/presence.json (V3 schema: presence block, semantic responder,
     stillness reflections, two conversations), registered in data/network.json.
   Then: put the photo of the painting at presences/02-sensation/painting.jpg, fill the
   curatorial text, medium, dimensions and GEO summary (God Mode › Presence · V3, or the JSON),
   run node tools/validate.mjs and node tools/build-geo.mjs, commit, push. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const toSlug = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const titleFrom = slug => slug.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
let num, slug, title;
const m = /^(\d{1,3})-([a-z0-9][a-z0-9-]*)$/i.exec(args[0] || '');
if (m) { num = parseInt(m[1], 10); slug = toSlug(m[2]); title = args[1] || titleFrom(slug); }
else { num = parseInt(args[0], 10); title = args[1]; slug = toSlug(args[2] || title || ''); }
if (!num || num < 1 || !slug || !title) {
  console.error('usage: node tools/new-presence.mjs <NN-slug> ["Title"]   e.g. node tools/new-presence.mjs 02-sensation');
  console.error('   or: node tools/new-presence.mjs <number> "<Title>" [slug]');
  process.exit(1);
}
const NN = String(num).padStart(2, '0');
const id = `${NN}-${slug}`, dir = join(root, 'presences', id);
if (existsSync(dir)) { console.error(`presences/${id} already exists`); process.exit(1); }

const netPath = join(root, 'data/network.json'), net = JSON.parse(readFileSync(netPath, 'utf8'));
for (const other of net.presences || []) {
  const f = join(root, 'presences', other, 'presence.json');
  if (existsSync(f) && JSON.parse(readFileSync(f, 'utf8')).meta.number === num) { console.error(`number ${num} is already used by presences/${other}`); process.exit(1); }
}
const esc = s => JSON.stringify(s).slice(1, -1);
let tpl = readFileSync(join(root, 'presences/_template/presence.json'), 'utf8');
tpl = tpl.split('__NN__').join(NN).split('__N__').join(String(num - 1)).split('__SLUG__').join(slug.replace(/-/g, '_')).split('__TITLE__').join(esc(title));
const p = JSON.parse(tpl);
/* ids and URLs keep the hyphenated slug; handles keep underscores */
p.id = id; p.meta.number = num;
p.meta.painting.src = `https://raw.githubusercontent.com/theT3Moon/gouul/main/presences/${id}/painting.jpg`;
p.presence.canonicalUrl = `https://treeskulltown.com/gouul.html#presence-${id}`;
p.presence.entityName = `Entity_${NN}: ${title}`;
p.presence.alternateHandle = `entity_${NN}_${slug.replace(/-/g, '_')}`;
if (net.actors[p.actorId]) { console.error(`actor ${p.actorId} already exists in network.json`); process.exit(1); }

mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'presence.json'), JSON.stringify(p, null, 1) + '\n');
net.presences = Array.from(new Set([...(net.presences || []), id]));
writeFileSync(netPath, JSON.stringify(net, null, 1) + '\n');
console.log(`created presences/${id}/presence.json · actor ${p.actorId} · cable ${p.meta.cable} · V${p.version}`);
console.log(`next: presences/${id}/painting.jpg · curatorial, medium, dimensions, geoSummary · node tools/validate.mjs · node tools/build-geo.mjs · commit & push`);
