/* 03-audio */

/* ------------------------------ AUDIO ----------------------------- */
/* Web Audio synth: typing voices (machine = square blips on a pentatonic
   set, organic = low triangle + band-passed grain), UI pops, notification,
   choice chime, glitch burst, optional ambient drone with linseed crackle. */
const AU = {
  ctx: null, master: null, muted: RT_OPTS.mute, noise: null, lastTick: 0, amb: null,
  vol() { return clamp(+(CONFIG.app.volume ?? .5), 0, 1); },
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    let ctx; try { ctx = new C(); } catch (e) { return; }
    this.ctx = ctx;
    const master = ctx.createGain(); master.gain.value = this.muted ? 0 : this.vol();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination); this.master = master;
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    if (CONFIG.app.ambient) this.startAmbient();
  },
  startAmbient() {
    const ctx = this.ctx; if (!ctx || this.amb) return;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(.05, ctx.currentTime, 2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 5;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .05; lg.gain.value = 70; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 55.4;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.master); o1.start(); o2.start();
    /* crackle: sparse decaying impulses, 6 s loop */
    const len = ctx.sampleRate * 6, cb = ctx.createBuffer(1, len, ctx.sampleRate), cd = cb.getChannelData(0);
    for (let k = 0; k < 140; k++) { const p = (Math.random() * (len - 400)) | 0, a = .2 + Math.random() * .8; for (let i = 0; i < 300; i++) cd[p + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 40); }
    const cs = ctx.createBufferSource(); cs.buffer = cb; cs.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    const cg = ctx.createGain(); cg.gain.value = .04; cs.connect(hp); hp.connect(cg); cg.connect(this.master); cs.start();
    this.amb = { g, o1, o2, lfo, cs };
  },
  stopAmbient() { if (!this.amb) return; const t = this.ctx.currentTime; this.amb.g.gain.setTargetAtTime(0, t, .4); const a = this.amb; this.amb = null; setTimeout(() => { try { a.o1.stop(); a.o2.stop(); a.lfo.stop(); a.cs.stop(); } catch (e) {} }, 2500); },
  setMute(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol(), this.ctx.currentTime, .05); },
  blip(freq, type, dur, vol, delay = 0) {
    const ctx = this.ctx; if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + .02);
    return o;
  },
  grain(fc, dur, vol, delay = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || !this.noise) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = fc; f.Q.value = 2.5;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * .8, dur + .02);
  },
  tick(voice) {
    if (!this.ctx || !voice || voice.kind === 'none') return;
    const now = performance.now(); if (now - this.lastTick < 28) return; this.lastTick = now;
    const p = +voice.pitch || 1;
    if (voice.kind === 'machine') this.blip(pick([1568, 1760, 2093, 2349, 2637]) * p, 'square', .022, .03);
    else { this.blip((90 + R() * 60) * p, 'triangle', .09, .08); this.grain(420 * p, .05, .05); }
  },
  pop() { const o = this.blip(620, 'sine', .09, .07); if (o) o.frequency.exponentialRampToValueAtTime(1240, this.ctx.currentTime + .07); },
  notify() { this.blip(880, 'square', .07, .035); this.blip(1320, 'square', .1, .035, .08); },
  chime() { [523, 659, 784].forEach((f, i) => this.blip(f, 'triangle', .25, .05, i * .07)); },
  glitch() {
    const ctx = this.ctx; if (!ctx || this.muted || !this.noise) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), ws = ctx.createWaveShaper(), g = ctx.createGain();
    const curve = new Float32Array(256); for (let i = 0; i < 256; i++) curve[i] = Math.round((i / 128 - 1) * 4) / 4; ws.curve = curve;
    s.buffer = this.noise; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .28);
    s.connect(ws); ws.connect(g); g.connect(this.master); s.start(t, 0, .3);
  },
};

