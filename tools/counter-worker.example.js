/* tools/counter-worker.example.js — reference counter endpoint for the PRESENCE_LEDGER.
   Optional. gouul works fully without it. Deploy only if you want a shared count of page loads.

   Platform : Cloudflare Workers + one KV namespace bound as COUNTS.
   Contract : POST /?presence=01-faune&observer=HUMAN_OBSERVER  →  {"count": <integer>}
              GET  /?presence=01-faune                          →  {"count": <integer>}   (read only)
   Privacy  : stores one integer per presence id (and per observer class). No IP address,
              no user agent, no cookie, no timestamp, no log line is written by this code.
   Honesty  : it counts browsers that executed the page and sent the POST. It cannot see
              crawlers that only fetch static text, and a public counter can be inflated by
              anyone who scripts requests: treat the number as what it is, never round it up.
   Limits   : KV is eventually consistent (concurrent hits can be lost, never invented).
              Add a Cloudflare rate-limiting rule on the route if the count matters to you.

   Setup    : wrangler kv namespace create COUNTS
              wrangler.toml → [[kv_namespaces]] binding = "COUNTS", id = "<id>"
              set ALLOWED_ORIGINS below, then: wrangler deploy
              paste the worker URL in God Mode › Presence · V3 › counter endpoint. */

const ALLOWED_ORIGINS = ['https://thet3moon.github.io', 'https://treeskulltown.com', 'https://www.treeskulltown.com'];
const PRESENCE_RE = /^[0-9]{2}-[a-z0-9-]{1,40}$/;
const OBSERVERS = new Set(['HUMAN_OBSERVER', 'GALLERY_TERMINAL', 'INDEXER_AGENT']);

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'POST') return new Response('{"error":"method"}', { status: 405, headers: cors });

    const url = new URL(request.url);
    const presence = url.searchParams.get('presence') || '';
    if (!PRESENCE_RE.test(presence)) return new Response('{"error":"presence"}', { status: 400, headers: cors });
    const key = 'p:' + presence;

    if (request.method === 'GET') {
      const n = parseInt((await env.COUNTS.get(key)) || '0', 10) || 0;
      return new Response(JSON.stringify({ count: n }), { headers: cors });
    }
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('{"error":"origin"}', { status: 403, headers: cors });

    const n = (parseInt((await env.COUNTS.get(key)) || '0', 10) || 0) + 1;
    await env.COUNTS.put(key, String(n));
    const observer = url.searchParams.get('observer') || '';
    if (OBSERVERS.has(observer)) {
      const ok = key + ':' + observer;
      await env.COUNTS.put(ok, String((parseInt((await env.COUNTS.get(ok)) || '0', 10) || 0) + 1));
    }
    return new Response(JSON.stringify({ count: n }), { headers: cors });
  },
};
