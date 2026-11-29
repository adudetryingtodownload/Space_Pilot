// game.js — the browser side: keyboard, camera, drawing, radar, NPC traffic.
(function () {
  'use strict';
  const { Universe, PLANET_TYPES, hash2, mulberry32 } = window.World;
  const Sim = window.Sim;

  // ---------------- config ----------------
  // the menu shows unless we were just launched into a save from it
  let launching = false;
  try { launching = !!sessionStorage.getItem('spacepilot-launch'); sessionStorage.removeItem('spacepilot-launch'); } catch (e) {}
  if (!launching) Profile.freeze(true); // nothing is saved while you're on the title screen

  const CFG = {
    seed: (Profile.data.meta && Profile.data.meta.seed) || 1337,
    playerScale: 1.5,      // player sprite is 48px -> drawn at 72px
    npcScale: 2,
    npcTarget: 16,         // how many ambient ships to keep around you
    npcSpawnMin: 2600, npcSpawnMax: 6500, npcDespawn: 10000,
    radarRange: 7000,
    bigMapRange: 15000,
  };

  // Lock-on tuning
  const LOCK = {
    acquireRange: 1400,  // how close a ship must be to lock on
    breakRange: 2800,    // lock drops if it gets this far away
    startDist: 300,      // default follow distance
    minDist: 150, maxDist: 420,   // max keeps the target on screen
    distRate: 420,       // how fast W/S change the follow distance
    orbitSpeed: 300,     // A/D circle-strafe speed
  };

  // Factions. karma = alignment change when YOU destroy one of their ships.
  const FACTIONS = {
    trader:   { label: 'TRADER',   color: '#ffd24a', sprites: [5, 7, 13], karma: -8,  stats: { maxSpeed: 260, thrust: 220, turnRate: 1.6, hp: 5 } },
    military: { label: 'MILITARY', color: '#4da6ff', sprites: [3, 14, 20], karma: -10, stats: { maxSpeed: 430, thrust: 380, turnRate: 2.4, hp: 9, fireCooldown: 0.7, bulletSpeed: 950 } },
    pirate:   { label: 'PIRATE',   color: '#ff4d4d', sprites: [2, 16, 9],  karma: 3,   stats: { maxSpeed: 400, thrust: 360, turnRate: 2.6, hp: 6, fireCooldown: 0.8, bulletSpeed: 900 } },
    rebel:    { label: 'REBEL',    color: '#ff9a3d', sprites: [4, 17, 19], karma: -3,  stats: { maxSpeed: 360, thrust: 320, turnRate: 2.4, hp: 6, fireCooldown: 0.85, bulletSpeed: 900 } },
    // hunters only appear when your alignment is extreme
    hunter:   { label: 'BOUNTY HUNTER', color: '#7fd3ff', sprites: [20, 14], karma: -6, stats: { maxSpeed: 560, thrust: 480, turnRate: 2.8, hp: 11, fireCooldown: 0.55, bulletSpeed: 1000 } },
    reaver:   { label: 'REAVER',   color: '#c46cff', sprites: [16, 9],     karma: 5,   stats: { maxSpeed: 560, thrust: 480, turnRate: 2.8, hp: 11, fireCooldown: 0.55, bulletSpeed: 1000 } },
    // neutral scavengers that race you to wrecks
    salvager: { label: 'SALVAGER', color: '#b8c4d6', sprites: [1, 8],      karma: -5,  stats: { maxSpeed: 340, thrust: 300, turnRate: 2.2, hp: 5 } },
    // look exactly like traders until you scan them
    smuggler: { label: 'SMUGGLER', color: '#ff9a3d', sprites: [5, 7, 13], karma: -8,  stats: { maxSpeed: 340, thrust: 270, turnRate: 1.8, hp: 5 } },
    // ships of an alien dominion (sprite chosen per dominion)
    alien:    { label: 'ALIEN',    color: '#b070ff', sprites: [6],         karma: -6,  stats: { maxSpeed: 420, thrust: 380, turnRate: 2.6, hp: 7, fireCooldown: 0.75, bulletSpeed: 900 } },
    // pirate clan boss flagship
    boss:     { label: 'BOSS',     color: '#ff3a5a', sprites: [12],        karma: 0,   stats: { maxSpeed: 150, thrust: 110, turnRate: 0.7, hp: 100, fireCooldown: 999, bulletSpeed: 600 } },
    escort:   { label: 'ESCORT',   color: '#ff8a6a', sprites: [12],        karma: 0,   stats: { maxSpeed: 380, thrust: 340, turnRate: 2.4, hp: 8, fireCooldown: 0.9, bulletSpeed: 850 } },
    warlord:  { label: 'WARLORD',  color: '#ff2e2e', sprites: [12],        karma: 15,  stats: { maxSpeed: 280, thrust: 240, turnRate: 1.5, hp: 70, fireCooldown: 0.5, bulletSpeed: 950 } },
  };
  const ENEMY_BULLET_DAMAGE = 5;

  // NPC sheet info from the Tiny Ships readme (frame w,h; 1px padding; frames in first row)
  const NPC_SHEETS = {
    2: [34, 36, 6], 3: [26, 27, 5], 4: [28, 23, 7], 5: [34, 38, 5], 7: [46, 36, 5], 9: [34, 31, 5],
    13: [36, 41, 8], 14: [52, 32, 4], 16: [28, 28, 4], 17: [34, 25, 6], 19: [42, 28, 4], 20: [44, 44, 5],
    1: [24, 27, 6], 6: [40, 22, 5], 8: [32, 30, 6], 10: [40, 29, 4], 11: [36, 28, 7], 12: [26, 27, 4], 15: [38, 26, 6], 18: [32, 30, 4],
  };

  // ---------------- assets ----------------
  const IMG = {};
  const toLoad = {
    player: 'assets/ships/ship_' + Profile.model().sprite + '.png', shot: 'assets/ships/shot.png', flame: 'assets/ships/turbo_blue.png',
    explosion: 'assets/ships/explosion.png', pilot: 'assets/pilot.png', missile: 'assets/ships/missile.png',
  };
  for (const n of Planets.ART_NAMES) toLoad['art_' + n] = 'assets/planets/' + n + '.png';
  for (let i = 1; i <= 6; i++) toLoad['wship' + i] = 'assets/ships/ship_' + i + '.png'; // wingmen fly the player models
  for (const k of ['accord', 'clan', 'rebels', 'alien', 'guild', 'open']) toLoad['bg_' + k] = 'assets/bg/' + k + '.jpg';
  for (const n of Object.keys(NPC_SHEETS)) toLoad['npc' + n] = 'assets/npc/tinyShip' + n + '.png';

  function loadAll(cb) {
    const keys = Object.keys(toLoad); let left = keys.length;
    for (const k of keys) {
      const im = new Image();
      im.onload = im.onerror = () => { if (--left === 0) cb(); };
      im.src = toLoad[k]; IMG[k] = im;
    }
  }

  // ---------------- canvas ----------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  }
  window.addEventListener('resize', resize); resize();

  // ---------------- input ----------------
  const keys = new Set();
  const taps = new Set(); // keys pressed since last frame (so quick taps are never missed)
  let showHelp = Settings.get('showHelp'), showBigMap = false, toast = null;
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === 'tab') e.preventDefault();
    if (!e.repeat) taps.add(k);
    if (Menu.isOpen()) { if (!e.repeat && k === 'escape') Menu.back(); return; }
    if (!e.repeat && k === 'escape' && (mode === 'space' || mode === 'surface') && !cargoOpen && !logOpen && !dbOpen && !pilotOpen && !dead) { openPause(); return; }
    if (cargoOpen) { if (!e.repeat && (k === 'escape' || k === 'c')) Cargo.close(); return; }
    if (!e.repeat && k === 'c' && (mode === 'space' || (mode === 'surface' && Surface.active())) && !dead && !dbOpen && !logOpen) { openCargo(); return; }
    if (logOpen) { if (!e.repeat && (k === 'escape' || k === 'l')) MissionLog.close(); return; }
    if (pilotOpen) { if (!e.repeat && (k === 'escape' || k === 'k')) Pilot.close(); return; }
    if (dbOpen) {
      const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');
      if (!e.repeat && (k === 'escape' || (k === 'p' && !typing))) Database.close();
      return;
    }
    if (k === 'enter' && Net.online && !Menu.isOpen() && !e.repeat) { keys.clear(); if (Net.openChat()) { e.preventDefault(); return; } }
    if (descent && mode === 'space') return;
    if (mode === 'landed' && !e.repeat && (k === 'e' || k === 'escape') && Landing.isOpen() && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) { Landing.takeoff(); return; }
    if (!e.repeat && mode === 'space' && !Menu.isOpen()) tapManeuver(k);
    if (!e.repeat && mode === 'space' && !Menu.isOpen()) { // double-tap W: engines locked on / off. Tapping S also cuts them.
      if (k === 'w' || k === 'arrowup') {
        const now = performance.now() / 1000;
        if (now - wTap < DOUBLE_TAP) { cruise = !cruise; wTap = -9; Sfx.play('click'); showToast(cruise ? 'Throttle locked on: double-tap W again or tap S to cut it' : 'Throttle off', cruise ? '#5ee08a' : '#b8c4d6'); }
        else wTap = now;
      } else if (k === 's' || k === 'arrowdown') cruise = false;
    }
    if (!e.repeat && mode === 'space') {
      if (arena) { // the battlefield has no planets, map, warp or scanner
        if (k === 'e' && arena.phase === 'won') { exitArena(true); keys.add(k); return; }
        if (['m', 'tab', 'e', 'r', 'j', 'n', 'b', 't'].includes(k)) { showToast('Not here — you\'re in a boss battle.'); keys.add(k); return; }
      }
      if (k === 'm' || k === 'tab') showBigMap = !showBigMap;
      if (k === 'h') showHelp = !showHelp;
      if (k === 'e') tryLand();
      if (k === 'q') toggleLock();
      if (k === 'r') startScan();
      if (k === 't') hail();
      if (k === 'f') fireSecondary();
      if (k === '1') cycleWeapon('primary');
      if (k === '2') cycleWeapon('secondary');
      if (k === 'j') startWarp();
      if (k === 'n') cycleMissionWaypoint();
      if (k === 'b') toggleHomeCourse();
      if (k === 'p') openDatabase();
      if (k === 'l') openMissionLog();
      if (k === 'g') { if (Net.fleet && !iLeadFleet()) { netFormation = !netFormation; orbit = null; showToast(netFormation ? '✈ Locked into formation on your fleet leader. G to break.' : '✈ Formation broken.', '#8fe3b0'); } else toggleFleet(); }
      if (k === 'v' && Net.online) { const p = nearestPeer(1200); if (p) { Net.send({ t: 'fleet-invite', to: p.id }); showToast(`✈ Invited ${p.name} to your fleet.`, '#8fe3b0'); } else showToast('No pilots close enough to invite (get within about 1k).'); }
      if (k === 'y' && pendingInvite) { Net.send({ t: 'fleet-accept', from: pendingInvite }); pendingInvite = null; }
      if (k === 'x' && Net.fleet) { Net.send({ t: 'fleet-leave' }); netFormation = false; }
      if (k === 'k') { pilotOpen = true; keys.clear(); showBigMap = false; Pilot.open({ onClose() { pilotOpen = false; keys.clear(); } }); }
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('wheel', (e) => {
    if (showBigMap) CFG.bigMapRange = Math.min(60000, Math.max(6000, CFG.bigMapRange * (e.deltaY > 0 ? 1.15 : 1 / 1.15)));
  }, { passive: true });

  function readPlayerInput(dt) {
    const raw = readRawInput();
    return lock ? lockInput(raw, dt) : raw;
  }

  function readRawInput() {
    if (dead || orbit || descent || mode !== 'space') cruise = false;
    return {
      left: keys.has('a') || keys.has('arrowleft'),
      right: keys.has('d') || keys.has('arrowright'),
      thrust: keys.has('w') || keys.has('arrowup') || (cruise && mode === 'space'),
      brake: keys.has('s') || keys.has('arrowdown'),
      fire: keys.has(' '),
    };
  }

  // ---------------- game state ----------------
  const universe = new Universe(CFG.seed);
  const player = Sim.makeShip(0, 0, 0);
  const bullets = [];
  const npcs = [];
  const effects = [];   // explosions
  const particles = []; // engine exhaust
  let time = 0;
  let mode = 'space';         // 'space' | 'landed' | 'surface'
  let landedOn = null;        // planet we're parked on
  let lock = null;            // the NPC we're locked onto
  let scan = null;            // { planet, t } while a scan is running
  let waypoint = null;        // database entry we're navigating to
  let dbOpen = false, logOpen = false, cargoOpen = false, pilotOpen = false, hailOffer = null;
  let distressT = 150;        // seconds until the next possible distress call
  let lockDist = LOCK.startDist;
  let zoom = 1, camX = 0, camY = 0;
  const rng = mulberry32(Date.now() >>> 0); // non-deterministic stuff (traffic) — server would own this later

  function pickFaction() {
    const w = { trader: 0.4, military: 0.2, pirate: 0.2, rebel: 0.2, salvager: 0.06, smuggler: 0.06 };
    const dom = curDomain; // whoever controls this space shapes the traffic
    if (dom) switch (dom.kind) {
      case 'accord': w.military += 0.5; w.pirate *= 0.3; w.smuggler *= 0.5; break;
      case 'clan': w.pirate += 0.5; w.smuggler += 0.1; w.military *= 0.2; w.trader *= 0.5; break;
      case 'guild': w.trader += 0.4; w.salvager += 0.1; w.smuggler += 0.08; break;
      case 'rebels': w.rebel += 0.5; w.military *= 0.4; break;
      case 'alien': w.alien = 0.8; break;
    }
    if (Missions.wants('pirate')) w.pirate += 0.12;   // bounty active: a few more pirates around
    if (Missions.wants('trader')) w.trader += 0.2;    // raid active: more traders
    const k = Profile.karma();
    const hunterAround = npcs.some((n) => n.faction === 'hunter' || n.faction === 'reaver');
    if (k >= 60 && !hunterAround) w.reaver = 0.07;   // heroes occasionally get hunted by a reaver
    if (k <= -60 && !hunterAround) w.hunter = 0.07;  // villains occasionally get a bounty hunter
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    let r = rng() * total;
    for (const [f, x] of Object.entries(w)) { if ((r -= x) <= 0) return f; }
    return 'trader';
  }

  // ---------------- who attacks you (kept calm on purpose) ----------------
  const CALM = {
    maxUnprovoked: 2,       // at most this many ships jump you without being provoked
    noticeRange: 1600,      // unprovoked attackers have to be this close to notice you
    ambushAfter: 40,        // after this many quiet seconds (past the peace period) a raider may come looking for you
    ambushRange: 4500,
    hunterRange: 9000,      // hunters track you from far away
    giveUpRange: 3200,      // attackers give up once you're this far away
    peaceMin: 60, peaceMax: 105, // seconds of quiet after a fight ends
    safeRadius: 1200,       // space this close to a spaceport planet is patrolled: no unprovoked attacks
  };
  let peaceT = 45, hadFight = false, inSafeZone = false, safeCheckT = 0;
  let curDomain = null;   // territory you're currently in
  let boss = null;        // the warlord flagship, when one is around

  // Would this ship attack you unprovoked? Depends on your alignment.
  function wantsToAttack(n) {
    if (n.domain) { const d = Domains.get(n.domain); if (d) return Domains.hostile(d) && n.temper < 0.6; }
    const k = Profile.karma();
    switch (n.faction) {
      case 'pirate': return k > -20 && n.temper < (k >= 20 ? 0.45 : 0.2); // only some pirates are raiders
      case 'military': return k <= -40;                                    // wanted criminals
      case 'rebel': return k >= 60 && n.temper < 0.5;                     // some see heroes as enforcers
      case 'hunter': case 'reaver': return true;
      default: return false;
    }
  }
  // Is this ship shooting at you right now?
  function hostileToPlayer(n) {
    if (n.fleet) { const b = battles.find((x) => x.id === n.fleet); return !!(b && b.hostileTo[n.side]); }
    return !!(n.engaged || (n.aggro && n.faction !== 'trader'));
  }

  function updateEngagement(dt) {
    peaceT -= dt;
    if ((safeCheckT -= dt) <= 0) {
      safeCheckT = 0.5;
      const dom = Domains.at(player.x, player.y);
      if (dom !== curDomain) {
        curDomain = dom;
        if (dom) {
          const rel = Domains.relation(dom);
          showToast(`Entering ${dom.name} space — ${Domains.KINDS[dom.kind].label} · ${rel.text}`, rel.color);
        } else showToast('Entering unclaimed space', '#c8d2e0');
      }
      // patrolled space near spaceports — unless the locals here are your enemies
      inSafeZone = !(dom && Domains.hostile(dom)) && universe.planetsNear(player.x, player.y, CALM.safeRadius + 400).some((p) =>
        Planets.details(p, CFG.seed).spaceport && Math.hypot(p.x - player.x, p.y - player.y) - p.r < CALM.safeRadius);
      updateWarlord();
    }
    let fighting = 0, unprovoked = 0;
    for (const n of npcs) {
      if (n.fleet) continue;
      const d = Math.hypot(n.ship.x - player.x, n.ship.y - player.y);
      const isHunter = n.faction === 'hunter' || n.faction === 'reaver';
      if (n.engaged && (dead || d > (isHunter ? CALM.hunterRange * 1.3 : CALM.giveUpRange))) { n.engaged = false; n.aggro = false; }
      if (n.aggro && n.faction !== 'trader' && n.faction !== 'smuggler' && n.faction !== 'salvager' && d < 2600 && !dead) n.engaged = true;
      if (n.faction === 'warlord' && !n.engaged && !dead && d < 1800 && (n.aggro || Domains.hostile(Domains.get(n.domain)))) {
        n.engaged = true; showToast(`☠ ${Domains.get(n.domain).warlord} attacks!`, '#ff5a4a');
      }
      if (n.escortOf && n.escortOf.engaged && !n.engaged && !dead) n.engaged = true; // escorts join their boss
      if (n.engaged) { fighting++; if (!n.aggro) unprovoked++; }
    }
    if (!dead && peaceT <= 0 && !inSafeZone) {
      const cands = npcs.filter((n) => !n.fleet && !n.engaged && wantsToAttack(n))
        .map((n) => ({ n, d: Math.hypot(n.ship.x - player.x, n.ship.y - player.y) }))
        .filter(({ n, d }) => d < (n.faction === 'hunter' || n.faction === 'reaver' ? CALM.hunterRange : CALM.noticeRange * (curDomain && Domains.hostile(curDomain) ? 1.3 : 1)))
        .sort((a, b) => a.d - b.d);
      for (const { n } of cands) {
        if (unprovoked >= CALM.maxUnprovoked) break;
        if (n.escortOf) continue; // escorts wait for their boss
        n.engaged = true; unprovoked++; fighting++;
      }
      // after a long quiet stretch, one raider in the area comes hunting for you
      if (!fighting && peaceT < -CALM.ambushAfter) {
        const raider = npcs.filter((n) => !n.fleet && wantsToAttack(n) && Math.hypot(n.ship.x - player.x, n.ship.y - player.y) < CALM.ambushRange)[0];
        if (raider) { raider.engaged = true; fighting++; }
      }
    }
    if (hadFight && fighting === 0) peaceT = (CALM.peaceMin + rng() * (CALM.peaceMax - CALM.peaceMin)) * (curDomain && Domains.hostile(curDomain) ? 0.6 : 1);
    hadFight = fighting > 0;
  }

  // ---------------- pirate warlords ----------------
  function updateWarlord() {
    if (boss && !npcs.includes(boss)) boss = null;
    if (boss && Math.hypot(boss.home.x - player.x, boss.home.y - player.y) > 16000) { // you left: the fleet goes back to port
      for (let j = npcs.length - 1; j >= 0; j--) if (npcs[j] === boss || npcs[j].escortOf === boss) npcs.splice(j, 1);
      boss = null;
    }
    const d = curDomain;
    if (boss || dead || !d || d.kind !== 'clan' || !Domains.warlordAlive(d)) return;
    const cap = Domains.capital(d);
    if (!cap || Math.hypot(cap.x - player.x, cap.y - player.y) > 9000) return;
    const a = rng() * Math.PI * 2;
    const bx = cap.x + Math.cos(a) * (cap.r + 700), by = cap.y + Math.sin(a) * (cap.r + 700);
    boss = makeNpc('warlord', bx, by, rng() * 6.28);
    boss.domain = d.id; boss.scale = 1.8; boss.home = { x: cap.x, y: cap.y, r: cap.r }; boss.temper = 0;
    npcs.push(boss);
    for (let i = 0; i < 4; i++) {
      const e = makeNpc('pirate', bx + (rng() - 0.5) * 400, by + (rng() - 0.5) * 400, rng() * 6.28);
      e.domain = d.id; e.escortOf = boss; e.escortOff = { x: Math.cos(i * 1.57) * 180, y: Math.sin(i * 1.57) * 180 }; e.temper = 0;
      npcs.push(e);
    }
    showToast(`☠ The flagship of ${d.warlord} patrols near ${cap.name}.`, '#ff7a6a');
  }

  // ---------------- wrecks: destroyed ships leave loot; salvagers race you for it ----------------
  const wrecks = [];
  function spawnWreck(n) {
    const s = n.ship, isBoss = n.faction === 'warlord';
    if (!isBoss && rng() > (Pilot.has('salvage') ? 0.5 : 0.7)) return;
    const tier = 1 + Math.min(3, Math.floor(Math.hypot(s.x, s.y) / 25000));
    const loot = { credits: Math.round((30 + rng() * 120) * tier) };
    if (rng() < 0.4) { const ks = ['iron', 'copper', 'ice', 'helium', 'crystal', 'spores', 'gold', 'titanium', 'rations', 'machinery', 'electronics', 'medicine', 'textiles']; loot.res = ks[(rng() * ks.length) | 0]; loot.n = 1 + ((rng() * 4) | 0); }
    if (rng() < (Pilot.has('fortune') ? 0.3 : 0.1)) loot.fuel = 1; // warp cells are rare
    if (rng() < 0.08) loot.artifact = { name: 'Salvaged Tech Core', value: Math.round((300 + rng() * 600) * tier), desc: 'Advanced components pulled from a wreck.' };
    if (n.faction === 'smuggler') { loot.res = 'contraband'; loot.n = 2 + ((rng() * 3) | 0); }
    if (isBoss) {
      const d = Domains.get(n.domain);
      loot.credits = 1500 + tier * 500;
      loot.artifact = { name: `${d.warlord}'s War Trophy`, value: 2500 + tier * 800, desc: `Taken from the wreck of the ${d.name} flagship.` };
      const gear = Object.keys(Planets.FOUND).filter((k) => Planets.FOUND[k].tier <= 3 && !Profile.has(k));
      if (gear.length) loot.gear = gear[(rng() * gear.length) | 0];
    }
    loot.credits = Math.round(loot.credits * (Pilot.has('salvage') ? 1.25 : 1) * (Pilot.has('fortune') ? 2 : 1));
    wrecks.push({ x: s.x, y: s.y, vx: s.vx * 0.3, vy: s.vy * 0.3, rot: rng() * 6, spin: (rng() - 0.5) * 1.5, life: isBoss ? 400 : 150, loot, boss: isBoss, salvT: 0, seed: rng() * 1000 });
  }

  function collectWreck(w) {
    Sfx.play('coins');
    const L = w.loot, parts = [];
    if (L.credits) { Profile.data.credits += L.credits; parts.push(`+${L.credits} cr`); }
    if (L.res) { const got = Profile.addCargo(L.res, L.n); if (got) parts.push(`${got} ${Planets.RESOURCES[L.res].name}`); else parts.push('(hold full)'); }
    if (L.artifact) { Profile.data.artifacts.push({ ...L.artifact, from: 'a wreck in deep space' }); parts.push(L.artifact.name); }
    if (L.fuel) { if ((Profile.data.fuel || 0) < Profile.fuelCap()) { Profile.data.fuel = (Profile.data.fuel || 0) + 1; parts.push('1 WARP CELL'); } else parts.push('(warp cell tank full)'); }
    if (L.gear) { Profile.data.owned[L.gear] = true; parts.push('★ ' + Planets.FOUND[L.gear].name); applyShipUpgrades(); }
    if (!w.canister) { const x = Pilot.gain(w.derelict ? 60 : 5, w.derelict ? 'Salvaged a derelict' : 'Salvaged a wreck', w); parts.push(`+${x} XP`); if (w.derelict && waypoint && waypoint.id === 'derelict') waypoint = null; }
    Profile.save();
    showToast((w.derelict ? 'Derelict salvaged: ' : w.canister ? 'Recovered: ' : 'Salvaged: ') + parts.join(', '), '#ffd24a');
  }

  function updateWrecks(dt) {
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i];
      w.x += w.vx * dt; w.y += w.vy * dt; w.vx *= 0.99; w.vy *= 0.99; w.rot += w.spin * dt; w.life -= dt;
      if (w.noPick > 0) w.noPick -= dt;
      else if (!dead && Math.hypot(w.x - player.x, w.y - player.y) < 70) {
        if (w.canister && w.loot.res && Profile.cargoCap() - Profile.cargoUsed() <= 0) { if (!w.fullWarn) { showToast('Hold full — can\'t scoop the canister.'); w.fullWarn = true; } continue; }
        if (w.canister && w.loot.res) { const got = Profile.addCargo(w.loot.res, w.loot.n); w.loot.n -= got; Profile.save(); showToast(`Recovered: ${got} ${Planets.RESOURCES[w.loot.res].name}`, '#ffd24a'); Sfx.play('pickup'); if (w.loot.n > 0) continue; wrecks.splice(i, 1); continue; }
        collectWreck(w); wrecks.splice(i, 1); continue;
      }
      if (w.fullWarn && Math.hypot(w.x - player.x, w.y - player.y) > 150) w.fullWarn = false;
      if (w.life <= 0 || Math.hypot(w.x - player.x, w.y - player.y) > 14000) wrecks.splice(i, 1);
    }
  }

  // salvagers: fly to the nearest wreck and strip it
  function salvagerInput(npc, dt) {
    let best = null, bd = 7000;
    for (const w of wrecks) { const d = Math.hypot(w.x - npc.ship.x, w.y - npc.ship.y); if (d < bd) { bd = d; best = w; } }
    if (!best) return null;
    npc.target = { x: best.x, y: best.y };
    if (bd < 70) {
      best.salvT += dt;
      if (best.salvT > 3) {
        wrecks.splice(wrecks.indexOf(best), 1);
        if (Math.hypot(best.x - player.x, best.y - player.y) < 2500) showToast('A salvager stripped the wreck before you got there.', '#b8c4d6');
      }
      return { brake: true };
    }
    return undefined; // fall through to normal steering toward npc.target
  }

  // ---------------- fleet battles (occasional big fights you can join or avoid) ----------------
  const BATTLE_TYPES = [
    ['military', 'pirate', 'Military patrol', 'pirate raiders'],
    ['trader', 'pirate', 'A trade convoy', 'pirates'],
    ['military', 'rebel', 'Military forces', 'rebels'],
    ['rebel', 'pirate', 'Rebel fighters', 'pirates'],
  ];
  const battles = [];
  let battleT = 100 + rng() * 60, battleId = 1;

  function makeNpc(fk, x, y, angle) {
    const f = FACTIONS[fk];
    const ship = Sim.makeShip(x, y, angle, f.stats);
    return { ship, faction: fk, sprite: f.sprites[(rng() * f.sprites.length) | 0], target: { x, y }, animOffset: rng() * 10, temper: rng() };
  }

  function startBattle() {
    const type = BATTLE_TYPES[(rng() * BATTLE_TYPES.length) | 0];
    const a = rng() * Math.PI * 2, dist = 2800 + rng() * 1200;
    const bx = player.x + Math.cos(a) * dist, by = player.y + Math.sin(a) * dist;
    const b = { id: battleId++, x: bx, y: by, factions: { A: type[0], B: type[1] }, names: { A: type[2], B: type[3] },
      hostileTo: { A: false, B: false }, kills: { A: 0, B: 0 }, t: 0, warned: { A: false, B: false } };
    const axis = rng() * Math.PI * 2;
    for (const side of ['A', 'B']) {
      const n = 5 + ((rng() * 4) | 0), sgn = side === 'A' ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const ox = Math.cos(axis) * 420 * sgn + (rng() - 0.5) * 380, oy = Math.sin(axis) * 420 * sgn + (rng() - 0.5) * 380;
        const npc = makeNpc(b.factions[side], bx + ox, by + oy, Math.atan2(-ox, oy));
        npc.fleet = b.id; npc.side = side;
        npcs.push(npc);
      }
    }
    battles.push(b);
    for (let i = 0; i < 2; i++) { // salvagers smell a battle
      const sa = rng() * 6.28, sv = makeNpc('salvager', bx + Math.cos(sa) * 2600, by + Math.sin(sa) * 2600, rng() * 6.28);
      sv.target = { x: bx, y: by }; npcs.push(sv);
    }
    showToast(`⚔ Fleet battle ${(dist / 1000).toFixed(1)}k away: ${b.names.A} vs ${b.names.B}. Join a side — or steer clear.`, '#ffb84a');
  }

  function battleCenter(b) {
    let x = 0, y = 0, c = 0;
    for (const n of npcs) if (n.fleet === b.id) { x += n.ship.x; y += n.ship.y; c++; }
    return c ? { x: x / c, y: y / c, count: c } : null;
  }

  function updateBattles(dt) {
    battleT -= dt;
    if (battleT <= 0 && !battles.length && !dead && mode === 'space') { startBattle(); battleT = 240 + rng() * 150; }
    for (let i = battles.length - 1; i >= 0; i--) {
      const b = battles[i]; b.t += dt;
      const alive = { A: 0, B: 0 };
      for (const n of npcs) if (n.fleet === b.id) alive[n.side]++;
      let winner = null;
      if (!alive.A && alive.B) winner = 'B'; else if (!alive.B && alive.A) winner = 'A';
      if (winner || (!alive.A && !alive.B) || b.t > 240) {
        const loser = winner === 'A' ? 'B' : 'A';
        if (winner && b.kills[loser] > 0 && !b.hostileTo[winner]) {
          const pay = 250 + b.kills[loser] * 150;
          Profile.data.credits += pay; Profile.save();
          const bx = Pilot.gain(80, 'Won a fleet battle', b);
          showToast(`${b.names[winner]} thank you for your help: +${pay} cr · +${bx} XP`, '#ffd24a');
        } else if (winner) showToast(`The battle is over — ${b.names[winner].toLowerCase()} won.`, '#ffb84a');
        for (const n of npcs) if (n.fleet === b.id) { n.fleet = null; n.engaged = false; n.aggro = false; pickNpcTarget(n); } // survivors go home
        battles.splice(i, 1);
      }
    }
  }

  // nearest enemy for a fleet ship (or you, if you've attacked its side)
  function battleTarget(npc) {
    const b = battles.find((x) => x.id === npc.fleet);
    if (!b) return null;
    let best = null, bd = 3500;
    for (const o of npcs) {
      if (o.fleet !== npc.fleet || o.side === npc.side) continue;
      const d = Math.hypot(o.ship.x - npc.ship.x, o.ship.y - npc.ship.y);
      if (d < bd) { bd = d; best = o.ship; }
    }
    if (b.hostileTo[npc.side] && !dead) {
      const d = Math.hypot(player.x - npc.ship.x, player.y - npc.ship.y);
      if (d < bd * 1.2 && d < 3000) { best = player; bd = d; }
    }
    return best ? { ship: best, d: bd } : null;
  }

  function spawnNpc(initial) {
    const fk = pickFaction(), f = FACTIONS[fk];
    const a = rng() * Math.PI * 2;
    const d = initial ? 1200 + rng() * (CFG.npcSpawnMax - 1200) : CFG.npcSpawnMin + rng() * (CFG.npcSpawnMax - CFG.npcSpawnMin);
    const ship = Sim.makeShip(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, rng() * 6.28, f.stats);
    let sprite = f.sprites[(rng() * f.sprites.length) | 0];
    const npc = { ship, faction: fk, sprite, target: null, animOffset: rng() * 10, temper: rng() };
    if (curDomain && (Domains.KINDS[curDomain.kind].faction === fk)) {
      npc.domain = curDomain.id;
      if (fk === 'alien') npc.sprite = curDomain.sprite;
    } else if (fk === 'alien') return; // aliens only fly in their own space
    pickNpcTarget(npc);
    const fwd = Sim.forward(ship.angle);
    ship.vx = fwd.x * f.stats.maxSpeed * 0.5; ship.vy = fwd.y * f.stats.maxSpeed * 0.5;
    npcs.push(npc);
  }

  function pickNpcTarget(npc) {
    const s = npc.ship;
    if (npc.home) { const a = rng() * 6.28, d = npc.home.r + 300 + rng() * 1200; npc.target = { x: npc.home.x + Math.cos(a) * d, y: npc.home.y + Math.sin(a) * d }; return; }
    const planets = universe.planetsNear(s.x, s.y, 12000);
    if (planets.length && rng() < 0.75) {
      const p = planets[(rng() * planets.length) | 0];
      const a = rng() * 6.28;
      npc.target = { x: p.x + Math.cos(a) * (p.r + 200), y: p.y + Math.sin(a) * (p.r + 200) };
    } else {
      const a = rng() * 6.28, d = 3000 + rng() * 6000;
      npc.target = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    }
  }

  function npcInput(npc) {
    if (npc.stunT > 0) return {}; // EMP: engines and guns offline
    if (arena) return arenaNpcInput(npc);
    const s = npc.ship;
    const dP = Math.hypot(player.x - s.x, player.y - s.y);
    npc.atPlayer = false;
    if (npc.fleet) {
      const t = battleTarget(npc);
      if (t) { npc.atPlayer = t.ship === player; return attackInput(npc, t.ship, t.d); }
    }
    if (npc.escortOf && !npc.engaged) {
      if (!npcs.includes(npc.escortOf)) npc.escortOf = null;
      else npc.target = { x: npc.escortOf.ship.x + npc.escortOff.x, y: npc.escortOf.ship.y + npc.escortOff.y };
    }
    if (npc.faction === 'salvager' && !npc.aggro) { const si = salvagerInput(npc, Sim.STEP); if (si) return si; }
    if (!dead && !npc.fleet) {
      if (npc.engaged) {
        if (!npc.warned) { npc.warned = true; showToast(`⚠ ${FACTIONS[npc.faction].label} ship attacking!`, '#ff7a6a'); }
        npc.atPlayer = true;
        return attackInput(npc, player, dP);
      }
      if ((npc.faction === 'trader' || npc.faction === 'smuggler' || npc.faction === 'salvager') && (npc.aggro || npc.sold) && dP < 3000) { // flee
        npc.target = { x: s.x + (s.x - player.x) * 3, y: s.y + (s.y - player.y) * 3 };
      }
    }
    const t = npc.target;
    const dx = t.x - s.x, dy = t.y - s.y, dist = Math.hypot(dx, dy);
    if (dist < 250) { pickNpcTarget(npc); return {}; }
    const want = Math.atan2(dx, -dy);
    const diff = Sim.wrapAngle(want - s.angle);
    const speed = Math.hypot(s.vx, s.vy);
    return {
      left: diff < -0.06, right: diff > 0.06,
      thrust: Math.abs(diff) < 0.7 && dist > 500,
      brake: (dist < 900 && speed > 150) || Math.abs(diff) > 1.8,
    };
  }

  function attackInput(npc, t, d) {
    const s = npc.ship;
    const tt = d / s.stats.bulletSpeed;
    const ax = t.x + (t.vx - s.vx) * tt, ay = t.y + (t.vy - s.vy) * tt;
    // NPC pilots aren't perfect shots: their aim drifts a little
    npc.aimT = (npc.aimT || 0) - Sim.STEP;
    if (npc.aimT <= 0) { npc.aimT = 0.8 + rng(); npc.aimErr = (rng() - 0.5) * 0.3; }
    const diff = Sim.wrapAngle(Math.atan2(ax - s.x, -(ay - s.y)) + npc.aimErr - s.angle);
    const fire = Math.abs(diff) < 0.2 && d < 950;
    if (fire && !npc.aggro && t === player) npc.firedFirst = true;
    return {
      left: diff < -0.05, right: diff > 0.05,
      thrust: d > 420 && Math.abs(diff) < 0.8, brake: d < 260,
      fire,
    };
  }

  function provoke(n) {
    if (n.fleet) {
      const b = battles.find((x) => x.id === n.fleet);
      if (b && !b.hostileTo[n.side]) { b.hostileTo[n.side] = true; showToast(`The ${b.names[n.side].toLowerCase()} turn their guns on you!`, '#ff7a6a'); }
      return;
    }
    if (n.aggro) return;
    n.aggro = true;
    for (const o of npcs) {
      const d = Math.hypot(o.ship.x - n.ship.x, o.ship.y - n.ship.y);
      if (o.faction === n.faction && d < 1800) o.aggro = true;
      if (n.faction === 'trader' && o.faction === 'military' && d < 2600) o.aggro = true; // police defend traders
    }
  }

  function killNpc(j) {
    const n = npcs[j], s = n.ship, f = FACTIONS[n.faction];
    if (n.boss && arena) { npcs.splice(j, 1); if (lock === n) lock = null; bossKilled(n); return; }
    if (n.fleet) { const b = battles.find((x) => x.id === n.fleet); if (b) b.kills[n.side]++; }
    effects.push({ x: s.x, y: s.y, vx: s.vx * 0.5, vy: s.vy * 0.5, t: 0, scale: 2.2 }); Sfx.play('explode', s);
    if (lock === n) showToast('Target destroyed');
    npcs.splice(j, 1);
    Profile.addKill(n.faction);
    let k = f.karma, reason = `Destroyed a ${f.label.toLowerCase()} ship`;
    const dom = n.domain ? Domains.get(n.domain) : null;
    if (n.faction === 'smuggler') {
      if (n.revealed) { k = 4; reason = 'Busted a smuggler'; Profile.data.credits += 200; showToast('Smuggler bounty: +200 cr', '#ffd24a'); }
      else { k = -8; reason = 'Destroyed a trader ship'; }
    }
    if (n.faction === 'alien') { k = dom && dom.species.hostile ? 2 : -6; reason = `Destroyed a ${dom ? dom.name : 'alien'} ship`; }
    if (k < 0 && n.firedFirst) k = Math.round(k / 2); // self-defense is less evil
    Profile.adjustKarma(k, reason);
    // territory standing
    if (dom) Domains.adjust(dom, n.faction === 'warlord' ? -60 : -12, n.faction === 'warlord' ? 'you destroyed their warlord' : 'you destroyed one of their ships');
    else if (curDomain) {
      const enemies = { accord: ['pirate', 'warlord', 'smuggler'], clan: ['military'], guild: ['pirate', 'warlord'], rebels: ['military'], alien: [] }[curDomain.kind];
      if (enemies.includes(n.faction) && (n.faction !== 'smuggler' || n.revealed)) Domains.adjust(curDomain, 4, 'you removed a threat');
    }
    if (n.faction === 'warlord' && dom) {
      Domains.warlordDefeated(dom);
      showToast(`☠ ${dom.warlord} is dead! The ${dom.name} are in chaos.`, '#ffd24a');
      boss = null;
    }
    if (n.ace) {
      Profile.data.credits += n.ace.reward;
      showToast(`🎯 Ace "${n.ace.name}" destroyed! Bounty: +${n.ace.reward.toLocaleString()} cr`, '#ffb84a');
    }
    const xpBase = n.ace ? 300 : n.faction === 'warlord' ? 250 : 8 + 2 * ((s.stats && s.stats.hp) || 3);
    Pilot.gain(xpBase, n.ace ? `Shot down ace ${n.ace.name}` : `Destroyed a ${n.faction === 'warlord' ? 'warlord flagship' : f.label.toLowerCase() + ' ship'}`, s);
    Missions.onKill(n.faction, n);
    spawnWreck(n);
  }

  // ---------------- player ship damage / destruction ----------------
  let dead = false, deadT = 0, hitFlash = 0;
  let shield = 0, lastHitT = -99, shieldFlash = 0;
  function hurtPlayer(dmg) {
    if (mode === 'landed') return; // planet card open
    if (invulnerable()) return; // mid-backflip
    if (descent) return; // already dropping through the atmosphere
    lastHitT = time; dmg *= Profile.difficulty().dmg;
    if (warp && warp.phase === 'charge') { warp = null; showToast('Warp charge disrupted by enemy fire!', '#ff7a6a'); }
    if (shield > 0) { const a = Math.min(shield, dmg); shield -= a; dmg -= a; shieldFlash = 0.3; }
    Sfx.play(dmg > 0 ? 'playerHit' : 'shieldHit');
    if (dmg <= 0) return;
    Profile.setHull(Profile.hull() - dmg);
    hitFlash = 0.25;
    if (Profile.hull() <= 0) destroyPlayer();
  }
  function destroyPlayer() {
    dead = true; deadT = 3; lock = null; scan = null;
    for (let i = 0; i < 5; i++) effects.push({ x: player.x + (rng() - 0.5) * 60, y: player.y + (rng() - 0.5) * 60, vx: player.vx * 0.3, vy: player.vy * 0.3, t: -i * 0.12, scale: 2 + rng() });
  }
  function respawn() {
    orbit = null;
    dead = false;
    if (arena) exitArena(false, true);
    // your ship is rebuilt from the last save at your home base — anything gained since is gone
    const lost = Profile.restoreHome(CFG.seed);
    applyShipUpgrades(); shield = Profile.shieldMax(); warp = null; mines.length = 0;
    setTimeout(() => { fleetData().forEach((w) => (w.down = false)); spawnWingmen(); placeWingmen(); }, 0); // rebuilt at Haven: so is your fleet
    Profile.setHull(Profile.maxHull()); Profile.save();
    const home = universe.chunk(0, 0).planets[0];
    player.x = player.px = home.x; player.y = player.py = home.y + home.r + 160;
    player.vx = player.vy = 0; player.angle = player.pa = 0;
    npcs.length = 0; bullets.length = 0; battles.length = 0; wrecks.length = 0; boss = null; peaceT = 60;
    showToast(lost.length ? `Ship destroyed. Restored from your Haven home save. Lost: ${lost.slice(0, 5).join(', ')}${lost.length > 5 ? '…' : ''}` : 'Ship destroyed. Restored from your Haven home save — nothing was lost.', '#ffb0a0');
  }

  // ---------------- lock-on ----------------
  function lockCandidate() {
    let best = null, bd = LOCK.acquireRange;
    for (const n of npcs) {
      const d = Math.hypot(n.ship.x - player.x, n.ship.y - player.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  function toggleLock() {
    if (lock) { lock = null; showToast('Lock released'); return; }
    const c = lockCandidate();
    if (!c) { showToast('No ship in lock range'); return; }
    lock = c;
    lockDist = Math.max(LOCK.minDist, Math.min(LOCK.maxDist, Math.hypot(c.ship.x - player.x, c.ship.y - player.y)));
    lockDist = Math.min(lockDist, LOCK.startDist);
  }

  // Autopilot while locked: face the target (leading shots), hold distance, match its speed.
  // A/D circle around it, W/S move in/out, SPACE still fires.
  function lockInput(raw, dt) {
    const t = lock.ship, p = player;
    if (raw.thrust) lockDist = Math.max(LOCK.minDist, lockDist - LOCK.distRate * dt);
    if (raw.brake) lockDist = Math.min(LOCK.maxDist, lockDist + LOCK.distRate * dt);
    const dx = t.x - p.x, dy = t.y - p.y, dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist, ny = dy / dist;     // toward target
    const tx = -ny, ty = nx;                  // sideways (D = clockwise)
    const orbit = (raw.right ? 1 : 0) - (raw.left ? 1 : 0);
    const radial = Math.max(-500, Math.min(500, (dist - lockDist) * 2.2));
    const wantVx = t.vx + nx * radial + tx * orbit * LOCK.orbitSpeed;
    const wantVy = t.vy + ny * radial + ty * orbit * LOCK.orbitSpeed;
    // lead the target so bullets meet it
    const tt = dist / p.stats.bulletSpeed;
    const ax = t.x + (t.vx - p.vx) * tt, ay = t.y + (t.vy - p.vy) * tt;
    return {
      aim: Math.atan2(ax - p.x, -(ay - p.y)),
      assist: { x: (wantVx - p.vx) * 4, y: (wantVy - p.vy) * 4 },
      fire: raw.fire,
    };
  }

  // ---------------- scanning & planet database ----------------
  const known = (p) => Profile.knowledge(p.id);
  const scanLvl = (p) => { const k = known(p); return k ? (k.visited ? 3 : k.scan) : 0; };
  const planetName = (p) => (scanLvl(p) >= 1 ? p.name : 'Unknown planet');

  let shipScan = null; // { npc, t } while scanning a locked ship
  const SHIP_SCAN_TIME = 1.2, SHIP_SCAN_RANGE = 1500;
  function startScan() {
    if (scan || shipScan) { showToast('Already scanning…'); return; }
    // locked onto a ship? scan the ship instead of a planet
    if (lock && Math.hypot(lock.ship.x - player.x, lock.ship.y - player.y) < SHIP_SCAN_RANGE) {
      if (lock.scanned) { showToast('Already scanned that ship.'); return; }
      shipScan = { npc: lock, t: 0 }; Sfx.play('scan'); return;
    }
    const mk = Profile.scannerLevel(), range = Profile.scanRange();
    // nearest planet in range that this scanner can still learn something about
    let best = null, bd = Infinity, inRange = 0;
    for (const p of universe.planetsNear(player.x, player.y, range + 400)) {
      const d = Math.hypot(p.x - player.x, p.y - player.y) - p.r;
      if (d > range) continue;
      inRange++;
      if (scanLvl(p) >= mk) continue;
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { scan = { planet: best, t: 0 }; Sfx.play('scan'); return; }
    if (inRange) showToast(`Everything in range is already scanned at Mk${mk}. Upgrade your scanner to learn more.`);
    else showToast(`No planet within scanner range (${(range / 1000).toFixed(1)}k).`);
  }

  function updateShipScan(dt) {
    if (!shipScan) return;
    const n = shipScan.npc;
    if (!npcs.includes(n) || Math.hypot(n.ship.x - player.x, n.ship.y - player.y) > SHIP_SCAN_RANGE * 1.2) { shipScan = null; showToast('Ship scan interrupted'); return; }
    shipScan.t += dt;
    if (shipScan.t < SHIP_SCAN_TIME) return;
    shipScan = null; n.scanned = true;
    if (n.faction === 'smuggler') {
      n.revealed = true;
      showToast('🔍 SMUGGLER! Hidden contraband aboard. Destroy it for a 200 cr bounty — or press T to buy their goods.', '#ff9a3d');
    } else {
      const dom = n.domain ? Domains.get(n.domain) : null;
      showToast(`🔍 Scan: ${npcLabel(n).text.toLowerCase()} — ${dom ? 'flying for the ' + dom.name : 'independent'}, nothing illegal aboard.`, '#bfe6ff');
    }
  }

  function hail() {
    if (!lock) { showToast('Lock on to a ship (Q) to hail it.'); return; }
    const n = lock, d = Math.hypot(n.ship.x - player.x, n.ship.y - player.y);
    if (d > 900) { showToast('Too far to hail — get closer.'); return; }
    if (n.faction === 'smuggler' && n.revealed && !n.sold) {
      const price = 285;
      if (Profile.data.credits < price) { showToast('Smuggler: "Come back when you have 285 credits."'); return; }
      if (Profile.cargoCap() - Profile.cargoUsed() < 3) { showToast('Smuggler: "Your hold\'s full, friend."'); return; }
      Profile.data.credits -= price; Profile.addCargo('contraband', 3); Profile.save(); n.sold = true;
      showToast('Smuggler: "Pleasure doing business." +3 Contraband', '#ff9a3d');
      Profile.adjustKarma(-3, 'Bought contraband');
      return;
    }
    if (n.faction === 'smuggler' && n.sold) { showToast('Smuggler: "That\'s all I\'ve got. Beat it."'); return; }
    // second T on a ship that just offered work = accept it
    if (hailOffer && hailOffer.npc === n && time - hailOffer.t < 8) {
      const r = Missions.accept(hailOffer.m); hailOffer = null;
      if (r.ok) { const loc = Missions.location(n.job); if (loc) waypoint = loc; }
      showToast(r.ok ? r.msg + (waypoint ? ' Course marked.' : '') : r.msg, '#ffd24a'); return;
    }
    const hostileNow = n.aggro || n.engaged;
    const job = !hostileNow && !(n.faction === 'military' && Profile.data.karma <= -40) ? Missions.hailJob(n) : null;
    if (job) {
      Missions.addLead(job); hailOffer = { npc: n, m: job, t: time };
      const pay = job.type === 'invasion' ? '' : ` — ${job.reward.toLocaleString()} cr`;
      showToast(`📡 ${job.giver}: "Got a job for you." ${job.title}${pay}. Press T again to accept, or review it in the Mission Log (L).`, job.align === 'evil' ? '#ffb0a0' : '#ffd24a');
      return;
    }
    const lines = { trader: 'Trader: "Fair winds, pilot."', military: 'Patrol: "Keep it clean out here."', pirate: 'Pirate: "Got nothing to say to you."', rebel: 'Rebel: "We fly free."', salvager: 'Salvager: "Finders keepers."', smuggler: 'Trader: "Just hauling grain, nothing to see."' };
    showToast(lines[n.faction] || 'No response.');
  }

  function updateScan(dt) {
    updateShipScan(dt);
    if (!scan) return;
    const p = scan.planet;
    if (Math.hypot(p.x - player.x, p.y - player.y) - p.r > Profile.scanRange() * 1.1) {
      scan = null; showToast('Scan interrupted — target out of range'); return;
    }
    scan.t += dt;
    if (scan.t >= Profile.scanTime()) {
      const first = scanLvl(p) === 0, before = scanLvl(p);
      Profile.recordScan(p, Profile.scannerLevel());
      if (Profile.scannerLevel() > before) Pilot.gain(first ? 25 : 10 * (Profile.scannerLevel() - before), first ? `Scanned ${p.name}` : `Deep scan of ${p.name}`, p);
      showToast(first ? `Scan complete: ${p.name} added to database (P)` : `Scan complete: ${p.name} — database updated`);
      Missions.onScan(p); Sfx.play('scanDone');
      scan = null;
    }
  }

  function openCargo() {
    cargoOpen = true; keys.clear(); showBigMap = false;
    Cargo.open({
      mode, nearShip: () => Surface.nearShip(),
      onDrop(res, n) {
        if (!n) return;
        if (mode === 'surface') { Surface.drop(res, n); return; }
        // jettison a canister behind the ship; it drifts and can be scooped back up
        const f = Sim.forward(player.angle);
        wrecks.push({ x: player.x - f.x * 60, y: player.y - f.y * 60, vx: player.vx * 0.5 - f.x * 60, vy: player.vy * 0.5 - f.y * 60, rot: 0, spin: 1.2,
          life: 240, loot: { credits: 0, res, n }, canister: true, noPick: 2.5, salvT: 0, seed: 1 });
      },
      onClose() { cargoOpen = false; keys.clear(); },
    });
  }

  function openMissionLog(selectId) {
    logOpen = true; keys.clear(); showBigMap = false;
    const c = {
      player, waypoint,
      onWaypoint(k) { waypoint = k; c.waypoint = k; },
      onClose() { logOpen = false; keys.clear(); },
    };
    MissionLog.open(c, selectId);
  }

  function openDatabase() {
    dbOpen = true; keys.clear(); showBigMap = false;
    const ctxDb = {
      player, seed: CFG.seed, waypoint,
      onWaypoint(k) { waypoint = k; ctxDb.waypoint = k; if (k) showToast('Course marked: ' + k.name); },
      onClose() { dbOpen = false; keys.clear(); },
    };
    Database.open(ctxDb);
  }

  // ---------------- planet boss battles ----------------
  // A guarded planet's boss is fought in its OWN battlefield, far from the shared map: the world you
  // left is packed away and restored afterwards, so (in multiplayer) nobody else is disturbed.
  const BOSS_IMG = {};
  function bimg(key) {
    if (!BOSS_IMG[key]) { const im = new Image(); im.src = 'assets/bosses/' + key + '.png'; BOSS_IMG[key] = im; }
    const im = BOSS_IMG[key]; return im.complete && im.naturalWidth ? im : null;
  }
  const SHOT_FRAMES = { klaed_shot_bigbullet: 4, klaed_shot_bullet: 4, klaed_shot_ray: 4, klaed_shot_torpedo: 3, klaed_shot_wave: 6,
    nairan_shot_bolt: 5, nairan_shot_ray: 4, nairan_shot_rocket: 4, nairan_shot_torpedo: 3,
    nautolan_shot_bomb: 16, nautolan_shot_bullet: 8, nautolan_shot_ray: 4, nautolan_shot_rocket: 6, nautolan_shot_spinningbullet: 8, nautolan_shot_wave: 6 };
  const ARENA_R = 2400, ARENA_C = { x: 9e7, y: 9e7 }; // nowhere near the real galaxy
  let arena = null, engagePrompt = null;
  const bossDefeated = (p) => !!(Profile.data.bossesDefeated || {})[p.id];
  function guardedBy(p) { if (!p) return null; const d = Planets.details(p, CFG.seed); return d.boss && !bossDefeated(p) ? d.boss : null; }

  function startArena(planet, remoteFrom) {
    orbit = null;
    let def = guardedBy(planet); if (!def) return;
    const netLead = !remoteFrom && iLeadFleet() && fleetPeers().some((p) => p.s && sameSpace(p.s));
    const withFleet = (fleetOn && wingmen.length > 0) || netLead || !!remoteFrom;
    if (withFleet) def = Object.assign({}, def, { hp: def.hp * 2, escorts: Math.ceil(def.escorts * 1.5), reward: Math.round(def.reward * 1.5) }); // fleet battle: 2× boss
    const F = Planets.BOSS_FACTIONS[def.faction];
    for (const l of ['base', 'engine', 'weapons', 'shield', 'destruction']) { bimg(def.faction + '_' + def.ship + '_' + l); bimg(def.faction + '_frigate_' + l); }
    for (const k of Object.keys(SHOT_FRAMES)) if (k.startsWith(def.faction)) bimg(k);
    arena = { planet, def, F, fleet: withFleet, remote: remoteFrom || null, net: netLead, nidSeq: 0, phase: 'intro', t: 0, beams: [], deathFx: [], outT: 0, atk: 1.5, pi: 0, phase2: false, enraged: false,
      stash: { npcs: npcs.splice(0), wrecks: wrecks.splice(0), battles: battles.splice(0), x: player.x, y: player.y, waypoint, boss } };
    boss = null; lock = null; scan = null; shipScan = null; warp = null; waypoint = null; bullets.length = 0; mines.length = 0; showBigMap = false; engagePrompt = null;
    player.x = player.px = ARENA_C.x; player.y = player.py = ARENA_C.y + 330; player.vx = player.vy = 0; player.angle = player.pa = 0;
    const b = makeNpc('boss', ARENA_C.x, ARENA_C.y - 170, Math.PI);
    b.ship.stats = Object.assign({}, b.ship.stats, { hp: def.hp, maxSpeed: def.ship === 'dreadnought' ? 120 : 160, turnRate: def.ship === 'dreadnought' ? 0.55 : 0.75 });
    b.ship.hp = def.hp; b.boss = def; b.art = def.faction + '_' + def.ship; b.scale = def.ship === 'dreadnought' ? 3.6 : 3.1; b.drawScale = def.ship === 'dreadnought' ? 2.9 : 2.5;
    b.engaged = b.aggro = b.firedFirst = true; b.nid = 0; if (remoteFrom) b.puppet = true;
    npcs.push(b); arena.bossNpc = b;
    if (remoteFrom) { const i = Math.max(0, Net.fleet.members.indexOf(Net.me)); player.x = player.px = ARENA_C.x + (i % 2 ? 1 : -1) * 120 * Math.ceil(i / 2); }
    else for (let i = 0; i < Math.floor(def.escorts / 2); i++) spawnEscort(i);
    if (netLead) Net.ev({ k: 'arena', pid: planet.id, px: planet.x, py: planet.y }, 'fleet');
    if (withFleet) { wingmen.forEach((w, i) => { Object.assign(w.ship, { x: player.x + (i - 1) * 140, y: player.y + 90, px: player.x + (i - 1) * 140, py: player.y + 90, vx: 0, vy: 0, angle: 0, pa: 0 }); w.target = null; }); }
    showToast(withFleet ? `☠ ${def.title} attacks your fleet at DOUBLE strength! Your wingmen fight on their own. Fly beyond the red ring to retreat.` : `☠ ${def.title} attacks! Fly beyond the red ring to retreat.`, F.color); Sfx.play('alarm');
    if (window.Music) Music.setTrack('boss');
  }
  function spawnEscort(i) {
    const b = arena.bossNpc, a = (i / 3) * Math.PI * 2 + rng();
    const e = makeNpc('escort', b.ship.x + Math.cos(a) * 260, b.ship.y + Math.sin(a) * 260, rng() * 6.28);
    e.art = arena.def.faction + '_frigate'; e.scale = 1.5; e.drawScale = 1.7; e.engaged = e.aggro = e.firedFirst = true; e.nid = ++arena.nidSeq;
    e.ship.stats = Object.assign({}, e.ship.stats, { hp: 6 + arena.def.tier * 3 }); e.ship.hp = e.ship.stats.hp;
    npcs.push(e);
  }
  function exitArena(won, toRespawn) {
    if (!arena) return;
    const a = arena, st = a.stash; arena = null;
    if (a.net && a.phase !== 'won' && Net.online) Net.ev({ k: 'arena-end' }, 'fleet');
    if (window.Music) Music.setTrack('main');
    npcs.length = 0; npcs.push(...st.npcs); wrecks.length = 0; wrecks.push(...st.wrecks); battles.length = 0; battles.push(...st.battles);
    boss = st.boss; bullets.length = 0; mines.length = 0; lock = null; waypoint = st.waypoint;
    if (toRespawn) return;
    const p = a.planet, ang = Math.atan2(st.y - p.y, st.x - p.x);
    player.x = player.px = p.x + Math.cos(ang) * (p.r + 520); player.y = player.py = p.y + Math.sin(ang) * (p.r + 520); player.vx = player.vy = 0;
    placeWingmen();
    if (won) land(p, `☠ ${a.def.title} is destroyed. ${p.name} is free — its people welcome you.`);
    else showToast(`You retreated. ${a.def.title} still guards ${p.name} (repaired to full).`, '#ffb0a0');
  }
  function bossKilled(n) {
    Sfx.play('bigBoom');
    if (arena && arena.net) Net.ev({ k: 'won' }, 'fleet');
    const a = arena, def = a.def, s = n.ship;
    a.phase = 'won'; a.t = 0;
    a.deathFx.push({ x: s.x, y: s.y, angle: s.angle, art: n.art, scale: n.drawScale, t: 0 });
    for (let i = 0; i < 10; i++) effects.push({ x: s.x + (rng() - 0.5) * 200, y: s.y + (rng() - 0.5) * 200, vx: 0, vy: 0, t: -i * 0.15, scale: 2 + rng() * 2 });
    for (const e of npcs.slice()) if (e.faction === 'escort') { effects.push({ x: e.ship.x, y: e.ship.y, vx: 0, vy: 0, t: 0, scale: 2 }); npcs.splice(npcs.indexOf(e), 1); }
    for (const x of bullets) if (x.owner !== player.id) x.life = 0; // (don't empty the array: we may be inside the bullet loop)
    a.beams.length = 0;
    Profile.data.bossesDefeated = Profile.data.bossesDefeated || {}; Profile.data.bossesDefeated[a.planet.id] = true;
    Profile.data.credits += def.reward;
    let loot = `+${def.reward.toLocaleString()} cr`;
    const gear = Object.keys(Planets.FOUND).filter((k) => Planets.FOUND[k].tier <= def.tier + 1 && !Profile.has(k));
    if (gear.length && rng() < def.gearChance) { const g = gear[(rng() * gear.length) | 0]; Profile.data.owned[g] = true; loot += ` · ★ ${Planets.FOUND[g].name}`; applyShipUpgrades(); }
    Profile.data.artifacts.push({ name: `${a.F.name} Warship Core`, value: Math.round(def.reward * 0.6), desc: `The reactor heart of ${def.title}. Collectors pay well for these.`, from: a.planet.name });
    loot += ` · ${a.F.name} Warship Core`;
    a.loot = loot;
    Profile.adjustKarma(5, `Freed ${a.planet.name} from ${def.title}`);
    const bxp = Pilot.gain(400 + 200 * (def.tier || 1), `Defeated ${def.title}`, a.planet); a.loot += ` · +${bxp} XP`;
    Profile.save();
  }

  function shot(key, x, y, ang, speed, o) {
    relayBullet(o = Object.assign({ x, y, vx: Math.sin(ang) * speed, vy: -Math.cos(ang) * speed, angle: ang, spr: key, frames: SHOT_FRAMES[key] || 1, edmg: 6, rad: 22, sc: 2.2, life: 5 }, o || {}));
    bullets.push(Object.assign({ owner: -1, x, y, px: x, py: y, vx: Math.sin(ang) * speed, vy: -Math.cos(ang) * speed, angle: ang, life: 5, atPlayer: true,
      spr: key, frames: SHOT_FRAMES[key] || 1, edmg: 6, rad: 22, sc: 2.2 }, o || {}));
  }
  function bossAttack() {
    const a = arena, b = a.bossNpc.ship, F = a.F, fac = a.def.faction;
    const pool = [player].concat(a.fleet ? wingmen.map((w) => w.ship) : [], a.net ? fleetPeers().filter((p) => p.s && p.s.ar === a.planet.id && p.rx != null).map((p) => ({ x: p.rx, y: p.ry })) : []);
    const T = pool.length > 1 && rng() < 0.5 ? pool[1 + ((rng() * (pool.length - 1)) | 0)] : player; // fleet battles: it picks a target
    const toP = Math.atan2(T.x - b.x, -(T.y - b.y));
    const kinds = ['spread', 'ring', 'heavy', 'spread', 'beam'];
    if (F.wave) kinds.push('wave'); if (F.bomb) kinds.push('bomb');
    const kind = kinds[a.pi++ % kinds.length];
    const nose = { x: b.x + Math.sin(b.angle) * 80, y: b.y - Math.cos(b.angle) * 80 };
    const hard = a.enraged ? 1.35 : 1;
    a.bossNpc.fireAnim = a.bossNpc.fireDur = 0.7;
    if (kind === 'spread') {
      const n = a.enraged ? 9 : 7;
      for (let i = 0; i < n; i++) shot(`${fac}_shot_${F.small}`, nose.x, nose.y, toP + (i / (n - 1) - 0.5) * 1.0, 540 * hard, { edmg: 6, rad: 18 });
    } else if (kind === 'ring') {
      const n = a.enraged ? 26 : 18, off = rng() * 6.28;
      for (let r = 0; r < (a.enraged ? 2 : 1); r++) for (let i = 0; i < n; i++) shot(`${fac}_shot_${F.big}`, b.x, b.y, off + (i / n) * Math.PI * 2 + r * 0.12, (360 - r * 60) * hard, { edmg: 7, rad: 20, sc: 2.6 });
    } else if (kind === 'heavy') {
      for (let i = -1; i <= 1; i++) shot(`${fac}_shot_${F.heavy}`, nose.x, nose.y, toP + i * 0.6, 260, { edmg: 14, rad: 24, homing: 1.7, life: 6.5, shootable: true, sc: 2.4 });
    } else if (kind === 'wave') {
      for (let i = -1; i <= 1; i++) shot(`${fac}_shot_${F.wave}`, nose.x, nose.y, toP + i * 0.35, 330 * hard, { edmg: 10, rad: 46, sc: 1.6, life: 6 });
    } else if (kind === 'bomb') {
      for (let i = 0; i < 3; i++) shot(`${fac}_shot_${F.bomb}`, nose.x, nose.y, toP + (i - 1) * 0.7, 300, { edmg: 12, rad: 22, fuse: 1.3 + i * 0.25, sc: 2.6, shootable: true });
    } else if (kind === 'beam') {
      const bm = { ang: toP, t: 0, warn: a.enraged ? 0.75 : 1.1, fire: 1.3, sweep: (rng() < 0.5 ? -1 : 1) * 0.18 }; a.beams.push(bm);
      if (a.net) Net.ev({ k: 'beam', ang: bm.ang, warn: bm.warn, fire: bm.fire, sweep: bm.sweep }, 'fleet');
    }
    a.atk = ((a.enraged ? 1.4 : 2.2) + rng() * 0.6) * (a.fleet ? 0.7 : 1);
  }
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l));
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }
  function updateArena(dt) {
    const a = arena; a.t += dt;
    const bn = a.bossNpc, b = bn.ship;
    if (a.phase === 'intro' && a.t > 2.6) { a.phase = 'fight'; a.t = 0; }
    for (const n of npcs) { n.fireAnim = Math.max(0, (n.fireAnim || 0) - dt); n.shieldT = Math.max(0, (n.shieldT || 0) - dt); n.hurtT = Math.max(0, (n.hurtT || 0) - dt); if (n.boss) n.stunT = 0; }
    for (const f of a.deathFx) f.t += dt;
    if (a.phase === 'fight' && !dead) {
      const frac = b.hp / b.stats.hp;
      if (!a.remote && !a.phase2 && frac < 0.55) {
        a.phase2 = true; bn.shieldT = 5;
        for (let i = 0; i < Math.ceil(a.def.escorts / 2) + 1; i++) spawnEscort(i);
        showToast('☠ Shields up! It launches its escorts — take them out while the shield holds.', a.F.color);
      }
      if (!a.remote && !a.enraged && frac < 0.25) { a.enraged = true; showToast('☠ The warship is burning — and fighting harder!', '#ff7a6a'); }
      if (!a.remote && (a.atk -= dt) <= 0) bossAttack();
    }
    // special projectiles
    for (const s of bullets) {
      if (s.homing && !dead) {
        const want = Math.atan2(player.x - s.x, -(player.y - s.y)), d = Sim.wrapAngle(want - s.angle);
        s.angle += Math.max(-s.homing * dt, Math.min(s.homing * dt, d));
        const sp = Math.hypot(s.vx, s.vy); s.vx = Math.sin(s.angle) * sp; s.vy = -Math.cos(s.angle) * sp;
      }
      if (s.fuse != null && (s.fuse -= dt) <= 0 && s.life > 0) {
        s.life = 0; effects.push({ x: s.x, y: s.y, vx: 0, vy: 0, t: 0, scale: 1.4 });
        for (let i = 0; i < 12; i++) shot(`${a.def.faction}_shot_${a.F.small}`, s.x, s.y, (i / 12) * Math.PI * 2, 300, { edmg: 6, rad: 16, life: 3 });
      }
    }
    // your shots can knock down rockets, torpedoes and bombs
    for (const s of bullets) {
      if (!s.shootable || s.life <= 0) continue;
      for (const p of bullets) if (p.owner === player.id && p.life > 0 && Math.hypot(p.x - s.x, p.y - s.y) < 26) {
        s.life = 0; p.life = 0; effects.push({ x: s.x, y: s.y, vx: 0, vy: 0, t: 0, scale: 0.9 }); break;
      }
    }
    // beams: a warning line, then a sweeping death ray
    for (let i = a.beams.length - 1; i >= 0; i--) {
      const bm = a.beams[i]; bm.t += dt;
      if (bm.t > bm.warn) bm.ang += bm.sweep * dt;
      bm.x = b.x; bm.y = b.y;
      if (bm.t > bm.warn && bm.t < bm.warn + bm.fire && !dead) {
        const ex = b.x + Math.sin(bm.ang) * 3400, ey = b.y - Math.cos(bm.ang) * 3400;
        if (segDist(player.x, player.y, b.x, b.y, ex, ey) < 40) hurtPlayer(42 * dt);
        if (a.fleet) for (const w of wingmen.slice()) if (segDist(w.ship.x, w.ship.y, b.x, b.y, ex, ey) < 40) hurtWing(w, 42 * dt);
      }
      if (bm.t > bm.warn + bm.fire) a.beams.splice(i, 1);
    }
    // the edge of the battlefield: stay out there too long and you retreat
    const dC = Math.hypot(player.x - ARENA_C.x, player.y - ARENA_C.y);
    if (dC > ARENA_R && !dead && a.phase !== 'won') {
      a.outT += dt;
      if (a.outT > 2.5) { exitArena(false); return; }
    } else a.outT = 0;
    if (a.phase === 'won' && a.t > 3 && !a.toldWin) { a.toldWin = true; showToast(`VICTORY! ${a.loot}. Press E to land on ${a.planet.name}.`, '#ffd24a'); }
  }
  // boss & escort steering (they never use the normal gun timer — attacks come from bossAttack)
  function arenaNpcInput(n) {
    const s = n.ship, d = Math.hypot(player.x - s.x, player.y - s.y);
    if (n.faction === 'escort') { n.atPlayer = true; if (dead) return {}; const T = fleetTargetNear(s.x, s.y); return attackInput(n, T, Math.hypot(T.x - s.x, T.y - s.y)); }
    if (arena.phase === 'won' || dead) return {};
    const want = Math.atan2(player.x - s.x, -(player.y - s.y)), diff = Sim.wrapAngle(want - s.angle);
    return { left: diff < -0.04, right: diff > 0.04, thrust: d > 900 && Math.abs(diff) < 1, brake: d < 550 };
  }

  // ---------- drawing ----------
  function drawBossShip(n, x, y, ang) {
    const base = bimg(n.art + '_base'); if (!base) return false;
    const S = base.height, sc = zoom * n.drawScale, w = S * sc;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.imageSmoothingEnabled = false;
    const eng = bimg(n.art + '_engine');
    if (eng) { const fr = Math.floor(time * 12) % Math.max(1, eng.width / eng.height | 0); ctx.drawImage(eng, fr * eng.height, 0, eng.height, eng.height, -w / 2, -w / 2, w, w); }
    const wpn = n.fireAnim > 0 && bimg(n.art + '_weapons');
    if (wpn) { const nf = Math.max(1, wpn.width / wpn.height | 0), fr = Math.min(nf - 1, Math.floor((1 - n.fireAnim / n.fireDur) * nf)); ctx.drawImage(wpn, fr * wpn.height, 0, wpn.height, wpn.height, -w / 2, -w / 2, w, w); }
    else ctx.drawImage(base, -w / 2, -w / 2, w, w);
    if (n.hurtT > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(base, -w / 2, -w / 2, w, w); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    const sh = n.shieldT > 0 && bimg(n.art + '_shield');
    if (sh) { const nf = Math.max(1, sh.width / sh.height | 0), fr = Math.floor(time * 14) % nf; ctx.drawImage(sh, fr * sh.height, 0, sh.height, sh.height, -w / 2, -w / 2, w, w); }
    ctx.restore();
    return true;
  }
  function drawArenaWorld() {
    const a = arena;
    // the contested planet looms in the background
    const art = IMG['art_' + Planets.art(a.planet)];
    if (art && art.complete) {
      const size = Math.min(W, H) * 0.9, sx = W * 0.85 - (camX - ARENA_C.x) * zoom * 0.08, sy = H * 0.2 - (camY - ARENA_C.y) * zoom * 0.08;
      ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.75; ctx.drawImage(art, sx - size / 2, sy - size / 2, size, size); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
    }
    // battlefield edge
    const c = worldToScreen(ARENA_C.x, ARENA_C.y);
    ctx.strokeStyle = `rgba(255,70,60,${a.outT > 0 ? 0.6 + 0.4 * Math.sin(time * 12) : 0.35})`; ctx.lineWidth = 3; ctx.setLineDash([18, 14]);
    ctx.beginPath(); ctx.arc(c.x, c.y, ARENA_R * zoom, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // beams
    for (const bm of a.beams) {
      const p = worldToScreen(bm.x, bm.y), ex = p.x + Math.sin(bm.ang) * 3400 * zoom, ey = p.y - Math.cos(bm.ang) * 3400 * zoom;
      if (bm.t < bm.warn) {
        ctx.strokeStyle = `rgba(255,80,60,${0.3 + 0.5 * Math.abs(Math.sin(time * 18))})`; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      } else {
        const k = Math.min(1, (bm.warn + bm.fire - bm.t) * 4);
        ctx.lineCap = 'round';
        ctx.strokeStyle = a.F.color; ctx.globalAlpha = 0.35 * k; ctx.lineWidth = 70 * zoom; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.95 * k; ctx.lineWidth = 22 * zoom; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineCap = 'butt';
      }
    }
    // destruction animation
    for (const f of a.deathFx) {
      const im = bimg(f.art + '_destruction'); if (!im) continue;
      const nf = Math.max(1, im.width / im.height | 0), fr = Math.floor(f.t * 10); if (fr >= nf) continue;
      const p = worldToScreen(f.x, f.y), w = im.height * zoom * f.scale;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(f.angle); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, fr * im.height, 0, im.height, im.height, -w / 2, -w / 2, w, w); ctx.restore();
    }
  }
  function drawShotSprite(b, p) {
    const im = bimg(b.spr); if (!im) return false;
    const fw = im.width / b.frames, fr = Math.floor(time * 12) % b.frames, sc = zoom * b.sc;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(b.vx, -b.vy)); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(im, fr * fw, 0, fw, im.height, -fw * sc / 2, -im.height * sc / 2, fw * sc, im.height * sc); ctx.restore();
    return true;
  }
  function drawArenaHud() {
    const a = arena, bn = a.bossNpc, b = bn.ship;
    if (a.phase !== 'won') {
      const bw = Math.min(560, W - 460), f = Math.max(0, b.hp / b.stats.hp);
      ctx.textAlign = 'center'; ctx.font = '800 15px "Trebuchet MS", sans-serif'; ctx.fillStyle = a.F.color;
      ctx.fillText(`☠ ${a.def.title.toUpperCase()}${bn.shieldT > 0 ? '  ·  SHIELDED' : a.enraged ? '  ·  ENRAGED' : ''}`, W / 2, 24);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - bw / 2, 32, bw, 12);
      ctx.fillStyle = bn.shieldT > 0 ? '#6fd3ff' : '#ff3a2a'; ctx.fillRect(W / 2 - bw / 2, 32, bw * f, 12);
      ctx.strokeStyle = 'rgba(255,140,120,0.6)'; ctx.strokeRect(W / 2 - bw / 2 + 0.5, 32.5, bw - 1, 11);
      const esc = npcs.filter((n) => n.faction === 'escort').length;
      if (esc) { ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffb0a0'; ctx.fillText(`${esc} escort${esc > 1 ? 's' : ''}`, W / 2, 60); }
    }
    if (a.phase === 'intro') {
      const k = Math.min(1, a.t * 2) * Math.min(1, (2.6 - a.t) * 2);
      ctx.globalAlpha = Math.max(0, k); ctx.textAlign = 'center';
      ctx.font = '900 44px "Trebuchet MS", sans-serif'; ctx.fillStyle = a.F.color; ctx.fillText('BOSS BATTLE', W / 2, H / 2 - 120);
      ctx.font = '700 20px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(`${a.def.title} guards ${a.planet.name}`, W / 2, H / 2 - 86);
      ctx.globalAlpha = 1;
    }
    if (a.outT > 0) {
      ctx.textAlign = 'center'; ctx.font = '700 18px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffb0a0';
      ctx.fillText(`Retreating in ${Math.max(0, 2.5 - a.outT).toFixed(1)}s — fly back inside the ring to keep fighting`, W / 2, H - 120);
    }
    if (a.phase === 'won' && a.t > 1.5) {
      ctx.textAlign = 'center'; ctx.font = '900 46px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffd24a'; ctx.fillText('VICTORY', W / 2, H / 2 - 120);
      ctx.font = '600 16px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(a.loot, W / 2, H / 2 - 88);
      ctx.fillStyle = `rgba(143,227,176,${0.6 + 0.4 * Math.sin(time * 4)})`; ctx.fillText(`[E] Land on ${a.planet.name}`, W / 2, H / 2 - 62);
    }
  }
  function drawArenaRadar(cx, cy, R) {
    const scale = R / (ARENA_R * 1.15);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(20,4,8,0.85)'; ctx.fill(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,70,60,0.6)'; ctx.setLineDash([4, 4]); ctx.beginPath();
    ctx.arc(cx + (ARENA_C.x - player.x) * scale, cy + (ARENA_C.y - player.y) * scale, ARENA_R * scale, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    for (const n of npcs) {
      ctx.fillStyle = n.boss ? arena.F.color : '#ff8a6a'; const r = n.boss ? 6 : 3;
      ctx.beginPath(); ctx.arc(cx + (n.ship.x - player.x) * scale, cy + (n.ship.y - player.y) * scale, r, 0, Math.PI * 2); ctx.fill();
    }
    if (Net.online) for (const p of Net.peers.values()) { if (!sameSpace(p.s) || p.rx == null) continue; ctx.fillStyle = '#5ef0c8'; ctx.beginPath(); ctx.arc(cx + (p.rx - player.x) * scale, cy + (p.ry - player.y) * scale, 3.5, 0, Math.PI * 2); ctx.fill(); }
    if (arena.fleet) for (const w of wingmen) { ctx.fillStyle = '#5ee08a'; ctx.beginPath(); ctx.arc(cx + (w.ship.x - player.x) * scale, cy + (w.ship.y - player.y) * scale, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,90,74,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff8a7a'; ctx.fillText('BATTLEFIELD', cx, cy + R + 16);
  }

  // ---------------- planets: landing / surface ----------------
  const HOME_ID = '0:0';
  let baseStats = null;
  function applyShipUpgrades() {
    baseStats = Object.assign({}, Sim.DEFAULT_STATS, Profile.shipStats(Sim.DEFAULT_STATS));
    player.stats = Object.assign({}, baseStats);
    shield = Math.min(shield, Profile.shieldMax());
  }

  // ---------------- ship weapons ----------------
  const SW = Profile.SHIP_WEAPONS;
  let primCd = 0, secCd = 0, gunSide = 1;
  const mines = [], rings = [], pdTracers = [];
  let boostT = 0, boostCd = 0;

  function cycleWeapon(slot) {
    const list = Profile.ownedShipWeapons(slot);
    if (!list.length) { showToast(slot === 'secondary' ? 'No secondary weapons — buy one at a Shipyard.' : 'No other guns yet.'); return; }
    const cur = list.indexOf(Profile.data[slot]);
    Profile.equipShip(list[(cur + 1) % list.length]);
    const w = SW[Profile.data[slot]];
    showToast(`${slot === 'primary' ? 'Primary' : 'Secondary'}: ${w.name}${w.ammo ? ` (${Profile.data.ammo[w.ammo]} ${Profile.AMMO_NAMES[w.ammo]})` : ''}`, '#bfe6ff');
  }

  function firePrimary(want, dt) {
    primCd -= dt;
    if (!want || primCd > 0 || dead || warp) return;
    const w = SW[Profile.data.primary] || SW.sw_blaster;
    primCd = w.cd * Profile.fireRateMult();
    const f = Sim.forward(player.angle), side = { x: Math.cos(player.angle), y: Math.sin(player.angle) };
    const n = w.pellets || 1;
    if (w.kind === 'blaster') gunSide *= -1;
    for (let i = 0; i < n; i++) {
      const a = player.angle + (n > 1 ? (i / (n - 1) - 0.5) * w.spread : 0) + (w.jitter ? (rng() - 0.5) * w.jitter : 0);
      const fx = Math.sin(a), fy = -Math.cos(a), off = w.kind === 'blaster' ? gunSide * 14 : 0;
      const bx = player.x + f.x * 30 + side.x * off, by = player.y + f.y * 30 + side.y * off;
      bullets.push({ owner: player.id, x: bx, y: by, px: bx, py: by, angle: a, vx: player.vx + fx * w.speed, vy: player.vy + fy * w.speed,
        life: w.life, dmg: w.dmg, kind: w.kind, pierce: w.pierce, hit: w.pierce ? new Set() : null });
    }
    Sfx.play(w.kind);
    if (fleetOn && !arena) for (const wm of wingmen) wm.fireNext = true; // formation fires with you
    if (Net.online) Net.ev({ k: 'f', x: Math.round(player.x + f.x * 30), y: Math.round(player.y + f.y * 30), a: +player.angle.toFixed(3), kd: w.kind, n, sp: w.spread || 0, v: w.speed, vx: Math.round(player.vx), vy: Math.round(player.vy), l: w.life });
  }

  function nearestEnemy(range, frontOnly) {
    let best = null, bd = range;
    for (const n of npcs) {
      const dx = n.ship.x - player.x, dy = n.ship.y - player.y, d = Math.hypot(dx, dy);
      if (d > bd) continue;
      if (frontOnly && Math.abs(Sim.wrapAngle(Math.atan2(dx, -dy) - player.angle)) > 1.0) continue;
      if (!hostileToPlayer(n) && frontOnly) continue;
      bd = d; best = n;
    }
    return best;
  }

  function fireSecondary() {
    if (dead || warp) return;
    const k = Profile.data.secondary;
    if (!k) { showToast('No secondary weapon — buy missiles, torpedoes, mines or an EMP at a Shipyard.'); return; }
    const w = SW[k];
    if ((Profile.data.ammo[w.ammo] || 0) < (w.ammoCost || 1)) { showToast(`Out of ${Profile.AMMO_NAMES[w.ammo]} — restock at a Shipyard.`, '#ffb0a0'); return; }
    if (secCd > 0) return;
    secCd = w.cd; Profile.data.ammo[w.ammo] -= w.ammoCost || 1;
    Sfx.play(w.kind);
    const f = Sim.forward(player.angle);
    if (w.kind === 'missile' || w.kind === 'torpedo') {
      const target = w.homing ? (lock || nearestEnemy(1800, true) || nearestEnemy(1200, false)) : null;
      const sp = w.kind === 'missile' ? w.speed * 0.6 : w.speed, nv = w.volley || 1;
      for (let i = 0; i < nv; i++) { // swarm pods fan their missiles out, then they curve in on the target
        const a = player.angle + (nv > 1 ? (i / (nv - 1) - 0.5) * 1.2 : 0), fx = Math.sin(a), fy = -Math.cos(a);
        const bx = player.x + f.x * 30, by = player.y + f.y * 30;
        bullets.push({ owner: player.id, x: bx, y: by, px: bx, py: by, angle: a, vx: player.vx + fx * sp, vy: player.vy + fy * sp,
          life: w.life, dmg: w.dmg, kind: w.kind, splash: w.splash, homing: w.homing, target, topSpeed: w.speed + 250 });
      }
    } else if (w.kind === 'mine') {
      mines.push({ x: player.x - f.x * 45, y: player.y - f.y * 45, vx: player.vx * 0.15, vy: player.vy * 0.15, arm: 0.8, life: 60 });
    } else if (w.kind === 'emp') {
      rings.push({ x: player.x, y: player.y, r: w.radius, t: 0 });
      let n = 0;
      for (const o of npcs) if (Math.hypot(o.ship.x - player.x, o.ship.y - player.y) < w.radius) { o.stunT = w.stun; n++; }
      showToast(`EMP! ${n} ship${n === 1 ? '' : 's'} disabled.`, '#9fe0ff');
    }
  }

  // damage an NPC from your weapons (handles provoking and death)
  function damageNpc(n, dmg) {
    if (n.puppet) { n.hurtT = 0.08; Sfx.play('hit', n.ship); if (arena && arena.remote) Net.ev({ k: 'hit', nid: n.nid, dmg }, null, arena.remote); return; }
    const j = npcs.indexOf(n); if (j < 0) return;
    if (n.shieldT > 0) { n.hurtT = 0.05; return; } // energy shield: shots just splash off
    n.hurtT = 0.08; Sfx.play('hit', n.ship);
    n.ship.hp -= dmg; provoke(n);
    if (n.ship.hp <= 0) killNpc(j);
  }
  function explode(x, y, r, dmg) {
    effects.push({ x, y, vx: 0, vy: 0, t: 0, scale: r / 45 }); Sfx.play('explode', { x, y });
    for (const n of npcs.slice()) if (Math.hypot(n.ship.x - x, n.ship.y - y) < r) damageNpc(n, dmg);
  }

  function updateWeapons(dt) {
    secCd -= dt;
    // homing missiles
    for (const b of bullets) {
      if (!b.homing || b.owner !== player.id) continue;
      if (b.target && !npcs.includes(b.target)) b.target = null;
      if (!b.target) { let bd = 1500; for (const n of npcs) { const d = Math.hypot(n.ship.x - b.x, n.ship.y - b.y); if (d < bd && hostileToPlayer(n)) { bd = d; b.target = n; } } }
      const sp = Math.hypot(b.vx, b.vy);
      let ang = Math.atan2(b.vx, -b.vy);
      if (b.target) { const want = Math.atan2(b.target.ship.x - b.x, -(b.target.ship.y - b.y)); ang += Math.max(-3.5 * dt, Math.min(3.5 * dt, Sim.wrapAngle(want - ang))); }
      const ns = Math.min(b.topSpeed, sp + 600 * dt);
      b.vx = Math.sin(ang) * ns; b.vy = -Math.cos(ang) * ns; b.angle = ang;
      if (rng() < 0.6) particles.push({ x: b.x, y: b.y, vx: -b.vx * 0.1, vy: -b.vy * 0.1, life: 0.4, t: 0, smoke: true });
    }
    // mines
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i]; m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 0.98; m.vy *= 0.98; m.arm -= dt; m.life -= dt;
      let boom = m.life <= 0;
      if (m.arm <= 0) for (const n of npcs) if (Math.hypot(n.ship.x - m.x, n.ship.y - m.y) < 75) { boom = true; break; }
      if (boom) { if (m.life > 0) explode(m.x, m.y, SW.sw_mines.splash, SW.sw_mines.dmg); mines.splice(i, 1); }
    }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.6) rings.splice(i, 1); }
    for (let i = pdTracers.length - 1; i >= 0; i--) { pdTracers[i].t -= dt; if (pdTracers[i].t <= 0) pdTracers.splice(i, 1); }
    for (const n of npcs) if (n.stunT > 0) n.stunT -= dt;
    // shields recharge after 3s without being hit
    const sm = Profile.shieldMax();
    if (sm > 0 && time - lastHitT > 3) shield = Math.min(sm, shield + (6 + 4 * (Profile.data.ship.shield || 0)) * dt);
    shieldFlash -= dt;
    // afterburner
    boostCd -= dt;
    if (boostT > 0) boostT -= dt;
    else if (keys.has('shift') && Profile.hasAfterburner() && boostCd <= 0 && !dead) { boostT = 2.5; boostCd = 8; showToast('Afterburner!', '#ffb84a'); }
    if (baseStats) {
      const on = boostT > 0;
      player.stats.maxSpeed = baseStats.maxSpeed * (on ? 1.7 : 1);
      player.stats.thrust = baseStats.thrust * (on ? 2.2 : 1);
    }
  }

  // ---------------- marker colors ----------------
  // home: light blue · missions: yellow · fleet battles & wars (invasions, warlords): red · planets you marked: green
  const WP_COLORS = { home: [111, 211, 255], mission: [255, 210, 74], war: [255, 90, 74], planet: [94, 224, 138], event: [255, 184, 74] };
  function waypointKind(w) {
    if (!w) return 'planet';
    if (w.id === HOME_ID) return 'home';
    if (w.id === 'derelict') return 'event';
    for (const m of Missions.active()) {
      const loc = Missions.location(m);
      if (loc && loc.id === w.id) return m.type === 'invasion' || m.type === 'warlord' ? 'war' : 'mission';
    }
    return 'planet';
  }
  const wpColor = (w, a = 1) => { const c = WP_COLORS[waypointKind(w)]; return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

  // ---------------- mission waypoints ----------------
  function cycleMissionWaypoint() {
    const locs = Missions.active().map((m) => ({ m, loc: Missions.location(m) })).filter((x) => x.loc);
    if (!locs.length) { showToast('No missions with a destination. Open the Mission Log (L) for contracts.'); return; }
    const cur = locs.findIndex((x) => waypoint && waypoint.id === x.loc.id);
    const next = locs[(cur + 1) % locs.length];
    waypoint = next.loc;
    showToast(`Course marked: ${next.m.title} → ${next.loc.name}`, '#ffd24a');
  }

  // ---------------- wormholes ----------------
  function travelWormhole(from, msg) {
    const known = Profile.data.wormholes[from.id];
    let dest = known ? known.to : Planets.wormholeTarget(from, CFG.seed, universe);
    if (!dest) { land(from, 'The wormhole collapses before you can enter.'); return; }
    const first = !known;
    if (first) Profile.recordWormhole(from, dest);
    // you and your ship are pulled through together and set down on the far side
    player.x = player.px = dest.x; player.y = player.py = dest.y + (dest.r || 150) + 200; player.vx = player.vy = 0;
    npcs.length = 0; bullets.length = 0; wrecks.length = 0; mines.length = 0; battles.length = 0; boss = null; lock = null; scan = null; warp = null;
    curDomain = Domains.at(player.x, player.y); safeCheckT = 0;
    const dom = curDomain, dHome = Math.hypot(dest.x, dest.y), dJump = Math.hypot(dest.x - from.x, dest.y - from.y);
    const where = `${(dJump / 1000).toFixed(0)}k from ${from.name}, ${(dHome / 1000).toFixed(0)}k from Haven${dom ? `, in ${dom.name} space` : ', in unclaimed space'}`;
    const note = first
      ? `🌀 You tumble through the wormhole into uncharted space: ${dest.name} — ${where}. The link is now charted, and a return wormhole waits on this world's surface.`
      : `🌀 Through the wormhole to ${dest.name} (${where}).`;
    land(dest, (msg ? msg.trim() + ' ' : '') + note);
  }

  // ---------------- home button (by the mini-map) ----------------
  const homeBtn = { x: 0, y: 0, r: 17, hover: false };
  function toggleHomeCourse() {
    const home = universe.chunk(0, 0).planets[0];
    if (waypoint && waypoint.id === home.id) { waypoint = null; showToast('Home course cleared.'); return; }
    waypoint = { id: home.id, x: home.x, y: home.y, r: home.r, name: 'Haven (home)' };
    const d = Math.hypot(home.x - player.x, home.y - player.y);
    showToast(`Course set for home — Haven, ${(d / 1000).toFixed(1)}k away.${Profile.data.ship.warpdrive && d > 6000 ? ' Press J to warp.' : ''}`, '#8fe3b0');
  }
  const logBtn = { x: 0, y: 0, r: 17, hover: false };
  canvas.addEventListener('mousemove', (e) => {
    homeBtn.hover = mode === 'space' && Math.hypot(e.clientX - homeBtn.x, e.clientY - homeBtn.y) < homeBtn.r + 2;
    logBtn.hover = mode === 'space' && Math.hypot(e.clientX - logBtn.x, e.clientY - logBtn.y) < logBtn.r + 2;
    if (mode === 'space') canvas.style.cursor = homeBtn.hover || logBtn.hover ? 'pointer' : 'default';
  });
  canvas.addEventListener('mousedown', (e) => {
    if (mode !== 'space' || showBigMap || arena) return;
    if (Math.hypot(e.clientX - homeBtn.x, e.clientY - homeBtn.y) < homeBtn.r + 2) toggleHomeCourse();
    else if (Math.hypot(e.clientX - logBtn.x, e.clientY - logBtn.y) < logBtn.r + 2) openMissionLog();
  });
  function drawLogButton() {
    logBtn.x = homeBtn.x; logBtn.y = homeBtn.y + homeBtn.r * 2 + 10; // just under the home button
    const { x, y, r } = logBtn;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = logBtn.hover ? 'rgba(30,70,110,0.95)' : 'rgba(6,12,28,0.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,74,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
    // clipboard
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 6, y - 7, 12, 15);
    ctx.fillStyle = '#6b5420'; ctx.fillRect(x - 3, y - 9, 6, 3);
    ctx.fillRect(x - 4, y - 3, 8, 1.5); ctx.fillRect(x - 4, y + 0.5, 8, 1.5); ctx.fillRect(x - 4, y + 4, 5, 1.5);
    const n = Missions.leads().length;
    if (n) {
      ctx.beginPath(); ctx.arc(x + 11, y - 11, 7, 0, Math.PI * 2); ctx.fillStyle = '#ff6a3a'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 10px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(n > 9 ? '9+' : n, x + 11, y - 7.5);
    }
    if (logBtn.hover) {
      ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`Mission Log (L)${n ? ' · ' + n + ' new offer' + (n > 1 ? 's' : '') : ''}`, x - r - 6, y + 4);
    }
  }
  function drawHomeButton(cx, cy, R) {
    const home = universe.chunk(0, 0).planets[0];
    const on = waypoint && waypoint.id === home.id;
    homeBtn.x = cx - R * 0.78 - 10; homeBtn.y = cy + R * 0.78 + 10; // bottom-left of the radar
    const { x, y, r } = homeBtn;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#1f7a4d' : homeBtn.hover ? 'rgba(30,70,110,0.95)' : 'rgba(6,12,28,0.9)'; ctx.fill();
    ctx.strokeStyle = on ? '#8fe3b0' : 'rgba(120,190,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    // little house
    ctx.fillStyle = on ? '#ffffff' : '#cfe6ff';
    ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y - 1); ctx.lineTo(x - 8, y - 1); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 5.5, y - 1, 11, 8);
    ctx.fillStyle = on ? '#1f7a4d' : 'rgba(6,12,28,0.9)'; ctx.fillRect(x - 1.5, y + 2, 3, 5);
    if (homeBtn.hover) {
      ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#cfe6ff';
      ctx.fillText(on ? 'Clear home course (B)' : 'Show the way home (B)', x - r - 6, y + 4);
    }
  }

  // ---------------- warp drive ----------------
  let warp = null; // { phase: 'charge' | 'jump', t, dest }
  const WARP_CHARGE = 3, WARP_JUMP = 1.3, WARP_MIN = 6000;
  function startWarp() {
    orbit = null;
    if (dead || warp) return;
    if (!Profile.data.ship.warpdrive) { showToast('No warp drive installed — Shipyards sell them.'); return; }
    if (!waypoint) { showToast('Mark a destination first: open the planet database (P) and press ➤.'); return; }
    const d = Math.hypot(waypoint.x - player.x, waypoint.y - player.y);
    if (d < WARP_MIN) { showToast('Too close to warp — just fly there.'); return; }
    if (d > Profile.warpRange()) { showToast(`Out of warp range: ${(d / 1000).toFixed(0)}k (your drive reaches ${(Profile.warpRange() / 1000).toFixed(0)}k).`); return; }
    if ((Profile.data.fuel || 0) < 1) { showToast('No warp cells! Buy them at guild or pirate markets, salvage wrecks, or refine Void Crystals at home.', '#ffb0a0'); return; }
    warp = { phase: 'charge', t: 0, dest: waypoint }; Sfx.play('warpCharge');
    showToast(`Warp drive charging — destination ${waypoint.name}. Avoid taking fire!`, '#9fe0ff');
  }
  function updateWarp(dt) {
    if (!warp) return;
    warp.t += dt;
    if (warp.phase === 'charge' && warp.t >= WARP_CHARGE) { warp.phase = 'jump'; warp.t = 0; Sfx.play('warpJump'); }
    else if (warp.phase === 'jump' && warp.t >= WARP_JUMP) {
      const d = warp.dest, a = rng() * Math.PI * 2, off = (d.r || 150) + 900;
      player.x = player.px = d.x + Math.cos(a) * off; player.y = player.py = d.y + Math.sin(a) * off;
      player.vx = player.vy = 0; placeWingmen(); // your fleet jumps with you
      npcs.length = 0; bullets.length = 0; wrecks.length = 0; mines.length = 0; battles.length = 0; boss = null; lock = null; scan = null;
      Profile.data.fuel--; Profile.save();
      showToast(`Warp complete — arrived at ${d.name}. ${Profile.data.fuel} warp cell${Profile.data.fuel === 1 ? '' : 's'} left.`, '#9fe0ff');
      warp = null; safeCheckT = 0;
    }
  }

  function tryLand() {
    if (dead) return;
    const np = universe.nearestPlanet(player.x, player.y, 3000);
    if (np && np.dist < 260) {
      const g = guardedBy(np.planet);
      if (g) {
        if (engagePrompt && engagePrompt.id === np.planet.id && time - engagePrompt.t < 5) { startArena(np.planet); return; }
        engagePrompt = { id: np.planet.id, t: time };
        showToast(`☠ ${g.title} guards ${np.planet.name}. No landing or trading until it's destroyed. Press E again to engage!`, '#ff7a6a');
        return;
      }
      land(np.planet);
    }
    else showToast('No planet in range. Get close to one first.');
  }

  // ---------------- events unlocked by pilot level ----------------
  // Lv 15 derelict signals: a drifting derelict full of loot appears a few k away.
  // Lv 35 ace bounties: a named pirate ace (tough, fast) comes hunting; big bounty.
  let derelictT = 240 + rng() * 240, aceT = 420 + rng() * 300;
  const ACE_A = ['Red', 'Black', 'Iron', 'Ghost', 'Viper', 'Hollow', 'Mad', 'Silent', 'Grim', 'Lucky'];
  const ACE_B = ['Baron', 'Jack', 'Widow', 'Fang', 'Reaper', 'Kestrel', 'Hex', 'Saint', 'Vex', 'Comet'];
  function updateLevelEvents(dt) {
    if (arena || dead || descent || warp || mode !== 'space') return;
    if (Pilot.has('derelicts') && (derelictT -= dt) <= 0) { derelictT = 360 + rng() * 300; spawnDerelict(); }
    if (Pilot.has('aces') && (aceT -= dt) <= 0) { aceT = 480 + rng() * 360; if (!npcs.some((n) => n.ace)) spawnAce(); }
  }
  function spawnDerelict() {
    const a = rng() * Math.PI * 2, d = 2200 + rng() * 1500, x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
    const tier = 1 + Math.min(3, Math.floor(Math.hypot(x, y) / 25000)), fortune = Pilot.has('fortune') ? 2 : 1;
    const loot = { credits: Math.round((300 + rng() * 600) * tier * fortune) };
    if (rng() < 0.5) loot.artifact = { name: 'Derelict Flight Recorder', value: Math.round((800 + rng() * 1200) * tier), desc: 'The last log of a ship nobody came looking for.' };
    if (rng() < (fortune > 1 ? 0.6 : 0.3)) loot.fuel = 1;
    if (rng() < 0.5) { const ks = ['iron', 'copper', 'crystal', 'gold']; loot.res = ks[(rng() * ks.length) | 0]; loot.n = 2 + ((rng() * 4) | 0); }
    wrecks.push({ x, y, vx: (rng() - 0.5) * 20, vy: (rng() - 0.5) * 20, rot: rng() * 6, spin: (rng() - 0.5) * 0.4, life: 420, loot, derelict: true, salvT: 0, seed: rng() * 1000 });
    if (!waypoint) waypoint = { id: 'derelict', x, y, r: 60, name: 'Derelict signal' };
    showToast(`📡 Derelict signal ${(d / 1000).toFixed(1)}k away${waypoint.id === 'derelict' ? ' — course marked' : ''}. Salvagers will be after it too.`, '#ffd27a');
    if (rng() < 0.6) { const sa = a + (rng() - 0.5), sv = makeNpc('salvager', x + Math.cos(sa) * 2400, y + Math.sin(sa) * 2400, rng() * 6.28); sv.target = { x, y }; npcs.push(sv); }
  }
  function spawnAce() {
    const a = rng() * Math.PI * 2, d = 3000 + rng() * 1000;
    const n = makeNpc('pirate', player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, a + Math.PI);
    const st = n.ship.stats, tier = 1 + Math.min(3, Math.floor(Math.hypot(player.x, player.y) / 25000));
    n.ship.stats = Object.assign({}, st, { hp: Math.round(st.hp * 4 + 6 * tier), maxSpeed: st.maxSpeed * 1.15, thrust: st.thrust * 1.15, turnRate: st.turnRate * 1.15 });
    n.ship.hp = n.ship.stats.hp; n.scale = 1.3;
    n.ace = { name: ACE_A[(rng() * ACE_A.length) | 0] + ' ' + ACE_B[(rng() * ACE_B.length) | 0], reward: 1500 * tier };
    n.engaged = n.aggro = true; n.target = { x: player.x, y: player.y };
    npcs.push(n);
    showToast(`🎯 Ace bounty: "${n.ace.name}" is hunting in this sector. ${n.ace.reward.toLocaleString()} cr on their head.`, '#ffb84a');
  }

  // ---------------- combat maneuvers ----------------
  // Double-tap A / D: sideways slide. Double-tap S: backflip — the ship flips over and ends facing the
  // other way, and can't be hurt while flipping. Both add motion on top of normal flight (past top speed).
  const MAN = { slide: { dur: 0.32, cd: 0.9, speed: 1300 }, flip: { dur: 0.6, cd: 2.5, speed: 520 } };
  const DOUBLE_TAP = 0.26;
  let maneuver = null, ghosts = [];
  const lastTap = {}, manCd = { slide: 0, flip: 0 };
  let cruise = false, wTap = -9; // double-tap W: engines locked on
  function tapManeuver(k) {
    const key = { a: 'a', arrowleft: 'a', d: 'd', arrowright: 'd', s: 's', arrowdown: 's' }[k]; if (!key) return;
    const now = performance.now() / 1000, dbl = now - (lastTap[key] || -9) < DOUBLE_TAP;
    lastTap[key] = dbl ? -9 : now;
    if (!dbl || dead || descent || maneuver || (warp && warp.phase === 'jump')) return;
    if (key === 's') startManeuver('flip'); else startManeuver('slide', key === 'a' ? -1 : 1);
  }
  function startManeuver(type, side) {
    if (manCd[type] > 0) return;
    orbit = null; Sfx.play(type);
    const f = Sim.forward(player.angle);
    manCd[type] = MAN[type].cd;
    if (type === 'slide') maneuver = { type, t: 0, dx: Math.cos(player.angle) * side, dy: Math.sin(player.angle) * side, side };
    else maneuver = { type, t: 0, dx: -f.x, dy: -f.y, a0: player.angle, v0x: player.vx, v0y: player.vy };
  }
  const invulnerable = () => !!(maneuver && maneuver.type === 'flip');
  // runs after the ship's normal physics step
  function updateManeuver(dt) {
    manCd.slide = Math.max(0, manCd.slide - dt); manCd.flip = Math.max(0, manCd.flip - dt);
    for (const g of ghosts) g.t += dt;
    ghosts = ghosts.filter((g) => g.t < 0.3);
    const M = maneuver; if (!M) return;
    const D = MAN[M.type]; M.t += dt;
    const u = Math.min(1, M.t / D.dur);
    if (M.type === 'slide') {
      const v = D.speed * Math.pow(1 - u, 1.6);
      player.x += M.dx * v * dt; player.y += M.dy * v * dt;
      if (((M.t / 0.035) | 0) !== (((M.t - dt) / 0.035) | 0)) ghosts.push({ x: player.x, y: player.y, a: player.angle, t: 0 });
    } else {
      const e = u * u * (3 - 2 * u);
      player.angle = Sim.wrapAngle(M.a0 + Math.PI * e); player.angVel = 0;
      const k = 1 - 1.5 * e; // momentum swings round to half speed the other way
      player.vx = M.v0x * k; player.vy = M.v0y * k;
      const v = D.speed * Math.sin(Math.PI * u); // pulls back while flipping over
      player.x += M.dx * v * dt; player.y += M.dy * v * dt;
    }
    if (u >= 1) maneuver = null;
  }

  // ---------------- orbits ----------------
  // Coast slowly near a planet (no throttle or turning) and the ship settles into a slow orbit.
  // W / A / D or a maneuver breaks orbit. Pressing E opens the planet card while you keep orbiting.
  const ORBIT_SPEED = 55, ORBIT_CAPTURE = 350; // tangential speed; how close to the surface counts
  let orbit = null, calmT = 0;
  function enterOrbit(planet) {
    const dx = player.x - planet.x, dy = player.y - planet.y, d = Math.hypot(dx, dy) || 1;
    const cross = dx * player.vy - dy * player.vx;
    if (mode === 'space') Sfx.play('orbit');
    orbit = { planet, r: d, ang: Math.atan2(dy, dx), dir: Math.abs(cross) > 1 ? Math.sign(cross) : 1,
      want: Math.max(planet.r + 90, Math.min(planet.r + 240, d)) };
    if (d > planet.r + 700) { orbit.r = orbit.want; player.x = player.px = planet.x + Math.cos(orbit.ang) * orbit.r; player.y = player.py = planet.y + Math.sin(orbit.ang) * orbit.r; }
  }
  function updateOrbit(dt) {
    const O = orbit, P = O.planet;
    O.r += (O.want - O.r) * Math.min(1, dt * 1.5);
    O.ang += (O.dir * ORBIT_SPEED / O.r) * dt;
    const x = P.x + Math.cos(O.ang) * O.r, y = P.y + Math.sin(O.ang) * O.r;
    player.px = player.x; player.py = player.y; player.pa = player.angle;
    player.vx = (x - player.x) / dt; player.vy = (y - player.y) / dt;
    player.x = x; player.y = y;
    const tx = -O.dir * Math.sin(O.ang), ty = O.dir * Math.cos(O.ang); // direction of travel
    player.angle = lerpAngle(player.angle, Math.atan2(tx, -ty), Math.min(1, dt * 2.5)); player.angVel = 0;
    player.thrusting = false; player.braking = false;
  }
  // after a normal flight step: drifting slowly near a planet for a moment captures you
  function checkOrbitCapture(dt, raw) {
    if (orbit || arena || warp || descent || maneuver || dead || raw.thrust || raw.left || raw.right) { calmT = 0; return; }
    const np = universe.nearestPlanet(player.x, player.y, 3000);
    if (np && np.dist < ORBIT_CAPTURE && Math.hypot(player.vx, player.vy) < 70) { if ((calmT += dt) > 0.6) { enterOrbit(np.planet); calmT = 0; } }
    else calmT = 0;
  }


  // ---------------- fleet: wingmen (hired at shipyards) ----------------
  // G toggles fleet mode. In formation, wingmen lock into a V on you, travel with you (warp too) and fire when you fire.
  // Out of formation they escort you and hunt hostiles on their own. Enter a boss battle in fleet mode and they come
  // with you: the boss has 2× health and extra escorts, everyone flies independently, and the boss spreads its fire.
  // A fleet member is { data, ship, slot, ... }: built so a real player could fill a slot later (multiplayer).
  const SLOTS = [[-75, 70], [75, 70], [0, 150], [-150, 140], [150, 140], [-225, 210], [225, 210]]; // [right, back] offsets behind the leader (AI wingmen first, then fleet pilots)
  let fleetOn = false, fleetFire = false;
  const wingmen = [];
  const fleetData = () => Profile.data.fleet || (Profile.data.fleet = []);
  function wingStats() {
    const ps = player.stats || Sim.DEFAULT_STATS;
    return { maxSpeed: ps.maxSpeed * 1.12, thrust: ps.thrust * 1.25, turnRate: ps.turnRate * 1.25, hp: 1 };
  }
  function slotPos(i, spread) {
    const [ox, ob] = SLOTS[i % SLOTS.length], a = player.angle, k = spread || 1;
    return { x: player.x + Math.cos(a) * ox * k - Math.sin(a) * ob * k, y: player.y + Math.sin(a) * ox * k + Math.cos(a) * ob * k };
  }
  function spawnWingmen() {
    wingmen.length = 0;
    fleetData().filter((w) => !w.down).forEach((w, i) => {
      const p = slotPos(i), M = Profile.SHIP_MODELS[w.model] || Profile.SHIP_MODELS.vanguard;
      const ship = Sim.makeShip(p.x, p.y, player.angle, wingStats());
      const maxHp = Math.max(40, 80 + M.hull);
      wingmen.push({ data: w, ship, slot: i, cd: rng() * 0.3, hp: maxHp, maxHp, hurtT: 0, target: null, sprite: M.sprite, side: rng() < 0.5 ? -1 : 1 });
    });
    if (!wingmen.length) fleetOn = false;
  }
  function placeWingmen() { wingmen.forEach((w, i) => { const p = slotPos(i); Object.assign(w.ship, { x: p.x, y: p.y, px: p.x, py: p.y, vx: player.vx, vy: player.vy, angle: player.angle, pa: player.angle }); }); }
  const wingActive = () => wingmen.length && !dead && (!arena || arena.fleet) && mode !== 'surface';
  function wingFire(w, ang) {
    const s = w.ship; w.cd = 0.2 + rng() * 0.06; w.gun = -(w.gun || 1);
    const f = { x: Math.sin(ang), y: -Math.cos(ang) }, side = { x: Math.cos(ang), y: Math.sin(ang) };
    const bx = s.x + f.x * 26 + side.x * w.gun * 10, by = s.y + f.y * 26 + side.y * w.gun * 10;
    bullets.push({ owner: player.id, x: bx, y: by, px: bx, py: by, angle: ang, vx: s.vx + f.x * 1250, vy: s.vy + f.y * 1250, life: 0.9, dmg: 0.8, kind: 'blaster', wing: true });
    Sfx.play('blaster', s, { vol: 0.45 });
  }
  function wingTarget(w) {
    if (w.target && npcs.includes(w.target) && (arena || hostileToPlayer(w.target))) return w.target;
    let best = null, bd = arena ? 4000 : 1500;
    for (const n of npcs) {
      if (arena ? !(n.faction === 'boss' || n.faction === 'escort') : !hostileToPlayer(n)) continue;
      const d = Math.hypot(n.ship.x - player.x, n.ship.y - player.y) + (n.boss ? 300 : 0); // escorts first, then the boss
      if (d < bd) { bd = d; best = n; }
    }
    return (w.target = best);
  }
  function updateFleet(dt) {
    fleetFire = false;
    if (!wingActive()) return;
    const locked = (fleetOn && !arena) || mode === 'landed' || descent || (warp && warp.phase === 'jump');
    for (const w of wingmen) {
      const s = w.ship; w.cd -= dt; w.hurtT = Math.max(0, w.hurtT - dt);
      if (locked) { // formation: spring into your V, match your speed and heading
        s.px = s.x; s.py = s.y; s.pa = s.angle;
        const p = slotPos(w.slot);
        s.vx = player.vx + (p.x - s.x) * 4; s.vy = player.vy + (p.y - s.y) * 4;
        const sp = Math.hypot(s.vx, s.vy), cap = (player.stats.maxSpeed || 400) * 1.8 + 300;
        if (sp > cap) { s.vx *= cap / sp; s.vy *= cap / sp; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        const far = Math.hypot(p.x - s.x, p.y - s.y);
        s.angle = lerpAngle(s.angle, far > 140 ? Math.atan2(p.x - s.x, -(p.y - s.y)) : player.angle, Math.min(1, dt * 6));
        s.thrusting = player.thrusting || far > 70;
        if (w.fireNext && w.cd <= 0 && mode === 'space') { wingFire(w, s.angle); w.fireNext = false; }
        continue;
      }
      // independent: hunt hostiles near you, otherwise fly a loose escort
      const t = wingTarget(w);
      let input;
      if (t) {
        const ts = t.ship, d = Math.hypot(ts.x - s.x, ts.y - s.y), tt = d / 1250;
        const ax = ts.x + (ts.vx - s.vx) * tt, ay = ts.y + (ts.vy - s.vy) * tt;
        const aim = Math.atan2(ax - s.x, -(ay - s.y)), err = Math.abs(Sim.wrapAngle(aim - s.angle));
        const strafe = d < 380 ? aim + w.side * 1.2 : aim; // circle-strafe up close
        input = { aim: d < 380 && err > 0.3 ? strafe : aim, thrust: d > 300 || err > 0.8 };
        if (err < 0.22 && d < 950 && w.cd <= 0) wingFire(w, s.angle);
      } else {
        const p = slotPos(w.slot, 1.8), d = Math.hypot(p.x - s.x, p.y - s.y);
        input = { aim: d > 120 ? Math.atan2(p.x - s.x, -(p.y - s.y)) : player.angle, thrust: d > 160, brake: d < 90 && Math.hypot(s.vx - player.vx, s.vy - player.vy) > 120 };
      }
      Sim.stepShip(s, input, dt, null);
    }
  }
  function hurtWing(w, dmg) {
    w.hp -= dmg * Profile.difficulty().dmg; w.hurtT = 0.12;
    if (w.hp > 0) return;
    const s = w.ship; effects.push({ x: s.x, y: s.y, vx: s.vx * 0.5, vy: s.vy * 0.5, t: 0, scale: 2.2 }); Sfx.play('explode', s);
    wingmen.splice(wingmen.indexOf(w), 1); w.data.down = true; Profile.save();
    showToast(`✈ ${w.data.name} is shot down! They ejected safely and will rejoin you when you dock at Haven.`, '#ff9a7a');
    if (!wingmen.length) fleetOn = false;
  }
  // enemy bullets / beams can hit your wingmen too
  function wingHitBy(b) {
    for (const w of wingmen) if (Math.hypot(b.x - w.ship.x, b.y - w.ship.y) < Math.min(26, b.rad || 26)) { effects.push({ x: b.x, y: b.y, vx: w.ship.vx, vy: w.ship.vy, t: 0, scale: 0.5 }); hurtWing(w, b.edmg || ENEMY_BULLET_DAMAGE); return true; }
    return false;
  }
  function toggleFleet() {
    if (!wingmen.length) { showToast(fleetData().length ? 'Your wingmen are all down. They rejoin when you dock at Haven.' : 'No wingmen yet. Hire them at a Shipyard (Fleet).'); return; }
    fleetOn = !fleetOn;
    showToast(fleetOn ? `✈ Fleet mode: ${wingmen.length} wingm${wingmen.length > 1 ? 'en' : 'an'} locked in formation. They fire when you fire.` : '✈ Formation broken: wingmen fly free and hunt hostiles.', '#8fe3b0');
    Sfx.play(fleetOn ? 'orbit' : 'slide');
  }
  // the nearest ship of yours (you or a wingman) to a point: enemies in boss battles pick targets with this
  function fleetTargetNear(x, y) {
    let best = player, bd = Math.hypot(player.x - x, player.y - y);
    if (arena && arena.fleet) for (const w of wingmen) { const d = Math.hypot(w.ship.x - x, w.ship.y - y); if (d < bd) { bd = d; best = w.ship; } }
    if (arena && arena.net) for (const p of fleetPeers()) { if (!p.s || p.s.ar !== arena.planet.id || p.rx == null) continue; const d = Math.hypot(p.rx - x, p.ry - y); if (d < bd) { bd = d; best = { x: p.rx, y: p.ry, vx: p.s.vx, vy: p.s.vy }; } }
    return best;
  }
  function drawWingmen(alpha) {
    if (!wingActive()) return;
    for (const w of wingmen) {
      const s = w.ship, x = lerp(s.px, s.x, alpha), y = lerp(s.py, s.y, alpha), a = lerpAngle(s.pa, s.angle, alpha), p = worldToScreen(x, y);
      if (p.x < -100 || p.x > W + 100 || p.y < -100 || p.y > H + 100) continue;
      const img = IMG['wship' + w.sprite] || IMG.player, sc = CFG.playerScale * 0.85;
      if (s.thrusting) {
        const fr = Math.floor(time * 20 + w.slot) % 2, k = sc * zoom;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
        for (const ox of [-5, 5]) ctx.drawImage(IMG.flame, fr * 48, 0, 48, 48, (ox + 2) * k - 24 * k, 28 * k - 24 * k, 48 * k, 48 * k);
        ctx.restore();
      }
      drawSprite(img, 0, 0, 48, 48, p.x, p.y, a, sc);
      if (w.hurtT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; drawSprite(img, 0, 0, 48, 48, p.x, p.y, a, sc); ctx.restore(); }
      ctx.font = '600 10px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#8fe3b0';
      ctx.fillText(`✈ ${w.data.name.toUpperCase()}`, p.x, p.y + 34 * zoom + 8);
      if (w.hp < w.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(p.x - 16, p.y + 34 * zoom + 12, 32, 3); ctx.fillStyle = '#5ee08a'; ctx.fillRect(p.x - 16, p.y + 34 * zoom + 12, 32 * Math.max(0, w.hp / w.maxHp), 3); }
    }
  }


  // ---------------- online (multiplayer, see net.js + server/server.js) ----------------
  // Each player flies their own ship and simulates their own NPCs; the server relays states and events.
  // Fleets: V invites the nearest pilot, Y accepts, X leaves. Followers press G to lock into formation on
  // the leader. When a fleet leader engages a planet boss, the fleet fights it together: the leader runs
  // the boss (2× strength) and relays it; everyone else sees a copy and their hits are sent to the leader.
  let netFormation = false, pendingInvite = null, netSendT = 0, netSession = null;
  const netOut = []; // boss-fight bullets to relay to the fleet
  const fleetPeers = () => (Net.fleet ? Net.fleet.members.filter((id) => id !== Net.me).map((id) => Net.peers.get(id)).filter(Boolean) : []);
  const iLeadFleet = () => !!(Net.fleet && Net.fleet.leader === Net.me);
  const pilotName = () => (Settings.get('playerName') || Profile.data.meta.pilot || 'Pilot').slice(0, 24);
  function netState() {
    const s = { n: pilotName(), lv: Pilot.level(), md: Profile.model().sprite, lk: Profile.look ? Profile.look() : null, m: mode,
      x: Math.round(player.x), y: Math.round(player.y), vx: Math.round(player.vx), vy: Math.round(player.vy), a: +player.angle.toFixed(3), th: player.thrusting ? 1 : 0,
      pl: landedOn ? landedOn.id : orbit ? orbit.planet.id : 0, ar: arena ? arena.planet.id : 0, fo: netFormation ? 1 : 0, dead: dead ? 1 : 0 };
    if (mode === 'surface' && Surface.pilotState) s.sf = Surface.pilotState();
    return s;
  }
  // a peer's ship is visible to you when you're in the same place (open space, or the same boss battle)
  const sameSpace = (s) => s && !s.dead && s.m !== 'surface' && mode !== 'surface' && (arena ? s.ar === arena.planet.id : !s.ar);
  function netTick(dt) {
    if (!Net.online) return;
    const now = performance.now();
    for (const p of Net.peers.values()) { // smooth remote ships: aim for where they should be now, ease toward it
      const s = p.s; if (!s || !isFinite(s.x)) continue;
      const k = Math.min(0.3, (now - p.t) / 1000), tx = s.x + s.vx * k, ty = s.y + s.vy * k;
      if (p.rx == null || Math.hypot(tx - p.rx, ty - p.ry) > 900) { p.rx = tx; p.ry = ty; p.ra = s.a; }
      p.rx += (tx - p.rx) * Math.min(1, dt * 10); p.ry += (ty - p.ry) * Math.min(1, dt * 10); p.ra = lerpAngle(p.ra || 0, s.a || 0, Math.min(1, dt * 10));
      if (s.sf) { const f = s.sf; if (p.sx == null || Math.hypot(f.x - p.sx, f.y - p.sy) > 600) { p.sx = f.x; p.sy = f.y; } p.sx += (f.x - p.sx) * Math.min(1, dt * 10); p.sy += (f.y - p.sy) * Math.min(1, dt * 10); }
    }
    if (mode === 'surface' && Surface.setRemotes) Surface.setRemotes([...Net.peers.values()].filter((p) => p.s && p.s.m === 'surface' && landedOn && p.s.pl === landedOn.id && p.s.sf)
      .map((p) => ({ id: p.id, name: p.name, x: p.sx, y: p.sy, face: p.s.sf.f, aim: p.s.sf.a, moving: p.s.sf.mv, look: p.s.lk })));
    if ((netSendT -= dt) > 0) return;
    netSendT = 0.1;
    Net.send({ t: 'state', s: netState() });
    if (arena && arena.net) { // fleet leader: relay the boss fight
      const bn = arena.bossNpc, b = bn.ship;
      Net.ev({ k: 'bs', ph: arena.phase, p2: arena.phase2, en: arena.enraged, b: [Math.round(b.x), Math.round(b.y), +b.angle.toFixed(3), b.hp, b.stats.hp, +(bn.shieldT || 0).toFixed(2), +(bn.fireAnim || 0).toFixed(2)],
        es: npcs.filter((n) => n.faction === 'escort').map((n) => [n.nid, Math.round(n.ship.x), Math.round(n.ship.y), +n.ship.angle.toFixed(3), n.ship.hp]) }, 'fleet');
      if (netOut.length) Net.ev({ k: 'bb', l: netOut.splice(0) }, 'fleet');
    }
  }
  function relayBullet(b) { // copy an enemy bullet for the fleet (leader only)
    if (!arena || !arena.net) return;
    const o = {}; for (const k of ['x', 'y', 'vx', 'vy', 'angle', 'life', 'spr', 'frames', 'edmg', 'rad', 'sc', 'homing', 'shootable', 'fuse', 'kind']) if (b[k] != null) o[k] = typeof b[k] === 'number' ? +b[k].toFixed(2) : b[k];
    netOut.push(o);
  }
  function startOnline(sess) {
    netSession = sess;
    showToast('🌐 Connecting to the game server…', '#9fe0ff');
    Net.connect(sess.url).then(() => {
      Net.send({ t: 'hello', name: pilotName(), look: Profile.look ? Profile.look() : null, model: Profile.data.meta.model, level: Pilot.level() });
      if (sess.action === 'host') Net.send({ t: 'host', name: sess.name, seed: CFG.seed, max: sess.max, vis: sess.vis, pass: sess.pass, pvp: sess.pvp });
      else Net.send({ t: 'join', code: sess.code, pass: sess.pass });
    }).catch((why) => showToast(`🌐 Couldn't connect to the game server (${why}). Playing offline.`, '#ff9a7a'));
  }
  Net.on('joined', (m) => {
    const r = m.room;
    if (r.seed !== CFG.seed) showToast(`⚠ This galaxy (#${r.seed}) isn't the one you loaded (#${CFG.seed}). Rejoin from the Online menu.`, '#ff9a7a');
    showToast(netSession && netSession.action === 'host' ? `🌐 Hosting "${r.name}". Invite code: ${r.code}` : `🌐 Joined "${r.name}" (${m.players.length + 1} pilots). Press Enter to chat.`, '#9fe0ff');
    Net.addChat(null, netSession && netSession.action === 'host' ? `Hosting! Friends join with code ${r.code}.` : `Welcome to ${r.name}.`);
  });
  Net.on('closed', () => { showToast('🌐 Disconnected from the game server. Playing offline.', '#ff9a7a'); netFormation = false; if (arena && arena.remote) exitArena(false); });
  Net.on('error', (m) => showToast('🌐 ' + m.msg, '#ff9a7a'));
  Net.on('fleet-invited', (m) => { pendingInvite = m.from; showToast(`✈ ${m.name} invites you to their fleet. Press Y to accept.`, '#8fe3b0'); Sfx.play('orbit'); });
  Net.on('fleet', (f) => {
    if (!f) { netFormation = false; showToast('✈ You left the fleet.', '#8fb8a0'); return; }
    const names = f.members.map((id) => (id === Net.me ? 'you' : (Net.peers.get(id) || {}).name || 'Pilot'));
    const lead = f.leader === Net.me ? 'you' : (Net.peers.get(f.leader) || {}).name;
    showToast(`✈ Fleet: ${names.join(', ')} · leader: ${lead}.${f.leader !== Net.me ? ' Press G to lock into formation.' : ''}`, '#8fe3b0');
  });
  Net.on('ev', (m) => {
    const e = m.e || {}, p = Net.peers.get(m.from);
    if (e.k === 'f' && p && sameSpace(p.s)) { // someone fired: show their shots (they only hurt you in PvP galaxies)
      const pvp = Net.room && Net.room.pvp;
      for (let i = 0; i < (e.n || 1); i++) {
        const a = e.a + (e.n > 1 ? (i / (e.n - 1) - 0.5) * (e.sp || 0) : 0);
        bullets.push({ owner: -1000 - m.from, remote: true, x: e.x, y: e.y, px: e.x, py: e.y, angle: a, vx: e.vx + Math.sin(a) * e.v, vy: e.vy - Math.cos(a) * e.v, life: e.l || 1, kind: e.kd, dmg: 0, atPlayer: !!pvp, edmg: 4 });
      }
      Sfx.play(e.kd || 'blaster', e, { vol: 0.5 });
    }
    // ---- shared boss fights ----
    if (e.k === 'arena' && m.from === Net.fleetLeader && !arena && mode === 'space' && !dead) {
      const pl = universe.planetsNear(e.px, e.py, 400).find((q) => q.id === e.pid);
      if (pl) startArena(pl, m.from); else showToast('✈ Your fleet leader engaged a boss.', '#ff9a7a');
    } else if (e.k === 'arena' && m.from === Net.fleetLeader) showToast(`✈ Your fleet leader engaged a boss! Get back to space to join them.`, '#ff9a7a');
    if (!arena) return;
    if (arena.remote === m.from) {
      if (e.k === 'bs') arena.netState = e;
      if (e.k === 'bb') for (const o of e.l) bullets.push(Object.assign({ owner: -1, atPlayer: true, px: o.x, py: o.y }, o));
      if (e.k === 'beam') arena.beams.push({ ang: e.ang, t: 0, warn: e.warn, fire: e.fire, sweep: e.sweep });
      if (e.k === 'won' && arena.phase !== 'won') { const bn = arena.bossNpc; const j = npcs.indexOf(bn); if (j >= 0) npcs.splice(j, 1); for (const n of npcs.slice()) if (n.puppet) npcs.splice(npcs.indexOf(n), 1); bossKilled(bn); }
      if (e.k === 'arena-end' && arena.phase !== 'won') { exitArena(false); showToast('✈ Your fleet leader left the battle, so the fleet retreated.', '#ffb0a0'); }
    }
    if (arena.net && e.k === 'hit') { const n = npcs.find((x) => x.nid === e.nid); if (n) damageNpc(n, e.dmg); }
  });
  // follower in formation: hold your slot on the fleet leader (warps along too)
  function followLeader(dt) {
    const L = Net.peers.get(Net.fleetLeader);
    if (!L || !L.s || !sameSpace(L.s) || L.s.ar) return false;
    const i = Math.max(0, Net.fleet.members.filter((id) => id !== Net.fleet.leader).indexOf(Net.me));
    const [ox, ob] = SLOTS[(3 + i) % SLOTS.length], a = L.ra;
    const tx = L.rx + Math.cos(a) * ox - Math.sin(a) * ob, ty = L.ry + Math.sin(a) * ox + Math.cos(a) * ob;
    player.px = player.x; player.py = player.y; player.pa = player.angle;
    if (Math.hypot(tx - player.x, ty - player.y) > 2500) { player.x = player.px = tx; player.y = player.py = ty; } // they warped: so do you
    player.vx = L.s.vx + (tx - player.x) * 4; player.vy = L.s.vy + (ty - player.y) * 4;
    player.x += player.vx * dt; player.y += player.vy * dt;
    const far = Math.hypot(tx - player.x, ty - player.y);
    player.angle = lerpAngle(player.angle, far > 140 ? Math.atan2(tx - player.x, -(ty - player.y)) : L.ra, Math.min(1, dt * 6)); player.angVel = 0;
    player.thrusting = !!L.s.th || far > 70;
    firePrimary(readRawInput().fire, dt);
    return true;
  }
  // puppet boss/escorts (fleet members): follow the leader's relayed state
  function stepPuppets(dt) {
    const st = arena && arena.netState; if (!st) return;
    const bn = arena.bossNpc, [x, y, a, hp, max, sh, fa] = st.b;
    const ease = (n, tx, ty, ta) => { const s = n.ship; s.px = s.x; s.py = s.y; s.pa = s.angle; if (Math.hypot(tx - s.x, ty - s.y) > 600) { s.x = tx; s.y = ty; } s.x += (tx - s.x) * Math.min(1, dt * 8); s.y += (ty - s.y) * Math.min(1, dt * 8); s.angle = lerpAngle(s.angle, ta, Math.min(1, dt * 8)); };
    ease(bn, x, y, a); bn.ship.hp = hp; bn.ship.stats.hp = max; bn.shieldT = sh; if (fa > (bn.fireAnim || 0)) { bn.fireAnim = fa; bn.fireDur = 0.7; }
    if (st.ph === 'fight' && arena.phase === 'intro') { arena.phase = 'fight'; arena.t = 0; }
    arena.phase2 = st.p2; arena.enraged = st.en;
    const seen = new Set();
    for (const [nid, ex, ey, ea, ehp] of st.es) {
      seen.add(nid);
      let n = npcs.find((q) => q.nid === nid);
      if (!n) { n = makeNpc('escort', ex, ey, ea); n.art = arena.def.faction + '_frigate'; n.scale = 1.5; n.drawScale = 1.7; n.puppet = true; n.nid = nid; n.engaged = n.aggro = true; npcs.push(n); }
      ease(n, ex, ey, ea); n.ship.hp = ehp;
    }
    for (const n of npcs.slice()) if (n.puppet && n.faction === 'escort' && !seen.has(n.nid)) { effects.push({ x: n.ship.x, y: n.ship.y, vx: 0, vy: 0, t: 0, scale: 2 }); Sfx.play('explode', n.ship); npcs.splice(npcs.indexOf(n), 1); }
  }
  function drawPeers() {
    if (!Net.online) return;
    for (const p of Net.peers.values()) {
      if (!sameSpace(p.s) || p.rx == null) continue;
      const s = worldToScreen(p.rx, p.ry); if (s.x < -100 || s.x > W + 100 || s.y < -100 || s.y > H + 100) continue;
      const img = IMG['wship' + (p.s.md || 1)] || IMG.player, sc = CFG.playerScale;
      if (p.s.th) { const fr = Math.floor(time * 20) % 2, k = sc * zoom; ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(p.ra); for (const ox of [-5, 5]) ctx.drawImage(IMG.flame, fr * 48, 0, 48, 48, (ox + 2) * k - 24 * k, 28 * k - 24 * k, 48 * k, 48 * k); ctx.restore(); }
      drawSprite(img, 0, 0, 48, 48, s.x, s.y, p.ra, sc);
      const mate = Net.inMyFleet(p.id);
      ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = mate ? '#5ef0c8' : '#7fd3ff';
      ctx.fillText(`${mate ? '✈' : '◆'} ${p.name} · Lv ${p.level || p.s.lv || 1}${Net.fleet && Net.fleet.leader === p.id ? ' ★' : ''}`, s.x, s.y + 40 * zoom + 8);
    }
  }
  function nearestPeer(range) {
    let best = null, bd = range;
    for (const p of Net.peers.values()) { if (!sameSpace(p.s) || p.rx == null) continue; const d = Math.hypot(p.rx - player.x, p.ry - player.y); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  // ---------------- landing descent ----------------
  // The ship swings one loop around the planet while spiralling in, shrinking as it drops toward the
  // surface (its shadow closes in under it), then touches down and the landing screen opens.
  let descent = null;
  function beginDescent(planet, message, onDone) {
    if (descent || dead) return;
    const dx = player.x - planet.x, dy = player.y - planet.y;
    const rad0 = Math.max(Math.hypot(dx, dy), planet.r * 0.6 + 40);
    // keep turning the way we're already moving (counter-clockwise if we're sitting still)
    const cross = dx * player.vy - dy * player.vx, dir = Math.abs(cross) > 1 ? Math.sign(cross) : 1;
    const dur = 2.4 + Math.min(1, rad0 / 1500);
    Sfx.play('descend');
    descent = { planet, message, onDone, t: 0, dur, ang0: Math.atan2(dy, dx), rad0, dir, a0: player.angle, scale: 1, end: planet.r * 0.18 };
    lock = null; scan = null; showBigMap = false; warp = null; keys.clear(); maneuver = null; orbit = null;
  }
  function updateDescent(dt) {
    const D = descent, P = D.planet;
    D.t += dt;
    const u = Math.min(1, D.t / D.dur);
    const e = u * u * (3 - 2 * u); // ease in-out
    const pos = (k) => { const th = D.ang0 + D.dir * Math.PI * 2 * k, rr = D.rad0 + (D.end - D.rad0) * Math.pow(k, 1.3); return [P.x + Math.cos(th) * rr, P.y + Math.sin(th) * rr]; };
    const [x, y] = pos(e), [x2, y2] = pos(Math.min(1, e + 0.01));
    player.px = player.x; player.py = player.y; player.pa = player.angle;
    const vx = (x - player.x) / Math.max(dt, 1e-3), vy = (y - player.y) / Math.max(dt, 1e-3);
    player.x = x; player.y = y; player.vx = vx * 0.15; player.vy = vy * 0.15; // (small velocity so the camera doesn't zoom out)
    const head = Math.atan2(x2 - x, -(y2 - y)); // sprite points "up" at angle 0
    player.angle = lerpAngle(D.a0, head, Math.min(1, D.t / 0.35));
    D.scale = 1 - 0.86 * Math.pow(u, 1.4);
    player.thrusting = u < 0.85;
    if (u >= 1) { descent = null; player.vx = player.vy = 0; if (D.onDone) D.onDone(); else land(P, D.message); }
  }

  function land(planet, message) {
    mode = 'landed'; landedOn = planet; lock = null; showBigMap = false; scan = null; warp = null; maneuver = null;
    if (!orbit || orbit.planet.id !== planet.id) enterOrbit(planet);
    Sfx.play('open');
    if (planet.id === HOME_ID) { Profile.setHull(Profile.maxHull()); shield = Profile.shieldMax(); Profile.saveHome(); } // docking at home saves your ship
    if (planet.id === HOME_ID && fleetData().some((w) => w.down)) { fleetData().forEach((w) => (w.down = false)); Profile.save(); spawnWingmen(); placeWingmen(); message = (message ? message + ' · ' : '') + 'Your downed wingmen are back in the fleet.'; }
    if (Planets.details(planet, CFG.seed).spaceport) wingmen.forEach((w) => (w.hp = w.maxHp)); // repaired at any spaceport
    const firstVisit = !(Profile.knowledge(planet.id) || {}).visited;
    Profile.recordVisit(planet);
    if (firstVisit) Pilot.gain(20, `First visit to ${planet.name}`, planet);
    const done = Missions.onLand(planet);
    if (done.length) message = (message ? message + ' · ' : '') + done.join(' · ');
    if (waypoint && waypoint.id === planet.id) waypoint = null;
    player.angVel = 0;
    keys.clear();
    Landing.open(planet, Planets.details(planet, CFG.seed), {
      onTakeoff() {
        mode = 'space'; landedOn = null; keys.clear(); applyShipUpgrades(); shield = Profile.shieldMax();
        if (planet.id === HOME_ID) Profile.saveHome();
        Profile.save(); showToast(planet.id === HOME_ID ? 'Ship saved at your home base. W to break orbit.' : 'Back at the helm. W to break orbit.');
      },
      onExplore(side) {
        // drop out of orbit to the surface (the descent animation), then go exploring
        mode = 'space'; landedOn = null; keys.clear();
        beginDescent(planet, null, () => {
          mode = 'surface'; landedOn = planet; keys.clear();
          const inv = Missions.invasionFor(planet.id);
          Surface.start(planet, Planets.details(planet, CFG.seed), {
            keys, taps, canvas,
            invasion: inv && side ? { mission: inv, side } : null,
            assault: Missions.assaultFor(planet.id),
            onReturn(msg) { land(planet, msg); }, // climbs back up into orbit with the card open
            onWormhole(msg) { travelWormhole(planet, msg); },
          });
        });
      },
      onAccept(m) { const loc = Missions.location(m); if (loc) waypoint = loc; },
      onChange: applyShipUpgrades,
    }, message);
  }
  const toastQueue = [];
  function showToast(text, color) {
    if (toastQueue.length > 4) toastQueue.shift();
    toastQueue.push({ text, color, t: (2.8 + Math.max(0, text.length - 60) / 30) * (+Settings.get('toastTime') || 1) });
  }

  // ---------------- update ----------------
  function update(dt) {
    time += dt;
    Sfx.setListener(player.x, player.y);
    if (lock && !npcs.includes(lock)) lock = null;
    if (lock && Math.hypot(lock.ship.x - player.x, lock.ship.y - player.y) > LOCK.breakRange) {
      lock = null; showToast('Lock lost — target out of range');
    }
    if (dead) { deadT -= dt; player.vx *= 0.98; player.vy *= 0.98; if (deadT <= 0) respawn(); }
    else if (descent) updateDescent(dt);
    else if (mode === 'landed') { if (orbit) updateOrbit(dt); } // planet card open: keep orbiting
    else if (netFormation && !arena && followLeader(dt)) { /* holding formation on the fleet leader */ }
    else if (orbit && (() => { const r = readRawInput(); return !(r.thrust || r.left || r.right); })()) {
      updateOrbit(dt);
      firePrimary(readRawInput().fire, dt);
    }
    else {
      if (orbit) { orbit = null; showToast('Leaving orbit'); }
      const input = warp && warp.phase === 'jump' ? {} : readPlayerInput(dt);
      const wantFire = input.fire && !invulnerable(); input.fire = false; // ship guns are handled by firePrimary
      Sim.stepShip(player, input, dt, bullets);
      updateManeuver(dt);
      firePrimary(wantFire, dt);
      checkOrbitCapture(dt, readRawInput());
    }
    updateWeapons(dt);
    updateWarp(dt);
    hitFlash -= dt;
    if (arena) { if (arena.remote) stepPuppets(dt); updateArena(dt); }
    distressT -= dt;
    if (distressT <= 0 && !arena) {
      distressT = 180 + rng() * 150;
      const m = Missions.distressCall(player.x, player.y);
      if (m) {
        showToast(`📡 Distress call: ${m.planet.name} is being invaded! Mission added.`, '#ffd24a');
        if (!waypoint) waypoint = m.planet;
      }
    }
    updateScan(dt);
    if (waypoint && !arena && Math.hypot(waypoint.x - player.x, waypoint.y - player.y) < (waypoint.r || 150) + 300) {
      showToast('Arrived at ' + waypoint.name); waypoint = null;
    }

    if (!arena) { updateEngagement(dt); updateBattles(dt); updateLevelEvents(dt); }
    updateFleet(dt);
    for (const n of npcs) {
      const before = bullets.length;
      if (n.puppet) continue; // a copy of your fleet leader's boss fight
      Sim.stepShip(n.ship, npcInput(n), dt, bullets);
      if (arena && arena.net && bullets.length > before) for (let i = before; i < bullets.length; i++) relayBullet(bullets[i]);
      if (n.faction === 'warlord' && bullets.length > before) { // flagship fires a 3-way spread
        const b0 = bullets[before], s = n.ship;
        for (const da of [-0.2, 0.2]) {
          const rvx = b0.vx - s.vx, rvy = b0.vy - s.vy, c = Math.cos(da), sn = Math.sin(da);
          bullets.push({ ...b0, vx: s.vx + rvx * c - rvy * sn, vy: s.vy + rvx * sn + rvy * c, angle: b0.angle + da });
        }
      }
      if (bullets.length > before) Sfx.play('enemyShot', n.ship);
      for (let i = before; i < bullets.length; i++) { bullets[i].atPlayer = n.atPlayer; bullets[i].fleet = n.fleet; bullets[i].side = n.side; }
    }
    Sim.stepBullets(bullets, dt);

    // bullets: yours hit NPCs, theirs hit you
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let hit = false;
      if (b.owner === player.id) {
        for (let j = npcs.length - 1; j >= 0 && !hit; j--) {
          const n = npcs[j], s = n.ship;
          if (b.hit && b.hit.has(n)) continue;
          const dx = b.x - s.x, dy = b.y - s.y, rr = 30 * (n.scale || 1);
          if (dx * dx + dy * dy < rr * rr) {
            if (b.splash) { explode(b.x, b.y, b.splash, b.dmg); hit = true; break; }
            effects.push({ x: b.x, y: b.y, vx: s.vx, vy: s.vy, t: 0, scale: b.kind === 'cannon' || b.kind === 'rail' ? 1 : 0.6 });
            if (b.hit) b.hit.add(n); else hit = true;
            damageNpc(n, b.dmg || 1);
          }
        }
        if (!hit && b.splash && b.life <= 0.05) explode(b.x, b.y, b.splash, b.dmg); // torpedoes detonate at end of run
      } else if (b.atPlayer) {
        const pdc = Profile.pointDefense();
        if (pdc > 0 && !b.pd && !dead && Math.hypot(b.x - player.x, b.y - player.y) < 170) {
          b.pd = true;
          if (rng() < pdc) { pdTracers.push({ x: b.x, y: b.y, t: 0.12 }); effects.push({ x: b.x, y: b.y, vx: 0, vy: 0, t: 0.2, scale: 0.4 }); bullets.splice(i, 1); continue; }
        }
        if (!dead && Math.hypot(b.x - player.x, b.y - player.y) < (b.rad || 28)) {
          hit = true;
          effects.push({ x: b.x, y: b.y, vx: player.vx, vy: player.vy, t: 0, scale: 0.6 });
          hurtPlayer(b.edmg || ENEMY_BULLET_DAMAGE);
        } else if (wingActive() && wingHitBy(b)) hit = true;
      } else if (b.fleet) { // fleet ships shooting each other
        for (let j = npcs.length - 1; j >= 0 && !hit; j--) {
          const n = npcs[j];
          if (n.fleet !== b.fleet || n.side === b.side) continue;
          if (Math.hypot(b.x - n.ship.x, b.y - n.ship.y) < 30) {
            hit = true; n.ship.hp -= 0.2; // fleets are armored vs each other so battles last a while
            effects.push({ x: b.x, y: b.y, vx: n.ship.vx, vy: n.ship.vy, t: 0, scale: 0.6 });
            if (n.ship.hp <= 0) {
              effects.push({ x: n.ship.x, y: n.ship.y, vx: n.ship.vx * 0.5, vy: n.ship.vy * 0.5, t: 0, scale: 2.2 });
              if (lock === n) lock = null;
              spawnWreck(n);
              npcs.splice(j, 1);
            }
          }
        }
      }
      if (hit) bullets.splice(i, 1);
    }

    // keep traffic around the player
    if (!arena) for (let j = npcs.length - 1; j >= 0; j--) {
      const s = npcs[j].ship;
      if (!npcs[j].fleet && npcs[j] !== boss && !npcs[j].escortOf && Math.hypot(s.x - player.x, s.y - player.y) > CFG.npcDespawn) npcs.splice(j, 1);
    }
    if (!arena && npcs.filter((n) => !n.fleet && !n.escortOf && n !== boss).length < CFG.npcTarget && rng() < 0.05) spawnNpc(false);
    updateWrecks(dt);

    // effects
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]; e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.t > 0.5) effects.splice(i, 1);
    }

    // exhaust particles
    if ((player.thrusting || boostT > 0) && !dead) {
      const f = Sim.forward(player.angle);
      for (let i = 0; i < (boostT > 0 ? 5 : 2); i++) {
        const sx = (rng() - 0.5) * 10;
        const side = { x: Math.cos(player.angle), y: Math.sin(player.angle) };
        particles.push({
          x: player.x - f.x * 34 + side.x * sx, y: player.y - f.y * 34 + side.y * sx,
          vx: player.vx - f.x * (180 + rng() * 120) + (rng() - 0.5) * 40,
          vy: player.vy - f.y * (180 + rng() * 120) + (rng() - 0.5) * 40,
          life: 0.35 + rng() * 0.2, t: 0,
        });
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t >= p.life) particles.splice(i, 1);
    }
    if (toast && (toast.t -= dt) <= 0) toast = null;
    if (!toast && toastQueue.length) toast = toastQueue.shift();
  }

  // ---------------- drawing helpers ----------------
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpAngle = (a, b, t) => a + Sim.wrapAngle(b - a) * t;

  function worldToScreen(x, y) { return { x: (x - camX) * zoom + W / 2, y: (y - camY) * zoom + H / 2 }; }

  const bg = { theme: null, prev: null, fade: 1 }, patterns = {};
  function drawBackdrop(theme, alpha) {
    const img = IMG['bg_' + theme]; if (!img || !img.complete || !img.naturalWidth) return;
    const pat = patterns[theme] || (patterns[theme] = ctx.createPattern(img, 'repeat'));
    const ox = -((camX * 0.05) % 512), oy = -((camY * 0.05) % 512);
    ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = true;
    ctx.translate(ox, oy); ctx.fillStyle = pat; ctx.fillRect(-ox - 512, -oy - 512, W + 1024, H + 1024);
    ctx.restore();
  }

  function drawBackground() {
    // painted backdrop (SBS Seamless Space Backgrounds, CC0) — changes with the territory you're in
    const theme = curDomain ? curDomain.kind : 'open';
    if (theme !== bg.theme) { bg.prev = bg.theme; bg.theme = theme; bg.fade = 0; }
    bg.fade = Math.min(1, bg.fade + 1 / 120);
    ctx.fillStyle = '#05060d'; ctx.fillRect(0, 0, W, H);
    if (bg.prev && bg.fade < 1) drawBackdrop(bg.prev, 1);
    drawBackdrop(bg.theme, bg.prev ? bg.fade : 1);
    ctx.fillStyle = 'rgba(3,4,10,0.35)'; ctx.fillRect(0, 0, W, H); // keep ships and shots readable

    // star layers (parallax: far layers move slower)
    const layers = [
      { p: 0.06, tile: 500, n: 14, size: 1, a: 0.45 },
      { p: 0.15, tile: 500, n: 10, size: 1, a: 0.7 },
      { p: 0.32, tile: 600, n: 7, size: 2, a: 0.8 },
      { p: 0.6, tile: 800, n: 4, size: 2, a: 1 },
    ];
    const tints = ['#ffffff', '#cfe0ff', '#fff1c8', '#ffd0d0', '#d0fff4'];
    layers.forEach((L, li) => {
      const lx = camX * L.p, ly = camY * L.p;
      const x0 = Math.floor((lx - W / 2) / L.tile), x1 = Math.floor((lx + W / 2) / L.tile);
      const y0 = Math.floor((ly - H / 2) / L.tile), y1 = Math.floor((ly + H / 2) / L.tile);
      ctx.globalAlpha = L.a;
      for (let tx = x0; tx <= x1; tx++)
        for (let ty = y0; ty <= y1; ty++) {
          const r = mulberry32(hash2(tx, ty, CFG.seed + li * 7919));
          for (let i = 0; i < L.n; i++) {
            const sx = Math.round(tx * L.tile + r() * L.tile - lx + W / 2);
            const sy = Math.round(ty * L.tile + r() * L.tile - ly + H / 2);
            const tint = tints[(r() * tints.length) | 0];
            const twinkle = r() < 0.15 ? 0.5 + 0.5 * Math.sin(time * (2 + r() * 3) + r() * 6) : 1;
            ctx.globalAlpha = L.a * twinkle;
            ctx.fillStyle = tint;
            ctx.fillRect(sx, sy, L.size, L.size);
          }
        }
    });
    ctx.globalAlpha = 1;
  }

  function drawPlanets(nearest) {
    const viewR = Math.hypot(W, H) / 2 / zoom + 400;
    for (const p of universe.planetsNear(camX, camY, viewR)) {
      const s = worldToScreen(p.x, p.y);
      const r = p.r * zoom;
      const col = PLANET_TYPES[p.type].color;
      // atmosphere glow
      const g = ctx.createRadialGradient(s.x, s.y, r * 0.8, s.x, s.y, r * 1.5);
      g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, r * 1.5, 0, Math.PI * 2); ctx.fill();
      // painted planet (the disc fills the 128px image)
      const size = r * 2;
      ctx.imageSmoothingEnabled = true;
      if (p.station) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(time * 0.06); ctx.drawImage(IMG['art_' + Planets.art(p)], -size / 2, -size / 2, size, size); ctx.restore(); } // slowly spinning space station
      else ctx.drawImage(IMG['art_' + Planets.art(p)], s.x - size / 2, s.y - size / 2, size, size);
      ctx.imageSmoothingEnabled = false;
      // name
      ctx.font = '600 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      const lvl = scanLvl(p);
      ctx.fillStyle = nearest && nearest.planet === p && nearest.dist < 260 ? '#ffffff' : 'rgba(255,255,255,0.55)';
      ctx.fillText(known(p) ? p.name.toUpperCase() : p.station ? 'SPACE STATION' : 'UNKNOWN PLANET', s.x, s.y + r + 26);
      if (Profile.data.wormholes[p.id] || Profile.data.wormholeSeen[p.id]) {
        const l = Profile.data.wormholes[p.id];
        ctx.fillStyle = '#c49bff'; ctx.font = '600 11px "Trebuchet MS", sans-serif';
        ctx.fillText(l ? `🌀 Wormhole → ${l.to.name}` : '🌀 Wormhole → ?', s.x, s.y + r + 58);
      }
      const mt = Missions.targetFor(p.id);
      if (mt && mt.type === 'assault') {
        ctx.fillStyle = `rgba(255,120,90,${0.75 + 0.25 * Math.sin(time * 4)})`; ctx.font = '700 12px "Trebuchet MS", sans-serif';
        ctx.fillText('🏴 RAID TARGET ' + '☠'.repeat(mt.diff), s.x, s.y - r - 16);
        ctx.font = '11px "Trebuchet MS", sans-serif';
      } else if (mt && mt.type !== 'invasion') {
        ctx.fillStyle = `rgba(255,210,74,${0.75 + 0.25 * Math.sin(time * 4)})`; ctx.font = '700 12px "Trebuchet MS", sans-serif';
        ctx.fillText('★ MISSION: ' + mt.title.toUpperCase(), s.x, s.y - r - 16);
        ctx.font = '11px "Trebuchet MS", sans-serif';
      }
      if (Missions.invasionFor(p.id)) {
        ctx.fillStyle = `rgba(255,90,74,${0.7 + 0.3 * Math.sin(time * 5)})`; ctx.font = '700 12px "Trebuchet MS", sans-serif';
        ctx.fillText('⚔ INVASION IN PROGRESS', s.x, s.y - r - 16);
        ctx.font = '11px "Trebuchet MS", sans-serif';
      }
      const gb = guardedBy(p);
      if (gb && (lvl || Math.hypot(p.x - player.x, p.y - player.y) < p.r + 2500)) { // a boss warship holds this world
        const F = Planets.BOSS_FACTIONS[gb.faction], pulse = 0.5 + 0.5 * Math.sin(time * 3);
        ctx.strokeStyle = F.color; ctx.globalAlpha = 0.35 + 0.35 * pulse; ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.lineDashOffset = time * 30;
        ctx.beginPath(); ctx.arc(s.x, s.y, r * 1.35 + 18, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.fillStyle = F.color; ctx.font = '700 12px "Trebuchet MS", sans-serif';
        ctx.fillText('☠ GUARDED · ' + gb.title.toUpperCase(), s.x, s.y - r * 1.35 - 26);
        ctx.font = '11px "Trebuchet MS", sans-serif';
      }
      ctx.font = '11px "Trebuchet MS", sans-serif';
      if (lvl) {
        ctx.fillStyle = col;
        const k = known(p);
        { const dd = (k.visited || k.scan >= 2) ? Planets.details(p, CFG.seed) : null; ctx.fillText(PLANET_TYPES[p.type].label + (dd && dd.civ ? (dd.civ.tier === 'city' ? '  ·  🏙 City' : '  ·  🏘 Town') : '') + (dd && dd.cave ? '  ·  🕳 Cave' : '') + (k.visited ? '  ·  Visited' : `  ·  Scan Mk${k.scan}`), s.x, s.y + r + 42); }
      } else {
        const inRange = Math.hypot(p.x - player.x, p.y - player.y) - p.r <= Profile.scanRange();
        ctx.fillStyle = inRange ? '#6fd3ff' : 'rgba(200,215,240,0.5)';
        ctx.fillText(inRange ? 'Unscanned  ·  [R] Scan' : 'Unscanned', s.x, s.y + r + 42);
      }
    }
  }

  function drawSprite(img, sx, sy, sw, sh, x, y, angle, scale) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    const w = sw * scale * zoom, h = sh * scale * zoom;
    ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function npcLabel(n) {
    const f = FACTIONS[n.faction], dom = n.domain ? Domains.get(n.domain) : null;
    if (n.ace) return { text: `ACE \"${n.ace.name.toUpperCase()}\"`, color: '#ffb84a' };
    if (n.faction === 'warlord') return { text: 'WARLORD ' + dom.warlord.toUpperCase(), color: f.color };
    if (n.faction === 'smuggler') return n.revealed ? { text: 'SMUGGLER', color: f.color } : { text: 'TRADER', color: FACTIONS.trader.color };
    if (dom) return { text: dom.name.toUpperCase(), color: n.faction === 'alien' ? dom.color : f.color };
    return { text: n.fleet ? f.label + ' FLEET' : f.label, color: f.color };
  }

  function drawWrecks() {
    for (const w of wrecks) {
      const p = worldToScreen(w.x, w.y);
      if (p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80) continue;
      if (w.canister) {
        const c = Planets.RESOURCES[w.loot.res] ? Planets.RESOURCES[w.loot.res].color : '#fff', s = 9 * zoom;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(w.rot);
        ctx.fillStyle = '#7d8696'; ctx.fillRect(-s, -s * 0.7, s * 2, s * 1.4);
        ctx.fillStyle = c; ctx.fillRect(-s * 0.35, -s * 0.7, s * 0.7, s * 1.4);
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(-s, -s * 0.7, s * 2, s * 1.4);
        ctx.restore();
        ctx.font = '600 10px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(220,235,255,0.8)';
        ctx.fillText(`CARGO · ${w.loot.n} ${Planets.RESOURCES[w.loot.res].name}`, p.x, p.y + 24 * zoom);
        continue;
      }
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, (w.boss ? 60 : 32) * zoom);
      g.addColorStop(0, w.boss ? 'rgba(255,90,60,0.35)' : 'rgba(255,210,120,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, (w.boss ? 60 : 32) * zoom, 0, Math.PI * 2); ctx.fill();
      const r = mulberry32(w.seed | 0);
      for (let i = 0; i < (w.boss ? 7 : 4); i++) {
        const a = w.rot + i * 1.7, d = (4 + r() * 14) * zoom * (w.boss ? 1.8 : 1), sz = (5 + r() * 8) * zoom * (w.boss ? 1.6 : 1);
        ctx.save(); ctx.translate(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); ctx.rotate(a * 1.3);
        ctx.fillStyle = i % 2 ? '#6d7480' : '#4a505a'; ctx.fillRect(-sz / 2, -sz / 3, sz, sz * 0.66);
        ctx.fillStyle = '#ff9a3d'; ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      ctx.font = '600 10px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = w.boss ? '#ff8a7a' : 'rgba(255,220,150,0.8)';
      ctx.fillText(w.boss ? 'FLAGSHIP WRECK' : w.derelict ? 'DERELICT' : 'WRECK', p.x, p.y + 30 * zoom);
      if (w.derelict) { const k = (time * 0.7) % 1; ctx.strokeStyle = `rgba(255,210,120,${0.7 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, (20 + 50 * k) * zoom, 0, Math.PI * 2); ctx.stroke(); }
    }
  }

  function drawNpcs(alpha) {
    for (const n of npcs) {
      const s = n.ship;
      const x = lerp(s.px, s.x, alpha), y = lerp(s.py, s.y, alpha), a = lerpAngle(s.pa, s.angle, alpha);
      const p = worldToScreen(x, y);
      if (p.x < -400 || p.x > W + 400 || p.y < -400 || p.y > H + 400) continue;
      if (n.art && drawBossShip(n, p.x, p.y, a)) continue;
      const [fw, fh, frames] = NPC_SHEETS[n.sprite];
      const frame = Math.floor((time + n.animOffset) * 8) % frames;
      const sc = CFG.npcScale * (n.scale || 1);
      drawSprite(IMG['npc' + n.sprite], frame * (fw + 1), 0, fw, fh, p.x, p.y, a, sc);
      const lab = npcLabel(n), ly = p.y + fh * zoom * (sc / 2) + 14;
      ctx.font = '600 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      const hostile = !dead && hostileToPlayer(n);
      ctx.fillStyle = lab.color;
      ctx.globalAlpha = 0.85;
      ctx.fillText(lab.text, p.x, ly);
      if (hostile) { ctx.fillStyle = '#ff5a4a'; ctx.fillText('HOSTILE', p.x, ly + 12); }
      ctx.globalAlpha = 1;
    }
  }

  function brackets(x, y, size, color, lw) {
    const c = size * 0.35;
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const bx = x + sx * size, by = y + sy * size;
      ctx.moveTo(bx - sx * c, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by - sy * c);
    }
    ctx.stroke();
  }

  function npcScreenPos(n, alpha) {
    return worldToScreen(lerp(n.ship.px, n.ship.x, alpha), lerp(n.ship.py, n.ship.y, alpha));
  }

  function drawLockMarkers(alpha) {
    ctx.textAlign = 'center';
    if (lock) {
      const p = npcScreenPos(lock, alpha);
      const pulse = 1 + 0.08 * Math.sin(time * 8);
      const size = 46 * zoom * pulse;
      brackets(p.x, p.y, size, '#ff5a4a', 2.5);
      // hull pips
      const hp = lock.ship.hp, max = lock.ship.stats.hp;
      ctx.fillStyle = 'rgba(255,90,74,0.25)'; ctx.fillRect(p.x - 30, p.y - size - 12, 60, 4);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(p.x - 30, p.y - size - 12, 60 * Math.max(0, hp / max), 4);
      ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff8a7a';
      ctx.fillText('LOCKED', p.x, p.y - size - 18);
      // edge arrow if the target is off-screen
      const m = 40;
      if (p.x < m || p.x > W - m || p.y < m || p.y > H - m) {
        const a = Math.atan2(p.y - H / 2, p.x - W / 2);
        const ex = Math.max(m, Math.min(W - m, p.x)), ey = Math.max(m, Math.min(H - m, p.y));
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-8, 9); ctx.closePath();
        ctx.fillStyle = '#ff5a4a'; ctx.fill(); ctx.restore();
      }
    } else {
      const c = lockCandidate();
      if (c) {
        const p = npcScreenPos(c, alpha);
        brackets(p.x, p.y, 42 * zoom, 'rgba(255,255,255,0.45)', 1.5);
        ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('[Q] LOCK', p.x, p.y - 42 * zoom - 8);
      }
    }
  }

  function drawPlayer(alpha) {
    if (dead) return;
    const x = lerp(player.px, player.x, alpha), y = lerp(player.py, player.y, alpha);
    const a = lerpAngle(player.pa, player.angle, alpha);
    const p = worldToScreen(x, y);
    // exhaust particles
    for (const q of particles) {
      const s = worldToScreen(q.x, q.y), k = 1 - q.t / q.life;
      if (q.smoke) { ctx.fillStyle = `rgba(200,200,210,${k * 0.4})`; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); continue; }
      ctx.fillStyle = Pilot.has('gold') ? `rgba(255,${(170 + 80 * k) | 0},${(40 + 90 * k) | 0},${k * 0.85})` : `rgba(${(120 + 135 * k) | 0},${(180 + 75 * k) | 0},255,${k * 0.8})`;
      const sz = Math.max(1, 4 * k * zoom);
      ctx.fillRect(s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
    // engine flames
    if (player.thrusting) {
      const frame = Math.floor(time * 20) % 2;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
      const sc = CFG.playerScale * zoom * (descent ? descent.scale : 1);
      // flame art sits ~2px left of its frame centre; ship nozzles are at x = -5 / +5, bottom edge y = 24
      for (const ox of [-5, 5]) {
        const fx = (ox + 2) * sc, fy = 28 * sc;
        ctx.drawImage(IMG.flame, frame * 48, 0, 48, 48, fx - 24 * sc, fy - 24 * sc, 48 * sc, 48 * sc);
      }
      ctx.restore();
    }
    const ds = descent ? descent.scale : orbit && orbit.r < orbit.planet.r + 60 ? Math.max(0.14, Math.min(1, (orbit.r / (orbit.planet.r + 60)) ** 2)) : 1;
    if (Pilot.has('legend')) { // Star-Walker halo
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 70 * zoom * ds);
      g.addColorStop(0, 'rgba(255,240,170,0.28)'); g.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 70 * zoom * ds, 0, Math.PI * 2); ctx.fill();
    }
    if (descent) { // shadow on the ground closes in under the ship as it comes down
      const off = (ds - 0.14) * 70 * zoom;
      ctx.save(); ctx.globalAlpha = 0.35 * (1 - ds * 0.5); ctx.filter = 'brightness(0)';
      drawSprite(IMG.player, 0, 0, 48, 48, p.x + off, p.y + off, a, CFG.playerScale * Math.max(0.14, ds * 0.9));
      ctx.restore();
    }
    for (const g of ghosts) { // slide afterimages
      const gp = worldToScreen(g.x, g.y);
      ctx.save(); ctx.globalAlpha = 0.35 * (1 - g.t / 0.3); drawSprite(IMG.player, 0, 0, 48, 48, gp.x, gp.y, g.a, CFG.playerScale); ctx.restore();
    }
    if (maneuver && maneuver.type === 'flip') { // flipping over: squash through edge-on, slightly bigger as it climbs
      const u = Math.min(1, maneuver.t / MAN.flip.dur), sy = Math.cos(Math.PI * u), up = 1 + 0.3 * Math.sin(Math.PI * u);
      const w = 48 * CFG.playerScale * zoom * up;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.scale(1, sy < 0 ? Math.min(-0.12, sy) : Math.max(0.12, sy));
      ctx.drawImage(IMG.player, 0, 0, 48, 48, -w / 2, -w / 2, w, w); ctx.restore();
      ctx.strokeStyle = `rgba(140,230,255,${0.6 * Math.sin(Math.PI * u)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 40 * zoom * up, 0, Math.PI * 2); ctx.stroke();
    } else
    drawSprite(IMG.player, 0, 0, 48, 48, p.x, p.y, a, CFG.playerScale * ds);
    if (shieldFlash > 0 || boostT > 0) {
      ctx.strokeStyle = boostT > 0 && shieldFlash <= 0 ? 'rgba(255,184,74,0.5)' : `rgba(120,200,255,${Math.min(1, shieldFlash * 3)})`;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 44 * zoom, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function glowDot(x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function drawPlayerShot(b, p) {
    const fx = Math.sin(b.angle), fy = -Math.cos(b.angle);
    switch (b.kind) {
      case 'laser': ctx.strokeStyle = '#7ff6ff'; ctx.lineWidth = 2.5 * zoom; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - fx * 22 * zoom, p.y - fy * 22 * zoom); ctx.stroke(); break;
      case 'cannon': glowDot(p.x, p.y, 11 * zoom, '#ffb03a', 'rgba(255,120,0,0)'); break;
      case 'flak': glowDot(p.x, p.y, 6 * zoom, '#ffe066', 'rgba(255,200,0,0)'); break;
      case 'rail': ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * zoom; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - fx * 70 * zoom, p.y - fy * 70 * zoom); ctx.stroke();
        ctx.strokeStyle = 'rgba(150,200,255,0.5)'; ctx.lineWidth = 7 * zoom; ctx.stroke(); break;
      case 'missile': drawSprite(IMG.missile, Math.floor(time * 12) % 2 * 48, 0, 48, 48, p.x, p.y, b.angle, 1); break;
      case 'torpedo': glowDot(p.x, p.y, 16 * zoom, '#c46cff', 'rgba(140,60,255,0)'); break;
      default: drawSprite(IMG.shot, 0, 0, 48, 48, p.x, p.y, b.angle, 1.2);
    }
  }

  function drawWeaponFx() {
    for (const m of mines) {
      const p = worldToScreen(m.x, m.y), blink = m.arm > 0 ? 0.4 : (Math.sin(time * 10) > 0 ? 1 : 0.3);
      ctx.fillStyle = '#333a44'; ctx.beginPath(); ctx.arc(p.x, p.y, 7 * zoom, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,60,40,${blink})`; ctx.beginPath(); ctx.arc(p.x, p.y, 3 * zoom, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of rings) {
      const p = worldToScreen(r.x, r.y), k = r.t / 0.6;
      ctx.strokeStyle = `rgba(140,220,255,${1 - k})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, r.r * zoom * k, 0, Math.PI * 2); ctx.stroke();
    }
    const me = worldToScreen(player.x, player.y);
    for (const t of pdTracers) {
      const p = worldToScreen(t.x, t.y);
      ctx.strokeStyle = 'rgba(255,240,150,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    // stunned ships crackle
    for (const n of npcs) if (n.stunT > 0) {
      const p = worldToScreen(n.ship.x, n.ship.y);
      ctx.strokeStyle = 'rgba(140,220,255,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const a = rng() * 6.28, r = 20 * zoom; ctx.moveTo(p.x + Math.cos(a) * r * 0.4, p.y + Math.sin(a) * r * 0.4); ctx.lineTo(p.x + Math.cos(a) * r * 1.3, p.y + Math.sin(a) * r * 1.3); }
      ctx.stroke();
    }
  }

  function drawWarpFx() {
    if (!warp) return;
    const me = worldToScreen(player.x, player.y);
    if (warp.phase === 'charge') {
      const k = warp.t / WARP_CHARGE;
      for (let i = 0; i < 3; i++) {
        const rr = (1 - ((k * 3 + i / 3) % 1)) * 140 * zoom;
        ctx.strokeStyle = `rgba(140,200,255,${0.25 + k * 0.6})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(me.x, me.y, rr, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.textAlign = 'center'; ctx.font = '600 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#9fe0ff';
      ctx.fillText(`Warp charging… ${Math.round(k * 100)}%`, W / 2, H - 92);
    } else {
      const k = warp.t / WARP_JUMP;
      ctx.strokeStyle = `rgba(200,230,255,${0.6})`; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 90; i++) {
        const a = (i * 2.399) % (Math.PI * 2), r0 = 40 + ((i * 97) % 300), len = 80 + k * 900;
        ctx.moveTo(me.x + Math.cos(a) * r0, me.y + Math.sin(a) * r0); ctx.lineTo(me.x + Math.cos(a) * (r0 + len), me.y + Math.sin(a) * (r0 + len));
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(220,240,255,${Math.max(0, k - 0.6) * 2.5})`; ctx.fillRect(0, 0, W, H);
    }
  }

  function drawBullets(alpha) {
    for (const b of bullets) {
      const p = worldToScreen(lerp(b.px, b.x, alpha), lerp(b.py, b.y, alpha));
      if (b.owner === player.id || b.remote) { drawPlayerShot(b, p); continue; }
      if (b.spr && drawShotSprite(b, p)) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9 * zoom);
      g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ff5a4a'); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 9 * zoom, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawEffects() {
    for (const e of effects) {
      const p = worldToScreen(e.x, e.y);
      if (e.t < 0) continue;
      const frame = Math.min(6, Math.floor(e.t / 0.5 * 7));
      drawSprite(IMG.explosion, frame * 48, 0, 48, 48, p.x, p.y, 0, e.scale);
    }
  }

  // ---------------- radar / map ----------------
  function shipIcon(x, y, angle, size, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * 0.75, size); ctx.lineTo(0, size * 0.45); ctx.lineTo(-size * 0.75, size); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }

  function drawRadar(cx, cy, R, range, big) {
    const scale = R / range;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = big ? 'rgba(4,8,20,0.92)' : 'rgba(4,8,20,0.78)'; ctx.fill();
    ctx.clip();

    // range rings + crosshair
    ctx.strokeStyle = 'rgba(90,170,255,0.14)'; ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, (R * i) / 3, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();

    // radar sweep
    if (!big) {
      const sweep = (time * 1.4) % (Math.PI * 2);
      const g = ctx.createConicGradient ? ctx.createConicGradient(sweep - Math.PI / 2, cx, cy) : null;
      if (g) {
        g.addColorStop(0, 'rgba(90,200,255,0.18)'); g.addColorStop(0.12, 'rgba(90,200,255,0)'); g.addColorStop(1, 'rgba(90,200,255,0)');
        ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      }
    }

    // planets
    ctx.textAlign = 'center';
    for (const p of universe.planetsNear(player.x, player.y, range * 1.1)) {
      const x = cx + (p.x - player.x) * scale, y = cy + (p.y - player.y) * scale;
      const lvl = scanLvl(p), pr = Math.max(big ? 3 : 2.5, p.r * scale);
      ctx.beginPath(); ctx.arc(x, y, pr, 0, Math.PI * 2);
      if (lvl) { ctx.fillStyle = PLANET_TYPES[p.type].color; ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(200,210,230,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      if (lvl && known(p).visited) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, pr + 2.5, 0, Math.PI * 2); ctx.stroke(); }
      if (big && range <= 20000) {
        ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = lvl ? 'rgba(255,255,255,0.75)' : 'rgba(200,210,230,0.5)';
        ctx.fillText(lvl ? p.name : '?', x, y - Math.max(6, p.r * scale) - 4);
      }
    }
    // ships
    for (const n of npcs) {
      const s = n.ship;
      const x = cx + (s.x - player.x) * scale, y = cy + (s.y - player.y) * scale;
      shipIcon(x, y, s.angle, (big ? 5 : 3.5) * (n.faction === 'warlord' ? 1.8 : 1), npcLabel(n).color);
      if (!dead && hostileToPlayer(n)) {
        ctx.strokeStyle = 'rgba(255,90,74,0.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, big ? 8 : 6, 0, Math.PI * 2); ctx.stroke();
      }
      if (n === lock) {
        ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, big ? 10 : 7, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // territory borders
    for (const d of Domains.near(player.x, player.y, range)) {
      const dx = cx + (d.x - player.x) * scale, dy = cy + (d.y - player.y) * scale, dr = d.radius * scale;
      if (big) { ctx.globalAlpha = 0.07; ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(dx, dy, dr, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.strokeStyle = d.color; ctx.globalAlpha = big ? 0.6 : 0.4; ctx.lineWidth = big ? 2 : 1.2; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(dx, dy, dr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (big) {
        ctx.font = '700 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = d.color; ctx.textAlign = 'center';
        ctx.fillText(d.name, dx, dy - 6);
        const rel = Domains.relation(d);
        ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = rel.color;
        ctx.fillText(`${Domains.KINDS[d.kind].label} · ${rel.text}${d.kind === 'clan' && Domains.warlordAlive(d) ? ' · ☠ ' + d.warlord : ''}`, dx, dy + 10);
      }
    }
    // wormholes you know about (and the links you've charted)
    const drawn = new Set();
    for (const [id, l] of Object.entries(Profile.data.wormholes)) {
      const kp = Profile.knowledge(id); if (!kp) continue;
      const ax = cx + (kp.x - player.x) * scale, ay = cy + (kp.y - player.y) * scale;
      const bx2 = cx + (l.to.x - player.x) * scale, by2 = cy + (l.to.y - player.y) * scale;
      const key = [id, l.to.id].sort().join('|');
      if (big && !drawn.has(key)) {
        drawn.add(key);
        ctx.strokeStyle = 'rgba(196,155,255,0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#c49bff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ax, ay, big ? 6 : 4, time * 3, time * 3 + 4.6); ctx.stroke();
    }
    for (const id of Object.keys(Profile.data.wormholeSeen)) {
      if (Profile.data.wormholes[id]) continue;
      const kp = Profile.knowledge(id); if (!kp) continue;
      const ax = cx + (kp.x - player.x) * scale, ay = cy + (kp.y - player.y) * scale;
      ctx.strokeStyle = 'rgba(196,155,255,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ax, ay, big ? 6 : 4, time * 3, time * 3 + 4.6); ctx.stroke();
      if (big) { ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#c49bff'; ctx.textAlign = 'center'; ctx.fillText('?', ax, ay - 9); }
    }
    // wrecks
    for (const w of wrecks) {
      const x = cx + (w.x - player.x) * scale, y = cy + (w.y - player.y) * scale;
      ctx.fillStyle = w.boss ? '#ff8a7a' : '#d8c090'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    // fleet battles: orange crossed swords (clamped to rim)
    for (const b of battles) {
      const c = battleCenter(b); if (!c) continue;
      let bx = (c.x - player.x) * scale, by = (c.y - player.y) * scale; const bd = Math.hypot(bx, by);
      if (bd > R - 8) { bx *= (R - 8) / bd; by *= (R - 8) / bd; }
      ctx.strokeStyle = `rgba(255,184,74,${0.6 + 0.4 * Math.sin(time * 6)})`; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(cx + bx - 5, cy + by - 5); ctx.lineTo(cx + bx + 5, cy + by + 5);
      ctx.moveTo(cx + bx + 5, cy + by - 5); ctx.lineTo(cx + bx - 5, cy + by + 5); ctx.stroke();
    }
    // mission destinations: red for invasions, gold for everything else (clamped to the rim)
    for (const m of Missions.active()) {
      const loc = Missions.location(m); if (!loc) continue;
      let ix = (loc.x - player.x) * scale, iy = (loc.y - player.y) * scale; const idd = Math.hypot(ix, iy);
      const out = idd > R - 7;
      if (out) { ix *= (R - 7) / idd; iy *= (R - 7) / idd; }
      const col = m.type === 'invasion' ? '255,90,74' : '255,210,74', pulse = 0.55 + 0.45 * Math.sin(time * 5);
      if (loc.area && !out && big) { ctx.strokeStyle = `rgba(${col},0.35)`; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(cx + ix, cy + iy, Math.max(6, loc.r * scale), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.save(); ctx.translate(cx + ix, cy + iy);
      ctx.fillStyle = `rgba(${col},${pulse})`; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 0); ctx.lineTo(0, 7); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1206'; ctx.font = '700 9px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 0, 3.5);
      ctx.restore();
      if (big) {
        ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = `rgb(${col})`; ctx.textAlign = 'center';
        ctx.fillText(m.title.length > 30 ? m.title.slice(0, 29) + '…' : m.title, cx + ix, cy + iy - 12);
      }
    }
    // scanner range
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(111,211,255,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, Profile.scanRange() * scale, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // travel marker: dashed line from you toward it, arrow on the rim if it's beyond radar range
    if (waypoint) {
      let wx = (waypoint.x - player.x) * scale, wy = (waypoint.y - player.y) * scale;
      const wd = Math.hypot(wx, wy), outside = wd > R - 9;
      if (outside) { wx *= (R - 9) / wd; wy *= (R - 9) / wd; }
      const wc = wpColor(waypoint);
      ctx.strokeStyle = wpColor(waypoint, 0.85); ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]); ctx.lineDashOffset = -time * 20;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + wx, cy + wy); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      ctx.save(); ctx.translate(cx + wx, cy + wy);
      ctx.fillStyle = wc;
      if (outside) {
        ctx.rotate(Math.atan2(wy, wx));
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      } else {
        ctx.rotate(Math.PI / 4); ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeStyle = wc; ctx.lineWidth = 1; ctx.strokeRect(-7, -7, 14, 14);
      }
      ctx.restore();
    }
    // fleet battles: red crossed-swords markers (arrow on the rim if beyond range)
    for (const bt of battles) {
      const c = battleCenter(bt); if (!c) continue;
      let bx = (c.x - player.x) * scale, by = (c.y - player.y) * scale;
      const bd = Math.hypot(bx, by), out = bd > R - 9;
      if (out) { bx *= (R - 9) / bd; by *= (R - 9) / bd; }
      ctx.save(); ctx.translate(cx + bx, cy + by); ctx.fillStyle = ctx.strokeStyle = `rgba(255,90,74,${0.75 + 0.25 * Math.sin(time * 5)})`;
      if (out) { ctx.rotate(Math.atan2(by, bx)); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); }
      else { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(5, 5); ctx.moveTo(5, -5); ctx.lineTo(-5, 5); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
    }
    // player
    if (Net.online) for (const p of Net.peers.values()) { if (!sameSpace(p.s) || p.rx == null) continue; const wx = (p.rx - player.x) * scale, wy = (p.ry - player.y) * scale; if (Math.hypot(wx, wy) < R - 4) shipIcon(cx + wx, cy + wy, p.ra, big ? 6 : 5, Net.inMyFleet(p.id) ? '#5ef0c8' : '#7fd3ff'); }
    if (wingActive()) for (const w of wingmen) { const wx = (w.ship.x - player.x) * scale, wy = (w.ship.y - player.y) * scale; if (Math.hypot(wx, wy) < R - 4) shipIcon(cx + wx, cy + wy, w.ship.angle, big ? 5 : 4, '#5ee08a'); }
    shipIcon(cx, cy, player.angle, big ? 7 : 5, '#ffffff');
    ctx.restore();

    // bezel
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(120,190,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(120,190,255,0.15)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = '600 10px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(160,210,255,0.8)'; ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - R - 10);
    ctx.fillText((range / 1000).toFixed(range < 10000 ? 1 : 0) + 'k  ·  Scanner Mk' + Profile.scannerLevel(), cx, cy + R + 18);
    if (!big) {
      let ty = cy + R + 34;
      ctx.font = '600 11px "Trebuchet MS", sans-serif';
      if (curDomain) { const rel = Domains.relation(curDomain); ctx.fillStyle = rel.color; ctx.fillText(`${curDomain.name} · ${rel.text}`, cx, ty); }
      else { ctx.fillStyle = 'rgba(200,215,240,0.5)'; ctx.fillText('Unclaimed space', cx, ty); }
      ty += 16;
      if (waypoint) {
        ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = wpColor(waypoint);
        ctx.fillText(`➤ ${waypoint.name} · ${(Math.hypot(waypoint.x - player.x, waypoint.y - player.y) / 1000).toFixed(1)}k`, cx, ty); ty += 16;
      }
      if (inSafeZone || peaceT > 0) {
        ctx.font = '11px "Trebuchet MS", sans-serif';
        ctx.fillStyle = inSafeZone ? 'rgba(143,227,176,0.85)' : 'rgba(200,215,240,0.55)';
        ctx.fillText(inSafeZone ? '🛡 Patrolled space' : 'Quiet lanes', cx, ty);
      }
    }
  }

  function drawBigMap() {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.44;
    drawRadar(W / 2, H / 2, R, CFG.bigMapRange, true);
    ctx.font = '600 16px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#cfe6ff'; ctx.textAlign = 'center';
    ctx.fillText('SECTOR MAP', W / 2, H / 2 - R - 30);
    ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(200,220,255,0.6)';
    ctx.fillText('Mouse wheel to zoom  ·  M to close', W / 2, H / 2 + R + 40);
    if (Pilot.has('whispers')) drawRelicWhisper(W / 2, H / 2, R);
    // legend
    let y = H / 2 - 60; ctx.textAlign = 'left';
    const lx = W / 2 + R + 30 < W - 130 ? W / 2 + R + 30 : 20;
    for (const k of Object.keys(FACTIONS)) {
      shipIcon(lx + 6, y - 4, 0, 5, FACTIONS[k].color);
      ctx.fillStyle = '#dbe8ff'; ctx.fillText(FACTIONS[k].label, lx + 20, y); y += 22;
    }
  }

  // Lv 50 Relic Whispers: a fuzzy hint toward the nearest unclaimed one-of-a-kind relic
  function drawRelicWhisper(cx, cy, R) {
    const left = Planets.uniqueSiteList(CFG.seed).filter((s) => !Profile.data.uniques[s.key]);
    if (!left.length) return;
    left.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
    const s = left[0], h = [...s.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
    const fx = s.x + Math.cos(h) * 2500 * ((h % 7) / 7), fy = s.y + Math.sin(h) * 2500 * ((h % 7) / 7); // only roughly where it is
    const scale = R / CFG.bigMapRange, dx = (fx - player.x) * scale, dy = (fy - player.y) * scale, dd = Math.hypot(dx, dy), dist = Math.hypot(fx - player.x, fy - player.y);
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.save(); ctx.textAlign = 'center'; ctx.font = '600 12px "Trebuchet MS", sans-serif';
    if (dd < R - 16) {
      const rr = Math.max(10, 3000 * scale);
      ctx.fillStyle = `rgba(200,130,255,${0.12 + 0.1 * pulse})`; ctx.beginPath(); ctx.arc(cx + dx, cy + dy, rr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,160,255,0.8)'; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#e0b8ff'; ctx.fillText('🔮 Relic whisper', cx + dx, cy + dy - rr - 6);
    } else {
      const a = Math.atan2(dy, dx), ex = cx + Math.cos(a) * (R - 14), ey = cy + Math.sin(a) * (R - 14);
      ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = `rgba(220,160,255,${0.6 + 0.4 * pulse})`; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.fillStyle = '#e0b8ff'; ctx.fillText(`🔮 Relic whisper · ~${Math.round(dist / 1000)}k`, cx + Math.cos(a) * (R - 80), cy + Math.sin(a) * (R - 36) + 4);
    }
    ctx.restore();
  }

  // pilot level, XP bar and recent XP gains (bottom of the flight panel)
  function drawXp(px, py) {
    const I = Pilot.info();
    ctx.textAlign = 'left'; ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffe066';
    ctx.fillText(`LV ${I.level}  ·  ${I.rank}`, px + 12, py + 228);
    ctx.textAlign = 'right'; ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(225,210,255,0.8)';
    ctx.fillText(I.max ? 'MAX' : `${I.xp.toLocaleString()} / ${I.need.toLocaleString()} XP  [K]`, px + 238, py + 228);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 12, py + 235, 226, 7);
    const g = ctx.createLinearGradient(px + 12, 0, px + 238, 0); g.addColorStop(0, '#8a5cff'); g.addColorStop(1, '#ffd24a');
    ctx.fillStyle = g; ctx.fillRect(px + 12, py + 235, 226 * I.frac, 7);
    const now = performance.now();
    let y = py + 242; ctx.textAlign = 'left';
    for (let i = Pilot.recent.length - 1; i >= 0; i--) {
      const r = Pilot.recent[i], age = (now - r.at) / 1000; if (age > 3.5) continue;
      ctx.globalAlpha = Math.min(1, (3.5 - age) / 0.8);
      ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#c9a8ff'; ctx.fillText(`+${r.amt} XP`, px + 262, y);
      ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(225,215,255,0.85)'; ctx.fillText(r.reason, px + 262 + ctx.measureText(`+${r.amt} XP`).width + 8, y);
      y -= 17;
    }
    ctx.globalAlpha = 1;
  }
  // big "LEVEL UP" banner
  function drawLevelUp() {
    const L = Pilot.lastUp; if (!L) return;
    const age = (performance.now() - L.at) / 1000; if (age > 3.5) return;
    const a = Math.min(1, age * 4, (3.5 - age) / 0.8), s = 1 + Math.max(0, 0.25 - age) * 1.2;
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.translate(W / 2, H * 0.28); ctx.scale(s, s);
    ctx.shadowColor = '#ffb84a'; ctx.shadowBlur = 24;
    ctx.font = '800 40px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffe066'; ctx.fillText(`LEVEL ${L.level}`, 0, 0);
    ctx.shadowBlur = 0; ctx.font = '600 15px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff3c4';
    const sub = [L.rank ? `New rank: ${L.rank}` : '', L.perk ? `Unlocked: ${L.perk.name}` : ''].filter(Boolean).join('   ·   ');
    if (sub) ctx.fillText(sub, 0, 28);
    ctx.restore();
  }

  // ---------------- HUD ----------------
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(6,12,28,0.7)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(120,190,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawHud(nearest) {
    const speed = Math.hypot(player.vx, player.vy);
    // bottom-left flight panel
    const px = 16, py = H - 266;
    panel(px, py, 250, 250);
    const bar = (label, y, f, color) => {
      ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(160,210,255,0.8)'; ctx.textAlign = 'left';
      ctx.fillText(label, px + 12, y + 9);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 86, y, 150, 10);
      ctx.fillStyle = color; ctx.fillRect(px + 86, y, 150 * Math.max(0, Math.min(1, f)), 10);
    };
    ctx.textAlign = 'right'; ctx.font = '600 10px "Trebuchet MS", sans-serif';
    ctx.fillStyle = manCd.slide > 0 ? 'rgba(160,180,210,0.45)' : '#8fe3ff'; ctx.fillText('SLIDE AA/DD', px + 168, py + 18);
    ctx.fillStyle = manCd.flip > 0 ? 'rgba(160,180,210,0.45)' : '#8fe3ff'; ctx.fillText('FLIP SS', px + 238, py + 18);
    ctx.textAlign = 'left'; ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(160,210,255,0.8)';
    ctx.fillText('VELOCITY', px + 12, py + 18);
    if (cruise) { ctx.font = '700 10px "Trebuchet MS", sans-serif'; ctx.fillStyle = cruise ? '#5ee08a' : 'rgba(160,180,210,0.5)'; ctx.fillText('● ON', px + 72, py + 18); ctx.font = '600 11px "Trebuchet MS", sans-serif'; }
    ctx.font = '700 20px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(Math.round(speed), px + 12, py + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 86, py + 26, 150, 12);
    ctx.fillStyle = boostT > 0 ? '#ffb84a' : player.braking ? '#ff7a5a' : player.thrusting ? '#6fd3ff' : '#4a8ab8';
    ctx.fillRect(px + 86, py + 26, 150 * Math.min(1, speed / (baseStats ? baseStats.maxSpeed : player.stats.maxSpeed)), 12);
    const hf = Profile.hull() / Profile.maxHull();
    bar('HULL', py + 50, hf, hf > 0.5 ? '#5ee08a' : hf > 0.25 ? '#ffc24a' : '#ff5a4a');
    const sm = Profile.shieldMax();
    bar(sm ? 'SHIELD' : 'SHIELD —', py + 66, sm ? shield / sm : 0, '#6fc8ff');
    // alignment meter (evil <- -> good)
    const k = Profile.karma(), t = Profile.title();
    ctx.fillStyle = 'rgba(160,210,255,0.8)'; ctx.fillText('ALIGN', px + 12, py + 91);
    const gx = px + 86, gw = 150;
    const grad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    grad.addColorStop(0, '#c0303a'); grad.addColorStop(0.5, '#5a6070'); grad.addColorStop(1, '#3a9ad9');
    ctx.fillStyle = grad; ctx.fillRect(gx, py + 82, gw, 10);
    ctx.fillStyle = '#fff'; ctx.fillRect(gx + ((k + 100) / 200) * gw - 1.5, py + 79, 3, 16);
    ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = t.color;
    ctx.fillText(`${t.name} (${k > 0 ? '+' : ''}${k})`, px + 86, py + 108);
    // weapons, warp
    const pw = SW[Profile.data.primary] || SW.sw_blaster, sw = Profile.data.secondary ? SW[Profile.data.secondary] : null;
    ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(220,232,255,0.9)';
    Icons.draw(ctx, Profile.data.primary || 'sw_blaster', px + 21, py + 124, 20); if (sw) Icons.draw(ctx, Profile.data.secondary, px + 21, py + 140, 20);
    ctx.fillText(`[1] ${pw.name}`, px + 34, py + 128);
    ctx.fillText(sw ? `[2/F] ${sw.name} ×${Profile.data.ammo[sw.ammo] || 0}` : '[F] no secondary weapon', px + (sw ? 34 : 12), py + 144);
    ctx.fillStyle = Profile.data.ship.warpdrive ? '#9fe0ff' : 'rgba(200,215,240,0.5)';
    ctx.fillText(Profile.data.ship.warpdrive ? `[J] Warp Mk${Profile.data.ship.warpdrive} · cells ${Profile.data.fuel || 0}/${Profile.fuelCap()}` : `No warp drive · cells ${Profile.data.fuel || 0}/${Profile.fuelCap()}`, px + 12, py + 160);
    if (Profile.hasAfterburner()) { ctx.fillStyle = boostCd > 0 ? 'rgba(255,184,74,0.5)' : '#ffb84a'; ctx.fillText(boostCd > 0 ? `Burn ${Math.ceil(boostCd)}s` : '[Shift] Burn', px + 180, py + 128); }
    ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(210,225,255,0.75)';
    const sx = Math.floor(player.x / World.CHUNK), sy = Math.floor(player.y / World.CHUNK);
    const hdg = ((player.angle * 180) / Math.PI + 360) % 360;
    ctx.fillText(arena ? `BOSS BATTLE  ·  ${arena.planet.name}` : `SECTOR ${sx}:${sy}  ·  ${(Math.hypot(player.x, player.y) / 1000).toFixed(1)}k from Haven`, px + 12, py + 180);
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(`${Profile.data.credits} cr   ·   Cargo ${Profile.cargoUsed()}/${Profile.cargoCap()}`, px + 12, py + 204);
    drawXp(px, py);
    if (fleetData().length) { // fleet status
      ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = fleetOn ? '#5ee08a' : '#8fb8a0';
      const down = fleetData().filter((w) => w.down).length;
      ctx.fillText(`✈ Fleet: ${wingmen.length} wingm${wingmen.length === 1 ? 'an' : 'en'}${down ? ` (${down} down)` : ''} · ${fleetOn ? 'IN FORMATION' : 'flying free'} · [G]`, px + 2, py - 26);
    }
    // what you'd lose if destroyed now
    const risk = Profile.atRisk();
    if (risk.value > 0) {
      ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffb0a0';
      ctx.fillText(`⚠ At risk if destroyed: ~${risk.value.toLocaleString()} cr — dock at Haven to save`, px + 2, py - 8);
    }

    // nearest planet / approach prompt
    if (nearest) {
      const p = nearest.planet;
      ctx.textAlign = 'center';
      if (nearest.dist < 260) {
        ctx.font = '700 16px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffffff';
        ctx.fillText('In orbit of ' + (scanLvl(p) ? p.name : 'an unknown planet'), W / 2, H - 58);
        ctx.font = '13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#8fe3b0';
        ctx.fillText(descent ? 'Descending…' : mode === 'landed' ? 'E / Esc — close the planet card' : orbit ? '[E] Planet card  ·  W to break orbit' : guardedBy(p) ? '[E] Engage the guardian — landing is blocked' : '[E] Land', W / 2, H - 38);
      } else {
        ctx.font = '13px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(210,225,255,0.7)';
        ctx.fillText(`Nearest: ${planetName(p)} · ${(nearest.dist / 1000).toFixed(1)}k`, W / 2, H - 24);
      }
    }

    if (showHelp) {
      panel(16, 16, 440, 154);
      ctx.textAlign = 'left'; ctx.font = '700 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#cfe6ff';
      ctx.fillText('CONTROLS', 28, 36);
      ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(220,232,255,0.85)';
      const lines = ['W / S — throttle / brake', 'WW lock throttle · SS flip', 'A / D — turn (AA / DD: slide)', 'SPACE — fire guns', 'F — secondary weapon', '1 / 2 — switch weapons', 'Shift — afterburner', 'J — warp to marked planet',
        'Q — lock on / release · C — cargo', 'R — scan planet / locked ship', 'T — hail locked ship', 'P — planet database', 'M — sector map', 'N — next mission · L — log · K — pilot', 'E — planet card · B — way home · G — fleet'];
      lines.forEach((l, i) => ctx.fillText(l, 28 + (i >= 8 ? 210 : 0), 56 + (i % 8) * 14));
    }

    if (lock) {
      const f = npcLabel(lock), t = lock.ship;
      const w = 250, x = W - w - 16, y = Math.max(70, Math.min(105, Math.min(W, H) * 0.13)) * 2 + 108;
      panel(x, y, w, 112);
      ctx.textAlign = 'left';
      ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff8a7a';
      ctx.fillText('TARGET LOCKED', x + 12, y + 18);
      ctx.font = '700 15px "Trebuchet MS", sans-serif'; ctx.fillStyle = f.color;
      ctx.fillText(f.text.length > 26 ? f.text.slice(0, 25) + '…' : f.text, x + 12, y + 38);
      ctx.font = '12px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(220,232,255,0.85)';
      const d = Math.hypot(t.x - player.x, t.y - player.y);
      ctx.fillText(`Range ${Math.round(d)}  ·  hold ${Math.round(lockDist)}`, x + 12, y + 56);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 12, y + 63, w - 24, 6);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(x + 12, y + 63, (w - 24) * (t.hp / t.stats.hp), 6);
      ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(200,215,240,0.7)';
      ctx.fillText('A/D orbit · W/S closer/farther · Q release', x + 12, y + 86);
      ctx.fillStyle = lock.faction === 'smuggler' && lock.revealed && !lock.sold ? '#ff9a3d' : 'rgba(160,210,255,0.75)';
      ctx.fillText(lock.scanned ? (lock.faction === 'smuggler' && lock.revealed && !lock.sold ? 'T: buy contraband (3 for 285 cr)' : 'Scanned · T hail') : 'R: scan ship · T: hail', x + 12, y + 102);
    }

    // warlord health bar
    if (boss && npcs.includes(boss) && Math.hypot(boss.ship.x - player.x, boss.ship.y - player.y) < 3200) {
      const d = Domains.get(boss.domain), f = Math.max(0, boss.ship.hp / boss.ship.stats.hp), bw = Math.min(420, W - 420);
      ctx.textAlign = 'center'; ctx.font = '700 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff8a7a';
      ctx.fillText(`☠ ${d.warlord.toUpperCase()} — ${d.name} flagship`, W / 2, 22);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - bw / 2, 30, bw, 10);
      ctx.fillStyle = '#ff3a2a'; ctx.fillRect(W / 2 - bw / 2, 30, bw * f, 10);
      ctx.strokeStyle = 'rgba(255,140,120,0.6)'; ctx.strokeRect(W / 2 - bw / 2 + 0.5, 30.5, bw - 1, 9);
    }
    // ship scan progress
    if (shipScan) {
      const f = Math.min(1, shipScan.t / SHIP_SCAN_TIME);
      ctx.textAlign = 'center'; ctx.font = '600 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#6fd3ff';
      ctx.fillText(`Scanning ship… ${Math.round(f * 100)}%`, W / 2, H - 92);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 110, H - 84, 220, 6);
      ctx.fillStyle = '#6fd3ff'; ctx.fillRect(W / 2 - 110, H - 84, 220 * f, 6);
    }

    // mission log
    const ms = Missions.active();
    const battleLines = battles.map((b) => { const c = battleCenter(b); return c ? `⚔ Fleet battle: ${b.names.A} vs ${b.names.B} · ${(Math.hypot(c.x - player.x, c.y - player.y) / 1000).toFixed(1)}k` : null; }).filter(Boolean);
    if (ms.length || battleLines.length) {
      const y0 = showHelp ? 180 : 16, h = 30 + (ms.length + battleLines.length) * 18;
      panel(16, y0, 340, h);
      ctx.textAlign = 'left'; ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffd24a';
      ctx.fillText(ms.length ? 'MISSIONS' : 'NEARBY', 28, y0 + 19);
      if (ms.some((m) => Missions.location(m))) { ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(255,210,74,0.7)'; ctx.fillText('N — next marker · L — log', 140, y0 + 19); ctx.font = '12px "Trebuchet MS", sans-serif'; }
      ctx.font = '12px "Trebuchet MS", sans-serif';
      ms.forEach((m, i) => {
        ctx.fillStyle = m.align === 'evil' ? '#ffb0a0' : m.align === 'good' ? '#bfe6ff' : '#e8e0c0';
        const loc = Missions.location(m), marked = loc && waypoint && waypoint.id === loc.id;
        let t = (marked ? '➤ ' : '') + Missions.summary(m); if (t.length > 52) t = t.slice(0, 50) + '…';
        ctx.fillText(t, 28, y0 + 38 + i * 18);
      });
      battleLines.forEach((t, i) => { ctx.fillStyle = '#ffb84a'; ctx.fillText(t.length > 54 ? t.slice(0, 52) + '…' : t, 28, y0 + 38 + (ms.length + i) * 18); });
    }
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255,40,30,${hitFlash})`; ctx.fillRect(0, 0, W, H);
    }
    if (dead) {
      ctx.textAlign = 'center'; ctx.font = '800 40px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff5a4a';
      ctx.fillText('SHIP DESTROYED', W / 2, H / 2 - 20);
      ctx.font = '15px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffd0c8';
      ctx.fillText('Escape pod launched…', W / 2, H / 2 + 12);
    }

    if (scan) {
      const f = Math.min(1, scan.t / Profile.scanTime());
      ctx.textAlign = 'center'; ctx.font = '600 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#6fd3ff';
      ctx.fillText(`Scanning${scanLvl(scan.planet) ? ' ' + scan.planet.name : ' unknown planet'} (Mk${Profile.scannerLevel()})… ${Math.round(f * 100)}%`, W / 2, H - 92);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 110, H - 84, 220, 6);
      ctx.fillStyle = '#6fd3ff'; ctx.fillRect(W / 2 - 110, H - 84, 220 * f, 6);
    }
    // course pointer: an arrow circling your ship toward the marked planet (hidden once it's on screen)
    if (waypoint && !dead) {
      const s = worldToScreen(waypoint.x, waypoint.y), me = worldToScreen(camX, camY);
      const d = Math.hypot(waypoint.x - player.x, waypoint.y - player.y);
      const onScreen = s.x > 40 && s.x < W - 40 && s.y > 40 && s.y < H - 40;
      if (!onScreen) {
        const a = Math.atan2(s.y - me.y, s.x - me.x), rr = 78 * Math.max(0.8, zoom);
        const ax = me.x + Math.cos(a) * rr, ay = me.y + Math.sin(a) * rr;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 4);
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath();
        ctx.fillStyle = wpColor(waypoint); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
        ctx.textAlign = 'center'; ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = wpColor(waypoint);
        ctx.fillText(`${waypoint.name} · ${(d / 1000).toFixed(1)}k`, me.x + Math.cos(a) * (rr + 30), me.y + Math.sin(a) * (rr + 22) + 4);
      }
    }
    // fleet battles get their own red pointers around your ship
    if (!dead && !arena) for (const bt of battles) {
      const c = battleCenter(bt); if (!c) continue;
      const s = worldToScreen(c.x, c.y), me = worldToScreen(camX, camY), d = Math.hypot(c.x - player.x, c.y - player.y);
      if (s.x > 40 && s.x < W - 40 && s.y > 40 && s.y < H - 40) continue;
      const a = Math.atan2(s.y - me.y, s.x - me.x), rr = 96 * Math.max(0.8, zoom);
      ctx.save(); ctx.translate(me.x + Math.cos(a) * rr, me.y + Math.sin(a) * rr); ctx.rotate(a);
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 5); ctx.fillStyle = '#ff5a4a';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -7); ctx.lineTo(-2, 0); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
      ctx.textAlign = 'center'; ctx.font = '600 11px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ff7a6a';
      ctx.fillText(`⚔ Fleet battle · ${(d / 1000).toFixed(1)}k`, me.x + Math.cos(a) * (rr + 34), me.y + Math.sin(a) * (rr + 24) + 4);
    }

    if (toast) {
      ctx.globalAlpha = Math.min(1, toast.t * 2);
      ctx.font = '600 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
      const w = ctx.measureText(toast.text).width + 40;
      panel(W / 2 - w / 2, 70, w, 34);
      ctx.fillStyle = toast.color || '#ffffff'; ctx.fillText(toast.text, W / 2, 92);
      ctx.globalAlpha = 1;
    }
  }

  // ---------------- main loop ----------------
  let acc = 0, last = performance.now();
  function render(alpha, frameDt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // camera: centred on ship, zooms out a little at speed
    const baseZoom = Math.max(0.6, Math.min(1.2, Math.min(W, H) / 820));
    const speedFrac = Math.min(1.5, Math.hypot(player.vx, player.vy) / player.stats.maxSpeed);
    const targetZoom = baseZoom * (1 - 0.18 * speedFrac) * (arena ? 0.6 : 1); // boss battles pull the camera back
    zoom += (targetZoom - zoom) * Math.min(1, frameDt * 2);
    camX = lerp(player.px, player.x, alpha); camY = lerp(player.py, player.y, alpha);
    if (arena && arena.phase !== 'won' && npcs.includes(arena.bossNpc)) { // frame both you and the boss
      const b = arena.bossNpc.ship, d = Math.hypot(b.x - camX, b.y - camY), k = d < 1400 ? 0.4 : 0.4 * 1400 / d;
      camX += (b.x - camX) * k; camY += (b.y - camY) * k;
    }

    const nearest = arena ? null : universe.nearestPlanet(player.x, player.y, 12000);
    drawBackground();
    if (arena) drawArenaWorld(); else drawPlanets(nearest);
    if (scan) {
      const p = scan.planet, s = worldToScreen(p.x, p.y), me = worldToScreen(camX, camY);
      const f = scan.t / Profile.scanTime();
      ctx.strokeStyle = `rgba(111,211,255,${0.35 + 0.25 * Math.sin(time * 12)})`; ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time * 60;
      ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 3; i++) {
        const k = ((time * 0.8 + i / 3) % 1);
        ctx.strokeStyle = `rgba(111,211,255,${(1 - k) * 0.6})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, p.r * zoom * (1 + k * 0.5), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = '#6fd3ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.r * zoom * 1.08, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
    }
    drawWrecks();
    drawBullets(alpha);
    drawNpcs(alpha);
    drawWingmen(alpha);
    drawPeers();
    drawPlayer(alpha);
    drawWeaponFx();
    drawEffects();
    drawLockMarkers(alpha);
    drawWarpFx();

    if (Menu.isOpen()) return; // the title / pause menu covers the HUD
    const R = Math.max(70, Math.min(105, Math.min(W, H) * 0.13)) * ({ small: 0.8, normal: 1, large: 1.3 }[Settings.get('minimapSize')] || 1);
    if (arena) drawArenaRadar(W - R - 24, R + 30, R);
    else { drawRadar(W - R - 24, R + 30, R, +Settings.get('minimapRange') || CFG.radarRange, false); drawHomeButton(W - R - 24, R + 30, R); drawLogButton(); }
    drawHud(nearest);
    if (arena) drawArenaHud();
    if (showBigMap) drawBigMap();
    drawLevelUp();
  }

  // ---------------- pause / title menu, autosave, play time ----------------
  function savePosition() {
    if (arena) { Profile.data.meta.pos = { x: arena.stash.x, y: arena.stash.y }; return; } // never save inside a battlefield
    const at = landedOn || (mode === 'space' && !dead ? null : universe.chunk(0, 0).planets[0]);
    Profile.data.meta.pos = at ? { x: at.x, y: at.y + (at.r || 150) + 200 } : { x: player.x, y: player.y };
  }
  const menuHooks = { beforeQuit: savePosition, onClose() { keys.clear(); }, onSettings() { showHelp = showHelp; } };
  function openPause() { keys.clear(); showBigMap = false; Menu.open('main', { inGame: true, hooks: menuHooks }); }
  window.addEventListener('blur', () => { if (launching && Settings.get('pauseOnBlur') && !Menu.isOpen() && (mode === 'space' || mode === 'surface')) openPause(); });
  window.addEventListener('beforeunload', () => { if (launching) { savePosition(); Profile.save(); } });
  let autosaveT = 0, fpsT = 0, fpsN = 0, fps = 0;
  function tickMeta(dt) {
    Profile.data.meta.playTime = (Profile.data.meta.playTime || 0) + dt;
    const every = +Settings.get('autosave');
    if (every && (autosaveT += dt) >= every && mode === 'space' && !dead) { autosaveT = 0; savePosition(); Profile.save(); }
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    fpsN++; if ((fpsT += dt) >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    const paused = Menu.isOpen();
    if (!paused && launching) tickMeta(dt);
    netTick(dt);
    canvas.style.cursor = mode === 'surface' && !cargoOpen ? 'none' : homeBtn.hover && mode === 'space' ? 'pointer' : 'default';
    while (Profile.events.length) {
      const ev = Profile.events.shift();
      if (mode === 'surface') Surface.notify(ev);
      else if (mode === 'landed') Landing.note(ev.text);
      else showToast(ev.text, ev.color);
    }
    if (mode === 'surface') {
      if (!cargoOpen && !paused) Surface.update(dt);
      taps.clear();
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.imageSmoothingEnabled = false;
      Surface.render(ctx, W, H, IMG);
    } else {
      acc += dt;
      if ((mode === 'space' || mode === 'landed') && !dbOpen && !logOpen && !cargoOpen && !pilotOpen && !paused) while (acc >= Sim.STEP) { update(Sim.STEP); acc -= Sim.STEP; }
      else acc = 0;
      render(acc / Sim.STEP, dt);
    }
    if (mode !== 'surface') taps.clear();
    if (Settings.get('showFps')) { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#9fe0ff'; ctx.fillText(fps + ' FPS', W - 10, H - 10); }
    requestAnimationFrame(frame);
  }

  window.addEventListener('pilot-levelup', () => Sfx.play('levelUp'));
  window.addEventListener('fleet-changed', () => { spawnWingmen(); placeWingmen(); });
  applyShipUpgrades();
  shield = Profile.shieldMax();
  if (!Profile.data.homeSave) Profile.saveHome(); // a new pilot starts with their ship saved at home
  Missions.init(universe, CFG.seed);
  Domains.init(universe, CFG.seed);
  Profile.recordVisit(universe.chunk(0, 0).planets[0]); // home planet is always charted
  // resume where you left off
  if (Profile.data.meta.pos) { player.x = player.px = Profile.data.meta.pos.x; player.y = player.py = Profile.data.meta.pos.y; curDomain = Domains.at(player.x, player.y); }
  spawnWingmen();
  try { const sess = JSON.parse(sessionStorage.getItem('spacepilot-online') || 'null'); if (sess && launching) startOnline(sess); } catch (e) {}
  if (!launching) Menu.open('main', { hooks: menuHooks });
  else if (!Profile.data.meta.playTime) showToast(`Welcome aboard, ${Profile.data.meta.pilot}. Your ${Profile.model().name} is docked near Haven — your home base.`, '#8fe3b0');
  loadAll(() => {
    for (let i = 0; i < 10; i++) spawnNpc(true);
    requestAnimationFrame((t) => { last = t; frame(t); });
  });

  // handy for debugging in the browser console
  window.GAME = { player, npcs, universe, CFG, land, mines, get shield() { return shield; }, get warp() { return warp; }, startWarp, fireSecondary, applyShipUpgrades, hostileToPlayer, battles, startBattle, wrecks, makeNpc, get boss() { return boss; }, get curDomain() { return curDomain; }, get peaceT() { return peaceT; }, set peaceT(v) { peaceT = v; }, get inSafeZone() { return inSafeZone; }, get mode() { return mode; }, get dead() { return dead; }, get lock() { return lock; }, set lock(v) { lock = v; }, get waypoint() { return waypoint; }, set waypoint(v) { waypoint = v; }, get arena() { return arena; }, tryLand, startArena, guardedBy, spawnDerelict, spawnAce, startManeuver, get maneuver() { return maneuver; } };
})();
