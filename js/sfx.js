// sfx.js — sound effects, all synthesized live with the Web Audio API (no sound files).
// Sfx.play(name, at?, opts?)  at = {x, y} in world space → quieter and panned with distance from the listener.
// Volume: Settings → Audio (Master × Sound effects, or × Interface sounds for UI clicks). Muted when the window loses focus.
(function () {
  'use strict';
  const S = window.Settings;
  let ac = null, out = null, noiseBuf = null, listener = { x: 0, y: 0 }, focused = true;
  const last = {}, live = {};

  function ensure() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }
  for (const ev of ['keydown', 'pointerdown']) window.addEventListener(ev, () => { const c = ensure(); if (c && c.state === 'suspended') c.resume(); }, true);
  window.addEventListener('blur', () => { focused = false; }); window.addEventListener('focus', () => { focused = true; });
  const vol = (ui) => (focused || !S.get('muteBlur') ? 1 : 0) * (S.get('master') / 100) * (S.get(ui ? 'ui' : 'sfx') / 100);

  // ---- building blocks ----
  function env(g, t, a, peak, d, sustain = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d); }
  function chain(dest, pan) {
    if (pan == null || !ac.createStereoPanner) return dest;
    const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); return p;
  }
  // a pitched blip: wave, start/end freq, duration, volume
  function tone(dest, t, o) {
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'square'; osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.slide || o.dur));
    if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibAmt || 20; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + o.dur + 0.05); }
    env(g, t, o.a || 0.004, o.v, o.dur);
    osc.connect(g); g.connect(dest); osc.start(t); osc.stop(t + (o.a || 0.004) + o.dur + 0.05);
  }
  // filtered noise burst: filter type/freq sweep, duration, volume
  function noise(dest, t, o) {
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; src.playbackRate.value = o.rate || 1;
    f.type = o.filter || 'lowpass'; f.frequency.setValueAtTime(o.f0 || 3000, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur); f.Q.value = o.q || 0.8;
    env(g, t, o.a || 0.003, o.v, o.dur);
    src.connect(f); f.connect(g); g.connect(dest); src.start(t, Math.random() * 0.5); src.stop(t + (o.a || 0.003) + o.dur + 0.05);
  }
  const notes = (dest, t, list, o) => list.forEach((f, i) => tone(dest, t + i * (o.step || 0.07), { type: o.type || 'square', f0: f, dur: o.dur || 0.12, v: o.v || 0.12 }));
  const r = (a, b) => a + Math.random() * (b - a); // a little randomness so repeats don't sound robotic

  // ---- the sounds ----  each: (dest, t, opts) ; gap = min seconds between plays ; max = how many at once
  const SOUNDS = {
    // ship guns
    blaster:   { gap: 0.04, max: 4, f: (d, t) => { tone(d, t, { type: 'square', f0: r(880, 960), f1: 220, dur: 0.09, v: 0.07 }); noise(d, t, { f0: 5000, f1: 1500, dur: 0.04, v: 0.03 }); } },
    laser:     { gap: 0.03, max: 4, f: (d, t) => tone(d, t, { type: 'sawtooth', f0: r(1700, 1900), f1: 600, dur: 0.07, v: 0.045 }) },
    cannon:    { gap: 0.1, f: (d, t) => { tone(d, t, { type: 'square', f0: 180, f1: 50, dur: 0.22, v: 0.14 }); noise(d, t, { f0: 1800, f1: 200, dur: 0.25, v: 0.12 }); } },
    flak:      { gap: 0.1, f: (d, t) => { noise(d, t, { f0: 4000, f1: 600, dur: 0.18, v: 0.13 }); tone(d, t, { type: 'square', f0: 300, f1: 90, dur: 0.12, v: 0.06 }); } },
    rail:      { gap: 0.15, f: (d, t) => { tone(d, t, { type: 'sawtooth', f0: 220, f1: 2600, dur: 0.12, v: 0.06, slide: 0.1 }); tone(d, t + 0.1, { type: 'square', f0: 1400, f1: 120, dur: 0.3, v: 0.1 }); noise(d, t + 0.1, { filter: 'highpass', f0: 3000, dur: 0.2, v: 0.06 }); } },
    missile:   { gap: 0.08, f: (d, t) => { noise(d, t, { filter: 'bandpass', f0: 600, f1: 2400, dur: 0.45, v: 0.1, q: 2 }); tone(d, t, { type: 'triangle', f0: 200, f1: 500, dur: 0.3, v: 0.05 }); } },
    torpedo:   { gap: 0.2, f: (d, t) => { tone(d, t, { type: 'sine', f0: 90, f1: 45, dur: 0.6, v: 0.25 }); noise(d, t, { f0: 800, f1: 150, dur: 0.6, v: 0.12 }); } },
    mine:      { gap: 0.1, f: (d, t) => { tone(d, t, { type: 'square', f0: 520, dur: 0.05, v: 0.06 }); tone(d, t + 0.07, { type: 'square', f0: 390, dur: 0.06, v: 0.06 }); } },
    emp:       { gap: 0.3, f: (d, t) => { tone(d, t, { type: 'sawtooth', f0: 60, f1: 1200, dur: 0.5, v: 0.12, vib: 30, vibAmt: 200 }); noise(d, t, { filter: 'bandpass', f0: 1200, dur: 0.7, v: 0.12, q: 4 }); } },
    enemyShot: { gap: 0.06, max: 3, f: (d, t) => tone(d, t, { type: 'square', f0: r(500, 600), f1: 150, dur: 0.1, v: 0.05 }) },
    // impacts
    hit:       { gap: 0.03, max: 4, f: (d, t) => { noise(d, t, { f0: 2500, f1: 400, dur: 0.07, v: 0.09 }); tone(d, t, { type: 'square', f0: r(250, 300), f1: 120, dur: 0.05, v: 0.05 }); } },
    explode:   { gap: 0.05, max: 4, f: (d, t) => { noise(d, t, { f0: 2200, f1: 80, dur: 0.6, v: 0.3 }); tone(d, t, { type: 'sine', f0: 110, f1: 35, dur: 0.5, v: 0.25 }); } },
    bigBoom:   { gap: 0.2, f: (d, t) => { noise(d, t, { f0: 1500, f1: 40, dur: 1.6, v: 0.45 }); tone(d, t, { type: 'sine', f0: 70, f1: 25, dur: 1.4, v: 0.4 }); noise(d, t + 0.25, { f0: 900, f1: 60, dur: 1.0, v: 0.25 }); } },
    playerHit: { gap: 0.08, f: (d, t) => { tone(d, t, { type: 'square', f0: 160, f1: 60, dur: 0.2, v: 0.16 }); noise(d, t, { f0: 1200, f1: 200, dur: 0.2, v: 0.14 }); } },
    shieldHit: { gap: 0.08, f: (d, t) => { tone(d, t, { type: 'sine', f0: 900, f1: 500, dur: 0.18, v: 0.1, vib: 40, vibAmt: 60 }); noise(d, t, { filter: 'highpass', f0: 4000, dur: 0.08, v: 0.05 }); } },
    // pickups & rewards
    pickup:    { gap: 0.05, f: (d, t) => notes(d, t, [660, 990], { type: 'square', step: 0.06, dur: 0.08, v: 0.07 }) },
    coins:     { gap: 0.1, f: (d, t) => notes(d, t, [1320, 1760, 2093], { type: 'square', step: 0.05, dur: 0.09, v: 0.06 }) },
    levelUp:   { gap: 0.5, f: (d, t) => { notes(d, t, [523, 659, 784, 1047], { type: 'square', step: 0.09, dur: 0.16, v: 0.09 }); tone(d, t + 0.36, { type: 'triangle', f0: 1568, dur: 0.6, v: 0.08, vib: 7, vibAmt: 12 }); } },
    mission:   { gap: 0.4, f: (d, t) => notes(d, t, [784, 988, 1175, 1568], { type: 'triangle', step: 0.08, dur: 0.18, v: 0.11 }) },
    // ship systems
    scan:      { gap: 0.1, f: (d, t) => tone(d, t, { type: 'sine', f0: 1400, f1: 1500, dur: 0.12, v: 0.05 }) },
    scanDone:  { gap: 0.2, f: (d, t) => notes(d, t, [880, 1320], { type: 'sine', step: 0.08, dur: 0.15, v: 0.08 }) },
    warpCharge: { gap: 1, f: (d, t) => { tone(d, t, { type: 'sawtooth', f0: 80, f1: 900, dur: 2.2, v: 0.07, vib: 6, vibAmt: 15 }); } },
    warpJump:  { gap: 1, f: (d, t) => { noise(d, t, { filter: 'bandpass', f0: 300, f1: 6000, dur: 0.6, v: 0.25, q: 1.5 }); tone(d, t, { type: 'sine', f0: 200, f1: 1600, dur: 0.5, v: 0.12 }); } },
    slide:     { gap: 0.2, f: (d, t) => noise(d, t, { filter: 'bandpass', f0: 2500, f1: 600, dur: 0.28, v: 0.12, q: 1.2 }) },
    flip:      { gap: 0.3, f: (d, t) => { noise(d, t, { filter: 'bandpass', f0: 500, f1: 3000, dur: 0.5, v: 0.1, q: 1.5 }); tone(d, t, { type: 'sine', f0: 300, f1: 900, dur: 0.5, v: 0.06, vib: 10, vibAmt: 40 }); } },
    orbit:     { gap: 0.5, f: (d, t) => notes(d, t, [440, 660], { type: 'sine', step: 0.1, dur: 0.25, v: 0.06 }) },
    descend:   { gap: 1, f: (d, t) => { noise(d, t, { f0: 400, f1: 2500, dur: 2.2, v: 0.08 }); tone(d, t, { type: 'sine', f0: 140, f1: 60, dur: 2.2, v: 0.08 }); } },
    alarm:     { gap: 1, f: (d, t) => { for (let i = 0; i < 3; i++) tone(d, t + i * 0.32, { type: 'sawtooth', f0: 520, f1: 380, dur: 0.26, v: 0.08 }); } },
    // surface
    pew:       { gap: 0.04, max: 4, f: (d, t) => tone(d, t, { type: 'square', f0: r(1100, 1250), f1: 300, dur: 0.07, v: 0.06 }) },
    shotgun:   { gap: 0.08, f: (d, t) => { noise(d, t, { f0: 3500, f1: 500, dur: 0.15, v: 0.14 }); tone(d, t, { type: 'square', f0: 220, f1: 80, dur: 0.08, v: 0.06 }); } },
    sniper:    { gap: 0.1, f: (d, t) => { tone(d, t, { type: 'square', f0: 1800, f1: 200, dur: 0.18, v: 0.09 }); noise(d, t, { filter: 'highpass', f0: 2500, dur: 0.12, v: 0.08 }); } },
    lob:       { gap: 0.1, f: (d, t) => tone(d, t, { type: 'triangle', f0: 200, f1: 420, dur: 0.15, v: 0.1 }) },
    alienHit:  { gap: 0.04, max: 4, f: (d, t) => { tone(d, t, { type: 'triangle', f0: r(300, 380), f1: 150, dur: 0.08, v: 0.08 }); noise(d, t, { f0: 1500, dur: 0.05, v: 0.05 }); } },
    alienDie:  { gap: 0.05, max: 3, f: (d, t) => { tone(d, t, { type: 'sawtooth', f0: r(420, 520), f1: 70, dur: 0.35, v: 0.09, vib: 18, vibAmt: 40 }); noise(d, t, { f0: 1200, f1: 200, dur: 0.3, v: 0.08 }); } },
    alienSpit: { gap: 0.06, max: 3, f: (d, t) => noise(d, t, { filter: 'bandpass', f0: 1800, f1: 700, dur: 0.12, v: 0.08, q: 3 }) },
    pilotHurt: { gap: 0.15, f: (d, t) => tone(d, t, { type: 'square', f0: 300, f1: 140, dur: 0.15, v: 0.1 }) },
    dig:       { gap: 0.12, f: (d, t) => noise(d, t, { filter: 'bandpass', f0: r(900, 1300), dur: 0.06, v: 0.06, q: 2 }) },
    harvest:   { gap: 0.05, f: (d, t) => notes(d, t, [880, 1320], { type: 'triangle', step: 0.05, dur: 0.07, v: 0.07 }) },
    zap:       { gap: 0.1, f: (d, t) => tone(d, t, { type: 'sawtooth', f0: 2400, f1: 300, dur: 0.12, v: 0.06, vib: 60, vibAmt: 400 }) },
    bark:      { gap: 0.4, f: (d, t) => { tone(d, t, { type: 'square', f0: 700, f1: 450, dur: 0.07, v: 0.06 }); tone(d, t + 0.1, { type: 'square', f0: 750, f1: 480, dur: 0.07, v: 0.06 }); } },
    // interface
    click:     { ui: true, gap: 0.03, f: (d, t) => tone(d, t, { type: 'square', f0: 1200, dur: 0.025, v: 0.04 }) },
    buy:       { ui: true, gap: 0.08, f: (d, t) => notes(d, t, [1047, 1568], { type: 'square', step: 0.06, dur: 0.08, v: 0.06 }) },
    error:     { ui: true, gap: 0.15, f: (d, t) => { tone(d, t, { type: 'square', f0: 220, dur: 0.09, v: 0.06 }); tone(d, t + 0.1, { type: 'square', f0: 165, dur: 0.12, v: 0.06 }); } },
    open:      { ui: true, gap: 0.1, f: (d, t) => tone(d, t, { type: 'sine', f0: 500, f1: 900, dur: 0.1, v: 0.06 }) },
    close:     { ui: true, gap: 0.1, f: (d, t) => tone(d, t, { type: 'sine', f0: 900, f1: 500, dur: 0.1, v: 0.06 }) },
  };

  function play(name, at, opts) {
    const s = SOUNDS[name]; if (!s || !ensure() || ac.state !== 'running') return;
    let v = vol(s.ui); if (v <= 0) return;
    const now = ac.currentTime;
    if (now - (last[name] || -9) < (s.gap || 0.02)) return;
    live[name] = (live[name] || []).filter((e) => e > now);
    if (live[name].length >= (s.max || 2)) return;
    let pan = null;
    if (at && isFinite(at.x)) { // distance falloff + stereo pan
      const dx = at.x - listener.x, dy = at.y - listener.y, d = Math.hypot(dx, dy);
      if (d > 2600) return;
      v *= 1 / (1 + d / 500); pan = dx / 900;
    }
    v *= (opts && opts.vol) || 1;
    last[name] = now; live[name].push(now + 0.25);
    const g = ac.createGain(); g.gain.value = v; g.connect(out);
    s.f(chain(g, pan), now + 0.005, opts || {});
  }
  window.Sfx = { play, setListener(x, y) { listener.x = x; listener.y = y; }, SOUNDS };
})();
