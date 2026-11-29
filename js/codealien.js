// codealien.js — aliens drawn entirely in code (no image files): drift jelly, shellback, veilmoth,
// burrow maw, shard wisp. Each species carries a seed (planets.js) that picks its colors, size,
// legs, eyes, tentacles and markings. Drawn as pixel art into a small buffer, then scaled up.
(function () {
'use strict';
// ---------- tiny helpers ----------
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hsl(h, s, l, a = 255) {
  h = ((h % 360) + 360) % 360 / 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255), a];
}
// a 4-step color ramp: dark, mid, light, highlight
const ramp = (h, s, l) => [hsl(h + 8, s, l - 0.22), hsl(h, s, l), hsl(h - 6, s * 0.95, l + 0.14), hsl(h - 12, s * 0.7, l + 0.3)];
function palette(r) {
  const h = r() * 360, s = 0.45 + r() * 0.4, l = 0.42 + r() * 0.12;
  const ah = h + (r() < 0.5 ? 150 + r() * 60 : 30 + r() * 30);
  return { body: ramp(h, s, l), accent: ramp(ah, 0.7, 0.55), eye: hsl(ah + 40, 0.9, 0.6), outline: hsl(h + 15, s * 0.6, 0.1), white: [240, 244, 255, 255], black: [12, 10, 20, 255] };
}

// ---------- pixel buffer: draw with chunky pixels, then outline ----------
class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.p = new Array(w * h).fill(null); }
  clear() { this.p.fill(null); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return; this.p[y * this.w + x] = c; }
  // soft glow: only fills empty pixels, never paints over the body
  glow(cx, cy, rx, ry, c, clip) { this.ellipse(cx, cy, rx, ry, (dx, dy) => (this.get(Math.round(cx + dx), Math.round(cy + dy)) ? null : c), clip); }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.p[y * this.w + x]; }
  // filled ellipse; col(dx, dy, nx, ny) chooses each pixel's color (nx/ny are -1..1)
  ellipse(cx, cy, rx, ry, col, clip) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1 && (!clip || clip(nx, ny))) this.set(x, y, typeof col === 'function' ? col(x - cx, y - cy, nx, ny) : col);
    }
  }
  line(x0, y0, x1, y1, c, th = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (th <= 1) this.set(x, y, c); else for (let a = 0; a < th; a++) for (let b = 0; b < th; b++) this.set(x - th / 2 + a + 0.5, y - th / 2 + b + 0.5, c);
    }
  }
  // dark outline around every solid pixel (glows with alpha < 255 don't get one)
  outline(c) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue; // glowing pixels stay glowing
      const solid = (q) => q && q[3] === 255;
      if (solid(this.get(x + 1, y)) || solid(this.get(x - 1, y)) || solid(this.get(x, y + 1)) || solid(this.get(x, y - 1))) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, c);
  }
  blit(ctx, flash, dissolve) {
    const img = ctx.createImageData(this.w, this.h), d = img.data;
    for (let i = 0; i < this.p.length; i++) {
      const c = this.p[i]; if (!c) continue;
      if (dissolve && ((i * 2654435761) >>> 0) / 4294967296 < dissolve) continue;
      const o = i * 4;
      if (flash) { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = c[3]; } else { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c[3]; }
    }
    ctx.putImageData(img, 0, 0);
  }
}
// light from the upper left: pick a ramp step from the surface normal
function shade(R, nx, ny, bias = 0) {
  const l = -nx * 0.55 - ny * 0.8 + bias;
  return l > 0.62 ? R[3] : l > 0.12 ? R[2] : l > -0.45 ? R[1] : R[0];
}
function eye(b, x, y, size, pal, look = 0) {
  if (size >= 3) { b.ellipse(x, y, size / 2 + 0.3, size / 2 + 0.3, pal.white); b.set(x + look, y, pal.black); b.set(x + look, y + 1, pal.black); b.set(x - 1, y - 1, pal.white); }
  else { b.set(x, y, pal.white); b.set(x + 1, y, pal.white); b.set(x + (look > 0 ? 1 : 0), y, pal.black); }
}
const W = 48, H = 48, GROUND = 43;

// ---------- humanoid rig helpers (all face right; the game flips them) ----------
// two legs with a knee; back leg drawn first in the darker color. ph = walk phase.
function legs(b, cx, hip, len, ph, move, cBack, cFront, th, foot) {
  for (const [off, c] of [[Math.PI, cBack], [0, cFront]]) {
    const a = move ? Math.sin(ph + off) : 0, lift = move ? Math.max(0, Math.cos(ph + off)) * 2 : 0;
    const fx = cx + a * len * 0.45 + (move ? 0 : off ? -1.2 : 1.2), fy = GROUND - lift;
    const kx = (cx + fx) / 2 + 1.5, ky = (hip + fy) / 2 - lift * 0.5;
    b.line(cx, hip, kx, ky, c, th); b.line(kx, ky, fx, fy, c, th);
    if (foot) b.line(fx, fy, fx + foot, fy, c, Math.max(1, th - 1));
  }
}
const lerp = (a, b2, u) => a + (b2 - a) * clamp(u, 0, 1);
// ---------- species (body plans) ----------
// each: gen(r) -> traits, draw(buf, traits, pal, state, t, act)   act = 0..1 progress of an attack
const SPECIES = {
  jelly: {
    name: 'Drift Jelly', blurb: 'Floats on the breeze, trailing stinging tentacles. Attacks by whipping them forward in a crackle of light.',
    gen(r) { return { rx: 8 + r() * 5 | 0, ry: 6 + r() * 4 | 0, tents: 3 + (r() * 4 | 0), len: 9 + (r() * 7 | 0), eyes: 1 + (r() * 3 | 0), frill: r() < 0.6,
      spots: Array.from({ length: 2 + (r() * 5 | 0) }, () => [r() * 1.4 - 0.7, -0.2 - r() * 0.6]) }; },
    traits: (p) => `${p.tents} tentacles · ${p.eyes} eye${p.eyes > 1 ? 's' : ''} · ${p.frill ? 'frilled' : 'smooth'} bell`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const move = st === 'move', pulse = move ? Math.sin(t * 7) : Math.sin(t * 2.2) * 0.4;
      const cx = 24 + (move ? Math.sin(t * 2) * 3 : 0), cy = 17 + Math.sin(t * (move ? 3.5 : 1.8)) * 2;
      const rx = p.rx * (1 + pulse * 0.08), ry = p.ry * (1 - pulse * 0.1);
      const atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      // tentacles (behind)
      for (let i = 0; i < p.tents; i++) {
        const x0 = cx + (p.tents === 1 ? 0 : (i / (p.tents - 1) - 0.5) * rx * 1.5);
        let px = x0, py = cy + 1;
        const len = p.len * (1 + atk * 0.5);
        for (let k = 1; k <= len; k++) {
          const sway = Math.sin(t * (move ? 6 : 3) - k * 0.45 + i * 1.7) * (k / len) * (move ? 3.5 : 2.2);
          const x = x0 + sway + atk * k * 0.9 * (i % 2 ? 1 : 0.6), y = cy + 1 + k * (1 - atk * 0.3);
          b.line(px, py, x, y, k < 3 ? pal.body[1] : k % 3 === 0 ? pal.accent[1] : pal.body[0], k < len * 0.4 ? 2 : 1);
          px = x; py = y;
        }
        if (atk > 0.3) { b.set(px + 1, py, pal.accent[3]); b.set(px - 1, py + 1, hsl(60, 1, 0.8)); }
      }
      // bell
      b.ellipse(cx, cy, rx, ry, (dx, dy, nx, ny) => shade(pal.body, nx, ny), (nx, ny) => ny < 0.35);
      for (const [sx, sy] of p.spots) { b.set(cx + sx * rx, cy + sy * ry, pal.accent[2]); b.set(cx + sx * rx + 1, cy + sy * ry, pal.accent[3]); }
      // rim / frill
      const rimY = Math.round(cy + ry * 0.35);
      for (let x = Math.round(cx - rx * 0.95); x <= cx + rx * 0.95; x++) { b.set(x, rimY, pal.accent[1]); if (p.frill && (x + Math.round(t * 6)) % 3 === 0) b.set(x, rimY + 1, pal.accent[2]); }
      // eyes
      for (let i = 0; i < p.eyes; i++) eye(b, cx + (p.eyes === 1 ? 0 : (i / (p.eyes - 1) - 0.5) * rx * 0.9), cy - ry * 0.05, p.eyes > 2 ? 2 : 3, pal, 1);
      if (atk > 0) b.glow(cx, cy - 1, rx + 3, ry + 3, [...pal.accent[3].slice(0, 3), Math.round(80 + 100 * atk)], (nx, ny) => ny < 0.5);
    },
  },

  crab: {
    name: 'Shellback', blurb: 'An armored scuttler on jointed legs. Eyes on stalks, and two heavy claws that snap shut when it attacks.',
    gen(r) { return { rx: 9 + (r() * 5 | 0), ry: 5 + (r() * 3 | 0), legs: 2 + (r() * 3 | 0), legLen: 6 + (r() * 4 | 0), claw: 3 + (r() * 3 | 0),
      stalk: 2 + (r() * 4 | 0), pattern: ['spots', 'stripes', 'plates', 'none'][r() * 4 | 0], spikes: r() < 0.4 }; },
    traits: (p) => `${p.legs * 2} legs · ${p.pattern} shell${p.spikes ? ' · spiked' : ''} · claw size ${p.claw}`,
    draw(b, p, pal, st, t, act) {
      const move = st === 'move', cx = 24 + (move ? Math.sin(t * 9) * 0.8 : 0);
      const cy = GROUND - p.legLen * 0.75 - p.ry * 0.4 + (move ? Math.abs(Math.sin(t * 9)) * -1 : Math.sin(t * 2) * 0.5);
      const atk = act > 0 ? act : 0;
      // legs
      for (const side of [-1, 1]) for (let j = 0; j < p.legs; j++) {
        const hx = cx + side * (p.rx * 0.35 + j * 2.2), hy = cy + p.ry * 0.3;
        const ph = t * 11 + j * Math.PI * 0.8 + (side > 0 ? Math.PI / 2 : 0);
        const lift = move ? Math.max(0, Math.sin(ph)) * 2.5 : 0, swing = move ? Math.cos(ph) * 2 : 0;
        const kx = hx + side * p.legLen * 0.55, ky = hy - 3 - lift * 0.3;
        const fx = hx + side * (p.legLen * 0.9 + j * 1.2) + swing, fy = GROUND - lift;
        b.line(hx, hy, kx, ky, pal.body[0], 2); b.line(kx, ky, fx, fy, pal.body[0], 1); b.set(fx, fy, pal.body[1]);
      }
      // claws (arms raise and pincers snap during an attack)
      const raise = atk > 0 ? Math.sin(Math.min(1, atk * 1.6) * Math.PI / 2) : 0;
      const snap = atk > 0 ? Math.abs(Math.sin(atk * Math.PI * 4)) : 0.25 + 0.15 * Math.sin(t * 1.5);
      for (const side of [-1, 1]) {
        const sx = cx + side * p.rx * 0.8, sy = cy;
        const ex = sx + side * (4 + raise * 2), ey = sy - 3 - raise * 7;
        b.line(sx, sy, ex, ey, pal.body[0], 2);
        const c = p.claw, open = snap * c * 0.9;
        b.ellipse(ex + side * c * 0.5, ey - c * 0.4 - open * 0.4, c * 0.8, c * 0.55, (dx, dy, nx, ny) => shade(pal.accent, nx, ny));
        b.ellipse(ex + side * c * 0.4, ey + c * 0.3 + open * 0.3, c * 0.6, c * 0.4, (dx, dy, nx, ny) => shade(pal.accent, nx, ny, -0.2));
      }
      // shell
      b.ellipse(cx, cy, p.rx, p.ry, (dx, dy, nx, ny) => {
        let c = shade(pal.body, nx, ny);
        if (p.pattern === 'stripes' && Math.round(dx + 20) % 4 === 0 && ny < 0.3) c = pal.body[0];
        if (p.pattern === 'plates' && (Math.round(dx + 20) % 5 === 0 || Math.round(dy + 20) % 4 === 0)) c = pal.body[0];
        if (p.pattern === 'spots' && ((Math.round(dx) * 7 + Math.round(dy) * 13) % 11 === 0) && ny < 0.4) c = pal.accent[2];
        return c;
      }, (nx, ny) => ny < 0.7);
      if (p.spikes) for (let i = -2; i <= 2; i++) { const x = cx + i * p.rx * 0.38, y = cy - p.ry * Math.sqrt(Math.max(0, 1 - (i * 0.38) ** 2)) - 1; b.set(x, y, pal.accent[3]); b.set(x, y - 1, pal.accent[2]); }
      // eye stalks
      for (const side of [-1, 1]) {
        const bx = cx + side * 3, by = cy - p.ry + 1, sw = Math.sin(t * 2 + side) * 1;
        b.line(bx, by, bx + sw, by - p.stalk, pal.body[1]);
        eye(b, bx + sw, by - p.stalk - 1, 3, pal, side * 0.6 > 0 ? 1 : 0);
      }
    },
  },

  moth: {
    name: 'Veilmoth', blurb: 'A fluttering flyer with patterned wings. When it attacks, it flares its wings and showers you in stinging dust.',
    gen(r) { return { span: 9 + (r() * 6 | 0), wh: 6 + (r() * 4 | 0), lower: r() < 0.75, ocelli: r() < 0.6, body: 7 + (r() * 4 | 0),
      ant: 4 + (r() * 4 | 0), shape: r() < 0.5 ? 'round' : 'pointed', flap: 9 + r() * 6 }; },
    traits: (p) => `${p.shape} wings${p.ocelli ? ' · eye-spots' : ''}${p.lower ? ' · 4 wings' : ' · 2 wings'}`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const cx = 24 + (move ? Math.sin(t * 2.5) * 4 : 0), cy = 18 + Math.sin(t * (move ? 4 : 2.5)) * 2.5;
      const f = atk > 0 ? 1.15 : 0.35 + 0.65 * Math.abs(Math.sin(t * (move ? p.flap * 1.3 : p.flap) * 0.5));
      for (const side of [-1, 1]) {
        const wx = cx + side * p.span * 0.55, wy = cy - p.wh * 0.35;
        const clip = p.shape === 'pointed' ? (nx, ny) => ny < 0.6 - Math.abs(nx) * 0.3 : null;
        b.ellipse(wx, wy, p.span * 0.6, p.wh * f, (dx, dy, nx, ny) => {
          const ring = Math.hypot(nx * 1.2 - side * 0.1, ny + 0.1);
          if (p.ocelli && ring < 0.32) return ring < 0.15 ? pal.black : pal.accent[2];
          return Math.abs(ny) > 0.82 || Math.abs(nx) > 0.88 ? pal.accent[0] : shade(pal.body, nx * side, ny, 0.1);
        }, clip);
        if (p.lower) b.ellipse(cx + side * p.span * 0.38, cy + 3, p.span * 0.38, p.wh * 0.55 * (0.5 + f * 0.5), (dx, dy, nx, ny) => Math.hypot(nx, ny) > 0.75 ? pal.accent[1] : shade(pal.body, nx * side, ny, -0.2));
      }
      // body + head
      b.ellipse(cx, cy + 1, 1.6, p.body * 0.55, (dx, dy, nx, ny) => (Math.round(dy) % 2 ? pal.body[0] : pal.body[1]));
      b.ellipse(cx, cy - p.body * 0.45, 2.4, 2.2, (dx, dy, nx, ny) => shade(pal.body, nx, ny));
      b.set(cx - 1, cy - p.body * 0.45, pal.eye); b.set(cx + 1, cy - p.body * 0.45, pal.eye);
      for (const side of [-1, 1]) { // curled antennae
        let ax = cx + side, ay = cy - p.body * 0.45 - 2;
        for (let k = 1; k <= p.ant; k++) { const nx = ax + side * 0.6, ny = ay - 0.9 + k * 0.08; b.set(nx, ny, pal.body[0]); ax = nx; ay = ny; }
        b.set(ax + side, ay, pal.accent[3]);
      }
      if (atk > 0) for (let i = 0; i < 14; i++) { // dust shower
        const a = i * 2.3 + t * 3, d = 6 + ((i * 37 + Math.floor(t * 20)) % 14);
        b.set(cx + Math.cos(a) * d, cy + 6 + Math.abs(Math.sin(a)) * d, [...pal.accent[3].slice(0, 3), 200]);
      }
    },
  },

  worm: {
    name: 'Burrow Maw', blurb: 'Lurks in a hole and sways out of the ground. Lunges with a ring of teeth, then sinks back to hide.',
    gen(r) { return { segs: 5 + (r() * 4 | 0), segR: 3 + (r() * 2 | 0), teeth: 5 + (r() * 4 | 0), spikes: r() < 0.5, bands: r() < 0.6, eyes: r() < 0.5 ? 0 : 2 + (r() * 3 | 0) }; },
    traits: (p) => `${p.segs} segments${p.spikes ? ' · spined' : ''}${p.bands ? ' · banded' : ''} · ${p.eyes ? p.eyes + ' eyes' : 'eyeless'}`,
    draw(b, p, pal, st, t, act) {
      const move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const cx = 22, hy = GROUND;
      const rise = st === 'hidden' ? 0 : act > 0 ? Math.min(1, act * 4) : move ? 0.55 + 0.45 * Math.sin(t * 2.5) : 1;
      // hole (back half)
      b.ellipse(cx, hy, p.segR + 4, 2.2, pal.black);
      if (st === 'hidden') { b.ellipse(cx, hy + 1, p.segR + 5, 1.6, hsl(260, 0.25, 0.22), (nx, ny) => ny > 0); return; }
      const pts = [];
      for (let k = 0; k <= p.segs; k++) {
        const u = k / p.segs, h = u * p.segs * p.segR * 1.35 * rise;
        const x = cx + Math.sin(t * (move ? 4 : 2) - k * 0.7) * u * 4 + atk * u * u * 12;
        pts.push([x, hy - h - atk * u * 4]);
      }
      for (let k = 0; k < pts.length; k++) {
        const [x, y] = pts[k], r = p.segR * (0.75 + 0.4 * k / p.segs) * (k === pts.length - 1 ? 1.15 : 1);
        if (y > hy + 1) continue;
        b.ellipse(x, y, r, r * 0.85, (dx, dy, nx, ny) => (p.bands && k % 2 && ny < 0.2 ? pal.accent[shade([0, 1, 2, 2], nx, ny)] : shade(pal.body, nx, ny)), k === 0 ? (nx, ny) => ny < 0 : null);
        if (p.spikes && k > 0 && k < pts.length - 1) { b.set(x - r, y - 1, pal.accent[3]); b.set(x + r, y - 1, pal.accent[3]); }
      }
      // head: mouth opens during the lunge
      const [hx, hy2] = pts[pts.length - 1], R = p.segR * 1.3;
      const open = atk > 0 ? atk : 0.15 + 0.1 * Math.sin(t * 3);
      b.ellipse(hx + 1, hy2, R * 0.65, R * 0.65 * open + 0.5, [70, 10, 30, 255]);
      for (let i = 0; i < p.teeth; i++) { const a = (i / p.teeth) * Math.PI * 2; b.set(hx + 1 + Math.cos(a) * R * 0.6, hy2 + Math.sin(a) * (R * 0.6 * open + 0.6), pal.white); }
      for (let i = 0; i < p.eyes; i++) b.set(hx - R * 0.4 + i * 1.5, hy2 - R * 0.75, pal.eye);
      // ground lip in front of the hole
      b.ellipse(cx, hy + 1, p.segR + 5, 1.6, hsl(260, 0.25, 0.22), (nx, ny) => ny > 0);
    },
  },

  wisp: {
    name: 'Shard Wisp', blurb: 'A glowing core circled by floating crystal shards. It flings the shards outward to attack, then calls them back.',
    gen(r) { return { shards: 4 + (r() * 5 | 0), orbit: 11 + (r() * 5 | 0), tilt: 0.3 + r() * 0.3, core: 4 + (r() * 2 | 0), speed: 0.8 + r() * 1.2, eyeSlit: r() < 0.5 }; },
    traits: (p) => `${p.shards} shards · ${p.eyeSlit ? 'slit eye' : 'round eye'} · orbit ${p.orbit}`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const cx = 24 + (move ? Math.sin(t * 2) * 3 : 0), cy = 19 + Math.sin(t * 1.7) * 2;
      const spin = t * p.speed * (move ? 2.2 : 1), R = p.orbit * (1 + atk * 0.9);
      const shard = (i, front) => {
        const a = spin + (i / p.shards) * Math.PI * 2, z = Math.sin(a);
        if ((z > 0) !== front) return;
        const x = cx + Math.cos(a) * R, y = cy + z * R * p.tilt * (move ? 1.4 : 1);
        const s = 2 + (front ? 1 : 0);
        for (let k = -s; k <= s; k++) { const w = s - Math.abs(k); for (let j = -w; j <= w; j++) b.set(x + j, y + k, j < 0 ? pal.accent[3] : j > 0 ? pal.accent[1] : pal.accent[2]); }
      };
      for (let i = 0; i < p.shards; i++) shard(i, false);
      // core with a soft glow
      const glow = 0.5 + 0.5 * Math.sin(t * 4) + atk;
      b.ellipse(cx, cy, p.core, p.core, (dx, dy, nx, ny) => shade(pal.body, nx, ny, 0.25));
      b.glow(cx, cy, p.core + 2 + glow, p.core + 2 + glow, [...pal.accent[3].slice(0, 3), 110]);
      if (p.eyeSlit) { for (let k = -1; k <= 1; k++) b.set(cx, cy + k, pal.black); b.set(cx + 1, cy, pal.eye); }
      else { b.ellipse(cx + 0.5, cy, 1.5, 1.5, pal.white); b.set(cx + 1, cy, pal.black); }
      for (let i = 0; i < p.shards; i++) shard(i, true);
    },
  },

  greenman: {
    name: 'Little Green Man', blurb: 'The classic visitor: a big bald head, huge black eyes, antennae and a ray gun. Some are greys.',
    gen(r) { const grey = r() < 0.22; return { skin: grey ? [215, 0.08, 0.62] : [85 + r() * 55, 0.55 + r() * 0.3, 0.5], grey, hrx: 6 + (r() * 3 | 0), hry: 5 + (r() * 2 | 0),
      ant: r() < 0.25 ? 0 : 1 + (r() * 2 | 0), suit: r() < 0.6, belt: r() < 0.5, leg: 5 + (r() * 2 | 0) }; },
    traits: (p) => `${p.grey ? 'grey' : 'green'} skin · ${p.ant ? p.ant + (p.ant > 1 ? ' antennae' : ' antenna') : 'no antennae'}${p.suit ? ' · jumpsuit' : ''} · ray gun`,
    draw(b, p, pal, st, t, act) {
      const skin = ramp(...p.skin), cloth = p.suit ? pal.accent : skin, move = st === 'move', ph = t * 10;
      const bob = move ? -Math.abs(Math.cos(ph)) : Math.sin(t * 2) * 0.4;
      const cx = 22, hip = GROUND - p.leg + bob, top = hip - 6, swing = move ? Math.sin(ph) * 2 : 0;
      b.line(cx - 1, top + 1, cx - 2 - swing, top + 5, skin[0]); // back arm
      legs(b, cx, hip, p.leg, ph, move, cloth[0], cloth[1], 1, 1);
      b.ellipse(cx, top + 3, 2.3, 3.4, (dx, dy, nx, ny) => shade(cloth, nx, ny));
      if (p.belt) for (let x = -2; x <= 2; x++) b.set(cx + x, top + 5, p.suit ? pal.body[2] : pal.accent[2]);
      // head: wide dome tapering to a small chin
      const hx = cx + 1, hy = top - p.hry + 0.5;
      b.ellipse(hx + 0.5, hy + p.hry * 0.55, p.hrx * 0.5, p.hry * 0.65, (dx, dy, nx, ny) => shade(skin, nx, ny, -0.15));
      b.ellipse(hx, hy, p.hrx, p.hry, (dx, dy, nx, ny) => shade(skin, nx, ny));
      for (const ex of [hx - p.hrx * 0.33, hx + p.hrx * 0.5]) { b.ellipse(ex, hy + 0.8, p.hrx * 0.22 + 0.7, p.hry * 0.36 + 0.6, pal.black); b.set(ex - 0.6, hy, [190, 225, 255, 255]); }
      for (let i = 0; i < p.ant; i++) {
        const ax = hx + (p.ant === 1 ? 0 : i ? 2.5 : -2.5), sw = Math.sin(t * 3 + i * 2);
        b.line(ax, hy - p.hry + 0.5, ax + sw, hy - p.hry - 3.5, skin[0]); b.ellipse(ax + sw, hy - p.hry - 4.5, 1.1, 1.1, pal.accent[3]);
      }
      // front arm with ray gun: aims level when shooting
      const sx = cx + 1, sy = top + 1;
      const ang = act > 0 ? -0.05 : move ? 0.95 - Math.sin(ph) * 0.3 : 1.05 + Math.sin(t * 1.5) * 0.05;
      const ex = sx + Math.cos(ang) * 4, ey = sy + Math.sin(ang) * 4, gx = ex + Math.cos(ang) * 3, gy = ey + Math.sin(ang) * 3;
      b.line(sx, sy, ex, ey, skin[1]); b.line(ex, ey, gx, gy, [150, 160, 185, 255], 2); b.set(gx + 0.5, gy - 0.5, pal.accent[3]);
      if (act > 0 && act < 0.45) { const c = [210, 255, 150, 255]; b.set(gx + 2, gy, c); b.set(gx + 3, gy, c); b.set(gx + 2, gy - 1, c); b.set(gx + 2, gy + 1, c); b.set(gx + 4, gy, [255, 255, 255, 255]); }
    },
  },

  reptoid: {
    name: 'Lizardfolk', blurb: 'A hunched, scaly hunter with a swishing tail. Carries a spear (or just its claws) and lunges in close.',
    gen(r) { return { skin: r() < 0.7 ? [80 + r() * 80, 0.5, 0.42] : [20 + r() * 25, 0.55, 0.42], tail: 7 + (r() * 5 | 0), crest: r() < 0.6, stripes: r() < 0.5,
      weapon: r() < 0.7 ? 'spear' : 'claws', leg: 7 + (r() * 2 | 0) }; },
    traits: (p) => `${p.weapon}${p.crest ? ' · crested' : ''}${p.stripes ? ' · striped' : ''} · tail ${p.tail}`,
    draw(b, p, pal, st, t, act) {
      const skin = ramp(...p.skin), move = st === 'move', ph = t * 9, atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const bob = move ? -Math.abs(Math.cos(ph)) : Math.sin(t * 2) * 0.4;
      const cx = 21 - atk, hip = GROUND - p.leg + bob;
      // tail sweeping behind, resting on the ground at the tip
      let px = cx - 1, py = hip;
      for (let k = 1; k <= p.tail; k++) { const x = cx - 1 - k * 0.95, y = Math.min(GROUND, hip + k * 0.6 + Math.sin(t * 3 - k * 0.5) * 0.6); b.line(px, py, x, y, k < p.tail * 0.5 ? skin[1] : skin[0], k < p.tail * 0.4 ? 2 : 1); px = x; py = y; }
      if (p.weapon === 'spear' && !atk) b.line(cx + 4, hip + 4, cx + 4, hip - 14, [140, 100, 60, 255]); // spear held upright (behind the arm)
      legs(b, cx, hip, p.leg, ph, move, skin[0], skin[1], 2, 2);
      // hunched torso leaning forward, pale belly, back stripes
      b.ellipse(cx + 1 + atk, hip - 4, 3, 4.5, (dx, dy, nx, ny) => nx > 0.35 ? skin[3] : p.stripes && nx < -0.1 && Math.round(dy + 9) % 3 === 0 ? skin[0] : shade(skin, nx, ny));
      const hx = cx + 4 + atk * 2, hy = hip - 9;
      b.ellipse(hx, hy, 3, 2.5, (dx, dy, nx, ny) => shade(skin, nx, ny));
      b.ellipse(hx + 3, hy + 0.8, 2.6, 1.5, (dx, dy, nx, ny) => ny > 0.3 ? skin[3] : shade(skin, nx, ny, 0.1));
      if (atk > 0.3) for (let x = 1; x <= 4; x++) b.set(hx + 1 + x, hy + 2, x % 2 ? pal.white : [90, 20, 30, 255]); // jaws open
      b.set(hx + 0.5, hy - 1, pal.eye); b.set(hx + 1.5, hy - 1, pal.eye); b.set(hx + 1, hy - 1, pal.black);
      if (p.crest) for (let i = 0; i < 4; i++) { b.set(hx - 1 - i * 1.4, hy - 2.6 + i * 0.9, pal.accent[2]); b.set(hx - 1 - i * 1.4, hy - 3.4 + i * 0.9, pal.accent[3]); }
      // arm: spear thrust or claw swipe
      const sx = cx + 2 + atk, sy = hip - 6;
      if (p.weapon === 'spear') {
        if (atk > 0) { const hx2 = sx + 3 + atk * 4, hy2 = sy + 1; b.line(sx, sy, hx2, hy2, skin[1], 2); b.line(hx2 - 9, hy2 + 0.5, hx2 + 8, hy2 - 0.5, [140, 100, 60, 255]); b.line(hx2 + 8, hy2 - 0.5, hx2 + 10, hy2 - 0.5, [210, 220, 235, 255], 2); }
        else { b.line(sx, sy, sx + 2, sy + 4, skin[1], 2); b.set(cx + 4, hip - 15, [210, 220, 235, 255]); b.set(cx + 4, hip - 16, [210, 220, 235, 255]); }
      } else {
        const a = atk > 0 ? lerp(-1.2, 0.9, act * 1.4) : 0.9, ex = sx + Math.cos(a) * 5, ey = sy + Math.sin(a) * 5;
        b.line(sx, sy, ex, ey, skin[1], 2); for (let i = -1; i <= 1; i++) b.set(ex + 1.5, ey + i, pal.white);
      }
    },
  },

  cyclops: {
    name: 'Cyclops Brute', blurb: 'A hulking one-eyed bruiser. Slow, tough, and it brings its club down hard enough to shake the ground.',
    gen(r) { return { skin: [r() * 360, 0.3 + r() * 0.2, 0.5], bw: 6 + (r() * 3 | 0), bh: 6 + (r() * 2 | 0), horns: r() * 3 | 0, club: r() < 0.7, cloth: r() < 0.6, tusks: r() < 0.5 }; },
    traits: (p) => `${p.club ? 'club' : 'fists'}${p.horns ? ` · ${p.horns === 1 ? 'one horn' : 'two horns'}` : ''}${p.tusks ? ' · tusks' : ''}`,
    draw(b, p, pal, st, t, act) {
      const skin = ramp(...p.skin), move = st === 'move', ph = t * 7;
      const bob = move ? -Math.abs(Math.cos(ph)) * 1.2 : Math.sin(t * 1.6) * 0.5;
      const cx = 22, hip = GROUND - 5 + bob, by = hip - p.bh + 1, sh = hip - p.bh * 1.5;
      b.line(cx - p.bw + 1.5, sh + 1, cx - p.bw - 0.5, hip - 1 + (move ? Math.sin(ph) : 0), skin[0], 2); // back arm
      legs(b, cx, hip, 5, ph, move, skin[0], skin[1], 3, 0);
      b.ellipse(cx, by, p.bw, p.bh, (dx, dy, nx, ny) => shade(skin, nx, ny));
      if (p.cloth) for (let x = -p.bw + 1; x <= p.bw - 1; x++) { b.set(cx + x, hip - 1, pal.accent[0]); b.set(cx + x, hip, pal.accent[1]); if (x % 2 === 0) b.set(cx + x, hip + 1, pal.accent[1]); }
      // one big eye (blinks now and then), mouth, tusks, horns
      const ex = cx + 2, ey = by - p.bh * 0.35, blink = (t % 4.3) < 0.12;
      if (blink) b.line(ex - 2, ey, ex + 2, ey, skin[0]);
      else { b.ellipse(ex, ey, 2.6, 2.3, pal.white); b.ellipse(ex + 0.6, ey, 1.4, 1.4, pal.eye); b.set(ex + 1, ey, pal.black); }
      b.line(ex - 2, ey + 4, ex + 3, ey + 4, [60, 15, 25, 255]);
      if (p.tusks) { b.set(ex - 2, ey + 3, pal.white); b.set(ex + 3, ey + 3, pal.white); }
      const bone = [232, 222, 190, 255];
      if (p.horns === 1) b.line(cx + 1, by - p.bh + 0.5, cx + 2, by - p.bh - 3, bone, 2);
      if (p.horns === 2) for (const s of [-1, 1]) b.line(cx + s * (p.bw - 2), by - p.bh + 1.5, cx + s * (p.bw - 0.5), by - p.bh - 2.5, bone, 1);
      // front arm: club raised back, then slammed down
      const a = act > 0 ? (act < 0.45 ? lerp(1.1, -2.3, act / 0.45) : lerp(-2.3, 1.1, (act - 0.45) / 0.15)) : move ? 1.1 + Math.sin(ph) * 0.25 : 1.15 + Math.sin(t * 1.6) * 0.05;
      const sx = cx + p.bw - 1.5, sy = sh + 1, hx = sx + Math.cos(a) * 5, hy = sy + Math.sin(a) * 5;
      b.line(sx, sy, hx, hy, skin[1], 2);
      if (p.club) { const wood = [125, 84, 48, 255], tx = hx + Math.cos(a) * 7, ty = hy + Math.sin(a) * 7; b.line(hx, hy, tx, ty, wood, 2); b.ellipse(tx, ty, 2.4, 2.4, (dx, dy, nx, ny) => ny < -0.2 ? [165, 115, 70, 255] : wood); }
      else b.ellipse(hx, hy, 1.8, 1.8, (dx, dy, nx, ny) => shade(skin, nx, ny));
      if (act > 0.58 && act < 0.85) for (let i = 0; i < 7; i++) b.set(cx + 8 + i * 1.6, GROUND - ((i * 7) % 4), [200, 190, 170, 200]); // ground shake dust
    },
  },

  mantis: {
    name: 'Mantid', blurb: 'A tall insect-person with compound eyes and folded scythe arms. Quick on its feet, and it slashes fast.',
    gen(r) { return { hue: r() < 0.6 ? 70 + r() * 70 : r() * 360, arms4: r() < 0.4, wings: r() < 0.6, ant: 4 + (r() * 4 | 0), leg: 8 + (r() * 2 | 0) }; },
    traits: (p) => `${p.arms4 ? 'four' : 'two'} scythe arms${p.wings ? ' · winged' : ''} · antennae ${p.ant}`,
    draw(b, p, pal, st, t, act) {
      const sk = ramp(p.hue, 0.55, 0.45), move = st === 'move', ph = t * 11;
      const bob = move ? -Math.abs(Math.cos(ph)) : Math.sin(t * 2.2) * 0.4;
      const cx = 21, hip = GROUND - p.leg + bob, top = hip - 7;
      if (p.wings) { const f = move ? Math.abs(Math.sin(t * 25)) : 0; const wx = cx - 8 - f * 2, wy = hip + 1 - f * 5; b.line(cx, top + 1, wx, wy, [...pal.accent[3].slice(0, 3), 90], 3); b.line(cx, top + 1, wx, wy, [...pal.accent[2].slice(0, 3), 200], 1); }
      b.ellipse(cx - 3.5, hip - 0.5, 4, 2.2, (dx, dy, nx, ny) => Math.round(dx + 9) % 2 ? sk[0] : shade(sk, nx, ny)); // abdomen
      legs(b, cx, hip, p.leg, ph, move, sk[0], sk[1], 1, 1);
      b.line(cx, hip, cx + 1, top, sk[1], 2); b.ellipse(cx + 0.7, top + 2.5, 1.6, 2.6, (dx, dy, nx, ny) => shade(sk, nx, ny)); // thorax
      const hx = cx + 2, hy = top - 2.5;
      b.ellipse(hx, hy, 2.4, 2, (dx, dy, nx, ny) => shade(sk, nx, ny));
      b.set(hx + 2, hy + 1.5, sk[0]); b.set(hx + 1.5, hy + 2.2, sk[0]); // mandibles
      b.ellipse(hx - 0.5, hy - 0.5, 1.2, 1.2, pal.eye); b.ellipse(hx + 1.8, hy - 0.5, 1.1, 1.1, pal.eye); b.set(hx - 0.8, hy - 1, pal.white);
      for (const s of [0, 1]) { let ax = hx + s, ay = hy - 1.5; for (let k = 1; k <= p.ant; k++) { const nx = ax + 0.5 + s * 0.2, ny = ay - 0.9 + k * 0.12 + Math.sin(t * 3 + s) * 0.15; b.set(nx, ny, sk[0]); ax = nx; ay = ny; } }
      // scythe arms: folded "praying", or a fast slash
      const arm = (sy, len, cIdx) => {
        const sx = cx + 1.5, ex = sx + 3, ey = sy + 2;
        const a = act > 0 ? lerp(-1.6, 1.0, act * 1.5) : -2.2 + Math.sin(t * 2) * 0.1;
        const tx = ex + Math.cos(a) * len, ty = ey + Math.sin(a) * len;
        b.line(sx, sy, ex, ey, sk[cIdx], 1); b.line(ex, ey, tx, ty, pal.accent[2], 1);
        b.set(tx + Math.cos(a + 2.4), ty + Math.sin(a + 2.4), pal.accent[3]);
        if (act > 0.2 && act < 0.6) b.line(ex + 2, ey - 3, tx + 2, ty + 1, [255, 255, 255, 140]);
      };
      if (p.arms4) arm(top + 4, 4, 0);
      arm(top + 1.5, 6, 1);
    },
  },
  // ===== newer world creatures =====
  salamander: {
    name: 'Magma Salamander', blurb: 'A low, wriggling lizard with molten cracks along its back. Rears up and breathes a gout of fire.',
    gen(r) { return { hue: 5 + r() * 30, len: 16 + (r() * 6 | 0), th: 4 + (r() * 2 | 0), tail: 8 + (r() * 5 | 0), crest: r() < 0.6, cracks: 3 + (r() * 4 | 0), cool: r() < 0.25 }; },
    traits: (p) => `${p.cool ? 'cooled-rock' : 'molten'} skin · ${p.cracks} glowing cracks${p.crest ? ' · crested' : ''}`,
    draw(b, p, pal, st, t, act) {
      const skin = p.cool ? ramp(20, 0.15, 0.32) : ramp(p.hue, 0.65, 0.3), glow = ramp(p.hue + 25, 1, 0.55);
      const move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0, ph = t * (move ? 12 : 2);
      const head = 33 + atk * 2, base = GROUND - 3;
      const pts = [];
      const n = p.len + p.tail;
      for (let i = 0; i <= n; i++) { // spine from the tail tip to the neck
        const x = head - 6 - (n - i), u = i / n;
        const wig = Math.sin(ph - i * 0.5) * (move ? 1.8 : 0.6) * (1 - u * 0.6);
        const lift = i > n - 4 ? atk * (i - (n - 4)) * 1.4 : 0;
        pts.push([x, base - (u > 0.3 ? p.th * 0.6 : u * 2) + wig - lift, u]);
      }
      // legs: two pairs
      for (const [k, back] of [[0.45, 1], [0.85, 0]]) {
        const [lx, ly] = pts[Math.round(k * n)], sw = move ? Math.sin(ph + back * Math.PI) * 2 : 0;
        b.line(lx, ly, lx - 2 + sw, GROUND, skin[back ? 0 : 1], 2); b.line(lx - 2 + sw, GROUND, lx + sw, GROUND, skin[0]);
      }
      for (const [x, y, u] of pts) { const r2 = u < 0.3 ? 0.6 + u * 4 : p.th * (0.75 + 0.25 * Math.sin(u * 3)); b.ellipse(x, y, r2, r2 * 0.8, (dx, dy, nx, ny) => shade(skin, nx, ny)); }
      for (let c = 0; c < p.cracks; c++) { const [x, y] = pts[Math.round((0.35 + c / p.cracks * 0.6) * n)]; const f = 0.5 + 0.5 * Math.sin(t * 4 + c); b.set(x, y - p.th * 0.5, glow[f > 0.5 ? 3 : 2]); b.set(x + 1, y - p.th * 0.4, glow[1]); }
      if (p.crest) for (let i = 0; i < 5; i++) { const [x, y] = pts[n - 2 - i * 2]; b.set(x, y - p.th * 0.85, glow[1]); b.set(x, y - p.th * 0.85 - 1, glow[0]); }
      // head + jaw
      const [nx0, ny0] = pts[n], hx = head, hy = ny0 - 1 - atk * 2, open = atk * 3;
      b.ellipse(hx - 1, hy, 5.5, 3.6, (dx, dy, nx, ny) => shade(skin, nx, ny));
      b.ellipse(hx + 1.5, hy + 2.4 + open * 0.6, 4.2, 1.5, skin[0]);
      if (open > 0.5) b.line(hx, hy + 1.2, hx + 4, hy + 1 + open * 0.5, pal.black, 1);
      b.set(hx + 1, hy - 1, glow[3]); b.set(hx + 2, hy - 1, glow[3]);
      if (atk > 0.15) { // fire breath
        for (let i = 0; i < 10; i++) { const d = 3 + i * 1.1 * (0.5 + atk), spread = i * 0.35; b.set(hx + 5 + d, hy + 1 + Math.sin(t * 30 + i) * spread, glow[i < 3 ? 3 : i < 6 ? 2 : 1]); }
        b.glow(hx + 9, hy + 1, 7 * atk + 2, 3 + 2 * atk, [255, 160, 40, Math.round(120 * atk)]);
      }
    },
  },

  yeti: {
    name: 'Frost Brute', blurb: 'A hulking, hunched ape of the ice worlds with knuckles that drag in the snow. Raises both fists and slams the ground.',
    gen(r) { return { hue: 195 + r() * 35, l: 0.66 + r() * 0.1, size: 7 + (r() * 3 | 0), horns: r() < 0.65, eyes: r() < 0.3 ? 3 : 2, mane: r() < 0.5, scars: r() < 0.35 }; },
    traits: (p) => `${p.horns ? 'horned · ' : ''}${p.eyes} eyes${p.mane ? ' · shaggy mane' : ''}${p.scars ? ' · scarred' : ''} · size ${p.size}`,
    draw(b, p, pal, st, t, act) {
      const fur = ramp(p.hue, 0.22, p.l), furD = ramp(p.hue, 0.25, p.l - 0.2), skin = ramp(p.hue + 15, 0.3, 0.3), eyeC = [140, 235, 255, 255];
      const move = st === 'move', ph = t * 6, S = p.size;
      const lift = act > 0 ? (act < 0.55 ? Math.sin(act / 0.55 * Math.PI / 2) : Math.max(0, 1 - (act - 0.55) / 0.12)) : 0;
      const bob = move ? -Math.abs(Math.cos(ph)) * 1.2 : Math.sin(t * 1.6) * 0.5 - lift * 1.5;
      const cx = 20, hip = GROUND - 4 + bob, back = hip - S * 1.2;
      const knuckle = (side) => move ? Math.sin(ph + (side > 0 ? 0 : Math.PI)) * 2.5 : 0;
      // back arm (darker)
      const bx = cx - 2, by = back + 2, bkx = bx + 2 + knuckle(-1) + lift * 4, bky = act > 0 ? by - 9 * lift + (1 - lift) * (GROUND - 1 - by) : GROUND - 1;
      b.line(bx, by, bkx, bky, furD[1], 3); b.ellipse(bkx, bky, 2, 1.6, skin[0]);
      legs(b, cx - 1, hip, 4, ph, move, furD[1], fur[1], 3, 0);
      // hunched body: big back hump sloping down to the head
      b.ellipse(cx - 1, hip - S * 0.5, S * 0.95, S * 0.75, (dx, dy, nx, ny) => shade(fur, nx, ny));
      b.ellipse(cx + 1, back + S * 0.25, S * 0.85, S * 0.6, (dx, dy, nx, ny) => shade(fur, nx, ny, 0.15));
      b.ellipse(cx + 1.5, hip - S * 0.35, S * 0.45, S * 0.45, (dx, dy, nx, ny) => shade(furD, nx, ny, -0.1)); // belly
      for (let x = -S; x <= S; x += 2) b.set(cx - 1 + x, hip - S * 0.5 + S * 0.75 * Math.sqrt(Math.max(0, 1 - (x / S) ** 2)) + 0.5, furD[2]); // shaggy hem
      if (p.mane) for (let i = 0; i < 5; i++) b.set(cx - 2 + i * 1.6, back - S * 0.3 + Math.abs(i - 2) * 0.6, fur[3]);
      if (p.scars) { b.line(cx - 3, back + 2, cx, back + 5, skin[2]); }
      // head: low and forward, dark face, glowing eyes, tusks
      const hx = cx + S * 0.75 + 2, hy = back + S * 0.4 - lift * 2;
      b.ellipse(hx, hy, 3.6, 3.2, (dx, dy, nx, ny) => shade(fur, nx, ny, 0.1));
      b.ellipse(hx + 1.5, hy + 0.6, 2.4, 2.2, (dx, dy, nx, ny) => shade(skin, nx, ny));
      if (p.eyes === 3) { b.set(hx + 0.6, hy - 0.4, eyeC); b.set(hx + 2.4, hy - 0.4, eyeC); b.set(hx + 1.5, hy - 1.4, eyeC); }
      else { b.set(hx + 0.8, hy - 0.2, eyeC); b.set(hx + 2.6, hy - 0.2, eyeC); }
      b.set(hx + 1, hy + 2.6, [250, 250, 245, 255]); b.set(hx + 3, hy + 2.6, [250, 250, 245, 255]); b.set(hx + 3, hy + 1.8, [250, 250, 245, 255]);
      if (p.horns) { b.line(hx - 2, hy - 2.5, hx - 4.5, hy - 4, skin[3]); b.set(hx - 5, hy - 3, skin[3]); b.line(hx + 1, hy - 3, hx, hy - 5.5, skin[3]); }
      // front arm: knuckles on the ground, or raised for the slam
      const fx = cx + S * 0.5, fy = back + 3;
      const kx = fx + 3 + knuckle(1) + lift * 1, ky = act > 0 ? fy - 10 * lift + (1 - lift) * (GROUND - 1 - fy) : GROUND - 1;
      b.line(fx, fy, (fx + kx) / 2 + 1.5, (fy + ky) / 2, fur[1], 4); b.line((fx + kx) / 2 + 1.5, (fy + ky) / 2, kx, ky, fur[1], 3);
      b.ellipse(kx + 0.5, ky, 2.4, 2, (dx, dy, nx, ny) => shade(skin, nx, ny));
      if (act > 0.66 && act < 0.95) { const k = (act - 0.66) / 0.29; for (let i = 0; i < 9; i++) { const x = kx + 2 + i * 1.6 * (0.5 + k), y = GROUND - (i % 3 === 1 ? 2 + k * 2 : i % 3 === 2 ? 1 : 0); b.set(x, y, [230, 248, 255, 255]); b.set(x - 0.5, y + 0.5, [150, 210, 255, 255]); } b.glow(kx + 6, GROUND - 1, 8, 2.5, [200, 235, 255, 110]); }
    },
  },

  puffer: {
    name: 'Spore Puffer', blurb: 'A floating mushroom balloon. It swells up, then bursts out a ring of choking spores.',
    gen(r) { return { hue: 280 + r() * 70, r: 6 + (r() * 3 | 0), cap: r() < 0.7, spots: 3 + (r() * 5 | 0), tend: 2 + (r() * 3 | 0), eyes: 1 + (r() * 2 | 0) }; },
    traits: (p) => `${p.cap ? 'capped' : 'bald'} · ${p.spots} spots · ${p.tend} tendrils`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const body = ramp(p.hue, 0.5, 0.5), cap = ramp(p.hue + 30, 0.6, 0.45), move = st === 'move';
      const swell = act > 0 ? (act < 0.6 ? act / 0.6 : 1 - (act - 0.6) / 0.4) : 0;
      const R = p.r * (1 + swell * 0.35 + Math.sin(t * 3) * 0.04), cx = 24 + (move ? Math.sin(t * 2) * 2 : 0), cy = 20 + Math.sin(t * 1.7) * 2;
      for (let i = 0; i < p.tend; i++) { const x0 = cx + (i - (p.tend - 1) / 2) * 3; let px = x0, py = cy + R - 1; for (let k = 1; k < 7; k++) { const x = x0 + Math.sin(t * 4 - k * 0.6 + i) * k * 0.3, y = cy + R - 1 + k; b.line(px, py, x, y, body[0]); px = x; py = y; } }
      b.ellipse(cx, cy, R, R * 0.92, (dx, dy, nx, ny) => shade(body, nx, ny));
      const rs = mulberry32(p.spots * 977); for (let i = 0; i < p.spots; i++) { const a = rs() * 6.28, d = rs() * 0.7; b.ellipse(cx + Math.cos(a) * d * R, cy + Math.sin(a) * d * R * 0.5 + 1, 1, 0.8, body[3]); }
      if (p.cap) b.ellipse(cx, cy - R * 0.55, R * 1.15, R * 0.55, (dx, dy, nx, ny) => shade(cap, nx, ny), (nx, ny) => ny < 0.2);
      for (let i = 0; i < p.eyes; i++) eye(b, cx + (p.eyes === 1 ? 2 : i * 4 - 1), cy + 1, 3, pal, 1);
      if (act > 0.6) { const k = (act - 0.6) / 0.4, rr = R + 3 + k * 12; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; b.set(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, i % 2 ? cap[3] : body[3]); } b.glow(cx, cy, rr, rr * 0.8, [...cap[2].slice(0, 3), Math.round(90 * (1 - k))]); }
    },
  },

  eel: {
    name: 'Storm Eel', blurb: 'A sky serpent that swims through thunderclouds. Coils up and lashes out with crackling lightning.',
    gen(r) { return { hue: 200 + r() * 80, segs: 12 + (r() * 6 | 0), th: 2.4 + r() * 1.2, fins: r() < 0.7, stripes: r() < 0.6, whisk: r() < 0.5 }; },
    traits: (p) => `${p.segs} segments${p.fins ? ' · finned' : ''}${p.stripes ? ' · zigzag stripes' : ''}`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const skin = ramp(p.hue, 0.55, 0.45), spark = [255, 255, 200, 255], move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const pts = [];
      for (let i = 0; i <= p.segs; i++) { const u = i / p.segs, x = 8 + u * 28 - atk * u * 4, y = 18 + Math.sin(t * (move ? 7 : 3.5) - i * 0.7) * (3 + atk * 2) * (0.4 + u * 0.6) + Math.sin(t * 1.5) * 1.5; pts.push([x, y, u]); }
      if (p.fins) for (let i = 2; i < p.segs - 2; i += 3) { const [x, y] = pts[i]; b.line(x, y - p.th, x - 2, y - p.th - 2.5, skin[2]); }
      for (const [x, y, u] of pts) { const r2 = p.th * (0.45 + 0.55 * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.9 + 0.2)); b.ellipse(x, y, r2 + 0.5, r2, (dx, dy, nx, ny) => shade(skin, nx, ny)); }
      if (p.stripes) for (let i = 1; i < p.segs; i += 2) { const [x, y] = pts[i]; b.set(x, y - 0.5, pal.accent[3]); }
      const [hx, hy] = pts[p.segs];
      b.ellipse(hx + 1.5, hy, p.th + 1.4, p.th + 0.6, (dx, dy, nx, ny) => shade(skin, nx, ny, 0.1));
      b.set(hx + 2.5, hy - 1, [255, 255, 160, 255]); b.set(hx + 3, hy - 1, [255, 255, 255, 255]);
      if (p.whisk) { b.line(hx + 3, hy + 1, hx + 6, hy + 3 + Math.sin(t * 5), skin[3]); }
      if (atk > 0.1) for (let i = 0; i < 12; i++) { const [x, y] = pts[(i * 5) % (p.segs + 1)]; const j = Math.sin(t * 40 + i * 3) * 3; b.set(x + j, y - p.th - 1 - Math.abs(j), spark); }
      if (atk > 0.4) { let x = hx + 4, y = hy; for (let k = 0; k < 6; k++) { const nx = x + 2, ny = y + (Math.random() - 0.5) * 4; b.line(x, y, nx, ny, spark); x = nx; y = ny; } b.glow(hx + 6, hy, 6, 4, [200, 220, 255, 120]); }
    },
  },

  drone: {
    name: 'Sentry Drone', blurb: 'A hovering robot left behind by someone long gone. Its lens charges red, then fires a laser.',
    gen(r) { return { hue: r() * 360, w: 5 + (r() * 3 | 0), h: 4 + (r() * 2 | 0), arms: r() < 0.6, dish: r() < 0.4, rust: r() < 0.4, lensHue: r() < 0.6 ? 0 : 190 }; },
    traits: (p) => `${p.rust ? 'rusted' : 'polished'} hull${p.arms ? ' · grabber arms' : ''}${p.dish ? ' · sensor dish' : ''}`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const metal = p.rust ? ramp(25, 0.35, 0.42) : ramp(215, 0.12, 0.55), trim = ramp(p.hue, 0.6, 0.5), lens = ramp(p.lensHue, 0.9, 0.5);
      const cx = 23, cy = 18 + Math.sin(t * 3) * 1.5 + (st === 'move' ? Math.sin(t * 8) * 0.6 : 0), charge = act > 0 ? Math.min(1, act / 0.5) : 0;
      // thruster
      for (let i = 0; i < 4; i++) b.set(cx + (Math.random() - 0.5) * 2, cy + p.h + 2 + i, i < 2 ? [255, 230, 150, 255] : [120, 200, 255, 160]);
      if (p.arms) for (const side of [-1, 1]) { const sx = cx + side * p.w, sy = cy + 1, ex = sx + side * 2, ey = sy + 4 + Math.sin(t * 2 + side) * 0.8; b.line(sx, sy, ex, ey, metal[0]); b.line(ex, ey, ex + side, ey + 1.5, metal[2]); }
      b.ellipse(cx, cy, p.w, p.h, (dx, dy, nx, ny) => { const c = shade(metal, nx, ny); return Math.abs(ny) < 0.12 ? trim[1] : c; });
      if (p.rust) { b.set(cx - p.w * 0.5, cy + 1, ramp(20, 0.6, 0.3)[1]); b.set(cx + 1, cy + p.h * 0.6, ramp(20, 0.6, 0.3)[1]); }
      // antenna / dish
      b.line(cx - 1, cy - p.h, cx - 2, cy - p.h - 4, metal[1]); b.set(cx - 2, cy - p.h - 5, Math.sin(t * 6) > 0 ? [255, 80, 60, 255] : metal[0]);
      if (p.dish) { b.line(cx + 2, cy - p.h, cx + 3, cy - p.h - 2, metal[1]); b.ellipse(cx + 3.5, cy - p.h - 3, 2, 1, metal[2]); }
      // lens
      b.ellipse(cx + p.w * 0.45, cy, 2.4, 2.4, metal[0]); b.ellipse(cx + p.w * 0.45 + 0.3, cy, 1.6, 1.6, lens[charge > 0.5 ? 3 : 1]); b.set(cx + p.w * 0.45 - 0.4, cy - 0.8, [255, 255, 255, 255]);
      if (charge > 0) b.glow(cx + p.w * 0.45, cy, 2 + charge * 3, 2 + charge * 3, [...lens[3].slice(0, 3), Math.round(140 * charge)]);
      if (act > 0.5 && act < 0.8) b.line(cx + p.w * 0.45 + 2, cy, 47, cy, lens[3], 1);
    },
  },

  maw: {
    name: 'Flesh Maw', blurb: 'A pulsing, rooted mouth-plant of the living worlds. Waits with lips shut, then lashes out a long tongue.',
    gen(r) { return { hue: 330 + r() * 40, r: 6 + (r() * 3 | 0), teeth: 3 + (r() * 3 | 0), tend: 3 + (r() * 3 | 0), veins: r() < 0.7, eyes: r() < 0.5 ? 0 : 1 + (r() * 3 | 0) }; },
    traits: (p) => `${p.teeth} teeth · ${p.tend} roots${p.veins ? ' · veined' : ''}${p.eyes ? ` · ${p.eyes} eye${p.eyes > 1 ? 's' : ''}` : ''}`,
    draw(b, p, pal, st, t, act) {
      const flesh = ramp(p.hue, 0.55, 0.45), lip = ramp(p.hue - 10, 0.7, 0.32), atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const beat = 1 + Math.sin(t * 3) * 0.06, cx = 22, cy = GROUND - p.r * 0.9, R = p.r * beat, open = st === 'hidden' ? 0 : 0.15 + atk * 0.85;
      for (let i = 0; i < p.tend; i++) { const a = (i / (p.tend - 1 || 1)) - 0.5; let px = cx + a * R, py = GROUND - 1; for (let k = 1; k < 6; k++) { const x = px + a * 2 + Math.sin(t * 2 + i + k) * 0.6, y = GROUND - (k % 2); b.line(px, py, x, y, lip[0]); px = x; py = y; } }
      b.ellipse(cx, cy, R, R * 0.95, (dx, dy, nx, ny) => { const c = shade(flesh, nx, ny); return p.veins && Math.abs(Math.sin(dx * 1.3 + dy * 0.7)) < 0.12 ? lip[1] : c; });
      // mouth: a horizontal slit that opens wide
      const mw = R * 0.85, mh = open * R * 0.7, my = cy - R * 0.1;
      b.ellipse(cx + 1, my, mw, Math.max(0.6, mh), (dx, dy, nx, ny) => (Math.abs(ny) > 0.7 ? lip[2] : pal.black));
      for (let i = 0; i < p.teeth; i++) { const x = cx + 1 + (i / (p.teeth - 1 || 1) - 0.5) * mw * 1.6; b.set(x, my - mh + 0.5, [245, 240, 220, 255]); b.set(x + 0.8, my + mh - 0.5, [245, 240, 220, 255]); }
      for (let i = 0; i < p.eyes; i++) eye(b, cx - R * 0.4 + i * 3, cy - R * 0.62, 2, pal, 1);
      if (atk > 0.2) { // tongue
        const len = atk * 22; let px = cx + mw * 0.6, py = my;
        for (let k = 1; k <= len; k++) { const x = cx + mw * 0.6 + k, y = my + Math.sin(k * 0.5 + t * 20) * 1.2 * (k / len); b.line(px, py, x, y, flesh[3], 2); px = x; py = y; }
        b.ellipse(px, py, 1.8, 1.5, lip[2]);
      }
    },
  },


  beetle: {
    name: 'Crystal Beetle', blurb: 'A heavy beetle whose shell has grown into living crystal. Lowers its head and charges, mandibles snapping.',
    gen(r) { return { hue: 170 + r() * 140, rx: 9 + (r() * 3 | 0), ry: 5 + (r() * 2 | 0), spikes: 2 + (r() * 3 | 0), sh: 4 + (r() * 5 | 0), horn: r() < 0.5, shell: 30 + r() * 30 }; },
    traits: (p) => `${p.spikes} crystal spires · spire height ${p.sh}${p.horn ? ' · horned' : ''}`,
    draw(b, p, pal, st, t, act) {
      const shell = ramp(p.hue + p.shell, 0.25, 0.3), cry = ramp(p.hue, 0.75, 0.6), leg = ramp(p.hue + p.shell, 0.2, 0.2);
      const move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0, ph = t * 12;
      const cx = 22 + atk * 4, cy = GROUND - 4 - p.ry * 0.55 + (move ? Math.abs(Math.sin(ph)) * -0.6 : 0);
      for (let j = 0; j < 3; j++) for (const back of [1, 0]) { // 6 legs
        const hx = cx - p.rx * 0.5 + j * p.rx * 0.5, sw = move ? Math.sin(ph + j * 2 + back * Math.PI) * 1.5 : 0;
        b.line(hx, cy + 1, hx + (back ? -2 : 2) + sw, cy + 3, leg[back ? 0 : 1], 1); b.line(hx + (back ? -2 : 2) + sw, cy + 3, hx + (back ? -3 : 3) + sw * 1.4, GROUND, leg[back ? 0 : 1], 1);
      }
      // crystal spires (behind the shell's top edge)
      for (let i = 0; i < p.spikes; i++) {
        const x = cx - p.rx * 0.55 + (i + 0.5) / p.spikes * p.rx * 1.1, h = p.sh * (0.7 + 0.3 * ((i * 7) % 3) / 2) + (i === Math.floor(p.spikes / 2) ? 2 : 0), w = 2 + (h > 6 ? 1 : 0), y0 = cy - p.ry * 0.6;
        for (let k = 0; k <= h; k++) { const ww = w * (1 - k / (h + 1)); for (let xx = -ww; xx <= ww; xx++) b.set(x + xx - k * 0.15, y0 - k, xx < 0 ? cry[1] : xx === 0 ? cry[3] : cry[2]); }
      }
      b.ellipse(cx, cy, p.rx, p.ry, (dx, dy, nx, ny) => { const c = shade(shell, nx, ny); return Math.abs(dx) < 0.6 && ny < 0.2 ? shell[0] : c; }, (nx, ny) => ny < 0.75);
      for (let i = 0; i < 4; i++) b.set(cx - p.rx * 0.6 + i * p.rx * 0.4, cy - p.ry * 0.2 + (i % 2), cry[2]); // crystal flecks
      // head + mandibles
      const hx = cx + p.rx * 0.9 + atk, hy = cy + 0.5 + atk;
      b.ellipse(hx, hy, 3, 2.6, (dx, dy, nx, ny) => shade(shell, nx, ny, 0.1));
      b.set(hx + 1, hy - 1, cry[3]);
      const snap = act > 0 ? Math.abs(Math.sin(act * Math.PI * 5)) * 1.5 : 0.5;
      b.line(hx + 2, hy - 0.5, hx + 5, hy - 1.5 - snap, cry[2]); b.line(hx + 2, hy + 1, hx + 5, hy + 2 + snap, cry[1]);
      if (p.horn) b.line(hx + 1, hy - 2, hx + 3, hy - 6, cry[3], 1);
      if (atk > 0.3) b.glow(cx, cy - p.ry, p.rx + 2, p.sh + 2, [...cry[3].slice(0, 3), Math.round(80 * atk)]);
    },
  },

  mutant: {
    name: 'Rad Mutant', blurb: 'Something that used to be a person, warped by radiation. Lumpy, glowing, with one huge arm. Spits radioactive goo.',
    gen(r) { return { hue: 70 + r() * 60, leg: 5 + (r() * 2 | 0), bigArm: r() < 0.7, eyes: 1 + (r() * 3 | 0), lumps: 2 + (r() * 4 | 0), glowHue: 90 + r() * 40, hair: r() < 0.3 }; },
    traits: (p) => `${p.eyes} eye${p.eyes > 1 ? 's' : ''} · ${p.lumps} glowing growths${p.bigArm ? ' · giant arm' : ''}`,
    draw(b, p, pal, st, t, act) {
      const skin = ramp(p.hue, 0.35, 0.42), glow = ramp(p.glowHue, 1, 0.55), rag = ramp(30, 0.2, 0.3), move = st === 'move', ph = t * 8;
      const atk = act > 0 ? Math.sin(act * Math.PI) : 0, lurch = move ? Math.sin(ph * 0.5) * 1 : 0;
      const cx = 21, hip = GROUND - p.leg + (move ? -Math.abs(Math.cos(ph)) : Math.sin(t * 2) * 0.4), top = hip - 8;
      // limping legs (one shorter)
      legs(b, cx, hip, p.leg, ph, move, rag[0], rag[1], 2, 1);
      b.line(cx - 2, top + 2, cx - 4 + lurch, top + 7, skin[0], 1); // small back arm
      // lumpy hunched torso
      b.ellipse(cx, top + 4, 4, 5, (dx, dy, nx, ny) => shade(skin, nx, ny));
      b.ellipse(cx - 1, hip - 1, 3.5, 2, rag[1]);
      const rs = mulberry32(p.lumps * 131 + (p.hue | 0));
      for (let i = 0; i < p.lumps; i++) { const lx = cx + (rs() - 0.5) * 7, ly = top + 1 + rs() * 7, lr = 1 + rs() * 1.3, f = 0.6 + 0.4 * Math.sin(t * 3 + i * 2); b.ellipse(lx, ly, lr, lr, f > 0.8 ? glow[3] : glow[2]); }
      // head tilted forward
      const hx = cx + 3 - atk, hy = top - 1 - atk * 1.5;
      b.ellipse(hx, hy, 3.2, 3, (dx, dy, nx, ny) => shade(skin, nx, ny, 0.05));
      if (p.hair) for (let i = 0; i < 3; i++) b.set(hx - 2 + i, hy - 3, rag[2]);
      for (let i = 0; i < p.eyes; i++) b.set(hx + 0.5 + (p.eyes === 1 ? 0.8 : i * 1.4), hy - 0.6 + (i === 1 ? -0.8 : 0), glow[3]);
      // mouth: opens and glows for the spit
      const mo = atk * 1.5; b.line(hx + 1, hy + 1.5, hx + 3, hy + 1.5 + mo, mo > 0.6 ? glow[3] : skin[0]);
      if (atk > 0.5) { b.glow(hx + 4, hy + 1.5, 3, 2, [...glow[3].slice(0, 3), 150]); b.set(hx + 5, hy + 2, glow[3]); }
      // front arm: huge and dragging, or normal
      const sx = cx + 2, sy = top + 2, sw = move ? Math.sin(ph) * 1.5 : 0;
      if (p.bigArm) { const ex = sx + 4 + sw, ey = GROUND - 2 - atk * 3; b.line(sx, sy, ex - 1, (sy + ey) / 2, skin[1], 3); b.line(ex - 1, (sy + ey) / 2, ex, ey, skin[1], 4); b.ellipse(ex + 0.5, ey + 0.5, 2.6, 2.2, (dx, dy, nx, ny) => shade(skin, nx, ny)); b.set(ex + 1, ey - 1, glow[2]); }
      else { b.line(sx, sy, sx + 3 + sw, sy + 5, skin[1], 1); }
    },
  },

  voidray: {
    name: 'Void Ray', blurb: 'A manta of the broken worlds, its body a window onto deep space. Glides silently, then fires an orb of void energy.',
    gen(r) { return { hue: 250 + r() * 70, span: 11 + (r() * 5 | 0), tail: 8 + (r() * 8 | 0), stars: 6 + (r() * 10 | 0), horns: r() < 0.6, edge: r() < 0.5 ? 'glow' : 'spines' }; },
    traits: (p) => `wingspan ${p.span * 2} · ${p.edge === 'glow' ? 'glowing' : 'spined'} edges${p.horns ? ' · head horns' : ''}`,
    float: true,
    draw(b, p, pal, st, t, act) {
      const edge = ramp(p.hue, 0.8, 0.55), dark = [14, 8, 30, 255], move = st === 'move', atk = act > 0 ? Math.sin(act * Math.PI) : 0;
      const cx = 22 + (move ? Math.sin(t * 2) * 2 : 0), cy = 20 + Math.sin(t * 1.6) * 2, flap = Math.sin(t * (move ? 5 : 2.5)) * (2.5 + atk);
      // tail
      let px = cx - 4, py = cy; for (let k = 1; k <= p.tail; k++) { const x = cx - 4 - k, y = cy + Math.sin(t * 3 - k * 0.5) * k * 0.15; b.line(px, py, x, y, k < p.tail - 2 ? edge[0] : edge[2]); px = x; py = y; }
      // wings: two big triangles (upper one bigger: we see the ray from slightly above), tips flapping
      const tri = (ax, ay, bx2, by2, cx2, cy2, fill) => {
        const minY = Math.floor(Math.min(ay, by2, cy2)), maxY = Math.ceil(Math.max(ay, by2, cy2)), minX = Math.floor(Math.min(ax, bx2, cx2)), maxX = Math.ceil(Math.max(ax, bx2, cx2));
        const e = (x0, y0, x1, y1, x, y) => (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0);
        for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
          const w0 = e(bx2, by2, cx2, cy2, x, y), w1 = e(cx2, cy2, ax, ay, x, y), w2 = e(ax, ay, bx2, by2, x, y);
          if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) b.set(x, y, fill(x, y));
        }
      };
      const wingFill = (x, y) => dark;
      const up = p.span * 0.75 + flap, dn = p.span * 0.45 - flap * 0.5;
      tri(cx + 5, cy - 1, cx - 7, cy - 1, cx - 4 - up * 0.25, cy - up, wingFill);
      tri(cx + 4, cy + 1, cx - 6, cy + 1, cx - 3 - dn * 0.2, cy + dn, wingFill);
      // glowing / spiny wing edges
      const edgeC = p.edge === 'glow' ? edge[3] : edge[1];
      b.line(cx + 5, cy - 1, cx - 4 - up * 0.25, cy - up, edgeC); b.line(cx - 4 - up * 0.25, cy - up, cx - 7, cy - 1, edge[1]);
      b.line(cx + 4, cy + 1, cx - 3 - dn * 0.2, cy + dn, edgeC); b.line(cx - 3 - dn * 0.2, cy + dn, cx - 6, cy + 1, edge[1]);
      if (p.edge === 'spines') for (let k = 1; k < 4; k++) { const u = k / 4; b.set(cx + 5 - (9 + up * 0.25) * u + 1, cy - 1 - up * u - 1, edge[2]); }
      // body core
      b.ellipse(cx + 1, cy, 6, 3, (dx, dy, nx, ny) => (Math.abs(ny) > 0.75 || nx > 0.85 ? edge[2] : dark));
      const rs = mulberry32(p.stars * 7 + (p.hue | 0));
      for (let i = 0; i < p.stars * 2; i++) { const x = cx - 8 + rs() * 14, y = cy - p.span * 0.7 + rs() * p.span * 1.1; if (b.get(Math.round(x), Math.round(y)) === dark) b.set(x, y, Math.sin(t * 4 + i) > 0.3 ? [255, 255, 255, 255] : edge[3]); }
      if (p.horns) { b.line(cx + 6, cy - 1, cx + 9, cy - 3, edge[2]); b.line(cx + 6, cy + 1, cx + 9, cy + 2.5, edge[2]); }
      b.set(cx + 5, cy - 0.5, edge[3]);
      if (atk > 0.1) { const r2 = 1 + atk * 3; b.glow(cx + 10, cy, r2 + 2, r2 + 2, [...edge[3].slice(0, 3), 120]); b.ellipse(cx + 10, cy, r2, r2, (dx, dy, nx, ny) => (Math.hypot(nx, ny) > 0.6 ? edge[3] : dark)); }
    },
  },
};


// ---------- game hookup ----------
const cache = new Map();
function get(look) {
  const key = look.kind + ':' + look.seed;
  let e = cache.get(key);
  if (!e) { const r = mulberry32(look.seed | 0); e = { pal: palette(r), buf: null }; e.p = SPECIES[look.kind].gen(r); e.buf = new Buf(W, H); cache.set(key, e); }
  return e;
}
const scratch = document.createElement('canvas'); scratch.width = W; scratch.height = H;
const sctx = scratch.getContext('2d');
const SCALE = 2.6, ATTACK = 0.6;
function has(kind) { return !!SPECIES[kind]; }
function paint(ctx, look, st, t, act, X, Y, z, flip, flash, dissolve, shadow) {
  const S = SPECIES[look.kind], e = get(look);
  e.buf.clear(); S.draw(e.buf, e.p, e.pal, st, t, act); e.buf.outline(e.pal.outline);
  sctx.clearRect(0, 0, W, H); e.buf.blit(sctx, flash, dissolve);
  const s = SCALE * z;
  if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y, (S.float ? 6 : 10) * s, 1.8 * s, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(X, Y); if (flip < 0) ctx.scale(-1, 1);
  ctx.drawImage(scratch, -24 * s, -GROUND * s, W * s, H * s);
  ctx.restore();
}
function draw(ctx, a, X, Y, z, time) {
  const L = a.sp.look, t = time + (a.animOff || 0);
  const st = a.hidden ? 'hidden' : a.animWalk ? 'move' : 'idle';
  const act = a.atkT > 0 ? Math.max(0.001, 1 - a.atkT / ATTACK) : 0;
  const flash = a.hurt > 0 && Math.floor(a.hurt * 30) % 2 === 0;
  paint(ctx, L, st, t, act, X + (a.hurt > 0 ? Math.sin(a.hurt * 60) * 2 * z : 0), Y, z, a.flip || 1, flash, 0, !a.hidden);
  return true;
}
function drawDeath(ctx, c, X, Y, z) {
  if (c.t > 1.3) return false;
  paint(ctx, c.sp.look, 'idle', 3 + c.t * 0.3, 0, X, Y, z, c.flip || 1, c.t < 0.12, Math.min(1, c.t / 1.2), c.t < 0.5);
  return true;
}
function drawShot(ctx, sh, X, Y, z, time) {
  const pal = sh.look && sh.look.seed != null && SPECIES[sh.look.kind] ? get(sh.look).pal : palette(mulberry32(7));
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  ctx.save();
  if (sh.kind === 'ray') { // ray-gun bolt
    ctx.translate(X, Y); ctx.rotate(Math.atan2(sh.vy, sh.vx));
    ctx.fillStyle = 'rgba(140,255,120,0.35)'; ctx.fillRect(-9 * z, -3 * z, 18 * z, 6 * z);
    ctx.fillStyle = '#d8ffb0'; ctx.fillRect(-7 * z, -1.2 * z, 14 * z, 2.4 * z);
  } else if (sh.kind === 'dust') { // a cloud of glittering stinging dust
    const s = 3 * z;
    for (let i = 0; i < 9; i++) { const ang = i * 2.4 + time * 5, d = (3 + (i % 3) * 3) * z;
      ctx.fillStyle = css(pal.accent[i % 2 ? 3 : 2], 0.9); ctx.fillRect(X + Math.cos(ang) * d - s / 2, Y + Math.sin(ang) * d - s / 2, s, s); }
  } else if (sh.kind === 'bolt') { // crackling lightning
    ctx.translate(X, Y); ctx.rotate(Math.atan2(sh.vy, sh.vx)); ctx.strokeStyle = '#ffffd0'; ctx.lineWidth = 2 * z; ctx.shadowColor = '#9ab8ff'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(-12 * z, 0); for (let i = -2; i <= 2; i++) ctx.lineTo(i * 5 * z, (Math.random() - 0.5) * 8 * z); ctx.stroke(); ctx.shadowBlur = 0;
  } else if (sh.kind === 'laser') { // red laser dart
    ctx.translate(X, Y); ctx.rotate(Math.atan2(sh.vy, sh.vx));
    ctx.fillStyle = 'rgba(255,60,60,0.35)'; ctx.fillRect(-12 * z, -3 * z, 24 * z, 6 * z); ctx.fillStyle = '#ffd0d0'; ctx.fillRect(-10 * z, -1 * z, 20 * z, 2 * z);
  } else if (sh.kind === 'goo') { // glowing radioactive blob
    ctx.fillStyle = 'rgba(150,255,60,0.3)'; ctx.beginPath(); ctx.arc(X, Y, 8 * z, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b6ff3a'; ctx.beginPath(); ctx.arc(X, Y, 4.5 * z + Math.sin(time * 20) * z, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f0ffd0'; ctx.fillRect(X - 2 * z, Y - 2 * z, 2 * z, 2 * z);
  } else if (sh.kind === 'orb') { // void orb: a hole full of stars
    ctx.fillStyle = css(pal.accent[3], 0.35); ctx.beginPath(); ctx.arc(X, Y, 9 * z, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0e0820'; ctx.beginPath(); ctx.arc(X, Y, 6 * z, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c49bff'; ctx.lineWidth = 1.5 * z; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(X + Math.cos(time * 9) * 3 * z, Y + Math.sin(time * 9) * 3 * z, 1.5 * z, 1.5 * z);
  } else { // a spinning crystal shard
    const s = 3 * z; ctx.translate(X, Y); ctx.rotate(time * 14);
    ctx.fillStyle = css(pal.accent[2], 0.35); ctx.fillRect(-4 * s, -4 * s, 8 * s, 8 * s);
    ctx.fillStyle = css(pal.accent[3]); ctx.beginPath(); ctx.moveTo(0, -3 * s); ctx.lineTo(1.6 * s, 0); ctx.lineTo(0, 3 * s); ctx.lineTo(-1.6 * s, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = css(pal.accent[1]); ctx.beginPath(); ctx.moveTo(0, -3 * s); ctx.lineTo(1.6 * s, 0); ctx.lineTo(0, 3 * s); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return true;
}
window.CodeAlien = { has, draw, drawDeath, drawShot, attackTime: () => ATTACK, SPECIES };
})();
