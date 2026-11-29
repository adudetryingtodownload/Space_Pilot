// profile.js — everything the player owns: credits, cargo, gear, weapons, ship upgrades.
// Saved in the browser (localStorage). In multiplayer this would live on the server.
(function () {
  'use strict';
  // ----- save slots -----
  const SLOTS = 5;
  const slotKey = (n) => 'spacepilot-slot-' + n;
  const ACTIVE_KEY = 'spacepilot-active-slot';
  try { // move the old single save into slot 1
    const legacy = localStorage.getItem('spacepilot-save-v1');
    if (legacy && !localStorage.getItem(slotKey(1))) { localStorage.setItem(slotKey(1), legacy); localStorage.setItem(ACTIVE_KEY, '1'); }
  } catch (e) {}
  let slot = 1;
  try { slot = Math.min(SLOTS, Math.max(1, +localStorage.getItem(ACTIVE_KEY) || 1)); } catch (e) {}
  let KEY = slotKey(slot);
  let frozen = false; // while the main menu is up nothing is written

  // playable ships (art: assets/ships/ship_N.png). Multipliers stack with upgrades.
  const SHIP_MODELS = {
    vanguard: { name: 'Vanguard', sprite: 1, role: 'All-rounder',  desc: 'Balanced in every way. A good first ship.', speed: 1, turn: 1, hull: 0, cargo: 0, fire: 1 },
    ranger:   { name: 'Ranger',   sprite: 2, role: 'Explorer',     desc: 'Quick and light, with a little extra hold space for long trips.', speed: 1.15, turn: 1.05, hull: -20, cargo: 15, fire: 1 },
    scarab:   { name: 'Scarab',   sprite: 3, role: 'Hauler',       desc: 'A huge cargo hold and a sturdy frame, but slow to get going.', speed: 0.88, turn: 0.9, hull: 15, cargo: 50, fire: 1 },
    falcon:   { name: 'Falcon',   sprite: 4, role: 'Interceptor',  desc: 'The fastest, most agile ship around. Paper thin.', speed: 1.28, turn: 1.25, hull: -35, cargo: -20, fire: 1 },
    bulwark:  { name: 'Bulwark',  sprite: 5, role: 'Tank',         desc: 'Soaks up punishment. Turns like a barge.', speed: 0.85, turn: 0.85, hull: 60, cargo: 0, fire: 1 },
    wraith:   { name: 'Wraith',   sprite: 6, role: 'Gunship',      desc: 'Guns fire 20% faster. Trades a little speed and cargo for it.', speed: 0.95, turn: 1, hull: 0, cargo: -10, fire: 0.8 },
  };
  const DIFFICULTY = {
    easy:   { name: 'Easy',   desc: 'Enemies hit softer. More starting credits.', dmg: 0.6, credits: 2500 },
    normal: { name: 'Normal', desc: 'The intended experience.', dmg: 1, credits: 1000 },
    hard:   { name: 'Hard',   desc: 'Enemies hit much harder. You start nearly broke.', dmg: 1.5, credits: 400 },
  };
  const BACKGROUNDS = {
    drifter: { name: 'Drifter',        desc: 'No past, no baggage. Start neutral.' },
    trader:  { name: 'Trader',         desc: '+1,500 credits and a Cargo Bay Expansion.' },
    hunter:  { name: 'Bounty Hunter',  desc: 'Starts with a Pulse Laser and a reputation for doing good (+15).' },
    explorer:{ name: 'Explorer',       desc: 'Planet Scanner Mk2 and a Vacuum Suit.' },
    outlaw:  { name: 'Outlaw',         desc: 'Missile Rack with 12 missiles and 4 contraband. Known as a troublemaker (-30).' },
  };
  const { ITEMS, RESOURCES, FOUND, UNIQUES, SPECIALS, SKILLS } = window.Planets;

  const WEAPONS = {
    blaster: { name: 'Blaster',     cooldown: 0.32, damage: 1, pellets: 1, speed: 720, spread: 0 },
    pulse:   { name: 'Pulse Rifle', cooldown: 0.17, damage: 2, pellets: 1, speed: 950, spread: 0 },
    scatter: { name: 'Scatter Gun', cooldown: 0.6,  damage: 1, pellets: 5, speed: 680, spread: 0.55 },
    // found in ruins
    lance:    { name: 'Precursor Lance', cooldown: 0.35, damage: 3, pellets: 1, speed: 1300, spread: 0, pierce: true, color: '#ff9af0' },
    repeater: { name: 'Void Repeater',   cooldown: 0.07, damage: 1, pellets: 1, speed: 1000, spread: 0.1, color: '#b9a0ff' },
    nova:     { name: 'Nova Launcher',   cooldown: 0.8,  damage: 4, pellets: 1, speed: 600,  spread: 0, splash: 85, color: '#ffd24a' },
    ember:    { name: 'Ember of Vael',   cooldown: 0.15, damage: 6, pellets: 1, speed: 1400, spread: 0, pierce: true, color: '#fff3c0' },
    // sold at armories (the better ones only far from Haven)
    needler:     { name: 'Needler SMG',        cooldown: 0.09, damage: 1,  pellets: 1, speed: 900,  spread: 0.14, color: '#9fffb0' },
    ion:         { name: 'Ion Blaster',        cooldown: 0.24, damage: 3,  pellets: 1, speed: 1000, spread: 0, color: '#7fd3ff' },
    marksman:    { name: 'Marksman Rifle',     cooldown: 0.75, damage: 9,  pellets: 1, speed: 1700, spread: 0, pierce: true, color: '#ffffff' },
    grenade:     { name: 'Grenade Launcher',   cooldown: 0.9,  damage: 5,  pellets: 1, speed: 520,  spread: 0, splash: 95, color: '#ffb84a' },
    plasmashot:  { name: 'Plasma Shotgun',     cooldown: 0.7,  damage: 2.2, pellets: 7, speed: 760, spread: 0.7, color: '#ff7af0' },
    heavyrep:    { name: 'Heavy Repeater',     cooldown: 0.09, damage: 2.2, pellets: 1, speed: 1050, spread: 0.08, color: '#ffd24a' },
    singularity: { name: 'Singularity Lobber', cooldown: 1.2,  damage: 12, pellets: 1, speed: 430,  spread: 0, splash: 150, color: '#b38cff' },
    // rare: city elder quests and cave bosses only
    arcstaff:    { name: 'Arc Caster',     cooldown: 0.22, damage: 2.5, pellets: 1, speed: 1200, spread: 0, pierce: true, color: '#7fe8ff' },
    cryorifle:   { name: 'Cryo Rifle',     cooldown: 0.28, damage: 4,   pellets: 1, speed: 1400, spread: 0, color: '#bff4ff' },
    voidbow:     { name: 'Void Bow',       cooldown: 0.6,  damage: 11,  pellets: 1, speed: 1600, spread: 0, pierce: true, color: '#c49bff' },
    magmacannon: { name: 'Magma Cannon',   cooldown: 0.85, damage: 7,   pellets: 1, speed: 600,  spread: 0, splash: 120, color: '#ff7a2a' },
    spinegun:    { name: 'Spine Launcher', cooldown: 0.5,  damage: 2.6, pellets: 4, speed: 950,  spread: 0.4, color: '#ffd8b0' },
  };

  // ship weapons: slot primary (Space) or secondary (F, uses ammo)
  const SHIP_WEAPONS = {
    sw_blaster: { slot: 'primary', name: 'Twin Blasters', cd: 0.14, speed: 1250, dmg: 1, life: 1.0, kind: 'blaster' },
    sw_laser:   { slot: 'primary', name: 'Pulse Laser',   cd: 0.08, speed: 1700, dmg: 0.6, life: 0.7, kind: 'laser' },
    sw_cannon:  { slot: 'primary', name: 'Heavy Cannon',  cd: 0.45, speed: 950,  dmg: 4, life: 1.2, kind: 'cannon' },
    sw_flak:    { slot: 'primary', name: 'Flak Scatter',  cd: 0.5,  speed: 1100, dmg: 1, life: 0.55, kind: 'flak', pellets: 5, spread: 0.35 },
    sw_rail:    { slot: 'primary', name: 'Railgun',       cd: 1.1,  speed: 2800, dmg: 6, life: 0.8, kind: 'rail', pierce: true },
    sw_missile: { slot: 'secondary', name: 'Missile Rack', ammo: 'missile', cd: 0.5, speed: 560, dmg: 4, life: 4, kind: 'missile', homing: true },
    sw_torpedo: { slot: 'secondary', name: 'Torpedo Bay',  ammo: 'torpedo', cd: 1.5, speed: 420, dmg: 12, life: 5, kind: 'torpedo', splash: 160 },
    sw_mines:   { slot: 'secondary', name: 'Mine Layer',   ammo: 'mine',    cd: 0.6, dmg: 6, kind: 'mine', splash: 130 },
    sw_emp:     { slot: 'secondary', name: 'EMP Pulse',    ammo: 'emp',     cd: 3, kind: 'emp', radius: 650, stun: 3.5 },
    sw_gatling: { slot: 'primary', name: 'Gatling Blaster',   cd: 0.06, speed: 1350, dmg: 0.75, life: 0.9, kind: 'blaster', jitter: 0.09 },
    sw_storm:   { slot: 'primary', name: 'Storm Laser Array', cd: 0.13, speed: 1750, dmg: 0.8, life: 0.7, kind: 'laser', pellets: 3, spread: 0.22 },
    sw_plasma:  { slot: 'primary', name: 'Plasma Lance',      cd: 0.55, speed: 1300, dmg: 7, life: 1.0, kind: 'cannon', pierce: true },
    sw_hellfire: { slot: 'primary', name: 'Hellfire Flak',    cd: 0.55, speed: 1150, dmg: 1.7, life: 0.6, kind: 'flak', pellets: 9, spread: 0.6 },
    sw_ion:     { slot: 'primary', name: 'Ion Cannon',        cd: 1.4,  speed: 3300, dmg: 15, life: 0.8, kind: 'rail', pierce: true },
    sw_swarm:   { slot: 'secondary', name: 'Swarm Pods',   ammo: 'missile', ammoCost: 2, cd: 1.2, speed: 600, dmg: 3, life: 3.5, kind: 'missile', homing: true, volley: 4 },
    sw_nova:    { slot: 'secondary', name: 'Nova Torpedo', ammo: 'torpedo', ammoCost: 2, cd: 3, speed: 380, dmg: 32, life: 5.5, kind: 'torpedo', splash: 330 },
  };
  const AMMO_CAP = { missile: 24, torpedo: 6, mine: 16, emp: 4 };
  const AMMO_NAMES = { missile: 'missiles', torpedo: 'torpedoes', mine: 'mines', emp: 'EMP charges' };
  const SNAP_KEYS = ['ship', 'owned', 'weapon', 'primary', 'secondary', 'cargo', 'pack', 'artifacts', 'fuel', 'ammo'];
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function fresh() {
    return {
      meta: { pilot: 'Pilot', model: 'vanguard', difficulty: 'normal', background: 'drifter', seed: 1337, created: Date.now(), lastPlayed: Date.now(), playTime: 0, pos: null,
        look: { suit: 'pathfinder', color: 0, pet: 'pup', petColor: 0 } }, // astronaut suit + companion (crew.js)
      credits: 1000, cargo: {}, pack: {}, owned: {}, weapon: 'blaster',
      primary: 'sw_blaster', secondary: null, ammo: { missile: 0, torpedo: 0, mine: 0, emp: 0 }, fuel: 0,
      storage: { cargo: {}, artifacts: [] }, // home base storage — never lost
      homeSave: null,                        // snapshot of your ship from the last time you docked at home
      ship: { engine: 0, thrusters: 0, cannons: 0, hull: 0, cargo: 0, pack: 0, shipscan: 0, shield: 0, pointdef: 0, warpdrive: 0, fueltank: 0 },
      known: {},     // planet database: id -> { id, x, y, name, type, scan (0-3), visited, species, res, ruinsSeen }
      artifacts: [], // { name, value, desc, from, unique? }
      looted: {},    // planet id -> true once its ruins are excavated
      uniques: {},   // unique key -> true once claimed (1 of 1 in the universe)
      karma: 0,      // -100 (evil) .. +100 (good)
      kills: {},     // faction -> count
      missions: [],  // active missions (see missions.js)
      missionsDone: { good: 0, evil: 0 },
      hull: null,    // current ship hull (null = full)
      wormholes: {},    // charted links: planet id -> { to: planet } (both directions once traveled)
      wormholeSeen: {}, // planet id -> true once you've seen its wormhole on the surface
      // Ratings other human players give you after interactions (multiplayer, coming later)
      playerRep: { up: 0, down: 0 },
      relics: [],    // raid artifacts (relics.js)
      fleet: [],     // hired wingmen: { id, name, model, down }
      pilot: { level: 1, xp: 0, total: 0, curve: 2 }, // pilot XP / level (pilot.js) — never lost on death
      skills: {},       // trainer skills: key -> level (never lost)
      cityQuests: {},   // city planet id -> elder quest
      cavesCleared: {}, // planet id -> true once its cave boss is dead
      mods: {},         // Upgrade Center mods (space stations): key -> level (never lost)
      treasures: {},    // planet id -> { value, from, found } (tips bought in station bars)
      barTips: {},      // bar tips already bought
    };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.ship) { const f = fresh(); const d = Object.assign(f, s); d.ship = Object.assign(fresh().ship, s.ship); d.known = s.known || {}; d.artifacts = s.artifacts || []; d.looted = s.looted || {}; d.uniques = s.uniques || {}; d.wormholes = s.wormholes || {}; d.wormholeSeen = s.wormholeSeen || {};
        d.ammo = Object.assign(fresh().ammo, s.ammo || {}); d.storage = s.storage || { cargo: {}, artifacts: [] }; d.pack = s.pack || {};
        d.meta = Object.assign(fresh().meta, s.meta || {}); if (!s.meta) d.meta.created = d.meta.lastPlayed = 0;
        return d; }
    } catch (e) {}
    return null;
  }
  let data = load() || fresh();
  function save() { if (frozen) return; data.meta.lastPlayed = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  function readSlot(n) { try { return JSON.parse(localStorage.getItem(slotKey(n))); } catch (e) { return null; } }

  // alignment titles, from most evil to most good
  const TITLES = [
    [-60, 'Dread Reaver', '#ff4d4d'], [-20, 'Outlaw', '#ff8a5a'], [20, 'Drifter', '#c8d2e0'],
    [60, 'Defender', '#7fd3ff'], [101, 'Paragon', '#8affc1'],
  ];
  const events = []; // karma/mission messages for the game to show

  const P = {
    WEAPONS, events, SHIP_WEAPONS, AMMO_CAP, AMMO_NAMES,

    // ----- ship weapons & defenses -----
    shipWeapon(k) { return SHIP_WEAPONS[k] || null; },
    ownsShipWeapon(k) { return k === 'sw_blaster' || !!data.owned[k]; },
    ownedShipWeapons(slot) { return Object.keys(SHIP_WEAPONS).filter((k) => SHIP_WEAPONS[k].slot === slot && P.ownsShipWeapon(k)); },
    equipShip(k) { const w = SHIP_WEAPONS[k]; if (!w || !P.ownsShipWeapon(k)) return; data[w.slot] = k; save(); },
    // astronaut look + companion (older saves get the defaults)
    look() { const m = data.meta; if (!m.look) m.look = { suit: 'pathfinder', color: 0, pet: 'pup', petColor: 0 }; return m.look; },
    setLook(o) { Object.assign(P.look(), o); save(); },
    shieldMax() { return Math.round([0, 40, 70, 100, 135, 175, 220][data.ship.shield || 0] * (window.Pilot ? Pilot.shieldMult() : 1) * (window.Relics ? Relics.mult('shield') : 1) * (1 + 0.15 * P.mod('capacitor'))); },
    pointDefense() { return [0, 0.25, 0.45, 0.58, 0.68][data.ship.pointdef || 0]; },
    fuelCap() { return 3 + 3 * (data.ship.fueltank || 0) + (window.Pilot ? Pilot.fuelBonus() : 0); },
    warpRange() { return [0, 50000, 120000, 250000][data.ship.warpdrive || 0]; },
    // ship gun cooldown multiplier: cannon upgrades (15%/lvl to 3, then 7%), ship model, pilot perks
    fireRateMult() { const c = data.ship.cannons || 0; return Math.pow(0.85, Math.min(3, c)) * Math.pow(0.93, Math.max(0, c - 3)) * P.model().fire * (window.Pilot ? Pilot.fireMult() : 1) / (window.Relics ? Relics.mult('fire') : 1) / (1 + 0.08 * P.skill('gunnery')) / (1 + 0.08 * P.mod('reactor')); },

    // ----- home base: the save point -----
    saveHome() { data.homeSave = clone(Object.fromEntries(SNAP_KEYS.map((k) => [k, data[k]]))); save(); },
    // What would be lost if you died right now (everything gained since the last home save)
    atRisk() {
      const h = data.homeSave; if (!h) return { value: 0, items: [] };
      let value = 0; const items = [];
      let cargoN = 0;
      for (const [k, n] of Object.entries(data.cargo)) { const d = n - ((h.cargo || {})[k] || 0); if (d > 0) { value += d * RESOURCES[k].base; cargoN += d; } }
      for (const [k, n] of Object.entries(data.pack || {})) { const d = n - ((h.pack || {})[k] || 0); if (d > 0) { value += d * RESOURCES[k].base; cargoN += d; } }
      if (cargoN) items.push(`${cargoN} cargo`);
      const had = {}; (h.artifacts || []).forEach((a) => (had[a.name] = (had[a.name] || 0) + 1));
      for (const a of data.artifacts) { if (had[a.name]) had[a.name]--; else { value += a.value; items.push(a.name); } }
      for (const k of Object.keys(data.owned)) if (!(h.owned || {})[k]) { const it = P.itemInfo(k); value += (it && it.price) || 1500; items.push(it ? it.name : k); }
      for (const k of Object.keys(data.ship)) { const d = data.ship[k] - ((h.ship || {})[k] || 0); if (d > 0 && ITEMS[k]) { value += ITEMS[k].price * d; items.push(`${ITEMS[k].name} upgrade`); } }
      const fd = (data.fuel || 0) - (h.fuel || 0); if (fd > 0) { value += fd * 1000; items.push(`${fd} warp cell${fd > 1 ? 's' : ''}`); }
      for (const k of Object.keys(AMMO_CAP)) { const d = (data.ammo[k] || 0) - ((h.ammo || {})[k] || 0); if (d > 0) value += d * 40; }
      return { value, items };
    },
    // Ship destroyed: roll back to the home save. Returns what was lost.
    restoreHome(seed) {
      const h = data.homeSave; if (!h) return [];
      const lost = P.atRisk().items;
      // one-of-a-kind items you were carrying go back to their ruins
      const sites = Planets.getUniqueSites(seed);
      const carried = Object.keys(data.uniques).filter((u) => !(h.owned || {})[u] && !(h.artifacts || []).some((a) => a.unique === u) && (data.owned[u] || data.artifacts.some((a) => a.unique === u)));
      for (const u of carried) { delete data.uniques[u]; for (const [pid, key] of Object.entries(sites)) if (key === u) delete data.looted[pid]; }
      for (const k of SNAP_KEYS) if (h[k] !== undefined) data[k] = clone(h[k]);
      if (!h.pack) data.pack = {};
      data.hull = null; save();
      return lost;
    },
    // home base storage
    store(k, n) { const t = P.removeCargo(k, n); data.storage.cargo[k] = (data.storage.cargo[k] || 0) + t; save(); return t; },
    load(k, n) {
      const have = data.storage.cargo[k] || 0, got = P.addCargo(k, Math.min(n, have));
      data.storage.cargo[k] = have - got; if (!data.storage.cargo[k]) delete data.storage.cargo[k]; save(); return got;
    },
    storeArtifact(i) { const a = data.artifacts.splice(i, 1)[0]; if (a) data.storage.artifacts.push(a); save(); },
    loadArtifact(i) { const a = data.storage.artifacts.splice(i, 1)[0]; if (a) data.artifacts.push(a); save(); },

    // ----- alignment -----
    karma() { return data.karma || 0; },
    title() { const k = P.karma(); const t = TITLES.find(([max]) => k < max) || TITLES[TITLES.length - 1]; return { name: t[1], color: t[2] }; },
    adjustKarma(delta, reason) {
      if (!delta) return;
      const before = P.title().name;
      data.karma = Math.max(-100, Math.min(100, P.karma() + delta));
      events.push({ text: `${reason}  (${delta > 0 ? '+' + delta + ' Good' : Math.abs(delta) + ' Evil'})`, color: delta > 0 ? '#7fd3ff' : '#ff7a6a' });
      const after = P.title();
      if (after.name !== before) events.push({ text: `Your reputation is now: ${after.name}`, color: after.color, big: true });
      save();
    },
    addKill(faction) { data.kills[faction] = (data.kills[faction] || 0) + 1; save(); },

    // ----- ship hull -----
    maxHull() { return Math.round((Math.max(40, 100 + P.model().hull) + 30 * data.ship.hull + (data.owned.hullcrystal ? 50 : 0)) * (window.Pilot ? Pilot.hullMult() : 1) * (window.Relics ? Relics.mult('hull') : 1) * (1 + 0.12 * P.mod('weave'))); },
    hull() { return data.hull == null ? P.maxHull() : Math.min(data.hull, P.maxHull()); },
    setHull(v) { data.hull = Math.max(0, Math.min(P.maxHull(), v)); },
    repairCost() { return Math.ceil((P.maxHull() - P.hull()) * 1.5); },
    get data() { return data; },
    save,
    // ----- save slots, new games -----
    SLOTS, SHIP_MODELS, DIFFICULTY, BACKGROUNDS,
    get slot() { return slot; },
    freeze(v) { frozen = v !== false; },
    model() { return SHIP_MODELS[data.meta.model] || SHIP_MODELS.vanguard; },
    difficulty() { return DIFFICULTY[data.meta.difficulty] || DIFFICULTY.normal; },
    listSlots() {
      const out = [];
      for (let n = 1; n <= SLOTS; n++) {
        const d = readSlot(n);
        if (!d || !d.ship) { out.push({ n, empty: true }); continue; }
        const m = Object.assign(fresh().meta, d.meta || {});
        out.push({ n, pilot: m.pilot, model: m.model, difficulty: m.difficulty, background: m.background, seed: m.seed, lastPlayed: m.lastPlayed, playTime: m.playTime,
          credits: d.credits, karma: d.karma || 0, known: Object.keys(d.known || {}).length, level: (d.pilot && d.pilot.level) || 1 });
      }
      return out;
    },
    // ---- galaxies: online play can put your pilot in someone else's galaxy (a different seed). Everything tied to
    // a galaxy (charted planets, ruins, missions, standings...) is stashed per seed and swapped in; your pilot,
    // ship, gear, credits and level come with you. Solo play swaps back to your home galaxy.
    prepareGalaxy(n, seed) {
      const d = readSlot(n); if (!d || !d.meta) return false;
      seed = seed | 0; if ((d.meta.seed | 0) === seed) return true;
      const KEYS = ['known', 'looted', 'uniques', 'wormholes', 'wormholeSeen', 'mined', 'bossesDefeated', 'missions', 'leads', 'standing', 'warlords', 'cityQuests', 'cavesCleared', 'treasures', 'barTips'];
      const blank = { missions: [], leads: [] };
      d.galaxies = d.galaxies || {};
      if (d.meta.homeSeed == null) d.meta.homeSeed = d.meta.seed;
      const cur = { pos: d.meta.pos }; for (const k of KEYS) cur[k] = d[k];
      d.galaxies[d.meta.seed] = cur;
      const nx = d.galaxies[seed] || {};
      for (const k of KEYS) d[k] = nx[k] !== undefined ? nx[k] : (blank[k] || {});
      d.meta.pos = nx.pos || null; delete d.galaxies[seed];
      d.meta.seed = seed;
      try { localStorage.setItem(slotKey(n), JSON.stringify(d)); } catch (e) { return false; }
      return true;
    },
    homeSeed(n) { const d = readSlot(n); return d && d.meta ? (d.meta.homeSeed != null ? d.meta.homeSeed : d.meta.seed) : null; },
    deleteSlot(n) { try { localStorage.removeItem(slotKey(n)); } catch (e) {} },
    setActive(n) { try { localStorage.setItem(ACTIVE_KEY, String(n)); } catch (e) {} },
    firstEmptySlot() { const s = P.listSlots().find((x) => x.empty); return s ? s.n : null; },
    // write a brand-new pilot into a slot (the page reloads into it afterwards)
    newGame(n, o) {
      const d = fresh(), dif = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
      Object.assign(d.meta, { pilot: (o.pilot || 'Pilot').slice(0, 24), model: SHIP_MODELS[o.model] ? o.model : 'vanguard', difficulty: DIFFICULTY[o.difficulty] ? o.difficulty : 'normal',
        background: BACKGROUNDS[o.background] ? o.background : 'drifter', seed: o.seed | 0 || 1337, created: Date.now(), lastPlayed: Date.now() });
      if (o.look) d.meta.look = Object.assign({}, d.meta.look, o.look);
      d.credits = dif.credits;
      switch (d.meta.background) {
        case 'trader': d.credits += 1500; d.ship.cargo = 1; break;
        case 'hunter': d.owned.sw_laser = true; d.primary = 'sw_laser'; d.karma = 15; break;
        case 'explorer': d.ship.shipscan = 1; d.owned.vacsuit = true; break;
        case 'outlaw': d.owned.sw_missile = true; d.secondary = 'sw_missile'; d.ammo.missile = 12; d.cargo.contraband = 4; d.karma = -30; break;
      }
      try { localStorage.setItem(slotKey(n), JSON.stringify(d)); } catch (e) {}
      P.setActive(n);
    },
    reset() { data = fresh(); save(); },

    // ----- cargo -----
    cargoCap() { return Math.max(20, 60 + P.model().cargo) + 40 * data.ship.cargo + (window.Pilot ? Pilot.cargoBonus() : 0) + (window.Relics ? Relics.bonus('cargo') : 0) + 25 * P.mod('compressor'); },
    // the pilot's pack: what your astronaut carries on foot. Load it into the ship to make room.
    packCap() { return 8 + 6 * (data.ship.pack || 0) + (data.owned.gravgloves ? 8 : 0); },
    packUsed() { return Object.values(data.pack).reduce((a, b) => a + b, 0); },
    addPack(k, n) {
      const add = Math.max(0, Math.min(P.packCap() - P.packUsed(), n));
      if (add) data.pack[k] = (data.pack[k] || 0) + add;
      return add;
    },
    removePack(k, n) {
      const have = data.pack[k] || 0, take = Math.min(have, n);
      data.pack[k] = have - take; if (!data.pack[k]) delete data.pack[k];
      return take;
    },
    // move pack -> ship hold (one resource, or everything). Returns how many moved.
    loadPack(k) {
      let moved = 0;
      for (const key of k ? [k] : Object.keys(data.pack)) {
        const n = P.addCargo(key, data.pack[key] || 0); P.removePack(key, n); moved += n;
      }
      save(); return moved;
    },
    // ship hold -> pack
    unloadToPack(k, n) { const t = P.addPack(k, Math.min(n, data.cargo[k] || 0)); P.removeCargo(k, t); save(); return t; },
    cargoUsed() { return Object.values(data.cargo).reduce((a, b) => a + b, 0); },
    addCargo(k, n) {
      const room = P.cargoCap() - P.cargoUsed();
      const add = Math.max(0, Math.min(room, n));
      if (add) data.cargo[k] = (data.cargo[k] || 0) + add;
      return add;
    },
    removeCargo(k, n) {
      const have = data.cargo[k] || 0, take = Math.min(have, n);
      data.cargo[k] = have - take; if (!data.cargo[k]) delete data.cargo[k];
      return take;
    },

    // ----- gear -----
    has(k) { return k === 'blaster' || !!data.owned[k]; },
    drillLevel() { return data.owned.quantumdrill ? 3 : data.owned.plasma ? 2 : data.owned.drill ? 1 : 0; },
    skill(k) { return (data.skills && data.skills[k]) || 0; },
    mod(k) { return (data.mods && data.mods[k]) || 0; },
    modCost(k) { return Math.round(window.Planets.MODS[k].base * Math.pow(2, P.mod(k))); },
    installMod(k) { data.mods = data.mods || {}; data.mods[k] = (data.mods[k] || 0) + 1; save(); },
    learnSkill(k) { data.skills = data.skills || {}; data.skills[k] = (data.skills[k] || 0) + 1; save(); },
    skillCost(k) { return Math.round(1500 * Math.pow(2.5, P.skill(k))); },
    canHarvest(resKey) { const t = RESOURCES[resKey].tool; return t === 'hand' || (t === 'lance' ? !!(data.owned.thermallance || data.owned.quantumdrill) : P.drillLevel() > 0); },
    pilotMaxHp() { return (window.Relics ? Relics.bonus('pilotHp') : 0) + 100 + (data.owned.armorplate ? 120 : 0) + (data.owned.vest ? 50 : 0) + (data.owned.phasevest ? 100 : 0) + (data.owned.shroud ? 150 : 0) + (data.owned.cityshield ? 80 : 0) + (data.owned.bonearmor ? 60 : 0) + 25 * P.skill('tough'); },
    pilotSpeed() { return 210 * (data.owned.boosters ? 1.3 : 1) * (data.owned.jetboots ? 1.35 : 1) * (1 + 0.1 * P.skill('sprint')); },
    weapon() { return WEAPONS[data.weapon] || WEAPONS.blaster; },
    missingGear(gearNeeded) {
      if (data.owned.exosuit || data.owned.shroud) return []; // ancient suits cover every hazard
      return gearNeeded.filter((g) => !data.owned[g]);
    },
    ownedWeapons() { return Object.keys(WEAPONS).filter((k) => P.has(k)); },
    foundGear() { return Object.keys(data.owned).filter((k) => FOUND[k] || SPECIALS[k] || (UNIQUES[k] && UNIQUES[k].kind !== 'trophy')); },
    itemInfo(k) { return FOUND[k] || SPECIALS[k] || UNIQUES[k] || ITEMS[k]; },
    hasAfterburner() { return !!data.owned.afterburner; },

    // ----- ruins loot -----
    claimLoot(loot, planet) {
      data.looted[planet.id] = true;
      if (window.Pilot) Pilot.gain(loot.unique ? 1000 : 200, loot.unique ? `Recovered ${loot.name}` : 'Excavated ancient ruins', planet);
      let note = '';
      if (loot.unique) {
        data.uniques[loot.unique] = true;
        if (loot.kind === 'trophy') data.artifacts.push({ name: loot.name, value: loot.value, desc: loot.desc, from: planet.name, unique: loot.unique });
        else { data.owned[loot.unique] = true; if (loot.kind === 'weapon') data.weapon = loot.unique; }
      } else if (loot.item) {
        if (data.owned[loot.item]) {
          data.artifacts.push({ name: loot.name + ' (spare)', value: loot.value, desc: 'A duplicate of gear you already own. Collectors will pay for it.', from: planet.name });
          note = ' You already had one — it can be sold.';
        } else { data.owned[loot.item] = true; if (loot.kind === 'weapon') data.weapon = loot.item; }
      } else data.artifacts.push({ name: loot.name, value: loot.value, desc: loot.desc, from: planet.name });
      save();
      return note;
    },
    sellArtifact(i, priceMod) {
      const a = data.artifacts[i]; if (!a) return 0;
      const v = Math.round(a.value * (priceMod || 1));
      data.artifacts.splice(i, 1); data.credits += v; save();
      return v;
    },

    // ----- shopping -----
    price(k, priceMod) {
      const it = ITEMS[k];
      const lvl = it.kind === 'ship' ? (data.ship[k] || 0) : it.kind === 'wingman' ? (data.fleet || []).length : 0;
      return Math.round(it.price * (priceMod || 1) * Math.pow(1.6, lvl)); // each level costs 60% more
    },
    status(k) { // 'buy' | 'owned' | 'max'
      const it = ITEMS[k];
      if (it.kind === 'ammo') return (data.ammo[it.ammo] || 0) >= AMMO_CAP[it.ammo] ? 'max' : 'buy';
      if (it.kind === 'ship') return (data.ship[k] || 0) >= it.max ? 'max' : 'buy';
      if (it.kind === 'wingman') return (data.fleet || []).length >= it.max ? 'max' : 'buy';
      return data.owned[k] ? 'owned' : 'buy';
    },
    buy(k, priceMod) {
      const it = ITEMS[k];
      if (P.status(k) !== 'buy') return { ok: false, msg: 'Already owned.' };
      const cost = P.price(k, priceMod);
      if (data.credits < cost) return { ok: false, msg: 'Not enough credits.' };
      if (it.kind === 'ammo' && !Object.keys(SHIP_WEAPONS).some((w) => SHIP_WEAPONS[w].ammo === it.ammo && data.owned[w])) return { ok: false, msg: 'You need a launcher that uses it first.' };
      data.credits -= cost;
      if (it.kind === 'ammo') { data.ammo[it.ammo] = Math.min(AMMO_CAP[it.ammo], (data.ammo[it.ammo] || 0) + it.pack); save(); return { ok: true, msg: `Loaded ${it.name}.` }; }
      if (it.kind === 'wingman') { // a new pilot joins the fleet
        const fl = data.fleet || (data.fleet = []), used = fl.map((w) => w.name);
        const names = ['Vega', 'Rook', 'Nova', 'Talon', 'Echo', 'Jinx', 'Bishop', 'Sable', 'Kestrel', 'Moth', 'Rhino', 'Wisp'].filter((n) => !used.includes(n));
        const models = Object.keys(SHIP_MODELS), w = { id: Date.now(), name: names[(Math.random() * names.length) | 0] || 'Pilot ' + (fl.length + 1), model: models[(Math.random() * models.length) | 0], down: false };
        fl.push(w); save(); window.dispatchEvent(new CustomEvent('fleet-changed'));
        return { ok: true, msg: `${w.name} joined your fleet flying a ${SHIP_MODELS[w.model].name}. Press G to form up.` };
      }
      if (it.kind === 'ship') data.ship[k] = (data.ship[k] || 0) + 1;
      else data.owned[k] = true;
      if (it.kind === 'weapon') data.weapon = k;
      if (it.kind === 'shipweapon') { const w = SHIP_WEAPONS[k]; if (w.slot === 'primary' || !data.secondary) data[w.slot] = k; }
      save();
      return { ok: true, msg: 'Purchased ' + it.name + '.' };
    },
    equip(k) { if (P.has(k) && WEAPONS[k]) { data.weapon = k; save(); } },

    // ----- planet database -----
    scannerLevel() { return 1 + (data.ship.shipscan || 0); },          // Mk1..Mk3
    scanRange() { return [0, 2500, 4000, 6000][P.scannerLevel()] * (data.owned.scanlens ? 1.5 : 1) * (data.owned.compass ? 2 : 1) * (window.Relics ? Relics.mult('scan') : 1); },
    scanTime() { return [0, 2.5, 1.8, 1.2][P.scannerLevel()] * (data.owned.compass ? 0.5 : 1) * (window.Pilot ? Pilot.scanMult() : 1); },
    knowledge(id) { return data.known[id] || null; },
    recordScan(p, lvl) {
      const k = data.known[p.id] || { id: p.id, x: p.x, y: p.y, name: p.name, type: p.type, r: p.r, scan: 0, visited: false };
      k.species = k.species || {}; k.res = k.res || [];
      if (lvl > k.scan) k.scan = lvl;
      data.known[p.id] = k; save();
      return k;
    },
    recordVisit(p) { const k = P.recordScan(p, 1); k.visited = true; save(); return k; },
    // things your astronaut has personally observed on the surface
    seeSpecies(p, name, disp) { // disp: null (just seen) | 'friendly' | 'hostile'
      const k = P.recordScan(p, 0), cur = k.species[name];
      if (cur && (!disp || cur === disp)) return false;
      k.species[name] = disp || cur || 'unknown'; save();
      if (!cur && window.Pilot) Pilot.gain(15, `New species: ${name}`, p);
      return !cur;
    },
    seeResource(p, res) { const k = P.recordScan(p, 0); if (!k.res.includes(res)) { k.res.push(res); save(); } },
    seeRuins(p) { const k = P.recordScan(p, 0); if (!k.ruinsSeen) { k.ruinsSeen = true; save(); if (window.Pilot) Pilot.gain(120, 'Discovered ancient ruins', p); } },

    // ----- wormholes -----
    wormholeAt(p, seed) { const link = data.wormholes[p.id] || null; return { exists: !!link || Planets.hasWormhole(p, seed), link }; },
    recordWormhole(a, b) {
      const pick = (p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, name: p.name, type: p.type });
      if (!data.wormholes[a.id] && window.Pilot) Pilot.gain(100, 'Charted a wormhole', a);
      data.wormholes[a.id] = { to: pick(b) }; data.wormholes[b.id] = { to: pick(a) };
      data.wormholeSeen[a.id] = data.wormholeSeen[b.id] = true; save();
    },
    seeWormhole(p) { if (!data.wormholeSeen[p.id]) { data.wormholeSeen[p.id] = true; save(); } },

    // What the player KNOWS about a planet (used by landing screen + database)
    view(p, det) {
      const k = data.known[p.id] || { scan: 0, visited: false, species: {}, res: [] };
      const lvl = k.scan, seenRes = k.res || [];
      const resources = det.resources.filter((r) => lvl >= 2 || (lvl >= 1 && RESOURCES[r].tier === 1) || seenRes.includes(r));
      const sigs = det.aliens.length + (det.guardian ? 1 : 0);
      let ruins = null; // null = unknown
      if (det.ruins) ruins = data.looted[p.id] ? 'excavated' : k.ruinsSeen ? 'found' : lvl >= 3 ? (det.ruins.unique ? 'strong' : 'signal') : null;
      else if (lvl >= 3 || k.visited) ruins = lvl >= 3 ? 'none' : null;
      if (lvl >= 1 && lvl < 3 && window.Pilot && Pilot.has('ruinsense')) { // Ancient Sense: any scan tells you about ruins
        if (det.ruins && !data.looted[p.id] && !k.ruinsSeen) ruins = det.ruins.unique ? 'strong' : 'signal';
        else if (!det.ruins) ruins = 'none';
      }
      return {
        k, lvl, visited: k.visited,
        conditions: lvl >= 1 || k.visited,
        hazards: lvl >= 1 || k.visited,
        resources, allResources: lvl >= 2 || resources.length === det.resources.length,
        shops: lvl >= 2 || k.visited,
        signatures: lvl >= 3 ? sigs : null,
        species: k.species || {},
        ruins,
      };
    },

    // ship stat changes from upgrades (merged over Sim.DEFAULT_STATS)
    shipStats(base) {
      const upg = (l) => 1 + 0.15 * Math.min(3, l || 0) + 0.07 * Math.max(0, (l || 0) - 3); // +15%/lvl to 3, then +7%
      const s = data.ship;
      const boost = (data.owned.enginecore ? 1.25 : 1) * (data.owned.leviathan ? 1.5 : 1);
      return {
        thrust: base.thrust * upg(s.engine) * boost * P.model().speed * (window.Pilot ? Pilot.speedMult() : 1) * (window.Relics ? Relics.mult('speed') : 1) * (1 + 0.06 * P.mod('vector')),
        maxSpeed: base.maxSpeed * upg(s.engine) * boost * P.model().speed * (window.Pilot ? Pilot.speedMult() : 1) * (window.Relics ? Relics.mult('speed') : 1) * (1 + 0.06 * P.mod('vector')),
        turnRate: base.turnRate * upg(s.thrusters) * P.model().turn,
        fireCooldown: base.fireCooldown * P.fireRateMult(),
        hp: base.hp + 2 * s.hull + (data.owned.hullcrystal ? 3 : 0),
      };
    },
  };
  window.Profile = P;
})();
