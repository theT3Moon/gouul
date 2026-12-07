/* =====================================================================
   gouul // presence — conversational network for paintings · treeskulltown
   01-core: utilities, language resolver, palette, Bayer, pixel font,
            raster captions (any script), bitmaps, sigils
   ===================================================================== */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const frac = v => v - Math.floor(v);
const TAU = Math.PI * 2;
const CANCEL = Symbol('cancel');
const deepClone = o => JSON.parse(JSON.stringify(o));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return e;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let x = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
const hash1 = n => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const pad2 = n => String(n).padStart(2, '0');
const clock = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());

/* ---------------------------- runtime options --------------------- */
const URLQ = new URLSearchParams(location.search);
const RT_OPTS = {
  scale: clamp(parseFloat(URLQ.get('scale')) || 1, 0.6, 2.5),
  speed: clamp(parseFloat(URLQ.get('speed')) || 1, 0.25, 8),
  mute: URLQ.get('mute') === '1',
  crt: URLQ.get('crt') === '1',
  god: URLQ.get('god') === '1',
  reset: URLQ.get('reset') === '1',
  conv: URLQ.get('conv') || null,
  presence: URLQ.get('presence') || null,
  embed: URLQ.get('embed') === '1',
  lang: URLQ.get('lang') || null,
  data: URLQ.get('data') || 'data/network.json',
  noboot: URLQ.get('boot') === '0',
  kiosk: URLQ.has('kiosk') ? URLQ.get('kiosk') !== '0' : null, /* null → app.presence.kiosk */
};
if (RT_OPTS.embed) RT_OPTS.mute = URLQ.get('mute') !== '0';
document.documentElement.style.setProperty('--z', RT_OPTS.scale);
const SESSION_RNG = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
const R = () => SESSION_RNG();
const pick = a => a[(R() * a.length) | 0];

/* ------------------------------ language -------------------------- */
const LANGS = ['en', 'fr', 'es', 'ja'];
const LANG_NAMES = { en: 'English', fr: 'Français', es: 'Español', ja: '日本語' };
let LANG = (() => {
  if (RT_OPTS.lang && LANGS.includes(RT_OPTS.lang)) return RT_OPTS.lang;
  try { const s = localStorage.getItem('gouul.lang'); if (LANGS.includes(s)) return s; } catch (e) {}
  return 'en'; /* English is the base language of the whole network: FR / ES / JA only on request (?lang=, L key, menu) */
})();
const isML = x => x && typeof x === 'object' && !Array.isArray(x) && LANGS.some(l => l in x);
/* resolve a multilingual value (string | {en,fr,es,ja} | array) */
function L(x, lang = LANG) {
  if (x == null) return '';
  if (isML(x)) { const v = x[lang]; return v != null && v !== '' ? v : (x.en != null ? x.en : Object.values(x)[0]); }
  return x;
}

/* ---------------------------- PALETTE ----------------------------- */
const PALHEX = {
  k: '#07080b', l: '#1e2d3d', s: '#162231', n: '#2b4a66', c: '#4d88b8',
  m: '#6b2346', p: '#c4507f', r: '#b8323a', u: '#8a5a22', o: '#d89b3c',
  b: '#dcd6c8', w: '#f4efe4', g: '#4fa36b'
};
const PKEYS = Object.keys(PALHEX);
const PRGB = PKEYS.map(k => { const x = PALHEX[k]; return [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]; });
const P = Object.fromEntries(PKEYS.map((k, i) => [k, i]));
const BAY = (() => {
  let m = [[0]], n = 1;
  while (n < 8) {
    const nm = Array.from({ length: n * 2 }, () => new Array(n * 2));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = m[y][x] * 4;
      nm[y][x] = v; nm[y][x + n] = v + 2; nm[y + n][x] = v + 3; nm[y + n][x + n] = v + 1;
    }
    m = nm; n *= 2;
  }
  const f = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) f[y * 8 + x] = (m[y][x] + 0.5) / 64;
  return f;
})();

/* --------------------------- PIXEL FONT --------------------------- */
const GLYPH = {
  A:'EHHVHHH',B:'UHHUHHU',C:'EHGGGHE',D:'UHHHHHU',E:'VGGUGGV',F:'VGGUGGG',G:'EHGNHHF',H:'HHHVHHH',I:'E44444E',
  J:'72222IC',K:'HIKOKIH',L:'GGGGGGV',M:'HRLLHHH',N:'HHPLJHH',O:'EHHHHHE',P:'UHHUGGG',Q:'EHHHLID',R:'UHHUKIH',
  S:'FGGE11U',T:'V444444',U:'HHHHHHE',V:'HHHHHA4',W:'HHHLLLA',X:'HHA4AHH',Y:'HHA4444',Z:'V1248GV',
  '0':'EHJLPHE','1':'4C4444E','2':'EH1248V','3':'V2421HE','4':'26AIV22','5':'VGU11HE','6':'68GUHHE','7':'V124888',
  '8':'EHHEHHE','9':'EHHF12C',' ':'0000000','.':'00000CC',':':'0CC0CC0','-':'000V000','_':'000000V','/':'11248GG',
  '@':'EHNLNGE','#':'AAVAVAA','!':'4444404','?':'EH12404','>':'8421248','<':'248G842','=':'00V0V00','[':'E88888E',
  ']':'E22222E','*':'04LEL40','+':'044V440',',':'0000C48',"'":'4480000','|':'4444444','%':'PP1248J','(':'2488842',
  ')':'8422248','…':'00000L0','"':'AA00000','&':'CIICLIF'
};
const GL = {};
for (const k in GLYPH) GL[k] = GLYPH[k].split('').map(ch => parseInt(ch, 32));
const pxWidth = s => Math.max(0, String(s).length * 6 - 1);
const pixelSafe = s => String(s).toUpperCase().split('').every(ch => GL[ch]);
function drawPx(put, s, x0, y0, sc = 1) {
  s = String(s).toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const g = GL[s[i]] || GL['?'];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++)
      if ((g[r] >> (4 - c)) & 1) for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) put(x0 + (i * 6 + c) * sc + xx, y0 + r * sc + yy);
  }
}
/* Raster caption: rasterises any script (accents, kana, kanji) through the
   system font at a tiny size, then thresholds alpha to 1 bit — every
   language becomes the same pixel matter as the 5x7 glyphs. */
const RASTER_CACHE = new Map();
function rasterLines(text, maxW, lang) {
  const key = text + '|' + maxW + '|' + lang;
  if (RASTER_CACHE.has(key)) return RASTER_CACHE.get(key);
  const cjk = /[　-ヿ一-鿿＀-￯]/.test(text);
  const size = cjk ? 11 : 9;
  const cv = document.createElement('canvas'); cv.width = maxW + 4; cv.height = size + 6;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.font = `bold ${size}px "Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",system-ui,sans-serif`;
  const units = cjk ? Array.from(text) : text.split(/(\s+)/);
  const lines = []; let cur = '';
  for (const u of units) {
    const t = cur + u;
    if (ctx.measureText(t.trim()).width > maxW && cur.trim()) { lines.push(cur.trim()); cur = u.trimStart(); } else cur = t;
  }
  if (cur.trim()) lines.push(cur.trim());
  const out = lines.slice(-3).map(line => {
    const w = Math.min(maxW, Math.ceil(ctx.measureText(line).width) + 1);
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
    ctx.fillText(line, 1, 1);
    const d = ctx.getImageData(0, 0, w + 2, size + 4).data, bits = new Uint8Array((w + 2) * (size + 4));
    for (let i = 0; i < bits.length; i++) bits[i] = d[i * 4 + 3] > 120 ? 1 : 0;
    return { w: w + 2, h: size + 4, bits };
  });
  RASTER_CACHE.set(key, out);
  if (RASTER_CACHE.size > 400) RASTER_CACHE.delete(RASTER_CACHE.keys().next().value);
  return out;
}
function pixelLabel(canvas, text, color = PALHEX.b, k = 2) {
  const w = pxWidth(text), hgt = 7;
  canvas.width = w; canvas.height = hgt;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, hgt); ctx.fillStyle = color;
  drawPx((x, y) => ctx.fillRect(x, y, 1, 1), text, 0, 0);
  const z = Math.max(1, Math.round(k * RT_OPTS.scale));
  canvas.style.width = w * z + 'px'; canvas.style.height = hgt * z + 'px';
}

/* ----------------------------- BITMAPS ---------------------------- */
/* system fallbacks; the emote database itself lives in data/network.json */
const SYSTEM_EMOTES = {
  check: { anim: 'none', px: ['..ccccc..', '.ccccccc.', 'ccccccwcc', 'cccccwwcc', 'cwcccwccc', 'cwwcwwccc', 'ccwwwcccc', '.ccwcccc.', '..ccccc..'] },
  checkgold: { anim: 'none', px: ['..ooooo..', '.ooooooo.', 'oooooowoo', 'ooooowwoo', 'owooowooo', 'owwowwooo', 'oowwwoooo', '.oowoooo.', '..ooooo..'] },
  eye: { anim: 'blink', px: ['.........', '...bbb...', '.bbcccbb.', 'bbcckccbb', 'bbcckccbb', '.bbcccbb.', '...bbb...', '.........', '.........'] },
};
function bitmapURL(rows, bg = null, scale = 1) {
  const H = rows.length, W = Math.max(...rows.map(r => r.length));
  const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    const ch = rows[y][i];
    if (!ch || ch === '.' || !(ch in PALHEX)) continue;
    x.fillStyle = PALHEX[ch]; x.fillRect(i * scale, y * scale, scale, scale);
  }
  return c.toDataURL();
}
function sigilURL(seed, fg = PALHEX.c, bg = '#101318') {
  const r = mulberry32(hashStr(String(seed)));
  const c = document.createElement('canvas'); c.width = 10; c.height = 10;
  const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 10, 10);
  for (let y = 0; y < 8; y++) for (let i = 0; i < 4; i++) {
    const v = r();
    if (v < 0.47) {
      x.fillStyle = v < 0.1 ? PALHEX.b : fg;
      x.fillRect(1 + i, 1 + y, 1, 1); x.fillRect(8 - i, 1 + y, 1, 1);
    }
  }
  return c.toDataURL();
}
