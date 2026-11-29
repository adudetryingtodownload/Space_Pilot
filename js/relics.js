// relics.js — rare artifacts recovered from raided outpost vaults. Each one boosts a stat.
// Rarity rises with raid difficulty: Rare → Epic → Legendary. You can attune up to 3 at once (Hold & Gear);
// the rest can be kept or sold. Bonuses are read by profile.js, pilot.js, missions.js and surface.js via Relics.bonus(stat).
(function () {
  'use strict';
  const P = window.Profile;
  const MAX_ATTUNED = 3;
  // stat: label, what the number means, value range per rarity [rare, epic, legendary]
  const STATS = {
    hull:     { label: 'Max hull',            pct: true,  r: [[5, 8], [9, 14], [15, 22]] },
    shield:   { label: 'Shield strength',     pct: true,  r: [[6, 10], [11, 16], [18, 26]] },
    speed:    { label: 'Ship speed',          pct: true,  r: [[3, 5], [6, 9], [10, 14]] },
    fire:     { label: 'Ship fire rate',      pct: true,  r: [[4, 6], [7, 10], [11, 15]] },
    pilotHp:  { label: 'Pilot health',        pct: false, r: [[20, 30], [35, 55], [60, 90]] },
    pilotDmg: { label: 'Pilot weapon damage', pct: true,  r: [[8, 12], [13, 20], [22, 32]] },
    harvest:  { label: 'Harvest speed',       pct: true,  r: [[10, 15], [16, 25], [28, 40]] },
    scan:     { label: 'Scanner range',       pct: true,  r: [[10, 15], [16, 25], [28, 40]] },
    cargo:    { label: 'Cargo space',         pct: false, r: [[10, 15], [18, 28], [30, 45]] },
    credits:  { label: 'Mission pay',         pct: true,  r: [[5, 8], [9, 14], [15, 22]] },
    xp:       { label: 'XP earned',           pct: true,  r: [[5, 8], [9, 14], [15, 22]] },
  };
  const RARITY = [
    { key: 'rare', name: 'Rare', color: '#5fb8ff' },
    { key: 'epic', name: 'Epic', color: '#c46cff' },
    { key: 'legendary', name: 'Legendary', color: '#ffb84a' },
  ];
  const A = ['Shattered', 'Humming', 'Gilded', 'Weeping', 'Burning', 'Silent', 'Hollow', 'Radiant', 'Obsidian', 'Starforged', 'Cursed', 'Living'];
  const N = ['Idol', 'Compass', 'Heart', 'Eye', 'Crown', 'Sigil', 'Lantern', 'Codex', 'Fang', 'Prism', 'Talisman', 'Engine'];
  const O = ['the Void', 'the First Pilots', 'Seven Suns', 'the Drowned Moon', 'the Iron Comet', 'the Last Fleet', 'Endless Night', 'the Star Kings'];
  const ICON = { hull: '🛡', shield: '💠', speed: '🚀', fire: '🔥', pilotHp: '❤', pilotDmg: '⚔', harvest: '⛏', scan: '📡', cargo: '📦', credits: '💰', xp: '⭐' };

  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // difficulty 1–5 → rarity odds: 1–2 mostly rare, 3–4 epic (some legendary), 5 half legendary
  function rollRarity(diff, r) {
    const leg = [0, 0, 0.02, 0.08, 0.2, 0.5][diff] || 0, epic = [0, 0.1, 0.25, 0.6, 0.7, 0.5][diff] || 0, x = r();
    return x < leg ? 2 : x < leg + epic ? 1 : 0;
  }
  function roll(diff, seed) {
    const r = mulberry32(seed | 0 || (Math.random() * 1e9) | 0);
    const ri = rollRarity(Math.max(1, Math.min(5, diff)), r), keys = Object.keys(STATS), stat = keys[(r() * keys.length) | 0];
    const [lo, hi] = STATS[stat].r[ri], value = Math.round(lo + r() * (hi - lo));
    const name = `${A[(r() * A.length) | 0]} ${N[(r() * N.length) | 0]} of ${O[(r() * O.length) | 0]}`;
    return { id: 'r' + Date.now().toString(36) + ((r() * 1e6) | 0), name, stat, value, rarity: RARITY[ri].key, worth: [1500, 4000, 10000][ri] * (1 + diff * 0.2) | 0 };
  }
  const data = () => P.data.relics || (P.data.relics = []);
  const attuned = () => data().filter((x) => x.active);
  function bonus(stat) { let s = 0; for (const x of attuned()) if (x.stat === stat) s += x.value; return s; }
  const mult = (stat) => 1 + bonus(stat) / 100;
  function add(relic) { relic.active = attuned().length < MAX_ATTUNED; data().push(relic); P.save(); return relic; }
  function toggle(id) {
    const x = data().find((q) => q.id === id); if (!x) return 'Not found.';
    if (!x.active && attuned().length >= MAX_ATTUNED) return `You can only attune ${MAX_ATTUNED} artifacts at once.`;
    x.active = !x.active; P.save(); return x.active ? `Attuned ${x.name}.` : `Unattuned ${x.name}.`;
  }
  function sell(id, priceMod) {
    const i = data().findIndex((q) => q.id === id); if (i < 0) return 0;
    const v = Math.round(data()[i].worth * (priceMod || 1)); data().splice(i, 1); P.data.credits += v; P.save(); return v;
  }
  const rarityOf = (x) => RARITY.find((q) => q.key === x.rarity) || RARITY[0];
  const describe = (x) => `${ICON[x.stat] || '✦'} +${x.value}${STATS[x.stat].pct ? '%' : ''} ${STATS[x.stat].label}`;

  window.Relics = { STATS, RARITY, MAX_ATTUNED, roll, add, toggle, sell, bonus, mult, list: data, attuned, rarityOf, describe };
})();
