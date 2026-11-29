// pilot.js — pilot XP, levels (1–200), ranks, level bonuses and unlocks, plus the Pilot Record screen (K).
// XP comes from missions, kills, scans, first landings, new species, ancient ruins, wormholes and wrecks.
// Everything is worth more the farther you are from Haven (up to ×3).
// Pacing (curve v2): level L → L+1 costs 100 + 12·L^1.7 XP. ~3k XP reaches level 10, ~180k level 50,
// ~1.1M level 100, ~7.2M level 200 — about an hour a day for a year at a typical ~20k XP an hour.
(function () {
  'use strict';
  const P = window.Profile;
  const MAX_LEVEL = 200;
  const need = (L) => Math.round(100 + 12 * Math.pow(L, 1.7));
  const CURVE = 2;

  const RANKS = [[1, 'Cadet'], [5, 'Ensign'], [10, 'Pilot'], [20, 'Lieutenant'], [35, 'Commander'], [50, 'Captain'],
    [75, 'Ace'], [100, 'Commodore'], [130, 'Admiral'], [160, 'Legend'], [200, 'Star-Walker']];
  // milestone unlocks. hidden: shown as ??? until reached. event: unlocks a new random event.
  const PERKS = [
    { lvl: 5,   key: 'slot1',     icon: '📋', name: 'Extra Contract',          desc: 'Run one more mission at a time.' },
    { lvl: 8,   key: 'hold',      icon: '📦', name: 'Packing Expert',          desc: '+15 ship cargo space.' },
    { lvl: 12,  key: 'salvage',   icon: '🔧', name: 'Scrapper',                desc: 'Destroyed ships leave wrecks more often, and wrecks hold 25% more credits.' },
    { lvl: 15,  key: 'derelicts', icon: '📡', name: 'Event: Derelict Signals', desc: 'Now and then you pick up a signal from a derelict ship drifting nearby. Reach it before the salvagers do.', event: true },
    { lvl: 20,  key: 'slot2',     icon: '📋', name: 'Busy Pilot',              desc: 'Run one more mission at a time.' },
    { lvl: 25,  key: 'ruinsense', icon: '🏛', name: 'Ancient Sense',           desc: 'Any planet scan now tells you whether the planet has ancient ruins.', hidden: true },
    { lvl: 30,  key: 'fuel',      icon: '⚡', name: 'Reserve Tank',            desc: 'Carry 2 more warp cells.' },
    { lvl: 35,  key: 'aces',      icon: '🎯', name: 'Event: Ace Bounties',     desc: 'Named pirate aces start hunting the lanes. Tough fights with big bounties.', event: true },
    { lvl: 40,  key: 'slot3',     icon: '📋', name: 'Contractor',              desc: 'Run one more mission at a time.' },
    { lvl: 50,  key: 'whispers',  icon: '🔮', name: 'Relic Whispers',          desc: 'The sector map (M) hints at where the nearest unclaimed one-of-a-kind relic lies.', hidden: true },
    { lvl: 65,  key: 'shields',   icon: '🛡', name: 'Shield Tuning',           desc: '+20% shield strength.' },
    { lvl: 75,  key: 'reflex',    icon: '⚔', name: 'Veteran Reflexes',        desc: 'Ship guns fire 10% faster.' },
    { lvl: 100, key: 'gold',      icon: '✨', name: 'Golden Wake',             desc: 'Your engine trail burns gold.' },
    { lvl: 125, key: 'slot4',     icon: '📋', name: 'Fleet Contractor',        desc: 'Run one more mission at a time.' },
    { lvl: 150, key: 'fortune',   icon: '💰', name: 'Fortune Hunter',          desc: 'Wrecks are three times as likely to hold a warp cell, and their credits are doubled.', hidden: true },
    { lvl: 175, key: 'lucky',     icon: '🍀', name: 'Lucky Star',              desc: '1 in 10 chance any XP you earn is doubled.', hidden: true },
    { lvl: 200, key: 'legend',    icon: '🌟', name: 'Star-Walker',             desc: 'The highest rank in the galaxy. Your ship wears a halo of starlight.' },
  ];

  function data() {
    const d = P.data;
    if (!d.pilot || typeof d.pilot.level !== 'number') d.pilot = { level: 1, xp: 0, total: 0, curve: CURVE };
    if (d.pilot.curve !== CURVE) { // the level curve changed: recompute level from total XP earned
      const p = d.pilot; let L = 1, x = p.total || 0;
      while (L < MAX_LEVEL && x >= need(L)) { x -= need(L); L++; }
      p.level = L; p.xp = L >= MAX_LEVEL ? 0 : x; p.curve = CURVE;
    }
    return d.pilot;
  }
  const level = () => data().level;
  const has = (key) => { const p = PERKS.find((x) => x.key === key); return !!p && level() >= p.lvl; };
  const rank = (L = level()) => { let r = RANKS[0][1]; for (const [l, n] of RANKS) if (L >= l) r = n; return r; };
  const distMult = (at) => (at && isFinite(at.x) ? 1 + Math.min(2, Math.hypot(at.x, at.y) / 50000) : 1);

  const recent = [];     // recent gains for the HUD: { amt, reason, at }
  let lastUp = null;     // { level, perk, rank, at } for the level-up banner

  // Add XP. `at` (anything with x/y) applies the distance bonus. Returns the XP actually given.
  function gain(base, reason, at) {
    if (!(base > 0)) return 0;
    const d = data();
    let amt = Math.max(1, Math.round(base * distMult(at) * (window.Relics ? Relics.mult('xp') : 1)));
    if (has('lucky') && Math.random() < 0.1) { amt *= 2; reason += ' · lucky ×2'; }
    d.total += amt;
    recent.push({ amt, reason, at: performance.now() }); if (recent.length > 5) recent.shift();
    if (d.level < MAX_LEVEL) {
      d.xp += amt;
      while (d.level < MAX_LEVEL && d.xp >= need(d.level)) { d.xp -= need(d.level); d.level++; levelUp(d.level); }
      if (d.level >= MAX_LEVEL) d.xp = 0;
    }
    P.save();
    return amt;
  }
  function levelUp(L) {
    const perk = PERKS.find((p) => p.lvl === L), rk = RANKS.find((r) => r[0] === L);
    let text = `⭐ Level ${L}!`;
    if (rk) text += ` New rank: ${rk[1]}.`;
    if (perk) text += ` Unlocked: ${perk.name}. ${perk.desc}`;
    P.events.push({ text, color: '#ffe066', big: true });
    lastUp = { level: L, perk, rank: rk && rk[1], at: performance.now() };
    window.dispatchEvent(new CustomEvent('pilot-levelup', { detail: { level: L, perk } }));
  }

  function info() {
    const d = data(), n = d.level >= MAX_LEVEL ? 0 : need(d.level);
    return { level: d.level, xp: d.xp, need: n, total: d.total, frac: n ? d.xp / n : 1, rank: rank(d.level), max: d.level >= MAX_LEVEL };
  }

  // ----- bonuses (read by profile.js / missions.js / game.js) -----
  const L1 = () => level() - 1;
  const B = {
    creditMult: () => 1 + 0.005 * L1(),   // mission pay: +0.5% per level (+99.5% at 200)
    hullMult: () => 1 + 0.0025 * L1(),    // max hull: +0.25% per level
    scanMult: () => 1 - 0.002 * L1(),     // scan time: −0.2% per level
    speedMult: () => 1 + 0.001 * L1(),    // thrust & top speed: +0.1% per level
    missionSlots: () => ['slot1', 'slot2', 'slot3', 'slot4'].filter(has).length,
    cargoBonus: () => (has('hold') ? 15 : 0),
    fuelBonus: () => (has('fuel') ? 2 : 0),
    shieldMult: () => (has('shields') ? 1.2 : 1),
    fireMult: () => (has('reflex') ? 0.9 : 1),
  };

  // ----- Pilot Record screen (K) -----
  const root = document.getElementById('pilot');
  let onClose = null;
  const pct = (x) => `${(x * 100).toFixed(1).replace(/\.0$/, '')}%`;
  function render() {
    const I = info(), L = I.level, nextRank = RANKS.find((r) => r[0] > L), nextPerk = PERKS.find((p) => p.lvl > L);
    const bonus = [
      ['Mission pay', '+' + pct(B.creditMult() - 1)], ['Max hull', '+' + pct(B.hullMult() - 1)],
      ['Scan time', '−' + pct(1 - B.scanMult())], ['Ship speed', '+' + pct(B.speedMult() - 1)],
    ];
    const perks = PERKS.map((p) => {
      const got = L >= p.lvl, secret = p.hidden && !got;
      return `<div class="pl-perk ${got ? 'got' : ''} ${p.event ? 'ev' : ''}"><span class="lv">Lv ${p.lvl}</span><span class="ic">${secret ? '❔' : p.icon}</span>
        <div><b>${secret ? 'Hidden feature' : p.name}</b><p class="muted small">${secret ? 'Reach this level to find out.' : p.desc}</p></div><span class="st">${got ? '✔' : '🔒'}</span></div>`;
    }).join('');
    root.innerHTML = `<div class="db-wrap">
      <div class="db-list pl-left">
        <div class="db-title"><h1>Pilot Record</h1><p class="muted">${P.data.meta && P.data.meta.pilot ? P.data.meta.pilot : 'Pilot'}</p></div>
        <div class="pl-level"><div class="pl-num">${L}</div><div><div class="pl-rank">${I.rank}</div><div class="muted small">${I.max ? 'Maximum level reached' : `Level ${L} of ${MAX_LEVEL}`}</div></div></div>
        <div class="pl-bar"><i style="width:${(I.frac * 100).toFixed(1)}%"></i></div>
        <p class="small">${I.max ? 'You have nothing left to prove.' : `${I.xp.toLocaleString()} / ${I.need.toLocaleString()} XP to level ${L + 1}`}<br><span class="muted">${I.total.toLocaleString()} XP earned in total</span></p>
        ${nextRank ? `<p class="small muted">Next rank: <b>${nextRank[1]}</b> at level ${nextRank[0]}</p>` : ''}
        ${nextPerk ? `<p class="small muted">Next unlock: <b>${nextPerk.hidden ? 'a hidden feature' : nextPerk.name}</b> at level ${nextPerk.lvl}</p>` : ''}
        <h3>Level bonuses</h3>
        <div class="pl-bonus">${bonus.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
        <h3>Earning XP</h3>
        <p class="small muted">Missions · destroying ships · beating planet bosses and warlords · scanning planets · first landings · new species · discovering and excavating ancient ruins · charting wormholes · salvaging wrecks. Everything is worth more the farther you are from Haven (up to ×3).</p>
        <button data-a="close">Close (K / Esc)</button>
      </div>
      <div class="db-detail"><h3>Wardrobe &amp; companion</h3><div class="wardrobe">${window.CrewPicker ? CrewPicker.html(P.look()) : ''}</div><h3>Unlocks</h3>${perks}</div></div>`;
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'close') { close(); return; }
    if (window.CrewPicker) { const L = Object.assign({}, P.look()); if (CrewPicker.apply(L, b.dataset.a, b.dataset.k)) { P.setLook(L); const d = root.querySelector('.db-detail'), y = d ? d.scrollTop : 0; render(); const d2 = root.querySelector('.db-detail'); if (d2) d2.scrollTop = y; } }
  });
  function open(c) { onClose = c && c.onClose; render(); root.classList.remove('hidden'); }
  function close() { root.classList.add('hidden'); if (onClose) onClose(); }
  const isOpen = () => !root.classList.contains('hidden');

  window.Pilot = Object.assign({ MAX_LEVEL, RANKS, PERKS, need, gain, info, level, has, rank, distMult, recent, get lastUp() { return lastUp; }, open, close, isOpen }, B);
})();
