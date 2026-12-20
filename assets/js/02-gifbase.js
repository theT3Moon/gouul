/* 02-gifbase: GIFBASE — every "GIF" is an indexed-colour loop rendered by a
   procedural generator into a 120x90 buffer (13-colour palette, Bayer-ordered
   dithering). Database entries (data/*.json "gifs") bind an id to a generator +
   multilingual caption + speed + tags, or to an imported data URL / raw URL. */

const GIF_W = 120, GIF_H = 90;

function makeSurface(W, H) {
  const idx = new Uint8Array(W * H);
  const S = {
    W, H, idx,
    clear(c) { idx.fill(c); },
    px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) idx[y * W + x] = c; },
    get(x, y) { x |= 0; y |= 0; return (x >= 0 && y >= 0 && x < W && y < H) ? idx[y * W + x] : 0; },
    rect(x, y, w, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) S.px(x + i, y + j, c); },
    bay(x, y) { return BAY[((y & 7) << 3) | (x & 7)]; },
    dith(x, y, v, a, b) { S.px(x, y, v > S.bay(x, y) ? b : a); },
    ramp(x, y, v, r) {
      v = clamp(v, 0, 0.99999) * (r.length - 1);
      const i = v | 0, f = v - i;
      S.px(x, y, f > S.bay(x, y) ? r[Math.min(i + 1, r.length - 1)] : r[i]);
    },
    disc(cx, cy, rad, c) { const r2 = rad * rad; for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) S.px(x, y, c); },
    ring(cx, cy, rad, c, n = 64) { for (let i = 0; i < n; i++) { const a = i / n * TAU; S.px(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, c); } },
    line(x0, y0, x1, y1, c, th = 1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (th <= 1) S.px(x, y, c); else S.disc(x, y, th / 2, c); }
    },
    text(s, x, y, c, sc = 1) { drawPx((a, b) => S.px(a, b, c), s, x, y, sc); },
    textOutlined(s, x, y, c, o = P.k, sc = 1) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) S.text(s, x + dx, y + dy, o, sc);
      S.text(s, x, y, c, sc);
    }
  };
  return S;
}
const vStrokes = (S, t, rise) => { /* violet field of vertical knife strokes */
  for (let x = 0; x < S.W; x++) { const hb = hash1(x >> 2); for (let y = 0; y < S.H; y++) {
    const v = 0.22 + 0.42 * hb + 0.2 * Math.sin((y + t * rise) * 0.17 + hb * 6.28) + 0.1 * hash1((x >> 2) * 31 + ((y + t * rise) >> 3));
    S.ramp(x, y, v, [P.k, P.m, P.m, P.p]);
  } }
};
const SKULL = ['..bbbbbbb..','.bbbbbbbbb.','bbbbbbbbbbb','bbbbbbbbbbb','bkkkbbbkkkb','bkkkbbbkkkb','bbbbbkbbbbb','.bbbbkbbbb.','..bbbbbbb..','..bkbkbkb..','..bbbbbbb..','...bbbbb...'];

const GIFGEN = {
  static_noise: { name: 'static / no signal', fn(S, t, dt, st, rnd) {
    for (let y = 0; y < S.H; y++) { const bar = (((y - t * 40) % S.H) + S.H) % S.H < 9;
      for (let x = 0; x < S.W; x++) { const v = rnd(); S.px(x, y, bar ? (v < .5 ? P.n : P.b) : v < .45 ? P.k : v < .75 ? P.s : v < .93 ? P.n : P.b); } }
  }},
  loading_eternity: { name: 'buffering spinner', fn(S, t) {
    S.clear(P.k); const cx = S.W / 2, cy = S.H / 2 - 8, r = 15, n = 10, a = Math.floor(t * 10) % n;
    for (let i = 0; i < n; i++) { const an = i / n * TAU - Math.PI / 2, d = (a - i + n) % n;
      S.rect(Math.round(cx + Math.cos(an) * r - 2), Math.round(cy + Math.sin(an) * r - 2), 4, 4, d === 0 ? P.b : d === 1 ? P.c : d < 4 ? P.n : P.s); }
  }},
  plasma: { name: 'plasma field', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      let v = Math.sin(x * .15 + t) + Math.sin(y * .12 - t * 1.3) + Math.sin((x + y) * .08 + t * .7) + Math.sin(Math.hypot(x - 60, y - 45) * .2 - t * 2);
      S.ramp(x, y, (v + 4) / 8, [P.k, P.m, P.p, P.o, P.b]);
    }
  }},
  dither_melt: { name: 'dither melt', fn(S, t) {
    for (let x = 0; x < S.W; x++) { const drip = (Math.sin(x * .37) * .5 + .5) * .22 + Math.sin(x * .11 + t) * .05;
      for (let y = 0; y < S.H; y++) S.ramp(x, y, frac(y / S.H * 1.2 - t * .3 + drip), [P.b, P.c, P.n, P.s, P.k]); }
  }},
  token_rain: { name: 'token rain', fn(S, t, dt, st, rnd) {
    const cols = Math.floor(S.W / 6), CH = 'TOKEN0123456789ABXZ#';
    if (!st.c) st.c = Array.from({ length: cols }, () => ({ y: rnd() * S.H, sp: 18 + rnd() * 40, ch: Array.from({ length: 10 }, () => CH[(rnd() * CH.length) | 0]) }));
    S.clear(P.k);
    st.c.forEach((c, i) => {
      c.y += c.sp * dt; if (c.y - 80 > S.H) { c.y = -rnd() * 30; c.sp = 18 + rnd() * 40; }
      if (rnd() < .15) c.ch[(rnd() * 10) | 0] = CH[(rnd() * CH.length) | 0];
      for (let k = 0; k < 10; k++) { const yy = Math.floor(c.y) - k * 8; S.text(c.ch[k], i * 6, yy, k === 0 ? P.b : k < 3 ? P.c : k < 6 ? P.n : P.s); }
    });
  }},
  latent_blob: { name: 'latent metaballs', fn(S, t) {
    const C = [0, 1, 2, 3].map(i => [S.W / 2 + Math.sin(t * .7 + i * 1.7) * S.W * .28, S.H / 2 + Math.cos(t * .9 + i * 2.3) * S.H * .25, 13 + i * 2]);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      let f = 0; for (const [cx, cy, r] of C) f += r * r / ((x - cx) ** 2 + (y - cy) ** 2 + 1);
      if (f > 1) S.ramp(x, y, clamp((f - 1) / 2.5, 0, 1), [P.n, P.c, P.b]);
      else if (f > .82) S.px(x, y, P.s);
      else S.px(x, y, (x % 12 === 0 || y % 12 === 0) ? P.l : P.k);
    }
  }},
  horn_rise: { name: 'rising horns', fn(S, t, dt, st, rnd) {
    vStrokes(S, t, 14);
    const grow = clamp((t % 4) / 2.6, 0, 1);
    for (const dir of [-1, 1]) {
      const bx = S.W / 2 + dir * 14, by = S.H * .86;
      const cx = bx + dir * 30, cy = S.H * .2, ex = bx + dir * 8, ey = S.H * .12;
      const n = 60;
      for (let i = 0; i <= n * grow; i++) {
        const u = i / n, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u;
        const x = a * bx + b * cx + c * ex, y = a * by + b * cy + c * ey, th = 5 - u * 3.6;
        S.disc(x, y, th, P.u); S.disc(x - dir * .8, y - .8, th * .6, P.o); S.px(x - dir * th * .5, y - th * .5, P.b);
        if (u > grow - .04 && rnd() < .5) (st.p = st.p || []).push({ x, y, vy: -12 - rnd() * 18, vx: (rnd() - .5) * 8, l: .6 + rnd() * .6 });
      }
    }
    st.p = (st.p || []).filter(q => (q.l -= dt) > 0);
    for (const q of st.p) { q.x += q.vx * dt; q.y += q.vy * dt; S.px(q.x, q.y, q.l > .5 ? P.o : P.p); }
    if (st.p.length > 220) st.p.splice(0, st.p.length - 220);
  }},
  eye_blink: { name: 'eye (seen)', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, cy = S.H / 2 - 6, cyc = t % 3, lid = cyc < .2 ? Math.sin(cyc / .2 * Math.PI) : 0;
    const ix = cx + Math.sin(t * .9) * 10, iy = cy + Math.cos(t * 1.3) * 3;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const dx = (x - cx) / 40, dy = (y - cy) / 20, lim = Math.max(0, 1 - dx * dx) * (1 - lid);
      const ad = Math.abs(dy);
      if (ad < lim) {
        const d = Math.hypot(x - ix, y - iy);
        if (d < 5) S.px(x, y, P.k); else if (d < 11) S.ramp(x, y, 1 - (d - 5) / 6, [P.n, P.c]); else S.ramp(x, y, 1 - ad / lim * .3, [P.l, P.b]);
      } else if (ad < lim + 1.6 && Math.abs(dx) < 1) S.px(x, y, P.o);
    }
    S.px(ix - 2, iy - 3, P.w); S.px(ix - 1, iy - 3, P.w); S.px(ix - 2, iy - 2, P.w);
  }},
  clap: { name: 'applause', fn(S, t) {
    S.clear(P.k);
    const ph = (Math.sin(t * 7) + 1) / 2, gap = 1 + ph * 26, cx = S.W / 2, cy = S.H / 2;
    const hand = (x, mir) => {
      S.rect(x, cy - 6, 16, 20, P.u); S.rect(x + (mir ? 0 : 2), cy - 4, 14, 2, P.o);
      for (let f = 0; f < 4; f++) S.rect(x + 1 + f * 4, cy - 18 + (f === 0 || f === 3 ? 3 : 0), 3, 13, P.u);
      S.rect(mir ? x + 15 : x - 4, cy + 1, 5, 4, P.u);
    };
    hand(Math.round(cx - gap / 2 - 16), false); hand(Math.round(cx + gap / 2), true);
    if (gap < 5) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; S.line(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, i % 2 ? P.o : P.b); }
  }},
  heart_beat: { name: 'heartbeat', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, cy = S.H / 2 - 4, beat = Math.pow(Math.max(0, Math.sin(t * TAU * 1.1)), 6), sc = 24 * (1 + .18 * beat);
    const rr = frac(t * 1.1) * 70;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const X = (x - cx) / sc, Y = -(y - cy) / sc + .25, v = (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y;
      if (v < 0) S.px(x, y, (X < -.25 && Y > .35 && S.bay(x, y) > .4) ? P.p : P.r);
      else if (Math.abs(Math.hypot(x - cx, y - cy) - rr) < 1 && S.bay(x, y) > .5) S.px(x, y, P.m);
    }
  }},
  skull_bob: { name: 'skull chatter', fn(S, t) {
    S.clear(P.k); for (let y = 0; y < S.H; y += 3) for (let x = 0; x < S.W; x++) S.px(x, y, P.s);
    const sc = 4, ox = Math.round(S.W / 2 - 22), oy = Math.round(10 + Math.sin(t * 3) * 3), jaw = Math.sin(t * 14) > 0 ? 3 : 0, glow = Math.sin(t * 9) > .3;
    SKULL.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) { const ch = row[rx]; if (ch === '.') continue;
      const col = ch === 'k' ? (glow && ry < 6 ? P.c : P.k) : P.b; S.rect(ox + rx * sc, oy + ry * sc + (ry >= 9 ? jaw : 0), sc, sc, col); } });
  }},
  fire_loop: { name: 'doom-style fire', fn(S, t, dt, st, rnd) {
    const W = S.W, H = S.H, M = 36;
    if (!st.h) { st.h = new Uint8Array(W * H); st.acc = 0; }
    for (let x = 0; x < W; x++) st.h[(H - 1) * W + x] = M;
    st.acc += dt;
    while (st.acc > 1 / 30) { st.acc -= 1 / 30;
      for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) { const src = y * W + x, hv = st.h[src];
        if (hv === 0) st.h[src - W] = 0; else { const r = (rnd() * 3) | 0, dst = clamp(src - r + 1, W, W * H - 1); st.h[dst - W] = Math.max(0, hv - (r & 1)); } } }
    const ramp = [P.k, P.k, P.m, P.r, P.u, P.o, P.b, P.w];
    for (let i = 0; i < W * H; i++) { const v = st.h[i] / M * (ramp.length - 1), a = v | 0, f = v - a; S.idx[i] = f > BAY[(((i / W) | 0) & 7) * 8 + ((i % W) & 7)] ? ramp[Math.min(a + 1, ramp.length - 1)] : ramp[a]; }
  }},
  wave_flag: { name: 'white flag', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, y / S.H, [P.s, P.n]);
    S.rect(24, 10, 2, S.H - 10, P.b);
    for (let fx = 0; fx < 58; fx++) { const ph = fx * .18 - t * 6, off = Math.sin(ph) * 3 * (fx / 58), sh = .55 + .4 * Math.cos(ph) * (fx / 58);
      for (let fy = 0; fy < 34; fy++) S.ramp(26 + fx, 12 + fy + off, sh, [P.l, P.b, P.w]); }
  }},
  typing_dots: { name: 'typing…', fn(S, t) {
    S.clear(P.k); const cx = S.W / 2, cy = S.H / 2;
    for (let i = 0; i < 3; i++) { const j = Math.max(0, Math.sin(t * 6 - i * .9)) * 10; S.rect(cx - 30 + i * 24, cy - 6 - j, 12, 12, j > 5 ? P.b : P.c); }
  }},
  crowd_cheer: { name: 'crowd', fn(S, t, dt, st, rnd) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, y / S.H, [P.k, P.s]);
    for (let i = 0; i < 10; i++) { const x = 6 + i * 11, j = Math.max(0, Math.sin(t * 8 + i * 1.3)) * 6, col = i % 2 ? P.n : P.c;
      S.disc(x + 4, S.H - 32 - j, 3, col); S.rect(x, S.H - 27 - j, 9, 16, col);
      if (j > 3) { S.line(x, S.H - 26 - j, x - 3, S.H - 36 - j, col); S.line(x + 8, S.H - 26 - j, x + 11, S.H - 36 - j, col); } }
    if (frac(t * 2) < .12) for (let k = 0; k < 30; k++) S.px(rnd() * S.W, rnd() * S.H * .5, P.b);
  }},
  spiral_hypno: { name: 'engagement spiral', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) { const dx = x - S.W / 2, dy = y - S.H / 2;
      const v = frac(Math.atan2(dy, dx) / TAU * 3 + Math.hypot(dx, dy) * .05 - t * .5); S.ramp(x, y, Math.abs(v * 2 - 1), [P.m, P.p, P.o]); }
  }},
  glitch_text: { name: 'glitch slate', fn(S, t, dt, st, rnd) {
    S.clear(P.k);
    const a = 'NO BODY', b = 'FOUND', y0 = 20;
    for (const [s, yy] of [[a, y0], [b, y0 + 20]]) { const x = Math.round(S.W / 2 - pxWidth(s)); S.text(s, x - 1, yy, P.c, 2); S.text(s, x + 1, yy, P.m, 2); S.text(s, x, yy, P.b, 2); }
    for (let y = 0; y < S.H; y++) if (rnd() < .07) { const sh = ((rnd() - .5) * 18) | 0, row = S.idx.slice(y * S.W, y * S.W + S.W); for (let x = 0; x < S.W; x++) S.idx[y * S.W + x] = row[(x - sh + S.W) % S.W]; }
  }},
  cereal_sunset: { name: 'smooth sunset', fn(S, t) {
    const hz = Math.round(S.H * .58), cx = S.W / 2;
    for (let y = 0; y < hz; y++) for (let x = 0; x < S.W; x++) {
      const inSun = Math.hypot(x - cx, y - hz) < 24, stripe = y > hz - 16 && ((y + Math.floor(t * 6)) % 5) < 2;
      if (inSun && !stripe) S.ramp(x, y, 1 - (hz - y) / 24, [P.b, P.o, P.p]); else S.ramp(x, y, y / hz, [P.m, P.p, P.o]);
    }
    for (let y = hz; y < S.H; y++) for (let x = 0; x < S.W; x++) S.px(x, y, P.k);
    for (let i = 0; i < 8; i++) { const z = (i + frac(t * 1.2)) / 8, y = hz + z * z * (S.H - hz); S.line(0, y, S.W, y, P.n); }
    for (let k = -6; k <= 6; k++) S.line(cx, hz, cx + k * 22, S.H, P.n);
  }},
  knife_drag: { name: 'palette knife', fn(S, t) {
    vStrokes(S, 0, 0);
    const T = 3.2, kx = (t % T) / T * (S.W + 40) - 20, cy = S.H / 2;
    for (let x = 6; x < Math.min(kx, S.W - 6); x++) { const ragT = 9 + hash1(x * .7) * 4, ragB = 9 + hash1(x * 1.3 + 9) * 4;
      for (let y = Math.round(cy - ragT); y < cy + ragB; y++) { const r = Math.sin(x * .55 + y * .35) + .6 * Math.sin(x * .21 - y * .7);
        S.px(x, y, r > 1.05 ? P.b : r < -.9 ? P.u : P.o); }
      S.px(x, Math.round(cy - ragT) - 1, P.k); }
    S.line(kx, cy - 15, kx + 12, cy + 4, P.w, 3); S.line(kx + 1, cy - 15, kx + 13, cy + 4, P.b);
    S.line(kx - 1, cy - 16, kx - 14, cy - 30, P.u, 4);
  }},
  oxidation_timer: { name: 'cure clock', fn(S, t) {
    S.clear(P.k); const cx = S.W / 2, cy = S.H / 2 - 12, r = 22;
    S.ring(cx, cy, r, P.b, 120); S.ring(cx, cy, r + 1, P.n, 120);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.px(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3), P.c); }
    const am = t * .9 - Math.PI / 2, ah = t * .075 - Math.PI / 2;
    S.line(cx, cy, cx + Math.cos(am) * 18, cy + Math.sin(am) * 18, P.o); S.line(cx, cy, cx + Math.cos(ah) * 11, cy + Math.sin(ah) * 11, P.b, 2);
    const s = (0.003 + t * 0.00001).toFixed(5) + '%'; S.text(s, Math.round(cx - pxWidth(s) / 2), cy + r + 6, P.c);
  }},

  /* ---------------- presence-era generators ---------------- */
  cable_pulse: { name: 'cable: painting → network', fn(S, t) {
    S.clear(P.k);
    for (let y = 16; y < 62; y++) for (let x = 8; x < 36; x++) {
      const blob = Math.hypot((x - 22) / 9, (y - 40) / 15);
      if (blob < 1) S.ramp(x, y, 1 - blob * .8 + .15 * Math.sin(y * .7 + t * 2), [P.u, P.o, P.b]);
      else S.ramp(x, y, .3 + .4 * hash1(x >> 2) + .15 * Math.sin(y * .3 + t), [P.k, P.m, P.p]);
    }
    for (let x = 7; x < 37; x++) { S.px(x, 15, P.b); S.px(x, 62, P.b); } for (let y = 15; y < 63; y++) { S.px(7, y, P.b); S.px(36, y, P.b); }
    S.rect(84, 22, 30, 38, P.s); for (let x = 84; x < 114; x++) { S.px(x, 22, P.c); S.px(x, 59, P.c); } for (let y = 22; y < 60; y++) { S.px(84, y, P.c); S.px(113, y, P.c); }
    for (let k = 0; k < 4; k++) { const on = frac(t * .7 + k * .25) < .5; S.rect(k % 2 ? 96 : 88, 27 + k * 8, k % 2 ? 14 : 18, 5, on ? (k % 2 ? P.c : P.n) : P.l); }
    const path = u => [36 + 48 * u, 50 + Math.sin(Math.PI * u) * 20];
    for (let i = 0; i <= 160; i++) { const [x, y] = path(i / 160); S.px(x, y, P.n); S.px(x, y + 1, P.l); }
    for (let k = 0; k < 4; k++) { const [x, y] = path(frac(t * .45 + k / 4)); S.rect(x - 1, y - 1, 3, 3, P.o); }
    for (let k = 0; k < 3; k++) { const [x, y] = path(1 - frac(t * .3 + k / 3)); S.rect(x - 1, y - 1, 2, 2, P.c); }
  }},
  shimenawa: { name: 'twisted rope (something dwells here)', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, y / S.H * .6, [P.k, P.s]);
    for (let y = 40; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const e = ((x - 60) / 52) ** 2 + ((y - 92) / 44) ** 2;
      if (e < 1) S.ramp(x, y, .2 + (1 - e) * .5 + .15 * Math.sin(x * .3 + y * .2), [P.k, P.s, P.n, P.b]);
    }
    for (let x = 0; x < S.W; x++) {
      const yc = 30 + Math.sin(x / S.W * Math.PI) * 7;
      for (let dy = -4; dy <= 4; dy++) {
        const tw = frac((x + dy * 1.6 - t * 5) / 7);
        S.px(x, yc + dy, Math.abs(dy) === 4 ? P.k : tw < .5 ? (dy < 0 ? P.o : P.u) : (dy < 0 ? P.b : P.o));
      }
    }
    for (const sx of [26, 58, 90]) {
      const yc = 34 + Math.sin(sx / S.W * Math.PI) * 7, sw = Math.sin(t * 2 + sx) * 1.5;
      let x = sx, y = yc;
      for (let k = 0; k < 4; k++) { const nx = sx + (k % 2 ? 0 : 6) + sw * k * .4, ny = y + 7; S.line(x, y, nx, ny, P.w, 3); x = nx; y = ny; }
    }
  }},
  halo_check: { name: 'halo over a verified badge', fn(S, t) {
    S.clear(P.k);
    const cx = 60, cy = 50;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) { const d = Math.hypot(x - cx, y - cy); if (d < 17) S.px(x, y, d > 15 ? P.n : P.c); else if (d < 34 && S.bay(x, y) > .9 - (34 - d) / 60) S.px(x, y, P.s); }
    const ck = [[-8, 0], [-3, 5], [8, -6]]; S.line(cx + ck[0][0], cy + ck[0][1], cx + ck[1][0], cy + ck[1][1], P.w, 3); S.line(cx + ck[1][0], cy + ck[1][1], cx + ck[2][0], cy + ck[2][1], P.w, 3);
    const rx = 22, ry = 5 + 2 * Math.sin(t * 1.7), hy = 22 + Math.sin(t * 2) * 2;
    for (let i = 0; i < 160; i++) { const a = i / 160 * TAU + t; const x = cx + Math.cos(a) * rx, y = hy + Math.sin(a) * ry; S.rect(x, y, 2, 2, Math.sin(a) > 0 ? P.o : P.u); }
    for (let k = 0; k < 6; k++) { const a = t * 1.3 + k; if (frac(a * .7) < .3) S.px(cx + Math.cos(a * 3) * 40, cy + Math.sin(a * 2) * 34, P.w); }
  }},
  like_rain: { name: 'likes as offerings', fn(S, t, dt, st, rnd) {
    S.clear(P.k);
    const HB = ['.rr.rr.', 'rrrrrrr', 'rprrrrr', '.rrrrr.', '..rrr..', '...r...'];
    st.h = st.h || []; st.acc = (st.acc || 0) + dt;
    while (st.acc > .08) { st.acc -= .08; st.h.push({ x: rnd() * (S.W - 8), y: -8, v: 18 + rnd() * 30 }); }
    st.h = st.h.filter(q => (q.y += q.v * dt) < S.H);
    for (const q of st.h) HB.forEach((row, ry) => { for (let rx = 0; rx < 7; rx++) if (row[rx] !== '.') S.px(q.x + rx, q.y + ry, P[row[rx]]); });
    const n = String(Math.floor(12403 + t * 137)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    S.textOutlined(n, Math.round(S.W / 2 - pxWidth(n) / 2), 8, P.b);
  }},
  notif_storm: { name: 'notification storm', fn(S, t, dt, st, rnd) {
    S.clear(P.k);
    const BELL = ['....b....', '..bbbbb..', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', 'bbbbbbbbb', '.........', '...bbb...'];
    const sw = Math.round(Math.sin(t * 9) * 2);
    BELL.forEach((row, ry) => { for (let rx = 0; rx < 9; rx++) if (row[rx] !== '.') S.rect(42 + rx * 4 + sw * (ry < 7 ? 1 : 0), 18 + ry * 4, 4, 4, P.b); });
    st.b = st.b || []; st.acc = (st.acc || 0) + dt;
    while (st.acc > .14) { st.acc -= .14; st.b.push({ x: 6 + rnd() * (S.W - 12), y: 6 + rnd() * (S.H - 24), n: 1 + ((rnd() * 9) | 0), life: 2.2 }); }
    st.b = st.b.filter(q => (q.life -= dt) > 0).slice(-30);
    for (const q of st.b) { S.disc(q.x, q.y, 5, P.r); S.text(String(q.n), q.x - 2, q.y - 3, P.w); }
  }},
  presence_dot: { name: 'presence dot (breathing)', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, cy = S.H / 2 - 8, r = 10 + 2.5 * Math.sin(t * 1.6);
    for (let k = 0; k < 3; k++) { const rr = frac(t * .35 + k / 3) * 46; for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (S.bay(x | 0, y | 0) < 1 - rr / 46) S.px(x, y, P.g); } }
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) { const d = Math.hypot(x - cx, y - cy); if (d < r) S.ramp(x, y, 1 - d / r + .2, [P.g, P.g, P.w]); }
  }},
  candle: { name: 'candle / prayer', fn(S, t) {
    S.clear(P.k);
    const cx = 60, top = 46;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) { const d = Math.hypot(x - cx, (y - top + 8) * 1.2); if (d < 40 && S.bay(x, y) < (1 - d / 40) * .55) S.px(x, y, d < 20 ? P.u : P.m); }
    S.rect(53, top, 14, 34, P.w); S.rect(53, top, 3, 34, P.b); S.rect(50, top + 34, 20, 4, P.u); S.px(60, top - 1, P.k); S.px(60, top - 2, P.k);
    for (let y = top - 22; y < top - 1; y++) {
      const u = (top - 1 - y) / 21, wdt = Math.sin(u * Math.PI) ** .8 * 5.5 * (1 - u * .4) * (1 + .18 * Math.sin(t * 13 + y * .7));
      const off = Math.sin(t * 5 + u * 4) * u * 2;
      for (let x = Math.floor(cx - wdt + off); x <= cx + wdt + off; x++) { const e = Math.abs(x - cx - off) / (wdt + .01); S.px(x, y, e < .35 && u < .7 ? P.w : e < .7 ? P.o : P.r); }
    }
  }},
  feed_scroll: { name: 'infinite feed', fn(S, t) {
    S.clear(P.k);
    const off = (t * 26) % 30;
    for (let k = -1; k < 4; k++) {
      const y0 = Math.round(k * 30 - off + 4), seed = Math.floor(t * 26 / 30) + k;
      S.rect(6, y0, 108, 26, P.s); S.rect(10, y0 + 4, 10, 10, hash1(seed) > .5 ? P.o : P.c);
      S.rect(24, y0 + 5, 30 + hash1(seed * 3) * 40, 3, P.n); S.rect(24, y0 + 11, 20 + hash1(seed * 7) * 60, 3, P.l); S.rect(24, y0 + 17, 10 + hash1(seed * 11) * 50, 3, P.l);
      if (hash1(seed * 13) > .6) S.rect(104, y0 + 18, 5, 4, P.r);
    }
  }},
  captcha_god: { name: 'captcha: select the soul', fn(S, t) {
    S.clear(P.k);
    S.rect(16, 4, 88, 10, P.c); S.text('VERIFY', 42, 6, P.w);
    const ph = Math.floor(t * 1.4) % 12;
    for (let i = 0; i < 9; i++) {
      const gx = 16 + (i % 3) * 30, gy = 16 + ((i / 3) | 0) * 22, sel = i < ph && ph < 10;
      for (let y = 0; y < 20; y++) for (let x = 0; x < 28; x++) S.ramp(gx + x, gy + y, hash1(i * 31 + ((x >> 2) + (y >> 2) * 7)) * .9, [P.k, P.m, P.o, P.b]);
      if (sel) { for (let x = 0; x < 28; x++) { S.px(gx + x, gy, P.c); S.px(gx + x, gy + 19, P.c); } for (let y = 0; y < 20; y++) { S.px(gx, gy + y, P.c); S.px(gx + 27, gy + y, P.c); } S.disc(gx + 4, gy + 4, 3, P.c); }
    }
  }},
  upload_soul: { name: 'uploading soul 99%', fn(S, t, dt, st, rnd) {
    S.clear(P.k);
    const pct = .9 + .09 * (.5 + .5 * Math.sin(t * .8));
    for (let x = 10; x < 110; x++) { S.px(x, 44, P.b); S.px(x, 54, P.b); } for (let y = 44; y <= 54; y++) { S.px(10, y, P.b); S.px(109, y, P.b); }
    for (let y = 46; y < 53; y++) for (let x = 12; x < 12 + 96 * pct; x++) S.ramp(x, y, (x - 12) / 96, [P.m, P.p, P.o]);
    const s = Math.floor(pct * 100) + '%'; S.text(s, 60 - pxWidth(s) / 2, 32, P.b);
    st.g = st.g || []; if (rnd() < .3) st.g.push({ x: 12 + rnd() * 96 * pct, y: 44, l: 1.5 });
    st.g = st.g.filter(q => (q.l -= dt) > 0); for (const q of st.g) { q.y -= 16 * dt; S.px(q.x + Math.sin(q.y * .3) * 2, q.y, q.l > .8 ? P.w : P.n); }
  }},
  torii: { name: 'torii gate / threshold', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, 1 - y / S.H, [P.k, P.m, P.p]);
    for (let y = 60; y < S.H; y++) for (let x = 0; x < S.W; x++) { const z = (y - 60) / 30; if (Math.abs(x - 60) < 6 + z * 40) S.ramp(x, y, z * .6, [P.s, P.n]); else S.px(x, y, P.k); }
    S.rect(18, 14, 84, 5, P.r); S.rect(14, 12, 92, 3, P.r); S.rect(24, 26, 72, 4, P.r); S.rect(56, 19, 8, 7, P.r);
    S.rect(30, 19, 6, 50, P.r); S.rect(84, 19, 6, 50, P.r); S.rect(28, 66, 10, 3, P.k); S.rect(82, 66, 10, 3, P.k);
    for (let y = 40; y < 70; y++) for (let x = 0; x < S.W; x++) { const f = .5 + .5 * Math.sin(x * .07 + t * .9 + y * .2); if (S.bay(x, y) < f * .25 * (1 - Math.abs(y - 55) / 15)) S.px(x, y, P.b); }
  }},
  /* ---- V3: presence / indexed forest ---- */
  epiphany_bloom: { name: 'epiphany bloom (form before form)', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, cy = S.H / 2 - 4, ph = frac(t * .22), open = Math.sin(ph * Math.PI) ** .7;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const dx = x - cx, dy = (y - cy) * 1.15, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const petal = .55 + .45 * Math.cos(a * 7 + t * .6 + d * .04), R0 = 6 + open * 34 * petal;
      if (d < R0) S.ramp(x, y, 1 - d / (R0 + .01) * .85 + .1 * Math.sin(d * .5 - t * 3), [P.m, P.p, P.o, P.o, P.w]);
      else { const ray = Math.abs(Math.sin(a * 11 + t * .4)); if (S.bay(x, y) < ray ** 8 * open * Math.max(0, 1 - (d - R0) / 50) * .9) S.px(x, y, P.u); }
    }
    S.disc(cx, cy, 2 + open * 2, P.w);
  }},
  presence_sonar: { name: 'presence sonar (witness, not extraction)', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, cy = S.H / 2 - 6, sweep = (t * 1.3) % TAU;
    for (const r of [12, 24, 36, 48]) S.ring(cx, cy, r, P.l, 120);
    for (let x = 0; x < S.W; x += 2) S.px(x, cy, P.l); for (let y = 0; y < S.H; y += 2) S.px(cx, y, P.l);
    for (let k = 0; k < 40; k++) {
      const a = sweep - k * .03, fade = 1 - k / 40;
      for (let r = 2; r < 50; r += 1) { const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (S.bay(x | 0, y | 0) < fade * .8) S.px(x, y, k < 3 ? P.c : P.n); }
    }
    for (let i = 0; i < 9; i++) {
      const a = hash1(i * 7.3) * TAU, r = 10 + hash1(i * 3.1) * 38, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const age = ((sweep - a) % TAU + TAU) % TAU / TAU;
      if (age < .55) { const s = age < .08 ? 2 : 1; S.rect(x - s / 2, y - s / 2, s + 1, s + 1, age < .2 ? P.o : P.u); }
    }
  }},
  forest_breath: { name: 'forest breath (the forest keeps footprints)', fn(S, t) {
    const br = .5 + .5 * Math.sin(t * .9);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, .15 + .25 * (y / S.H), [P.k, P.s, P.l]);
    for (let i = 0; i < 9; i++) {
      const tx = 6 + i * 13 + hash1(i) * 6, w = 2 + (hash1(i * 5) * 3 | 0), top = 10 + hash1(i * 9) * 14;
      S.rect(tx, top, w, S.H - 16 - top, i % 3 ? P.k : P.u);
      for (let y = 0; y < 40; y++) for (let x = -12; x < 14; x++) {
        const d = Math.hypot(x / 1.2, (y - 14) / (1 + br * .35));
        if (d < 12 + br * 3 && S.bay(tx + x, top - 8 + y) < (1 - d / 15) * (.45 + br * .35)) S.px(tx + x, top - 8 + y, (x + y + i) % 5 ? P.g : P.o);
      }
    }
    for (let y = S.H - 16; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, .25 + .1 * Math.sin(x * .3), [P.u, P.k]);
    for (let y = 46; y < 62; y++) for (let x = 0; x < S.W; x++) if (S.bay(x, y) < br * .22 * (1 - Math.abs(y - 54) / 8) * (.5 + .5 * Math.sin(x * .05 + t * .5))) S.px(x, y, P.b);
    const steps = Math.floor(t * 1.6) % 16;
    for (let k = 0; k < steps; k++) { const fx = 8 + k * 7, fy = S.H - 9 + (k % 2 ? -3 : 0); S.rect(fx, fy, 3, 2, P.b); S.px(fx + 1, fy - 1, P.b); }
  }},
  crown_of_forms: { name: 'crown of proto-forms', fn(S, t) {
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) S.ramp(x, y, .2 + .3 * (1 - y / S.H), [P.k, P.m, P.p]);
    const cx = S.W / 2, base = 72;
    for (let y = base - 34; y < base; y++) { const u = (base - y) / 34;
      for (const sgn of [-1, 1]) { const x = cx + sgn * (6 + Math.sin(u * 2.4) * 14 + u * u * 6); S.rect(x - 2 + sgn * .5, y, 4 - u * 2, 1, u > .8 ? P.w : P.o); } }
    S.rect(cx - 16, base, 32, 6, P.u); S.rect(cx - 16, base, 32, 1, P.o);
    for (let i = 0; i < 7; i++) {
      const a = t * .5 + i / 7 * TAU, x = cx + Math.cos(a) * 34, y = 28 + Math.sin(a) * 9, z = .6 + .4 * Math.sin(a);
      const m = frac(t * .25 + i / 7), r = 2 + z * 3, c = z > .7 ? P.w : z > .4 ? P.o : P.u;
      if (m < .33) S.disc(x, y, r, c); else if (m < .66) S.rect(x - r, y - r, r * 2, r * 2, c);
      else for (let k = 0; k <= r * 2; k++) S.line(x - k / 2, y + r - k, x + k / 2, y + r - k, c);
    }
  }},
  /* V4 · QUANTUM_ORACLE ------------------------------------------------------------ */
  bloch_sphere: { name: 'Bloch sphere (present + void)', fn(S, t, dt, st, rnd) {
    /* state vector on the Bloch sphere: precesses near the equator, is "measured" every 6 s,
       snaps to |present⟩ (north) with probability cos²(θ/2) or |void⟩ (south), then relaxes */
    S.clear(P.k);
    const cx = S.W / 2, cy = 40, R = 29, per = 6, ph = t % per, cyc = Math.floor(t / per);
    const proj = (x, y, z) => [cx + R * x - R * .22 * y, cy - R * z + R * .26 * y];
    for (let i = 0; i < 96; i++) { const a = i / 96 * TAU; const p = proj(Math.cos(a), 0, Math.sin(a)); S.px(p[0], p[1], P.l); }
    for (let i = 0; i < 96; i += 2) { const a = i / 96 * TAU; const p = proj(Math.cos(a), Math.sin(a), 0); S.px(p[0], p[1], P.n); }
    for (let i = 0; i < 96; i += 3) { const a = i / 96 * TAU; const p = proj(0, Math.cos(a), Math.sin(a)); S.px(p[0], p[1], P.s); }
    const N = proj(0, 0, 1), So = proj(0, 0, -1);
    S.disc(N[0], N[1], 2, P.o); S.disc(So[0], So[1], 2, P.p);
    if (st.cyc !== cyc) { st.cyc = cyc; st.th0 = Math.PI / 2 + .35 * Math.sin(cyc * 1.7); st.up = rnd() < Math.cos(st.th0 / 2) ** 2; }
    let th = Math.PI / 2 + .35 * Math.sin(t * .7), phi = t * 1.6;
    if (ph > 4) { const k = Math.min(1, (ph - 4) / .15), back = ph > 5.2 ? (ph - 5.2) / .8 : 0, target = st.up ? 0.02 : Math.PI - .02;
      th = th + (target - th) * k * (1 - back); }
    const v = [Math.sin(th) * Math.cos(phi), Math.sin(th) * Math.sin(phi), Math.cos(th)], tip = proj(v[0], v[1], v[2]);
    st.trail = (st.trail || []).concat([tip]).slice(-26);
    st.trail.forEach((p, i) => { if (S.bay(p[0] | 0, p[1] | 0) < i / 26 * .8) S.px(p[0], p[1], P.n); });
    S.line(cx, cy, tip[0], tip[1], P.c);
    S.disc(tip[0], tip[1], 2, P.w);
    if (ph > 4 && ph < 4.25) for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) if (S.bay(x, y) < (4.25 - ph) * 2.4) S.px(x, y, P.w);
  }},
  double_slit: { name: 'double slit, one dot at a time', fn(S, t, dt, st, rnd) {
    /* single particles build fringes: I(x) ∝ cos²(πx/λ) · sinc²(πx/w) (two-slit pattern × single-slit envelope) */
    S.clear(P.k);
    const cx = S.W / 2, top = 30, bot = S.H - 14, lam = 9, w = 30;
    if (!st.dots || st.dots.length > 1100) st.dots = [];
    const I = x => { const u = (x - cx); const env = u === 0 ? 1 : (Math.sin(Math.PI * u / w) / (Math.PI * u / w)) ** 2; return Math.cos(Math.PI * u / lam) ** 2 * env; };
    const add = Math.max(1, Math.round(dt * 70));
    for (let k = 0; k < add; k++) { for (let g = 0; g < 40; g++) { const x = 4 + rnd() * (S.W - 8); if (rnd() < I(x)) { st.dots.push([x, top + rnd() * (bot - top), t]); break; } } }
    for (let x = 0; x < S.W; x++) if (!((x >= cx - 6 && x <= cx - 4) || (x >= cx + 4 && x <= cx + 6))) S.rect(x, 17, 1, 2, P.l);
    S.disc(cx, 5, 1.5 + .8 * Math.sin(t * 9), P.w);
    for (let y = 7; y < 17; y += 2) if (S.bay(cx, y) < .6) S.px(cx, y, P.n);
    S.rect(0, top - 2, S.W, 1, P.s); S.rect(0, bot + 1, S.W, 1, P.s);
    for (const d of st.dots) S.px(d[0], d[1], t - d[2] < .25 ? P.w : P.c);
  }},
  oracle_veil: { name: 'oracle veil (every face at once)', fn(S, t) {
    /* rose-violet storm of wavy knife strokes; a cerulean veiled figure condenses and dissolves; cadmium sparks */
    const pres = .55 + .45 * Math.sin(t * .55), cx = S.W / 2, cy = S.H / 2 - 4;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const col = x >> 2, wob = 5 * Math.sin(y * .09 + t * .45 + hash1(col) * 6.28) + 3 * Math.sin(y * .23 - t * .3 + hash1(col * 3) * 6.28);
      const xs = x + wob, lane = Math.floor(xs / 4), inLane = (xs / 4) - lane;
      const tone = .3 + .5 * hash1(lane * 17 + Math.floor((y + t * 6 * (hash1(lane) - .5)) / 9)) + .2 * Math.sin(inLane * Math.PI);
      S.ramp(x, y, tone, [P.k, P.m, P.m, P.p, P.p, P.b]);
      if (inLane < .12 && hash1(lane * 5 + (y >> 2)) > .55) S.px(x, y, P.k);
      const dx = (x - cx) / 21, dy = (y - cy) / 30, head = Math.hypot(dx * 1.25, (y - (cy - 15)) / 11), body = Math.abs(dx) - (dy + .5) * .8;
      const mask = Math.max(head < 1 ? 1 - head * .7 : 0, dy > -.3 && dy < 1.25 && body < 0 ? Math.min(1, -body * 2.4) : 0);
      if (mask > 0) { const flow = .5 + .5 * Math.sin(y * .5 + xs * .35 - t * 2.4 + hash1(lane * 7) * 3);
        if (S.bay(x, y) < mask * pres * (.6 + .4 * flow) * 1.25) S.ramp(x, y, .2 + .7 * flow, [P.s, P.n, P.c, P.c, P.w]); }
      if (hash1(x * 131 + y * 17 + Math.floor(t * 3)) > .992) S.px(x, y, P.o);
      if (inLane > .85 && hash1(lane * 11 + (y >> 3)) > .9) S.px(x, y, P.o);
    }
  }},
  ash_procession: { name: 'ash procession (fibres pulled from the painted edge)', fn(S, t) {
    /* left: a sienna/amber impasto edge; fibres leave it, curve across the dark interval, ash curls up */
    S.clear(P.k);
    const edge = Math.round(S.W * .24);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < edge + 3; x++) {
      const v = .35 + .45 * hash1((x >> 1) * 37 + (y >> 2) * 91) + .2 * Math.sin(y * .21 + x * .4);
      if (x < edge || hash1(y * 7 + x) > .5) S.ramp(x, y, v, [P.k, P.r, P.u, P.o, P.o, P.w]);
    }
    for (let f = 0; f < 16; f++) {
      const y0 = 6 + hash1(f * 13) * (S.H - 12), amp = 4 + 10 * hash1(f * 5), ph = hash1(f * 3) * TAU, sp = .5 + hash1(f * 29);
      const col = [P.o, P.w, P.r][f % 3];
      for (let x = edge; x < S.W; x++) {
        const s = (x - edge) / (S.W - edge), env = Math.sin(Math.PI * Math.min(1, s * 1.1));
        const y = y0 + amp * env * Math.sin(s * 5 + ph + t * sp) - 10 * s * s;
        const head = ((t * .25 * sp + hash1(f)) % 1);
        if (Math.abs(s - head) < .08 || S.bay(x, y | 0) < .35 * env) S.px(x, y, col);
      }
    }
    for (let i = 0; i < 60; i++) {
      const life = (t * (.08 + .1 * hash1(i)) + hash1(i * 7)) % 1;
      const x = edge + hash1(i * 3) * (S.W - edge) + 5 * Math.sin(life * 9 + i), y = S.H - life * (S.H + 8) + 3 * Math.sin(life * 13 + i);
      S.px(x, y, life < .3 ? P.o : life < .6 ? P.b : life < .85 ? P.n : P.l);
    }
  }},
  ember_glow: { name: 'ember glow (a coal breathing)', fn(S, t) {
    /* a cracked coal fills the frame: plates of heat separated by dark fissures, the whole breathing */
    const cx = S.W / 2, cy = S.H * .56, br = .55 + .45 * Math.sin(t * 1.3) * Math.sin(t * .37 + 1);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const d = Math.hypot((x - cx) / (S.W * .46), (y - cy) / (S.H * .34));
      if (d > 1.15) { if (S.bay(x, y) < .05 * br * (1.6 - d)) S.px(x, y, P.r); continue; }
      const wx = x + 3 * Math.sin(y * .19 + 1.3), wy = y + 3 * Math.sin(x * .17), gx = Math.floor(wx / 9), gy = Math.floor(wy / 7);
      const fx = wx / 9 - gx, fy = wy / 7 - gy, edge = Math.min(fx, 1 - fx, fy, 1 - fy), cell = hash1(gx * 53 + gy * 17);
      const heat = (1.05 - d) * (.45 + .55 * br) * (.65 + .35 * Math.sin(t * (1.2 + cell) + cell * 9)) + .25 * cell;
      if (edge < .1) { S.ramp(x, y, heat * .5, [P.k, P.k, P.r, P.u]); continue; }
      S.ramp(x, y, heat, [P.k, P.r, P.r, P.u, P.o, P.o, P.b, P.w]);
    }
    for (let i = 0; i < 18; i++) { const l = (t * .2 + hash1(i)) % 1; S.px(cx + (hash1(i * 9) - .5) * S.W * .8 + 4 * Math.sin(l * 8 + i), cy - S.H * .3 - l * S.H * .5, l < .4 ? P.o : l < .75 ? P.b : P.n); }
  }},
  flame_reverie: { name: 'flame reverie (Bachelard’s candle)', fn(S, t) {
    S.clear(P.k);
    const cx = S.W / 2, base = S.H * .78;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const h = (base - y) / 52; if (h < -.05 || h > 1.15) continue;
      const sway = 3 * Math.sin(t * 1.7 + h * 3) * h + 1.5 * Math.sin(t * 4.1 + h * 9) * h;
      const w = 9 * Math.sin(Math.PI * Math.min(1, Math.max(0, h + .05))) * (1 - h * .35);
      const dx = Math.abs(x - cx - sway) / Math.max(.5, w);
      if (dx < 1) { const core = 1 - dx; S.ramp(x, y, core * (1.1 - h * .6) + .1 * Math.sin(t * 6 + y * .4), [P.r, P.u, P.o, P.o, P.b, P.w]); }
      else if (dx < 2.2 && S.bay(x, y) < (.18 * (2.2 - dx)) * (1 - h)) S.px(x, y, P.u);
    }
    S.rect(cx - 1, base, 2, 4, P.k); S.rect(cx - 7, base + 4, 14, S.H - base - 4, P.b);
    for (let i = 0; i < 6; i++) { const l = (t * .12 + hash1(i * 4)) % 1; S.px(cx + 8 * Math.sin(l * 6 + i), base - 56 - l * 40, l < .5 ? P.n : P.l); }
  }},
  /* V6 · SPIRIT_RAY — Presence 04 · L’Esprit */
  silent_void: { name: 'silent void (worked black, matte scratches, one slow gloss)', fn(S, t) {
    /* velvety black: per-pixel tone just above k, knife scratches as short diagonal runs of l/s,
       one glossy highlight band sweeping very slowly (period ≈ 21 s); a single pale point breathes at the top */
    S.clear(P.k);
    const sweep = ((t / 21) % 1) * 1.6 - .3, ang = .38;
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const tex = hash1((x >> 1) * 53 + (y >> 1) * 97) * .12 + .05 * Math.sin(x * .07 + y * .05);
      const u = (x / S.W) * Math.cos(ang) + (y / S.H) * Math.sin(ang), gl = Math.max(0, 1 - Math.abs(u - sweep) / .07);
      const v = tex + .38 * gl * gl;
      if (v > S.bay(x, y) * .9) S.px(x, y, gl > .55 && hash1(x * 7 + y * 13) > .6 ? P.n : P.s);
    }
    for (let k = 0; k < 26; k++) {
      const x0 = hash1(k * 11) * S.W, y0 = hash1(k * 23) * S.H, len = 4 + hash1(k * 5) * 16, dx = hash1(k * 31) < .5 ? 1 : -1;
      for (let i = 0; i < len; i++) if (hash1(k * 101 + i) > .25) S.px(x0 + i * dx, y0 + i * .55, (i & 3) ? P.l : P.s);
    }
    const br = .5 + .5 * Math.sin(t * .9), cx = S.W / 2, cy = 9;
    S.px(cx, cy, br > .35 ? P.b : P.n);
    if (br > .7) { S.px(cx - 1, cy, P.n); S.px(cx + 1, cy, P.n); S.px(cx, cy - 1, P.n); S.px(cx, cy + 1, P.n); }
  }},
  single_ray: { name: 'single ray (one filament across the dark gap)', fn(S, t, dt, st) {
    /* left: a dark impasto edge with a copper/bone crest near the top; one 1-px bone-white ray leaves the crest
       and crosses to the right border; a faint dithered corona; 10 golden motes almost still */
    S.clear(P.k);
    const edge = Math.round(S.W * .22), y0 = Math.round(S.H * .3), y1 = Math.round(S.H * .36);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < edge; x++) {
      const crest = Math.max(0, 1 - Math.abs(y - y0) / 9), v = .12 + .34 * hash1((x >> 1) * 41 + (y >> 2) * 67) + .7 * crest * crest;
      S.ramp(x, y, v, [P.k, P.k, P.u, P.u, P.o, P.b, P.w]);
    }
    const pulse = .5 + .5 * Math.sin(t * 1.1), head = ((t * .18) % 1);
    for (let x = edge; x < S.W; x++) {
      const s = (x - edge) / (S.W - edge), y = y0 + (y1 - y0) * s;
      S.px(x, y, Math.abs(s - head) < .05 ? P.w : s < .08 + .1 * pulse ? P.w : P.b);
      for (const d of [-2, -1, 1, 2]) if (S.bay(x, y + d) < (d * d === 1 ? .22 : .08) * (.6 + .4 * pulse)) S.px(x, y + d, P.u);
    }
    for (let i = 0; i < 10; i++) {
      const bx = edge + 6 + hash1(i * 17) * (S.W - edge - 12), by = 8 + hash1(i * 29) * (S.H - 16);
      const x = bx + 2.5 * Math.sin(t * .21 + i * 1.7), y = by + 2 * Math.sin(t * .17 + i * 2.3);
      S.px(x, y, (Math.sin(t * .8 + i) > .2) ? P.o : P.u);
    }
  }},
  apex_crest: { name: 'apex crest (copper, ochre, sienna rising to a bone-white crown)', fn(S, t) {
    /* vertical knife strokes rise from a black void; warmth increases with height; at the summit a bone-white
       crown condenses, breathes, and its highest point flickers between b and w */
    S.clear(P.k);
    const cx = S.W / 2, top = 10, br = .55 + .45 * Math.sin(t * .7);
    for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) {
      const col = x >> 2, lane = hash1(col * 13), hgt = 1 - (y - top) / (S.H - top);
      const spread = 1 - Math.abs(x - cx) / (S.W * (.18 + .4 * (1 - hgt)));
      if (spread <= 0 || y < top - 2) continue;
      const rise = .5 + .5 * Math.sin((y + t * 9 * (.5 + lane)) * .19 + lane * 6.28), stroke = hash1(col * 7 + ((y + (t * 5 | 0)) >> 3));
      if (hash1(col * 3 + ((y + (t * 4 | 0)) >> 4)) < .2) continue;   /* the worked black shows between strokes */
      const v = spread * (.25 + .55 * hgt) * (.6 + .4 * rise) + .15 * stroke;
      if (v > .16) { if (hgt < .55 && hash1(x * 131 + y * 17) > .975) S.px(x, y, P.r); else S.ramp(x, y, v * 1.3, [P.k, P.u, P.u, P.o, P.o, P.b]); }   /* copper / ochre, a few sienna grains */
    }
    for (let y = top - 3; y < top + 12; y++) for (let x = cx - 14; x < cx + 14; x++) {
      const d = Math.hypot((x - cx) / 13, (y - top - 3) / 7);
      if (d < 1 && S.bay(x, y) < (1 - d) * (.75 + .25 * br) * 1.4) S.px(x, y, d < .35 ? P.w : P.b);
    }
    S.px(cx, top - 4, br > .5 ? P.w : P.b);
  }},
};

/* ------------------------------ player ---------------------------- */
const LIVE = new Set();
const VIS = new WeakMap();
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) VIS.set(e.target, e.isIntersecting); }) : null;

function wrapCaption(s, max) {
  const out = []; let line = '';
  for (const w of String(s).toUpperCase().split(/\s+/).filter(Boolean)) {
    if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); line = w.slice(0, max); } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out.slice(-3);
}
function drawCaption(S, text) {
  if (!text) return;
  if (pixelSafe(text)) {
    const lines = wrapCaption(text, Math.floor((S.W - 4) / 6));
    lines.forEach((ln, i) => S.textOutlined(ln, Math.round(S.W / 2 - pxWidth(ln) / 2), S.H - 9 * (lines.length - i) - 1, P.b));
    return;
  }
  const lines = rasterLines(text, S.W - 8, LANG);
  let y = S.H - 2 - lines.reduce((a, l) => a + l.h - 2, 0);
  for (const ln of lines) {
    const x0 = Math.round(S.W / 2 - ln.w / 2);
    for (let yy = 0; yy < ln.h; yy++) for (let xx = 0; xx < ln.w; xx++) if (ln.bits[yy * ln.w + xx])
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) S.px(x0 + xx + dx, y + yy + dy, P.k);
    for (let yy = 0; yy < ln.h; yy++) for (let xx = 0; xx < ln.w; xx++) if (ln.bits[yy * ln.w + xx]) S.px(x0 + xx, y + yy, P.b);
    y += ln.h - 2;
  }
}
function gifEntry(id) { return (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.gifs && CONFIG.gifs[id]) || null; }
function makePlayer(entry, seed) {
  const cv = document.createElement('canvas'); cv.width = GIF_W; cv.height = GIF_H; cv.className = 'gif';
  const ctx = cv.getContext('2d'), img = ctx.createImageData(GIF_W, GIF_H), S = makeSurface(GIF_W, GIF_H);
  return { cv, ctx, img, S, entry, st: {}, rnd: mulberry32(seed >>> 0), t: 0 };
}
function renderPlayer(pl, dt, noCaption) {
  const e = pl.entry, gen = GIFGEN[e.gen] || GIFGEN.static_noise, sp = +e.speed || 1;
  pl.t += dt * sp;
  gen.fn(pl.S, pl.t, Math.min(dt * sp, .1), pl.st, pl.rnd);
  if (!noCaption) drawCaption(pl.S, L(e.caption));
  const d = pl.img.data, idx = pl.S.idx;
  for (let i = 0, j = 0; i < idx.length; i++, j += 4) { const c = PRGB[idx[i]]; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; }
  pl.ctx.putImageData(pl.img, 0, 0);
}
/* live node for a GIFBASE entry object (procedural canvas or imported <img>) */
function gifNodeFromEntry(e, key, extraClass = '') {
  if (!e) return h('div', { class: 'gif gif-missing ' + extraClass, text: 'GIF missing: ' + key });
  if (e.src) return h('img', { class: 'gif px ' + extraClass, src: e.src, alt: L(e.caption) || key, loading: 'lazy' });
  const pl = makePlayer(e, hashStr(key) ^ ((R() * 1e9) | 0));
  pl.cv.className += ' ' + extraClass; pl.cv.setAttribute('role', 'img'); pl.cv.setAttribute('aria-label', L(e.caption) || key);
  renderPlayer(pl, 1 / 12 + pl.rnd() * 2);
  LIVE.add(pl); if (io) { VIS.set(pl.cv, true); io.observe(pl.cv); }
  return pl.cv;
}
const gifNode = (id, extraClass) => gifNodeFromEntry(gifEntry(id), id, extraClass);
let gifClock = performance.now();
function gifTicker(now) {
  const dt = (now - gifClock) / 1000;
  if (dt >= 1 / 12) {
    gifClock = now;
    if (!(typeof PAUSED !== 'undefined' && PAUSED)) for (const pl of LIVE) {
      if (!pl.cv.isConnected) { LIVE.delete(pl); if (io) io.unobserve(pl.cv); continue; }
      if (io && VIS.get(pl.cv) === false) continue;
      renderPlayer(pl, Math.min(dt, .25));
    }
  }
  requestAnimationFrame(gifTicker);
}
