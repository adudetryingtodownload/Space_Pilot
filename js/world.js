// world.js — deterministic procedural universe.
// SHARED CODE: runs in the browser now, and can run unchanged on a Node server later
// (multiplayer). Same seed => every player sees the exact same planets.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.World = factory();
})(this, function () {
  'use strict';

  // ---------- seeded randomness ----------
  function hash2(x, y, seed) {
    let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- planet types (index = sprite planet_N.png, N = index+1) ----------
  const PLANET_TYPES = [
    { key: 'ringed', label: 'Ringed Giant', color: '#c0604a' },
    { key: 'desert', label: 'Gas Giant', color: '#e0a040' },
    { key: 'ocean', label: 'Ocean World', color: '#5aa8d8' },
    { key: 'toxic', label: 'Toxic World', color: '#b050b0' },
    { key: 'barren', label: 'Barren Moon', color: '#b8bcc0' },
    { key: 'terran', label: 'Terran World', color: '#4ad08a' },
    // newer worlds (6+): assigned by their own dice (see retype), some only far from Haven
    { key: 'lava', label: 'Lava World', color: '#ff6a2a', min: 0 },
    { key: 'ice', label: 'Ice World', color: '#a8e8ff', min: 0 },
    { key: 'jungle', label: 'Jungle World', color: '#3fcf5a', min: 0 },
    { key: 'crystalw', label: 'Crystal World', color: '#7af0ff', min: 8000 },
    { key: 'storm', label: 'Storm World', color: '#8a9cff', min: 6000 },
    { key: 'rad', label: 'Radioactive World', color: '#b6ff3a', min: 12000 },
    { key: 'fungal', label: 'Fungal World', color: '#d07aff', min: 0 },
    { key: 'ruin', label: 'Ruin World', color: '#d9b56a', min: 20000 },
    { key: 'living', label: 'Living World', color: '#ff6a9a', min: 30000 },
    { key: 'shattered', label: 'Shattered World', color: '#a08cff', min: 40000 },
    { key: 'station', label: 'Derelict Station', color: '#b0bccc', min: 15000 },
    { key: 'spacestation', label: 'Space Station', color: '#ffd27a', min: Infinity }, // 17: orbital stations (never a retype result)
  ];
  const ST_A = ['Kestrel', 'Meridian', 'Halcyon', 'Corsair', 'Orison', 'Vantage', 'Lantern', 'Bulwark', 'Driftwood', 'Zenith', 'Anchorage', 'Tycho'];
  const ST_B = ['Station', 'Outpost', 'Waypoint', 'Exchange', 'Port', 'Hub'];
  // about half of all worlds become one of the newer types (own dice, so names/positions never change)
  function retype(p, cx, cy, seed) {
    const r = mulberry32(hash2(cx * 7 + 3, cy * 13 + 5, (seed ^ 0x5bd1e995) + 90210)); r(); r();
    if (r() > 0.5) return;
    const d = Math.hypot(p.x, p.y), ok = [];
    for (let i = 6; i < PLANET_TYPES.length; i++) if (d >= PLANET_TYPES[i].min) ok.push(i);
    p.type = ok[(r() * ok.length) | 0];
  }

  const SYL_A = ['Ka', 'Vor', 'Zan', 'Tel', 'Mir', 'Os', 'Ery', 'Dra', 'Quo', 'Hel', 'Ix', 'Nor', 'Bel', 'Cy', 'Ul', 'Rho', 'Sar', 'Gal', 'Ta', 'Ven'];
  const SYL_B = ['ra', 'lon', 'the', 'nix', 'dor', 'mus', 'tia', 'gar', 'vex', 'ros', 'lia', 'kan', 'phi', 'zen', 'bos', 'ria', 'tor', 'eon'];
  const SUFFIX = ['', '', '', ' Prime', ' II', ' III', ' IV', ' Major', ' Minor', ' VII'];
  function makeName(r) {
    let n = SYL_A[(r() * SYL_A.length) | 0] + SYL_B[(r() * SYL_B.length) | 0];
    if (r() < 0.3) n += SYL_B[(r() * SYL_B.length) | 0];
    return n + SUFFIX[(r() * SUFFIX.length) | 0];
  }

  const CHUNK = 3000; // world units per chunk (square)

  function genChunk(cx, cy, seed) {
    const r = mulberry32(hash2(cx, cy, seed));
    const planets = [];
    if (cx === 0 && cy === 0) {
      // Starting system: always a friendly planet near spawn.
      planets.push({ id: '0:0', x: 650, y: -450, r: 140, type: 5, name: 'Haven' });
    } else if (r() < 0.5) {
      const radius = 75 + r() * 115;
      // keep planets inside the chunk interior so neighbours never overlap
      const margin = 300 + radius;
      planets.push({
        id: cx + ':' + cy,
        x: cx * CHUNK + margin + r() * (CHUNK - margin * 2),
        y: cy * CHUNK + margin + r() * (CHUNK - margin * 2),
        r: radius,
        type: (r() * 6) | 0, // the original 6 types (keeps old planets the same); retype() below swaps in the newer ones
        name: makeName(r),
      });
      retype(planets[planets.length - 1], cx, cy, seed);
    } else {
      // empty system: rarely an orbital space station (own dice). Rarer near Haven, better equipped farther out.
      const rs = mulberry32(hash2(cx * 5 + 1, cy * 11 + 7, (seed ^ 0x2545f491) + 4040)); rs(); rs();
      const d = Math.hypot((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK);
      if (d > 4500 && rs() < Math.min(0.07, 0.016 + d / 900000)) {
        planets.push({ id: cx + ':' + cy, x: cx * CHUNK + 700 + rs() * (CHUNK - 1400), y: cy * CHUNK + 700 + rs() * (CHUNK - 1400), r: 110, type: 17, station: true,
          tier: Math.min(4, 1 + Math.floor(d / 18000)), name: ST_A[(rs() * ST_A.length) | 0] + ' ' + ST_B[(rs() * ST_B.length) | 0] });
      }
    }
    return { cx, cy, planets };
  }

  class Universe {
    constructor(seed) { this.seed = seed; this.cache = new Map(); }
    chunk(cx, cy) {
      const key = cx + ',' + cy;
      let c = this.cache.get(key);
      if (!c) {
        if (this.cache.size > 6000) this.cache.clear();
        c = genChunk(cx, cy, this.seed);
        this.cache.set(key, c);
      }
      return c;
    }
    // all planets whose centre is within `range` of (x,y)
    planetsNear(x, y, range) {
      const out = [];
      const c0x = Math.floor((x - range) / CHUNK), c1x = Math.floor((x + range) / CHUNK);
      const c0y = Math.floor((y - range) / CHUNK), c1y = Math.floor((y + range) / CHUNK);
      const r2 = range * range;
      for (let cx = c0x; cx <= c1x; cx++)
        for (let cy = c0y; cy <= c1y; cy++)
          for (const p of this.chunk(cx, cy).planets) {
            const dx = p.x - x, dy = p.y - y;
            if (dx * dx + dy * dy <= r2) out.push(p);
          }
      return out;
    }
    nearestPlanet(x, y, maxRange = 20000) {
      let best = null, bd = Infinity;
      for (const p of this.planetsNear(x, y, maxRange)) {
        const d = Math.hypot(p.x - x, p.y - y) - p.r;
        if (d < bd) { bd = d; best = p; }
      }
      return best ? { planet: best, dist: Math.max(0, bd) } : null;
    }
  }

  return { Universe, CHUNK, PLANET_TYPES, hash2, mulberry32 };
});
