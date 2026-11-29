// music.js — background music. Loops the soundtrack; volume comes from Settings → Audio (Master × Music).
// Two tracks: 'main' (exploring) and 'boss' (planet boss battles), crossfaded by Music.setTrack().
// Browsers only allow sound after the player clicks or presses a key, so it starts on the first input.
(function () {
  'use strict';
  const S = window.Settings;
  const ogg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
  const FILES = { main: 'Drifting_Through_the_Nebula', boss: 'Event_Horizon' };
  const tracks = {}, mix = { main: 1, boss: 0 };
  for (const k in FILES) { const a = new Audio(); a.src = `assets/music/${FILES[k]}.${ogg}`; a.loop = true; a.preload = k === 'main' ? 'auto' : 'metadata'; tracks[k] = a; }
  let cur = 'main', started = false, focused = true, fade = 0, fading = false;

  const target = () => (S.get('master') / 100) * (S.get('music') / 100) * (focused || !S.get('muteBlur') ? 1 : 0);
  function apply() {
    const v = target();
    for (const k in tracks) {
      const a = tracks[k], m = mix[k];
      a.volume = Math.max(0, Math.min(1, v * fade * m));
      if (!started) continue;
      if (v > 0 && m > 0 && a.paused) a.play().catch(() => {});
      if ((v === 0 || m === 0) && !a.paused) a.pause();
    }
  }
  // fade the mix toward the current track (~1.5 s)
  function crossfade() {
    if (fading) return; fading = true;
    let last = performance.now();
    const step = (now) => {
      const d = (now - last) / 1500; last = now;
      let done = true;
      for (const k in mix) { const want = k === cur ? 1 : 0; mix[k] += Math.sign(want - mix[k]) * Math.min(Math.abs(want - mix[k]), d); if (mix[k] !== want) done = false; }
      apply();
      if (done) fading = false; else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function setTrack(name) {
    if (!tracks[name] || name === cur) return;
    cur = name;
    if (name !== 'main') tracks[name].currentTime = 0; // battle music starts from the top
    crossfade();
  }
  function start() {
    if (started) return;
    started = true;
    tracks[cur].play().then(() => {
      const t0 = performance.now(); // gentle fade-in
      const step = () => { fade = Math.min(1, (performance.now() - t0) / 3000); apply(); if (fade < 1) requestAnimationFrame(step); };
      step();
    }).catch(() => { started = false; }); // not allowed yet: try again on the next input
  }
  for (const ev of ['keydown', 'pointerdown']) window.addEventListener(ev, start, true);
  window.addEventListener('blur', () => { focused = false; apply(); });
  window.addEventListener('focus', () => { focused = true; apply(); });
  window.addEventListener('settings-changed', apply);
  window.Music = { get audio() { return tracks[cur]; }, tracks, apply, start, setTrack, get track() { return cur; } };
})();
