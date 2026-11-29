// domains.js — multi-planet powers that control territory: several planets and the space around them.
// Deterministic from the seed (every player sees the same map of powers).
(function () {
  'use strict';
  const { mulberry32, hash2 } = window.World;
  const P = window.Profile;

  const CELL = 36000; // one possible power per cell of this size

  const KINDS = {
    accord: { label: 'Accord',        desc: 'Lawful military government. Patrols keep pirates scarce.',            faction: 'military', color: '#4da6ff' },
    clan:   { label: 'Pirate clan',   desc: 'Pirate territory ruled by a warlord. Black markets, smugglers, raids.', faction: 'pirate',   color: '#ff4d4d' },
    guild:  { label: 'Merchant guild', desc: 'Busy trade lanes, salvagers and the odd smuggler.',                  faction: 'trader',   color: '#ffd24a' },
    rebels: { label: 'Rebel worlds',  desc: 'Independent worlds that distrust lawmen and heroes alike.',           faction: 'rebel',    color: '#ff9a3d' },
    alien:  { label: 'Alien dominion', desc: 'An alien species rules these worlds and the space around them.',     faction: 'alien',    color: '#b070ff' },
  };
  const NAMES = {
    accord: [['Solace', 'Meridian', 'Aster', 'Concord', 'Vigil', 'Bastion'], [' Accord', ' Coalition', ' Protectorate']],
    clan:   [['Vorath', 'Red Maw', 'Black Fang', 'Skarr', 'Ironjaw', 'Grim Tide'], [' Clan', ' Clan', ' Raiders']],
    guild:  [['Ixlan', 'Orrin', 'Kessel', 'Tarvo', 'Lumen', 'Bracca'], [' Merchant Guild', ' Trade Combine']],
    rebels: [['Free', 'Unbound', 'Ember', 'Dawnward', 'Outer'], [' Rebel Worlds', ' Front']],
  };
  const WARLORD_A = ['Kragg', 'Vexa', 'Morrow', 'Rask', 'Drenna', 'Gorran', 'Sable'];
  const WARLORD_B = ['the Red', 'the Butcher', 'the Unbroken', 'the Hollow', 'the Cruel', 'Ironhand'];
  const ALIEN_SPRITES = [6, 10, 11, 15];

  let universe = null, seed = 0;
  const cells = new Map(), byId = new Map();

  function cell(i, j) {
    const key = i + ',' + j;
    if (cells.has(key)) return cells.get(key);
    let d = null;
    if (i === 0 && j === 0) {
      d = { id: 'd0:0', kind: 'accord', name: 'Haven Accord', x: 0, y: 0, radius: 13000 };
    } else {
      const r = mulberry32(hash2(i, j, seed + 911));
      if (r() < 0.62) {
        const roll = r();
        const kind = roll < 0.2 ? 'accord' : roll < 0.5 ? 'clan' : roll < 0.68 ? 'guild' : roll < 0.8 ? 'rebels' : 'alien';
        d = { id: `d${i}:${j}`, kind, x: (i + 0.2 + r() * 0.6) * CELL, y: (j + 0.2 + r() * 0.6) * CELL, radius: 9000 + r() * 6000 };
        if (kind === 'alien') {
          d.species = Planets.makeSpecies(r, r() < 0.5);
          d.name = d.species.name.replace(/(ans|i)$/, '') + ['an Dominion', ' Hive', ' Collective'][(r() * 3) | 0];
          d.sprite = ALIEN_SPRITES[(r() * ALIEN_SPRITES.length) | 0];
          d.color = `hsl(${d.species.hue},70%,60%)`;
        } else {
          const [a, b] = NAMES[kind];
          d.name = a[(r() * a.length) | 0] + b[(r() * b.length) | 0];
        }
        if (kind === 'clan') d.warlord = WARLORD_A[(r() * WARLORD_A.length) | 0] + ' ' + WARLORD_B[(r() * WARLORD_B.length) | 0];
      }
    }
    if (d) { d.color = d.color || KINDS[d.kind].color; byId.set(d.id, d); }
    cells.set(key, d);
    return d;
  }

  function at(x, y) {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    let best = null, bd = Infinity;
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++) {
        const d = cell(i, j); if (!d) continue;
        const dist = Math.hypot(x - d.x, y - d.y);
        if (dist < d.radius && dist / d.radius < bd) { bd = dist / d.radius; best = d; }
      }
    return best;
  }

  function near(x, y, range) {
    const out = [], n = Math.ceil(range / CELL) + 1;
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    for (let i = ci - n; i <= ci + n; i++)
      for (let j = cj - n; j <= cj + n; j++) {
        const d = cell(i, j);
        if (d && Math.hypot(x - d.x, y - d.y) < range + d.radius) out.push(d);
      }
    return out;
  }

  function capital(d) {
    if (d.capital !== undefined) return d.capital;
    const ps = universe.planetsNear(d.x, d.y, 7000);
    ps.sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y));
    d.capital = ps[0] || null;
    return d.capital;
  }

  // ---------- your standing with a power ----------
  function baseline(d) {
    const k = P.karma();
    switch (d.kind) {
      case 'accord': return 10 + k * 0.6;     // likes good pilots, hates criminals
      case 'clan': return -10 - k * 0.6;      // likes evil pilots
      case 'guild': return 15;                // business is business
      case 'rebels': return 10 - Math.abs(k) * 0.35; // distrust anyone extreme
      case 'alien': return d.species.hostile ? -50 : 20;
    }
    return 0;
  }
  const score = (d) => Math.round(baseline(d) + ((P.data.standing || {})[d.id] || 0));
  const hostile = (d) => !!d && score(d) < -25;
  function relation(d) {
    const s = score(d);
    return s < -25 ? { text: 'Hostile', color: '#ff5a4a' } : s < 10 ? { text: 'Wary', color: '#ffc24a' } : { text: 'Friendly', color: '#5ee08a' };
  }
  function adjust(d, delta, reason) {
    if (!d || !delta) return;
    const before = hostile(d);
    P.data.standing = P.data.standing || {};
    P.data.standing[d.id] = (P.data.standing[d.id] || 0) + delta;
    P.save();
    if (reason) P.events.push({ text: `${d.name}: ${reason} (${delta > 0 ? '+' : ''}${delta} standing)`, color: delta > 0 ? '#9fe0ff' : '#ffb0a0' });
    if (!before && hostile(d)) P.events.push({ text: `⚠ The ${d.name} now consider you an enemy.`, color: '#ff7a6a', big: true });
  }

  // ---------- warlords ----------
  const WARLORD_RESPAWN = 30 * 60 * 1000;
  const warlordAlive = (d) => !!d.warlord && !(P.data.warlords && Date.now() - (P.data.warlords[d.id] || 0) < WARLORD_RESPAWN);
  function warlordDefeated(d) { P.data.warlords = P.data.warlords || {}; P.data.warlords[d.id] = Date.now(); P.save(); }

  function init(u, s) { universe = u; seed = s; }

  window.Domains = { init, at, near, get: (id) => byId.get(id) || null, capital, score, hostile, relation, adjust, KINDS, warlordAlive, warlordDefeated, CELL };
})();
