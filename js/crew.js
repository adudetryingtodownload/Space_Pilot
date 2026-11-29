// crew.js — code-drawn astronaut suits and pet companions (no image files).
// Drawn as pixel art into small buffers, then scaled up. Used by the surface (your pilot + pet),
// the New Game screen and the Pilot Record (K) wardrobe. Any <canvas data-crew="suit|pet" data-k=".." data-c="..">
// on the page animates itself (data-state = idle | walk | shoot | hurt | act).
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hsl(h, s, l, a = 255) {
    h = (((h % 360) + 360) % 360) / 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255), a];
  }
  const ramp = (h, s, l) => [hsl(h + 8, s, l - 0.2), hsl(h, s, l), hsl(h - 6, s * 0.95, l + 0.13), hsl(h - 12, s * 0.6, l + 0.26)];
  const A = (c, a) => [c[0], c[1], c[2], a];
  function shade(R, nx, ny, bias = 0) { const l = -nx * 0.55 - ny * 0.8 + bias; return l > 0.62 ? R[3] : l > 0.12 ? R[2] : l > -0.45 ? R[1] : R[0]; }

  // ---- tiny pixel buffer ----
  class Buf {
    constructor(w, h) { this.w = w; this.h = h; this.p = new Array(w * h).fill(null); this.img = null; }
    clear() { this.p.fill(null); }
    set(x, y, c) { x = Math.round(x); y = Math.round(y); if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.p[y * this.w + x] = c; }
    get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.p[y * this.w + x]; }
    ellipse(cx, cy, rx, ry, col, clip) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1 && (!clip || clip(nx, ny))) this.set(x, y, typeof col === 'function' ? col(nx, ny, x, y) : col);
      }
    }
    rect(x, y, w, h, col) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof col === 'function' ? col(i / Math.max(1, w - 1), j / Math.max(1, h - 1)) : col); }
    line(x0, y0, x1, y1, c, th = 1) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        if (th <= 1) this.set(x, y, c); else for (let a = 0; a < th; a++) for (let b = 0; b < th; b++) this.set(x - th / 2 + a + 0.5, y - th / 2 + b + 0.5, c);
      }
    }
    glow(cx, cy, r, c) { this.ellipse(cx, cy, r, r, (nx, ny, x, y) => (this.get(x, y) ? null : A(c, Math.round(c[3] * (1 - Math.hypot(nx, ny)))))); }
    outline(c) {
      const add = [], solid = (q) => q && q[3] === 255;
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (solid(this.get(x + 1, y)) || solid(this.get(x - 1, y)) || solid(this.get(x, y + 1)) || solid(this.get(x, y - 1))) add.push([x, y]);
      }
      for (const [x, y] of add) this.set(x, y, c);
    }
    blit(ctx, flash) {
      if (!this.img) this.img = ctx.createImageData(this.w, this.h);
      const d = this.img.data; d.fill(0);
      for (let i = 0; i < this.p.length; i++) {
        const c = this.p[i]; if (!c) continue; const o = i * 4;
        if (flash) { d[o] = 255; d[o + 1] = 235; d[o + 2] = 235; } else { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; }
        d[o + 3] = c[3];
      }
      ctx.putImageData(this.img, 0, 0);
    }
  }

  const COLORS = [
    { name: 'Snow', h: 215, s: 0.1, l: 0.8 }, { name: 'Ember', h: 22, s: 0.85, l: 0.55 }, { name: 'Crimson', h: 355, s: 0.7, l: 0.5 },
    { name: 'Teal', h: 178, s: 0.6, l: 0.45 }, { name: 'Violet', h: 268, s: 0.55, l: 0.55 }, { name: 'Lime', h: 95, s: 0.6, l: 0.5 },
    { name: 'Gold', h: 44, s: 0.8, l: 0.55 }, { name: 'Shadow', h: 228, s: 0.18, l: 0.3 },
  ];
  const BLACK = [10, 10, 20, 255], WHITE = [245, 248, 255, 255], GUN = ramp(220, 0.12, 0.42), OUTLINE = [14, 12, 26, 255];
  const G = 45, CX = 18; // astronaut buffer: feet at y=45, body centered at x=18, facing right

  // ---------- shared rig ----------
  function pose(st, heavy) {
    const ph = st.t * (heavy ? 9 : 12), move = !!st.moving;
    return { ph, move, bob: move ? -Math.abs(Math.sin(ph)) * (heavy ? 1.2 : 1) : Math.sin(st.t * 2) * 0.35 };
  }
  function legs(b, cx, hip, len, P, cB, cF, boot, th) {
    for (const [off, c, dx] of [[Math.PI, cB, -1.4], [0, cF, 1.4]]) {
      const a = P.move ? Math.sin(P.ph + off) : 0, lift = P.move ? Math.max(0, Math.cos(P.ph + off)) * 2.2 : 0;
      const hx = cx + dx * 0.6, fx = cx + dx + a * len * 0.5, fy = G - lift;
      const kx = (hx + fx) / 2 + 1.1, ky = (hip + fy) / 2 - lift * 0.4;
      b.line(hx, hip, kx, ky, c, th); b.line(kx, ky, fx, fy - 1, c, th);
      b.rect(Math.round(fx - 1.5), Math.round(fy - 2), th + 2, 2, boot);
    }
  }
  // returns the muzzle point. aim: radians (right-facing; negative = up). sinceShot: seconds since last shot
  function gunArm(b, sx, sy, aim, len, cArm, sinceShot, opts = {}) {
    const recoil = sinceShot < 0.12 ? 1.6 * (1 - sinceShot / 0.12) : 0, ca = Math.cos(aim), sa = Math.sin(aim);
    const ex = sx + ca * (len - recoil), ey = sy + sa * (len - recoil);
    b.line(sx, sy, ex, ey, cArm, opts.th || 2);
    const gl = opts.gunLen || 5, gx = ex + ca * gl, gy = ey + sa * gl, gc = opts.gun || GUN;
    b.line(ex - ca, ey - sa, gx, gy, gc[1], opts.gunTh || 2);
    b.set(ex - sa * 1.5, ey + ca * 1.5, gc[0]); // grip
    if (opts.tip) b.set(gx + ca, gy + sa, opts.tip);
    if (sinceShot < 0.07) { const f = [255, 245, 170, 255], o = [255, 170, 60, 255]; b.set(gx + ca * 2, gy + sa * 2, f); b.set(gx + ca * 3, gy + sa * 3, WHITE); b.set(gx + ca * 2 - sa, gy + sa * 2 + ca, o); b.set(gx + ca * 2 + sa, gy + sa * 2 - ca, o); }
    return { x: gx, y: gy };
  }
  function backArm(b, sx, sy, aim, c) { // support hand reaches toward the gun
    const ca = Math.cos(aim), sa = Math.sin(aim);
    b.line(sx, sy, sx + 3 + ca * 4, sy + 1 + sa * 4, c, 2);
  }
  const clampAim = (a) => clamp(a == null ? 0.25 : a, -1.35, 1.35);

  // ---------- suits ----------
  const SUITS = {
    pathfinder: {
      name: 'Pathfinder', color: 0, blurb: 'The classic explorer: white hardsuit, gold visor, a blinking beacon on the life-support pack.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), O = ramp(24, 0.85, 0.55), V = ramp(42, 0.9, 0.55), P = pose(st);
        const hip = G - 8 + P.bob, top = hip - 9, aim = clampAim(st.aim);
        b.rect(CX - 7, top + 1, 4, 8, (u, v) => (v < 0.15 ? S[2] : u < 0.4 ? S[0] : S[1])); // life-support pack
        b.line(CX - 6, top + 1, CX - 6, top - 3, S[0]); b.set(CX - 6, top - 4, st.t % 1.2 < 0.6 ? [255, 70, 70, 255] : [120, 30, 30, 255]);
        backArm(b, CX - 1, top + 2, aim, S[0]);
        legs(b, CX, hip, 8, P, S[0], S[1], O[0], 2);
        b.ellipse(CX, hip - 4.5, 4, 5.2, (nx, ny) => shade(S, nx, ny));
        for (let x = -3; x <= 3; x++) b.set(CX + x, hip - 1, O[1]);
        b.set(CX + 1, hip - 6, st.t % 0.8 < 0.4 ? [90, 255, 140, 255] : [40, 120, 70, 255]); b.set(CX + 2, hip - 6, O[2]);
        const hx = CX + 1, hy = top - 4.5;
        b.ellipse(hx, hy, 5.2, 5, (nx, ny) => shade(S, nx, ny));
        b.ellipse(hx + 1.8, hy + 0.3, 3.3, 2.8, (nx, ny) => shade(V, nx, ny, 0.1));
        const g = (st.t * 0.6) % 2; if (g < 0.5) { const k = Math.round(g * 12) - 3; b.set(hx + 1 + k * 0.5, hy - 1 + k * 0.3, WHITE); b.set(hx + 1.5 + k * 0.5, hy - 1.5 + k * 0.3, WHITE); }
        b.set(hx + 0.5, hy - 1.5, V[3]);
        return gunArm(b, CX + 1, top + 2, aim, 5, S[1], st.since);
      },
    },
    ranger: {
      name: 'Void Ranger', color: 7, blurb: 'Matte armor, a glowing T-visor, and a scarf that streams behind you when you run.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), R = ramp(355, 0.75, 0.5), V = [120, 240, 255, 255], P = pose(st);
        const hip = G - 8 + P.bob, top = hip - 9, aim = clampAim(st.aim);
        // scarf: flows back and down, whips in the wind when moving
        let px = CX - 1, py = top + 1;
        const len = P.move ? 11 : 8;
        for (let k = 1; k <= len; k++) {
          const x = CX - 1 - k * (P.move ? 1 : 0.55), y = top + 1 + k * (P.move ? 0.25 : 0.85) + Math.sin(st.t * (P.move ? 14 : 4) - k * 0.7) * (k / len) * 1.6;
          b.line(px, py, x, y, k % 3 === 0 ? R[0] : R[1], k < 4 ? 2 : 1); px = x; py = y;
        }
        backArm(b, CX - 1, top + 2, aim, S[0]);
        legs(b, CX, hip, 8, P, S[0], S[1], S[0], 2);
        b.ellipse(CX, hip - 4.5, 4.2, 5.2, (nx, ny) => shade(S, nx, ny));
        b.ellipse(CX - 1.5, top + 1.5, 3, 2.2, (nx, ny) => shade(S, nx, ny, 0.3)); // pauldron
        b.line(CX - 3, hip - 2, CX + 3, hip - 6, R[1]); // sash
        const hx = CX + 1, hy = top - 4.5;
        b.ellipse(hx, hy, 4.8, 5, (nx, ny) => shade(S, nx, ny, -0.1));
        const pulse = 0.75 + 0.25 * Math.sin(st.t * 5);
        const vc = [Math.round(V[0] * pulse), Math.round(V[1] * pulse), V[2], 255];
        for (let x = 0; x <= 4; x++) b.set(hx + x, hy - 0.5, vc); for (let y = 0; y <= 3; y++) b.set(hx + 2, hy - 0.5 + y, vc);
        b.glow(hx + 3, hy, 4, A(V, 70));
        return gunArm(b, CX + 1, top + 2, aim, 5, S[1], st.since, { tip: V });
      },
    },
    diver: {
      name: 'Star Diver', color: 3, blurb: 'A sleek bodysuit, a glass fishbowl helmet (that\'s you inside, blinking) and a sputtering jetpack.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), N = ramp(C.h + 160, 0.9, 0.6), skin = ramp(25, 0.55, 0.62), hair = ramp(20 + C.h * 0.2, 0.5, 0.3), P = pose(st);
        const hip = G - 8 + P.bob, top = hip - 9, aim = clampAim(st.aim);
        b.rect(CX - 7, top + 1, 3, 7, (u, v) => (u < 0.5 ? GUN[0] : GUN[1])); b.rect(CX - 5, top + 2, 2, 6, GUN[2]); // jetpack
        if (P.move || st.t % 0.3 < 0.1) for (let i = 0; i < 3; i++) b.set(CX - 6 + (i % 2), top + 9 + i + (Math.floor(st.t * 30) % 2), i ? [255, 140, 40, 255] : [255, 240, 150, 255]);
        backArm(b, CX - 1, top + 2, aim, S[0]);
        legs(b, CX, hip, 8, P, S[0], S[1], N[0], 2);
        b.ellipse(CX, hip - 4.5, 3.6, 5, (nx, ny) => (Math.abs(nx - 0.2) < 0.16 ? N[2] : shade(S, nx, ny)));
        b.rect(CX - 3, hip - 10, 7, 1, N[1]); // collar ring
        const hx = CX + 1, hy = top - 4.5;
        b.ellipse(hx + 0.5, hy + 0.5, 3, 3, (nx, ny) => shade(skin, nx, ny)); // face
        b.ellipse(hx - 0.5, hy - 1.8, 2.6, 1.4, hair[1]);
        const blink = st.t % 3.5 < 0.12;
        if (blink) { b.set(hx + 1, hy + 0.5, skin[0]); b.set(hx + 2.5, hy + 0.5, skin[0]); } else { b.set(hx + 1, hy, BLACK); b.set(hx + 2.5, hy, BLACK); }
        if (st.hurt > 0) { b.set(hx + 1.5, hy + 2, BLACK); b.set(hx + 2, hy + 2, BLACK); } else b.set(hx + 2, hy + 2, skin[0]);
        b.ellipse(hx, hy, 5.6, 5.6, (nx, ny) => (b.get(Math.round(hx + nx * 5.6), Math.round(hy + ny * 5.6)) ? null : [170, 225, 255, 70]));
        for (let a = -2.6; a < -1.0; a += 0.22) b.set(hx + Math.cos(a) * 4.5, hy + Math.sin(a) * 4.5, [235, 250, 255, 220]); // glass shine
        for (let a = 0; a < 6.28; a += 0.2) b.set(hx + Math.cos(a) * 5.6, hy + Math.sin(a) * 5.6, [200, 235, 255, 255]);
        b.line(hx - 1, hy - 5.6, hx - 2, hy - 9, S[0]); b.set(hx - 2, hy - 10, N[2]); // antenna
        return gunArm(b, CX + 1, top + 2, aim, 5, S[1], st.since, { tip: N[3] });
      },
    },
    ironclad: {
      name: 'Ironclad', color: 1, heavy: true, blurb: 'Walking power armor. Huge shoulders, a scanning red slit visor and a stomping gait.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), M = ramp(220, 0.1, 0.35), P = pose(st, true), red = [255, 60, 50, 255];
        const hip = G - 7 + P.bob, top = hip - 11, aim = clampAim(st.aim);
        b.rect(CX - 9, top + 2, 4, 8, (u) => (u < 0.5 ? M[0] : M[1])); // power pack
        for (let i = 0; i < 2; i++) b.set(CX - 8 + i * 2, top + 4, st.t % 0.5 < 0.25 ? [255, 190, 60, 255] : M[2]);
        backArm(b, CX - 2, top + 3, aim, M[1]);
        legs(b, CX, hip, 7, P, M[0], M[1], S[0], 3);
        if (P.move && Math.abs(Math.sin(P.ph)) < 0.12) for (let i = 0; i < 4; i++) b.set(CX - 4 + i * 3, G - (i % 2), [190, 180, 160, 200]); // stomp dust
        b.ellipse(CX, hip - 5.5, 6.2, 6.4, (nx, ny) => shade(S, nx, ny));
        b.rect(CX - 3, hip - 6, 6, 2, M[1]); b.set(CX, hip - 5, [255, 200, 80, 255]);
        b.ellipse(CX - 3, top + 1.5, 4, 2.8, (nx, ny) => shade(S, nx, ny, 0.35)); b.ellipse(CX + 4, top + 1.5, 3, 2.5, (nx, ny) => shade(S, nx, ny, 0.2));
        const hx = CX + 1, hy = top - 2.5;
        b.ellipse(hx, hy, 3.8, 3.4, (nx, ny) => shade(M, nx, ny, 0.1));
        for (let x = -1; x <= 3; x++) b.set(hx + x, hy, [120, 20, 20, 255]);
        b.set(hx - 1 + Math.round((Math.sin(st.t * 3) + 1) * 2), hy, red); b.glow(hx + 1, hy, 3, A(red, 60));
        return gunArm(b, CX + 2, top + 3, aim, 5, S[1], st.since, { th: 3, gunLen: 7, gunTh: 3 });
      },
    },
    mystic: {
      name: 'Nebula Mystic', color: 4, blurb: 'Hooded star-robes, eyes glowing out of the dark, and two little moons that orbit you.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), Gl = ramp(C.h + 150, 0.9, 0.65), P = pose(st);
        const hip = G - 8 + P.bob, top = hip - 9, aim = clampAim(st.aim);
        const orb = (front) => { for (let i = 0; i < 2; i++) { const a = st.t * 2 + i * Math.PI, z = Math.sin(a); if ((z > 0) !== front) continue; const x = CX + Math.cos(a) * 9, y = top + 3 + z * 2 + Math.sin(st.t * 3 + i) * 1.5; b.glow(x, y, 3, A(Gl[2], 120)); b.ellipse(x, y, 1.3, 1.3, Gl[3]); } };
        orb(false);
        backArm(b, CX - 1, top + 2, aim, S[0]);
        // robe: flares out to the ground, the hem sways; feet peek out when walking
        const sw = P.move ? Math.sin(P.ph) * 1.5 : Math.sin(st.t * 2) * 0.5;
        for (let y = top + 2; y <= G - 1; y++) {
          const u = (y - top - 2) / (G - 1 - top - 2), half = 3 + u * 3.5, off = sw * u;
          for (let x = -half; x <= half; x++) b.set(CX + x + off, y, Math.abs(x) > half - 1 ? S[0] : (y + Math.round(x)) % 7 === 0 ? Gl[1] : x < -1 ? S[1] : S[2]);
        }
        if (P.move) { b.set(CX - 2 + Math.sin(P.ph) * 2, G, S[0]); b.set(CX + 2 - Math.sin(P.ph) * 2, G, S[0]); }
        const rp = 0.6 + 0.4 * Math.sin(st.t * 3), rune = [Math.round(Gl[3][0] * rp), Math.round(Gl[3][1] * rp), Gl[3][2], 255];
        b.set(CX, top + 5, rune); b.set(CX - 1, top + 6, rune); b.set(CX + 1, top + 6, rune); b.set(CX, top + 7, rune);
        const hx = CX + 1, hy = top - 4;
        b.ellipse(hx - 0.5, hy, 5, 5.2, (nx, ny) => shade(S, nx, ny)); b.line(hx - 4, hy - 3, hx - 7, hy + 1, S[0], 2); // hood + tip
        b.ellipse(hx + 1.5, hy + 0.8, 2.8, 3, BLACK);
        const eg = st.hurt > 0 ? [255, 80, 80, 255] : Gl[3]; b.set(hx + 1, hy + 0.5, eg); b.set(hx + 3, hy + 0.5, eg);
        orb(true);
        return gunArm(b, CX + 1, top + 2, aim, 5, S[1], st.since, { gun: ramp(30, 0.4, 0.4), tip: Gl[3] });
      },
    },
    unit7: {
      name: 'Unit-7', color: 5, blurb: 'A cheerful robot explorer. Its screen-face reacts: happy, focused when firing, dizzy when hit.',
      draw(b, C, st) {
        const S = ramp(C.h, C.s, C.l), M = ramp(220, 0.1, 0.55), P = pose(st);
        const hip = G - 8 + P.bob, top = hip - 8, aim = clampAim(st.aim);
        backArm(b, CX - 1, top + 2, aim, M[0]);
        legs(b, CX, hip, 8, P, M[0], M[1], S[0], 1);
        b.rect(CX - 4, hip - 8, 8, 8, (u, v) => (v < 0.15 ? S[2] : u < 0.2 ? S[0] : S[1]));
        b.rect(CX - 2, hip - 6, 3, 3, M[2]); b.set(CX - 1, hip - 5, st.t % 1 < 0.5 ? [255, 220, 80, 255] : M[1]);
        const hx = CX - 4, hy = top - 10;
        b.rect(hx, hy, 11, 9, (u, v) => (v < 0.12 || u > 0.92 ? S[0] : u < 0.08 || v > 0.9 ? S[1] : S[2]));
        b.rect(hx + 1, hy + 1, 9, 7, [12, 30, 40, 255]);
        const g = [110, 255, 200, 255], fy = hy + 3, e1 = hx + 3, e2 = hx + 7;
        if (st.hurt > 0) { for (const e of [e1, e2]) { b.set(e - 1, fy - 1, g); b.set(e + 1, fy + 1, g); b.set(e + 1, fy - 1, g); b.set(e - 1, fy + 1, g); b.set(e, fy, g); } }
        else if (st.since < 0.4) { b.set(e1 - 1, fy - 1, g); b.set(e1, fy, g); b.set(e1 - 1, fy + 1, g); b.set(e2 + 1, fy - 1, g); b.set(e2, fy, g); b.set(e2 + 1, fy + 1, g); }
        else if (st.t % 4 < 0.15) { b.set(e1, fy, g); b.set(e1 + 1, fy, g); b.set(e2, fy, g); b.set(e2 - 1, fy, g); }
        else if (P.move) { for (const e of [e1, e2]) { b.set(e - 1, fy + 1, g); b.set(e, fy, g); b.set(e + 1, fy + 1, g); } }
        else { b.rect(e1, fy - 1, 1, 2, g); b.rect(e2, fy - 1, 1, 2, g); b.set(e1 + 1, fy + 3, g); b.set(e1 + 2, fy + 3, g); b.set(e2 - 1, fy + 3, g); }
        b.line(hx + 5, hy, hx + 5, hy - 3, M[0]); b.ellipse(hx + 5, hy - 4, 1.2, 1.2, st.t % 0.6 < 0.3 ? [255, 90, 90, 255] : S[3]);
        return gunArm(b, CX + 1, top + 2, aim, 5, M[1], st.since);
      },
    },
  };

  // ---------- pets (buffer 26x24, ground y=22, center x=12, facing right) ----------
  const PG = 22, PX = 12;
  function trot(b, P, x, y, len, c1, c2, n = 2, gap = 6, th = 2) {
    for (let i = 0; i < n; i++) for (const [off, c, dx] of [[0, c2, 0.8], [Math.PI, c1, -0.8]]) {
      const a = P.move ? Math.sin(P.ph + off + i * Math.PI) : 0, lift = P.move ? Math.max(0, Math.cos(P.ph + off + i * Math.PI)) * 1.5 : 0;
      const lx = x - i * gap + dx;
      b.line(lx, y, lx + a * 1.5, PG - lift, c, th);
    }
  }
  const PETS = {
    pup: {
      name: 'Robo-Pup', perk: 'Digger', perkDesc: 'Helps you dig: harvesting is 30% faster.', colors: [[30, 0.8, 0.55], [205, 0.5, 0.55], [0, 0, 0.75]],
      draw(b, c, st) {
        const S = ramp(...c), M = ramp(220, 0.1, 0.4), P = { ph: st.t * 14, move: st.moving }, bob = P.move ? -Math.abs(Math.sin(P.ph)) : 0;
        const by = 17 + bob, act = st.act > 0;
        const wag = Math.sin(st.t * (act ? 30 : 12)) * 2;
        b.line(PX - 6, by - 1, PX - 9, by - 4 + wag, S[0]); b.set(PX - 9, by - 5 + wag, [255, 200, 80, 255]);
        trot(b, P, PX + 3, by + 2, 5, M[0], M[1]);
        b.ellipse(PX, by, 6, 3.4, (nx, ny) => shade(S, nx, ny));
        b.rect(PX - 2, by - 1, 3, 2, M[2]);
        const hx = PX + 6, hy = by - 4 + (act ? -1 : 0);
        b.ellipse(hx, hy, 3.6, 3.2, (nx, ny) => shade(S, nx, ny)); b.rect(hx + 2, hy + 0.5, 3, 2, S[1]); // snout
        b.line(hx - 1, hy - 3, hx - 2, hy - 6, M[0]); b.set(hx - 2, hy - 7, [255, 80, 80, 255]); b.line(hx + 1, hy - 3, hx + 1, hy - 6, M[0]); b.set(hx + 1, hy - 7, [80, 200, 255, 255]);
        const eye = st.t % 3 < 0.15 ? M[1] : [120, 240, 255, 255]; b.set(hx + 1, hy - 0.5, eye);
        if (act) { b.set(hx + 5, hy - 2, WHITE); b.set(hx + 6, hy - 3, WHITE); b.set(hx + 6, hy - 1, WHITE); } // bark!
        b.rect(hx - 2, hy + 2, 2, 1, [255, 70, 70, 255]); // collar
      },
    },
    orbie: {
      name: 'Orbie', perk: 'Guardian', perkDesc: 'Hovers at your side and zaps hostiles that get close.', float: true, colors: [[200, 0.8, 0.6], [140, 0.7, 0.5], [320, 0.7, 0.6]],
      draw(b, c, st) {
        const S = ramp(...c), M = ramp(220, 0.12, 0.6), cy = 10 + Math.sin(st.t * 3) * 1.5 + (st.moving ? -1 : 0), cx = PX + (st.moving ? 1 : 0);
        const ringF = (front) => { for (let a = 0; a < 6.28; a += 0.22) { const z = Math.sin(a + st.t * 2); if ((z > 0) !== front) continue; b.set(cx + Math.cos(a + st.t * 2) * 8, cy + z * 2, front ? S[2] : S[0]); } };
        ringF(false);
        b.glow(cx, cy + 6, 3, [120, 220, 255, 150]);
        b.ellipse(cx, cy, 4.6, 4.6, (nx, ny) => shade(M, nx, ny));
        const look = st.act > 0 ? 2 : Math.sin(st.t * 0.7) * 1.2;
        b.ellipse(cx + 1 + look * 0.5, cy, 2.2, 2.2, S[1]); b.set(cx + 1.5 + look * 0.6, cy, BLACK); b.set(cx + 0.5 + look * 0.4, cy - 1, WHITE);
        ringF(true);
        if (st.act > 0) b.glow(cx + 3, cy, 4, [150, 240, 255, 180]);
      },
    },
    comet: {
      name: 'Comet the Space Cat', perk: 'Lucky', perkDesc: '1 in 5 harvests gives you an extra unit.', colors: [[30, 0.75, 0.55], [0, 0, 0.3], [0, 0, 0.85]],
      draw(b, c, st) {
        const S = ramp(...c), P = { ph: st.t * 13, move: st.moving }, bob = P.move ? -Math.abs(Math.sin(P.ph)) * 0.8 : 0, by = 18 + bob;
        let tx = PX - 5, ty = by - 1;
        for (let k = 1; k <= 7; k++) { const x = PX - 5 - k * 0.6, y = by - 1 - k * 0.9 + Math.sin(st.t * 4 - k * 0.6) * k * 0.25; b.line(tx, ty, x, y, k > 5 ? S[3] : S[1], 1); tx = x; ty = y; }
        trot(b, P, PX + 3, by + 2, 4, S[0], S[1], 2, 5);
        b.ellipse(PX, by, 5, 2.8, (nx, ny) => (ny < -0.2 && Math.round(nx * 6) % 2 ? S[0] : shade(S, nx, ny)));
        const hx = PX + 5, hy = by - 4;
        b.ellipse(hx, hy, 3.2, 2.8, (nx, ny) => shade(S, nx, ny));
        b.line(hx - 2, hy - 2, hx - 2, hy - 4.5, S[1]); b.line(hx + 1, hy - 2, hx + 1.5, hy - 4.5, S[1]); b.set(hx - 2, hy - 5, S[0]); b.set(hx + 1.5, hy - 5, S[0]);
        const sleepy = st.act > 0;
        if (sleepy) { b.set(hx, hy, BLACK); b.set(hx + 1, hy, BLACK); b.set(hx + 2, hy, BLACK); } else { b.set(hx + 0.5, hy - 0.5, [120, 255, 140, 255]); b.set(hx + 2, hy - 0.5, [120, 255, 140, 255]); }
        b.set(hx + 2.5, hy + 1, [255, 150, 170, 255]);
        b.ellipse(hx, hy - 0.5, 5, 5, (nx, ny, x, y) => (b.get(x, y) ? null : [170, 225, 255, 55])); // bubble helmet
        for (let a = 0; a < 6.28; a += 0.25) b.set(hx + Math.cos(a) * 5, hy - 0.5 + Math.sin(a) * 5, [210, 240, 255, 230]);
        b.set(hx - 2, hy - 3.5, WHITE);
      },
    },
    goober: {
      name: 'Goober', perk: 'Medic', perkDesc: 'Slowly heals you whenever you haven\'t been hurt for a few seconds.', colors: [[110, 0.7, 0.55], [190, 0.75, 0.55], [290, 0.6, 0.6]],
      draw(b, c, st) {
        const S = ramp(...c), hop = st.moving ? Math.abs(Math.sin(st.t * 8)) : Math.max(0, Math.sin(st.t * 2.5)) * 0.25;
        const sq = st.act > 0 ? 1.25 : 1 + (1 - hop) * 0.15, rx = 6 * sq, ry = 5 / sq, cy = PG - ry - hop * 5;
        b.ellipse(PX, cy, rx, ry, (nx, ny) => (ny > 0.55 ? S[0] : shade(S, nx, ny)), (nx, ny) => ny > -1 + Math.abs(Math.sin(nx * 3 + st.t * 4)) * 0.05);
        b.set(PX - 2, cy - ry * 0.4, S[3]); b.set(PX - 3, cy - ry * 0.3, S[3]);
        const blink = st.t % 4 < 0.12;
        for (const ex of [PX + 1, PX + 4]) { if (blink) b.set(ex, cy, BLACK); else { b.rect(ex, cy - 1, 1, 2, BLACK); b.set(ex, cy - 1, WHITE); } }
        b.set(PX + 2, cy + 2, S[0]); b.set(PX + 3, cy + 2, S[0]);
        if (st.act > 0) for (let i = 0; i < 4; i++) b.set(PX - 6 + i * 4, cy - ry - 2 - (i % 2) * 2, [255, 120, 160, 255]); // little hearts
      },
    },
    vix: {
      name: 'Vix the Star Fox', perk: 'Scout', perkDesc: 'Keeps watch: hostiles notice you from 25% closer.', colors: [[22, 0.85, 0.55], [200, 0.25, 0.75], [275, 0.55, 0.55]],
      draw(b, c, st) {
        const S = ramp(...c), P = { ph: st.t * 15, move: st.moving }, bob = P.move ? -Math.abs(Math.sin(P.ph)) : 0, by = 17 + bob;
        let tx = PX - 5, ty = by;
        for (let k = 1; k <= 8; k++) { const x = PX - 5 - k * 0.9, y = by - k * 0.5 + Math.sin(st.t * 5 - k * 0.5) * 0.8; b.line(tx, ty, x, y, k > 5 ? WHITE : S[1], k < 6 ? 2 : 1); tx = x; ty = y; }
        b.glow(tx, ty, 3.5, [255, 240, 160, 170]); b.set(tx, ty, [255, 255, 220, 255]);
        trot(b, P, PX + 3, by + 2, 5, S[0], S[1], 2, 6);
        b.ellipse(PX, by, 5.6, 3, (nx, ny) => (ny > 0.35 ? WHITE : shade(S, nx, ny)));
        const hx = PX + 6, hy = by - 4;
        b.ellipse(hx, hy, 3, 2.7, (nx, ny) => shade(S, nx, ny)); b.line(hx + 2, hy + 1, hx + 4, hy + 1, S[1]); b.set(hx + 5, hy + 1, BLACK);
        b.line(hx - 1.5, hy - 2, hx - 2.5, hy - 6, S[1], 1); b.line(hx + 1, hy - 2, hx + 1, hy - 6, S[1], 1); b.set(hx - 2.5, hy - 6, BLACK); b.set(hx + 1, hy - 6, BLACK);
        b.set(hx + 1, hy - 0.5, st.act > 0 ? [255, 230, 120, 255] : BLACK);
        if (st.act > 0) { b.set(hx + 3, hy - 4, [255, 240, 160, 255]); b.set(hx + 5, hy - 6, [255, 240, 160, 255]); } // yip!
      },
    },
  };

  // ---------- rendering into a canvas ----------
  const bufs = {};
  function buf(kind) { return bufs[kind] || (bufs[kind] = kind === 'suit' ? new Buf(40, 48) : new Buf(26, 24)); }
  const scratch = {};
  function scratchCanvas(kind) {
    if (scratch[kind]) return scratch[kind];
    const c = document.createElement('canvas'); const B = buf(kind); c.width = B.w; c.height = B.h;
    return (scratch[kind] = { c, ctx: c.getContext('2d') });
  }
  // look: { suit, color }  st: { t, moving, aim, since, hurt, dead }
  function renderSuit(look, st) {
    const S = SUITS[look && look.suit] || SUITS.pathfinder, C = COLORS[look && look.color != null ? look.color : S.color] || COLORS[0];
    const b = buf('suit'); b.clear(); const m = S.draw(b, C, st); b.outline(OUTLINE);
    const sc = scratchCanvas('suit'); b.blit(sc.ctx, st.hurt > 0 && Math.floor(st.hurt * 30) % 2 === 0);
    return { canvas: sc.c, muzzle: m };
  }
  function renderPet(pet, colorIdx, st) {
    const P = PETS[pet]; if (!P) return null;
    const b = buf('pet'); b.clear(); P.draw(b, P.colors[colorIdx || 0] || P.colors[0], st); b.outline(OUTLINE);
    const sc = scratchCanvas('pet'); b.blit(sc.ctx, false);
    return sc.c;
  }
  // draw onto a game canvas with feet at (X, Y). face: 1 right / -1 left. Returns the muzzle in screen space.
  function drawSuit(ctx, look, st, X, Y, scale, face) {
    const r = renderSuit(look, st), w = 40 * scale, h = 48 * scale;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(X, Y); if (face < 0) ctx.scale(-1, 1);
    ctx.drawImage(r.canvas, -CX * scale - scale / 2, -G * scale - scale, w, h); ctx.restore();
    return { x: X + ((r.muzzle.x - CX) * scale) * (face < 0 ? -1 : 1), y: Y + (r.muzzle.y - G) * scale };
  }
  function drawPet(ctx, pet, colorIdx, st, X, Y, scale, face) {
    const c = renderPet(pet, colorIdx, st); if (!c) return;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(X, Y); if (face < 0) ctx.scale(-1, 1);
    ctx.drawImage(c, -PX * scale, -PG * scale - scale, 26 * scale, 24 * scale); ctx.restore();
  }

  // ---------- self-animating preview canvases ----------
  const t0 = performance.now();
  const states = new WeakMap();
  function tickPreviews() {
    const t = (performance.now() - t0) / 1000;
    for (const cv of document.querySelectorAll('canvas[data-crew]')) {
      if (!cv.offsetParent) continue;
      const ctx = cv.getContext('2d'), kind = cv.dataset.crew, state = cv.dataset.state || 'idle';
      let s = states.get(cv); if (!s) { s = { off: Math.random() * 5, lastShot: -9 }; states.set(cv, s); }
      const tt = t + s.off;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(cv.width / 2, cv.height - 8, cv.width * 0.18, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (kind === 'suit') {
        if (state === 'shoot' && tt - s.lastShot > 0.35) s.lastShot = tt;
        const aim = cv._aim != null ? cv._aim : state === 'shoot' ? Math.sin(tt * 0.9) * 0.6 : 0.35;
        const st = { t: tt, moving: state === 'walk', aim, since: state === 'shoot' ? tt - s.lastShot : 9, hurt: state === 'hurt' ? 0.3 - ((tt * 2) % 0.6) : 0 };
        const sc = Math.floor(Math.min(cv.width / 40, (cv.height - 6) / 48));
        drawSuit(ctx, { suit: cv.dataset.k, color: cv.dataset.c != null && cv.dataset.c !== '' ? +cv.dataset.c : null }, st, cv.width / 2 - 2 * sc, cv.height - 8, sc, 1);
      } else {
        const st = { t: tt, moving: state === 'walk', act: state === 'act' ? 1 : 0 };
        const sc = Math.max(2, Math.floor(Math.min(cv.width / 26, (cv.height - 6) / 24) * 0.75));
        drawPet(ctx, cv.dataset.k, +cv.dataset.c || 0, st, cv.width / 2, cv.height - 8, sc, 1);
      }
    }
    requestAnimationFrame(tickPreviews);
  }
  if (typeof document !== 'undefined') requestAnimationFrame(tickPreviews);

  window.Crew = { SUITS, PETS, COLORS, drawSuit, drawPet, renderSuit, renderPet };
})();
